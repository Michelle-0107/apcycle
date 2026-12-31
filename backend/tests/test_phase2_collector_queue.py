from datetime import timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
    create_priority_booking,
    future_monday_myt,
    set_test_clock,
    temporary_auth_user,
)


def _insert_normal_ticket(
    cur,
    *,
    slot_id: UUID,
    ticket_code: str,
    position: int,
    campus_user_id: UUID | None = None,
    guest_session_id: UUID | None = None,
) -> UUID:
    queue_type = "NORMAL_REGISTERED" if campus_user_id is not None else "NORMAL_GUEST"
    cur.execute(
        """
        INSERT INTO public.queue_tickets (
          booth_slot_id,
          ticket_code,
          queue_type,
          entry_source,
          priority_booking_id,
          campus_user_id,
          guest_session_id,
          status,
          queue_position,
          skip_count,
          skip_lock_accumulated_ms,
          created_at,
          updated_at
        )
        VALUES (%s, %s, %s, 'QR_WALK_IN', NULL, %s, %s, 'WAITING', %s, 0, 0, public.app_now(), public.app_now())
        RETURNING id
        """,
        (slot_id, ticket_code, queue_type, campus_user_id, guest_session_id, Decimal(position)),
    )
    return cur.fetchone()["id"]


def test_pause_resume_exact_60s_skip_lock_and_serve(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=20)
    t_open = week_mon + timedelta(hours=9, minutes=1)
    set_test_clock(cur, t_open)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]  # Mon 09:00-11:00

    with (
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Queue",
            email=f"cq.{uuid4().hex[:6]}@gmail.com",
        ) as col,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="P1 Donor",
            email=f"p1.{uuid4().hex[:6]}@mail.apu.edu.my",
        ) as d1,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="N1 Donor",
            email=f"n1.{uuid4().hex[:6]}@mail.apu.edu.my",
        ) as d2,
    ):
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        create_priority_booking(cur, campus_user_id=d1.id, booth_slot_id=slot["id"], priority_ticket_code="B001")
        assert (
            client.post(
                "/api/v3/collector/open",
                json={"id": slot["slot_code"]},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )
        q1_id = _insert_normal_ticket(cur, slot_id=slot["id"], ticket_code="Q001", position=20, campus_user_id=d2.id)

        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'B001'", (slot["id"],))
        b1_id = cur.fetchone()["id"]

        # Cannot call Q001 out of order (B001 is ahead) -> 409
        assert (
            client.post(
                "/api/v3/collector/call",
                json={"id": str(q1_id)},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )

        # Call B001 -> 204
        assert (
            client.post(
                "/api/v3/collector/call",
                json={"id": str(b1_id)},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # Verify ZERO persistent notifications created for CALLED
        cur.execute("SELECT COUNT(*) AS cnt FROM public.notifications WHERE recipient_account_id = %s", (d1.id,))
        assert cur.fetchone()["cnt"] == 0

        # After 30s active -> pause booth (30s accumulated, timer frozen!)
        set_test_clock(cur, t_open + timedelta(seconds=30))
        assert (
            client.post(
                "/api/v3/collector/pause",
                json={"id": slot["slot_code"]},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # Stay paused for 5 full minutes (300s) -> cannot skip or serve while PAUSED
        set_test_clock(cur, t_open + timedelta(seconds=330))
        assert (
            client.post(
                "/api/v3/collector/skip",
                json={"id": str(b1_id)},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )
        assert (
            client.post(
                "/api/v3/collector/serve",
                json={"id": str(b1_id)},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )

        # Resume booth -> timer resumes with 30s still remaining!
        assert (
            client.post(
                "/api/v3/collector/resume",
                json={"id": slot["slot_code"]},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # 28s after resume (total active = 58s < 60s) -> skip STILL rejected (409)!
        set_test_clock(cur, t_open + timedelta(seconds=358))
        assert (
            client.post(
                "/api/v3/collector/skip",
                json={"id": str(b1_id)},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )

        # 30s after resume (total active = 60s) -> skip succeeds (204)!
        set_test_clock(cur, t_open + timedelta(seconds=360))
        assert (
            client.post(
                "/api/v3/collector/skip",
                json={"id": str(b1_id)},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # Now Q001 is at front; call Q001 and serve it -> SERVING
        assert (
            client.post(
                "/api/v3/collector/call",
                json={"id": str(q1_id)},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )
        assert (
            client.post(
                "/api/v3/collector/serve",
                json={"id": str(q1_id)},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )
        cur.execute("SELECT status::text AS status, serving_started_at FROM public.queue_tickets WHERE id = %s", (q1_id,))
        q1_row = cur.fetchone()
        assert q1_row["status"] == "SERVING"
        assert q1_row["serving_started_at"] is not None


def test_priority_skip_rotation_exact_srs_example(isolated_api):
    """Verify exact SRS example:
    P1, P2, P3, N1, N2, N3 -> P1 completed -> P2 skipped -> P3, N1, P2, N2, N3 -> P3 skipped -> N1, P2, P3, N2, N3
    """
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=22)
    t_now = week_mon + timedelta(hours=9, minutes=2)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Rot", email=f"crot.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="P1", email=f"rp1.{uuid4().hex[:6]}@mail.apu.edu.my") as dp1,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="P2", email=f"rp2.{uuid4().hex[:6]}@mail.apu.edu.my") as dp2,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="P3", email=f"rp3.{uuid4().hex[:6]}@mail.apu.edu.my") as dp3,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="N1", email=f"rn1.{uuid4().hex[:6]}@mail.apu.edu.my") as dn1,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="N2", email=f"rn2.{uuid4().hex[:6]}@mail.apu.edu.my") as dn2,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="N3", email=f"rn3.{uuid4().hex[:6]}@mail.apu.edu.my") as dn3,
    ):
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        create_priority_booking(cur, campus_user_id=dp1.id, booth_slot_id=slot["id"], priority_ticket_code="B001")
        create_priority_booking(cur, campus_user_id=dp2.id, booth_slot_id=slot["id"], priority_ticket_code="B002")
        create_priority_booking(cur, campus_user_id=dp3.id, booth_slot_id=slot["id"], priority_ticket_code="B003")

        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        _insert_normal_ticket(cur, slot_id=slot["id"], ticket_code="Q001", position=40, campus_user_id=dn1.id)
        _insert_normal_ticket(cur, slot_id=slot["id"], ticket_code="Q002", position=50, campus_user_id=dn2.id)
        _insert_normal_ticket(cur, slot_id=slot["id"], ticket_code="Q003", position=60, campus_user_id=dn3.id)

        def queue_order() -> list[str]:
            cur.execute(
                """
                SELECT ticket_code
                FROM public.queue_tickets
                WHERE booth_slot_id = %s AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
                ORDER BY queue_position ASC
                """,
                (slot["id"],),
            )
            return [r["ticket_code"] for r in cur.fetchall()]

        assert queue_order() == ["B001", "B002", "B003", "Q001", "Q002", "Q003"]

        # P1 completes visit
        cur.execute("UPDATE public.queue_tickets SET status = 'COMPLETED', completed_at = public.app_now() WHERE booth_slot_id = %s AND ticket_code = 'B001'", (slot["id"],))
        assert queue_order() == ["B002", "B003", "Q001", "Q002", "Q003"]

        # P2 (B002) called & skipped (1/3) -> moves right behind N1 (Q001): [B003, Q001, B002, Q002, Q003]
        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'B002'", (slot["id"],))
        b2_id = cur.fetchone()["id"]
        assert client.post("/api/v3/collector/call", json={"id": str(b2_id)}, cookies=auth_cookies_for(col.id)).status_code == 204
        t_now += timedelta(seconds=61)
        set_test_clock(cur, t_now)
        assert client.post("/api/v3/collector/skip", json={"id": str(b2_id)}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert queue_order() == ["B003", "Q001", "B002", "Q002", "Q003"]

        # P3 (B003) called & skipped (1/3) -> moves behind B002 (ahead of Q002): [Q001, B002, B003, Q002, Q003]
        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'B003'", (slot["id"],))
        b3_id = cur.fetchone()["id"]
        assert client.post("/api/v3/collector/call", json={"id": str(b3_id)}, cookies=auth_cookies_for(col.id)).status_code == 204
        t_now += timedelta(seconds=61)
        set_test_clock(cur, t_now)
        assert client.post("/api/v3/collector/skip", json={"id": str(b3_id)}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert queue_order() == ["Q001", "B002", "B003", "Q002", "Q003"]


def test_skip_eviction_limits_strikes_cooldowns_and_t_plus_2h_auto_close(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=24)
    t_now = week_mon + timedelta(hours=9, minutes=5)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]  # Mon 09:00-11:00

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Evict", email=f"ce.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Priority Three", email=f"p3.{uuid4().hex[:6]}@mail.apu.edu.my") as d_prio,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Normal Two", email=f"n2.{uuid4().hex[:6]}@mail.apu.edu.my") as d_norm,
    ):
        # Give d_prio 2 existing strikes so a 3rd strike triggers SUSPENDED!
        cur.execute(
            "UPDATE public.campus_user_profiles SET strike_count = 2, strikes_expire_at = %s WHERE account_id = %s",
            (t_now + timedelta(days=90), d_prio.id),
        )
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        bkg = create_priority_booking(cur, campus_user_id=d_prio.id, booth_slot_id=slot["id"], priority_ticket_code="B001")
        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204

        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'B001'", (slot["id"],))
        prio_tid = cur.fetchone()["id"]

        # Create guest session + guest ticket + normal registered ticket
        cur.execute("INSERT INTO public.guest_sessions DEFAULT VALUES RETURNING id")
        guest_sid = cur.fetchone()["id"]
        norm_tid = _insert_normal_ticket(cur, slot_id=slot["id"], ticket_code="Q001", position=20, campus_user_id=d_norm.id)
        guest_tid = _insert_normal_ticket(cur, slot_id=slot["id"], ticket_code="Q002", position=30, guest_session_id=guest_sid)

        def call_and_skip(tid: UUID):
            nonlocal t_now
            assert client.post("/api/v3/collector/call", json={"id": str(tid)}, cookies=auth_cookies_for(col.id)).status_code == 204
            t_now += timedelta(seconds=61)
            set_test_clock(cur, t_now)
            assert client.post("/api/v3/collector/skip", json={"id": str(tid)}, cookies=auth_cookies_for(col.id)).status_code == 204

        # Priority B001 skip 1/3 -> moves behind Q001 -> order: Q001, B001, Q002
        call_and_skip(prio_tid)

        # Normal Registered Q001 skip 1/2 -> moves to back -> order: B001, Q002, Q001
        call_and_skip(norm_tid)

        # Priority B001 skip 2/3 -> moves behind Q002 -> order: Q002, B001, Q001
        call_and_skip(prio_tid)

        # Guest Q002 skip 1/1 -> EVICTED immediately, 5-min guest_sessions cooldown, 0 strikes!
        call_and_skip(guest_tid)
        cur.execute("SELECT status::text AS status, skip_count FROM public.queue_tickets WHERE id = %s", (guest_tid,))
        g_row = cur.fetchone()
        assert g_row["status"] == "EVICTED" and g_row["skip_count"] == 1
        cur.execute("SELECT cooldown_until FROM public.guest_sessions WHERE id = %s", (guest_sid,))
        assert cur.fetchone()["cooldown_until"] is not None

        # Priority B001 skip 3/3 -> NO_SHOW, booking NO_SHOW, strike 3/5 -> SUSPENDED!
        call_and_skip(prio_tid)
        cur.execute("SELECT status::text AS status, skip_count FROM public.queue_tickets WHERE id = %s", (prio_tid,))
        p_row = cur.fetchone()
        assert p_row["status"] == "NO_SHOW" and p_row["skip_count"] == 3
        cur.execute("SELECT status::text AS status FROM public.priority_bookings WHERE id = %s", (bkg["id"],))
        assert cur.fetchone()["status"] == "NO_SHOW"
        cur.execute(
            "SELECT a.status::text AS status, cp.strike_count, cp.strikes_expire_at FROM public.accounts a JOIN public.campus_user_profiles cp ON cp.account_id = a.id WHERE a.id = %s",
            (d_prio.id,),
        )
        dp_state = cur.fetchone()
        assert dp_state["status"] == "SUSPENDED"
        assert dp_state["strike_count"] == 3
        assert dp_state["strikes_expire_at"] is None  # timer paused during suspension!

        # Verify persistent notifications: STRIKE_ISSUED + ACCOUNT_SUSPENDED, and ZERO SKIPPED/EVICTED rows
        cur.execute(
            "SELECT notification_type FROM public.notifications WHERE recipient_account_id = %s ORDER BY notification_type ASC",
            (d_prio.id,),
        )
        notif_types = [r["notification_type"] for r in cur.fetchall()]
        assert notif_types == ["ACCOUNT_SUSPENDED", "STRIKE_ISSUED"]

        # Move clock past T+2h (11:05 MYT), then evict final ticket Q001 (2/2) -> EVICTED + strike + cooldown + AUTO-COMPLETE SHIFT!
        t_now = week_mon + timedelta(hours=11, minutes=5)
        set_test_clock(cur, t_now)
        call_and_skip(norm_tid)

        cur.execute("SELECT status::text AS status, skip_count FROM public.queue_tickets WHERE id = %s", (norm_tid,))
        n_row = cur.fetchone()
        assert n_row["status"] == "EVICTED" and n_row["skip_count"] == 2
        cur.execute("SELECT strike_count, walkin_cooldown_until FROM public.campus_user_profiles WHERE account_id = %s", (d_norm.id,))
        dn_state = cur.fetchone()
        assert dn_state["strike_count"] == 1
        assert dn_state["walkin_cooldown_until"] is not None

        # Shift auto-completed because 0 active tickets remain past T+2h!
        cur.execute("SELECT status::text AS status, completed_at FROM public.booth_slots WHERE id = %s", (slot["id"],))
        s_row = cur.fetchone()
        assert s_row["status"] == "COMPLETED"
        assert s_row["completed_at"] is not None


def test_direct_walkin_lookup_validation_guest_and_empty_queue_guard(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=26)
    t_now = week_mon + timedelta(hours=9, minutes=10)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Direct", email=f"cd.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Active Student", email=f"act.stu.{uuid4().hex[:6]}@mail.apu.edu.my") as stu,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Active Staff", email=f"act.stf.{uuid4().hex[:6]}@apu.edu.my") as stf,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Suspended Stu", email=f"sus.{uuid4().hex[:6]}@mail.apu.edu.my", status="SUSPENDED") as sus,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Unverified Stu", email=f"unv.{uuid4().hex[:6]}@mail.apu.edu.my", email_verified=False) as unv,
    ):
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204

        # Strict type checks -> 422
        assert client.post("/api/v3/collector/direct", json={"visitor": "", "override": "true"}, cookies=auth_cookies_for(col.id)).status_code == 422
        assert client.post("/api/v3/collector/direct", json={"visitor": "", "override": False, "extra": 1}, cookies=auth_cookies_for(col.id)).status_code == 422

        # Whitespace, internal UUID, non-APU email, suspended, unverified -> all 409
        for bad_visitor in ["   ", str(stu.id), "random@gmail.com", sus.account_code, unv.email]:
            r = client.post(
                "/api/v3/collector/direct",
                json={"visitor": bad_visitor, "override": False},
                cookies=auth_cookies_for(col.id),
            )
            assert r.status_code == 409, f"Expected 409 for visitor={bad_visitor!r}, got {r.status_code}"

        # Valid lookup by Account Code (lowercase input normalized) -> Q001 SERVING, override=True
        r = client.post(
            "/api/v3/collector/direct",
            json={"visitor": stu.account_code.lower(), "override": True},
            cookies=auth_cookies_for(col.id),
        )
        assert r.status_code == 204

        # Queue is now non-empty -> second direct walk-in rejected (409)
        r = client.post(
            "/api/v3/collector/direct",
            json={"visitor": "", "override": False},
            cookies=auth_cookies_for(col.id),
        )
        assert r.status_code == 409

        cur.execute(
            "SELECT ticket_code, queue_type::text AS qt, entry_source::text AS es, is_direct_walk_in, status::text AS status, campus_user_id FROM public.queue_tickets WHERE booth_slot_id = %s",
            (slot["id"],),
        )
        q1 = cur.fetchone()
        assert q1["ticket_code"] == "Q001"
        assert q1["qt"] == "NORMAL_REGISTERED"
        assert q1["es"] == "DIRECT_WALK_IN"
        assert q1["is_direct_walk_in"] is True
        assert q1["status"] == "SERVING"
        assert q1["campus_user_id"] == stu.id

        # Complete Q001 -> test Staff APU email lookup -> Q002
        cur.execute("UPDATE public.queue_tickets SET status = 'COMPLETED', completed_at = public.app_now() WHERE booth_slot_id = %s AND ticket_code = 'Q001'", (slot["id"],))
        assert (
            client.post(
                "/api/v3/collector/direct",
                json={"visitor": stf.email.upper(), "override": False},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )
        cur.execute("SELECT ticket_code, campus_user_id FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'Q002'", (slot["id"],))
        assert cur.fetchone()["campus_user_id"] == stf.id

        # Complete Q002 -> test exact empty string "" -> Guest Direct Walk-In (Q003)
        cur.execute("UPDATE public.queue_tickets SET status = 'COMPLETED', completed_at = public.app_now() WHERE booth_slot_id = %s AND ticket_code = 'Q002'", (slot["id"],))
        assert (
            client.post(
                "/api/v3/collector/direct",
                json={"visitor": "", "override": True},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )
        cur.execute(
            "SELECT ticket_code, queue_type::text AS qt, entry_source::text AS es, campus_user_id, guest_session_id, status::text AS status FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'Q003'",
            (slot["id"],),
        )
        q3 = cur.fetchone()
        assert q3["qt"] == "NORMAL_GUEST"
        assert q3["es"] == "DIRECT_WALK_IN"
        assert q3["campus_user_id"] is None
        assert q3["guest_session_id"] is None
        assert q3["status"] == "SERVING"

        # Put stu on 5-min cooldown and complete Q003 -> direct walk-in for stu rejected (409)
        cur.execute("UPDATE public.queue_tickets SET status = 'COMPLETED', completed_at = public.app_now() WHERE booth_slot_id = %s AND ticket_code = 'Q003'", (slot["id"],))
        cur.execute(
            "UPDATE public.campus_user_profiles SET walkin_cooldown_until = %s WHERE account_id = %s",
            (t_now + timedelta(minutes=4), stu.id),
        )
        assert (
            client.post(
                "/api/v3/collector/direct",
                json={"visitor": stu.account_code, "override": False},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )
