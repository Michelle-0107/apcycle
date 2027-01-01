from datetime import timedelta
from uuid import uuid4

from app.core import events as core_events
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
    create_priority_booking,
    future_monday_myt,
    set_test_clock,
    temporary_auth_user,
)


def _reset_clock_and_get_clean_week(cur, *, weeks_ahead: int):
    cur.execute(
        """
        UPDATE public.virtual_clock_state
        SET offset_ms = 0, is_virtual = false, updated_by_admin_id = NULL
        WHERE singleton_guard = true
        """
    )
    return future_monday_myt(cur, weeks_ahead=weeks_ahead)


def _open_slot(client, cur, slot, collector_id, at_dt):
    set_test_clock(cur, at_dt)
    cur.execute(
        """
        UPDATE public.booth_slots
        SET collector_id = %s,
            status = 'CONFIRMED',
            confirmed_opening_at = %s,
            paused_at = NULL,
            completed_at = NULL,
            closed_reason = NULL
        WHERE id = %s
        """,
        (collector_id, at_dt - timedelta(hours=1), slot["id"]),
    )
    resp = client.post(
        "/api/v3/collector/open",
        json={"id": slot["slot_code"]},
        cookies=auth_cookies_for(collector_id),
    )
    assert resp.status_code == 204
    cur.execute("SELECT active_checkin_code FROM public.booth_slots WHERE id = %s", (slot["id"],))
    return cur.fetchone()["active_checkin_code"]


def test_campus_join_45s_code_rotation_cooldown_and_2h_cutoff(isolated_api, monkeypatch):
    client, cur = isolated_api
    published: list[tuple[str, str | None]] = []
    monkeypatch.setattr(core_events.event_broker, "publish", lambda topic, form_id=None: (published.append((topic, form_id)), 1)[1])

    week_mon = _reset_clock_and_get_clean_week(cur, weeks_ahead=76)
    t_open = week_mon + timedelta(hours=9, minutes=2)
    set_test_clock(cur, t_open - timedelta(hours=2))
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date(), created_at=t_open - timedelta(hours=2))
    slot = slots[0]

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Queue", email=f"colq.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="WalkIn One", email=f"w1.{uuid4().hex[:6]}@mail.apu.edu.my") as w1,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="WalkIn Two", email=f"w2.{uuid4().hex[:6]}@mail.apu.edu.my") as w2,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="WalkIn Late", email=f"wl.{uuid4().hex[:6]}@mail.apu.edu.my") as w_late,
    ):
        # Before booth opens -> 409
        assert client.post("/api/v3/campus/join", json={"code": "ABCD"}, cookies=auth_cookies_for(w1.id)).status_code == 409
        # Blank code -> 422
        assert client.post("/api/v3/campus/join", json={"code": "   "}, cookies=auth_cookies_for(w1.id)).status_code == 422

        live_code = _open_slot(client, cur, slot, col.id, t_open)
        wrong_code = "ZZZZ" if live_code != "ZZZZ" else "AAAA"
        assert client.post("/api/v3/campus/join", json={"code": wrong_code}, cookies=auth_cookies_for(w1.id)).status_code == 409

        # Happy path: w1 joins with valid 4-char code (case-insensitive)
        published.clear()
        r_join1 = client.post("/api/v3/campus/join", json={"code": live_code.lower()}, cookies=auth_cookies_for(w1.id))
        assert r_join1.status_code == 200
        t1 = r_join1.json()
        assert t1["ticketCode"] == "Q001"
        assert t1["number"] == "Q001"
        assert t1["slotId"] == slot["slot_code"]
        assert t1["visitor"] == str(w1.id)
        assert t1["donorUserId"] == str(w1.id)
        assert t1["visitorType"] == "NORMAL_REGISTERED"
        assert t1["entrySource"] == "QR_WALK_IN"
        assert t1["status"] == "WAITING"
        assert t1["skips"] == 0
        assert t1["queueBoard"] == {"nowCalling": None, "position": 1, "upNext": ["Q001"]}
        assert t1["booth"]["status"] == "OPEN" and t1["booth"]["checkInOpen"] is True
        assert "bookingId" not in t1 and "cooldownUntil" not in t1
        assert ("dashboard", None) in published and ("guest", None) in published

        # Double-join while active -> 409
        assert client.post("/api/v3/campus/join", json={"code": live_code}, cookies=auth_cookies_for(w1.id)).status_code == 409

        # Guest joins next -> seamlessly gets Q002 right behind Campus User Q001
        r_guest = client.post("/api/v3/guest/join", json={"code": live_code})
        assert r_guest.status_code == 200
        assert r_guest.json()["ticketCode"] == "Q002"
        assert r_guest.json()["queueBoard"]["upNext"] == ["Q001", "Q002"]

        # Advance 46s -> check-in code rotates; old code rejected (409), new code accepted (200)
        set_test_clock(cur, t_open + timedelta(seconds=46))
        cur.execute("SELECT active_checkin_code FROM public.booth_slots WHERE id = %s", (slot["id"],))
        # Trigger rotation via booth check (or join attempt)
        d_col = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(col.id))
        rotated_code = d_col.json()["code"]
        assert len(rotated_code) == 4
        if rotated_code != live_code:
            assert client.post("/api/v3/campus/join", json={"code": live_code}, cookies=auth_cookies_for(w2.id)).status_code == 409

        r_join2 = client.post("/api/v3/campus/join", json={"code": rotated_code}, cookies=auth_cookies_for(w2.id))
        assert r_join2.status_code == 200
        assert r_join2.json()["ticketCode"] == "Q003"
        assert r_join2.json()["queueBoard"]["position"] == 3

        # Leave normal queue (w2) -> 0 strikes, NO notification added, ticket status = LEFT
        r_leave_normal = client.post(
            "/api/v3/campus/leaveQueue",
            json={"id": r_join2.json()["id"]},
            cookies=auth_cookies_for(w2.id),
        )
        assert r_leave_normal.status_code == 204
        cur.execute("SELECT strike_count FROM public.campus_user_profiles WHERE account_id = %s", (w2.id,))
        assert cur.fetchone()["strike_count"] == 0
        cur.execute("SELECT COUNT(*) AS cnt FROM public.notifications WHERE recipient_account_id = %s", (w2.id,))
        assert cur.fetchone()["cnt"] == 0

        # Collector skips w1 (Q001) twice -> EVICTED + 1 strike + 5-min account cooldown!
        t_cur = t_open + timedelta(seconds=50)
        set_test_clock(cur, t_cur)
        assert client.post("/api/v3/collector/call", json={"id": t1["id"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        t_cur += timedelta(seconds=61)
        set_test_clock(cur, t_cur)
        assert client.post("/api/v3/collector/skip", json={"id": t1["id"]}, cookies=auth_cookies_for(col.id)).status_code == 204  # 1/2 -> back of queue

        # Finish guest Q002 so Q001 is front again
        r_g_leave = client.post("/api/v3/guest/leave", cookies=r_guest.cookies)
        assert r_g_leave.status_code == 204

        assert client.post("/api/v3/collector/call", json={"id": t1["id"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        t_cur += timedelta(seconds=61)
        set_test_clock(cur, t_cur)
        assert client.post("/api/v3/collector/skip", json={"id": t1["id"]}, cookies=auth_cookies_for(col.id)).status_code == 204  # 2/2 -> EVICTED + 5m cooldown!

        # Rejoin during 5-min cooldown -> blocked (409)
        t_cur += timedelta(seconds=60)
        set_test_clock(cur, t_cur)
        fresh_code = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(col.id)).json()["code"]
        assert client.post("/api/v3/campus/join", json={"code": fresh_code}, cookies=auth_cookies_for(w1.id)).status_code == 409

        # After 5-min cooldown expires -> rejoin succeeds!
        t_cur += timedelta(minutes=4, seconds=5)
        set_test_clock(cur, t_cur)
        fresh_code2 = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(col.id)).json()["code"]
        r_rejoin = client.post("/api/v3/campus/join", json={"code": fresh_code2}, cookies=auth_cookies_for(w1.id))
        assert r_rejoin.status_code == 200
        assert r_rejoin.json()["ticketCode"] == "Q004"

        # Verify zero live-queue events (CALLED/SKIPPED/EVICTED) were ever written to notifications
        cur.execute(
            """
            SELECT notification_type
            FROM public.notifications
            WHERE recipient_account_id = %s
            """,
            (w1.id,),
        )
        w1_notifs = [r["notification_type"] for r in cur.fetchall()]
        assert "STRIKE_ISSUED" in w1_notifs
        assert not any(n in ("CALLED", "SKIPPED", "EVICTED") for n in w1_notifs)

        # Past 2-hour check-in cutoff (11:00 MYT) -> new join blocked (409)
        t_after_cutoff = week_mon + timedelta(hours=11, minutes=1)
        set_test_clock(cur, t_after_cutoff)
        assert client.post("/api/v3/campus/join", json={"code": fresh_code2}, cookies=auth_cookies_for(w_late.id)).status_code == 409

        # When last active user (w1) leaves past T+2h cutoff -> shift auto-completes!
        assert (
            client.post(
                "/api/v3/campus/leaveQueue",
                json={"id": r_rejoin.json()["id"]},
                cookies=auth_cookies_for(w1.id),
            ).status_code
            == 204
        )
        cur.execute("SELECT status::text AS status FROM public.booth_slots WHERE id = %s", (slot["id"],))
        assert cur.fetchone()["status"] == "COMPLETED"


def test_campus_priority_leave_strike_serving_guard_and_missed_booking_opt_in(isolated_api, monkeypatch):
    client, cur = isolated_api
    published: list[tuple[str, str | None]] = []
    monkeypatch.setattr(core_events.event_broker, "publish", lambda topic, form_id=None: (published.append((topic, form_id)), 1)[1])

    week_mon = _reset_clock_and_get_clean_week(cur, weeks_ahead=78)
    t_open = week_mon + timedelta(hours=9, minutes=2)
    set_test_clock(cur, t_open - timedelta(hours=2))
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date(), created_at=t_open - timedelta(hours=2))
    slot = slots[0]

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Prio", email=f"colp.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Prio Leaver", email=f"pl.{uuid4().hex[:6]}@mail.apu.edu.my") as u_leave,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Prio Missed", email=f"pm.{uuid4().hex[:6]}@mail.apu.edu.my") as u_miss,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Prio Serving", email=f"ps.{uuid4().hex[:6]}@mail.apu.edu.my") as u_serve,
    ):
        b_leave = create_priority_booking(cur, campus_user_id=u_leave.id, booth_slot_id=slot["id"], priority_ticket_code="B001")
        b_miss = create_priority_booking(cur, campus_user_id=u_miss.id, booth_slot_id=slot["id"], priority_ticket_code="B002")
        create_priority_booking(cur, campus_user_id=u_serve.id, booth_slot_id=slot["id"], priority_ticket_code="B003")

        live_code = _open_slot(client, cur, slot, col.id, t_open)

        cur.execute(
            "SELECT id, ticket_code FROM public.queue_tickets WHERE booth_slot_id = %s ORDER BY ticket_code ASC",
            (slot["id"],),
        )
        t_by_code = {r["ticket_code"]: str(r["id"]) for r in cur.fetchall()}

        # Cannot cancel booking via /campus/cancel while an active queue ticket exists (409)
        assert (
            client.post(
                "/api/v3/campus/cancel",
                json={"id": b_leave["booking_code"], "expectedLate": True},
                cookies=auth_cookies_for(u_leave.id),
            ).status_code
            == 409
        )

        # Cannot leave someone else's queue ticket (409)
        assert (
            client.post(
                "/api/v3/campus/leaveQueue",
                json={"id": t_by_code["B001"]},
                cookies=auth_cookies_for(u_miss.id),
            ).status_code
            == 409
        )

        # 1. Leaving active Priority ticket B001 -> ticket LEFT, booking CANCELLED, +1 Strike (LATE_CANCELLATION)
        r_leave_prio = client.post(
            "/api/v3/campus/leaveQueue",
            json={"id": t_by_code["B001"]},
            cookies=auth_cookies_for(u_leave.id),
        )
        assert r_leave_prio.status_code == 204
        cur.execute("SELECT status::text AS status, cancellation_type::text AS ctype FROM public.priority_bookings WHERE id = %s", (b_leave["id"],))
        b_row = cur.fetchone()
        assert b_row["status"] == "CANCELLED" and b_row["ctype"] == "LATE_USER_CANCEL"
        cur.execute("SELECT strike_count FROM public.campus_user_profiles WHERE account_id = %s", (u_leave.id,))
        assert cur.fetchone()["strike_count"] == 1

        # 2. Collector skips Priority B002 3 times -> NO_SHOW (+1 Strike BOOKING_NO_SHOW)
        t_cur = t_open + timedelta(seconds=10)
        for _ in range(3):
            set_test_clock(cur, t_cur)
            assert client.post("/api/v3/collector/call", json={"id": t_by_code["B002"]}, cookies=auth_cookies_for(col.id)).status_code == 204
            t_cur += timedelta(seconds=61)
            set_test_clock(cur, t_cur)
            assert client.post("/api/v3/collector/skip", json={"id": t_by_code["B002"]}, cookies=auth_cookies_for(col.id)).status_code == 204
            # Move B003 through? No, B002 rotated behind B003 on skip 1 only if normal existed; with no normal, B002 goes to back behind B003!
            # Wait: check head of queue if B003 is ahead of B002
            cur.execute(
                "SELECT id, ticket_code, status::text AS status FROM public.queue_tickets WHERE booth_slot_id = %s AND status IN ('WAITING','SKIPPED') ORDER BY queue_position ASC",
                (slot["id"],),
            )
            waiting = cur.fetchall()
            if waiting and waiting[0]["ticket_code"] == "B003":
                # Keep B003 served cleanly later; call & serve B003 only once on last loop
                break

        # Complete remaining skips on B002 by first calling & serving B003 (also tests SERVING leaveQueue block!)
        set_test_clock(cur, t_cur)
        assert client.post("/api/v3/collector/call", json={"id": t_by_code["B003"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/serve", json={"id": t_by_code["B003"]}, cookies=auth_cookies_for(col.id)).status_code == 204

        # 3. Leaving while SERVING MUST be blocked (409)
        assert (
            client.post(
                "/api/v3/campus/leaveQueue",
                json={"id": t_by_code["B003"]},
                cookies=auth_cookies_for(u_serve.id),
            ).status_code
            == 409
        )

        # Resolve B003's declaration as MISSING and completeVisitAndCallNext -> calls B002!
        cur.execute(
            "SELECT declared_code FROM public.declared_booking_items WHERE priority_booking_id = (SELECT priority_booking_id FROM public.queue_tickets WHERE id = %s)",
            (t_by_code["B003"],),
        )
        dec3 = cur.fetchone()["declared_code"]
        assert (
            client.post(
                "/api/v3/collector/missing",
                json={"id": t_by_code["B003"], "declaration": dec3, "expectedVersion": 0},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )
        assert (
            client.post(
                "/api/v3/collector/completeVisitAndCallNext",
                json={"id": t_by_code["B003"]},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # Now B002 is CALLED (skip 2/3, then call + skip 3/3 -> NO_SHOW!)
        t_cur += timedelta(seconds=61)
        set_test_clock(cur, t_cur)
        assert client.post("/api/v3/collector/skip", json={"id": t_by_code["B002"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/call", json={"id": t_by_code["B002"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        t_cur += timedelta(seconds=61)
        set_test_clock(cur, t_cur)
        assert client.post("/api/v3/collector/skip", json={"id": t_by_code["B002"]}, cookies=auth_cookies_for(col.id)).status_code == 204

        cur.execute("SELECT status::text AS status FROM public.priority_bookings WHERE id = %s", (b_miss["id"],))
        assert cur.fetchone()["status"] == "NO_SHOW"

        # 4. Missed Priority user cannot use /campus/join before opting in (409)
        fresh_code = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(col.id)).json()["code"]
        assert (
            client.post(
                "/api/v3/campus/join",
                json={"code": fresh_code},
                cookies=auth_cookies_for(u_miss.id),
            ).status_code
            == 409
        )

        # Opt-in by another user -> 409; unknown booking -> 400
        assert client.post("/api/v3/campus/optIn", json={"id": b_miss["booking_code"]}, cookies=auth_cookies_for(u_leave.id)).status_code == 409
        assert client.post("/api/v3/campus/optIn", json={"id": "BKG-9999-999"}, cookies=auth_cookies_for(u_miss.id)).status_code == 400

        # Valid optIn -> 204, creates NORMAL_REGISTERED ticket with MISSED_BOOKING_OPT_IN, publishes SSE!
        published.clear()
        r_opt = client.post(
            "/api/v3/campus/optIn",
            json={"id": b_miss["booking_code"]},
            cookies=auth_cookies_for(u_miss.id),
        )
        assert r_opt.status_code == 204
        assert ("dashboard", None) in published and ("guest", None) in published

        cur.execute(
            """
            SELECT ticket_code, queue_type::text AS qtype, entry_source::text AS src, status::text AS status
            FROM public.queue_tickets
            WHERE booth_slot_id = %s AND campus_user_id = %s AND priority_booking_id IS NULL
            """,
            (slot["id"], u_miss.id),
        )
        opt_ticket = cur.fetchone()
        assert opt_ticket is not None
        assert opt_ticket["ticket_code"] == "Q001"
        assert opt_ticket["qtype"] == "NORMAL_REGISTERED"
        assert opt_ticket["src"] == "MISSED_BOOKING_OPT_IN"
        assert opt_ticket["status"] == "WAITING"

        # Duplicate optIn on same slot -> 409
        assert (
            client.post(
                "/api/v3/campus/optIn",
                json={"id": b_miss["booking_code"]},
                cookies=auth_cookies_for(u_miss.id),
            ).status_code
            == 409
        )
