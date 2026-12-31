from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

from app.core.audit import log_audit
from app.services.shared.deadlines import ensure_weekly_roster_and_slots, process_myt_deadlines
from tests.conftest import (
    auth_cookies_for,
    create_priority_booking,
    future_monday_myt,
    set_test_clock,
    temporary_auth_user,
)


def test_claim_slot_stake_caps_windows_and_validation(isolated_api):
    client, cur = isolated_api
    # Pick a clean future current week (Wednesday 10:00 MYT) and next week
    cur_monday = future_monday_myt(cur, weeks_ahead=10)
    next_monday = cur_monday + timedelta(days=7)
    wed_now = cur_monday + timedelta(days=2, hours=10)
    set_test_clock(cur, wed_now)

    _, cur_slots = ensure_weekly_roster_and_slots(cur, cur_monday.date(), created_at=wed_now)
    _, next_slots = ensure_weekly_roster_and_slots(cur, next_monday.date(), created_at=wed_now)

    # Full stake (75) -> max 3 claims
    with (
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Full",
            email=f"col.full.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=75,
        ) as col75,
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Mid",
            email=f"col.mid.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=25,
        ) as col25,
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Zero",
            email=f"col.zero.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=0,
        ) as col0,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="Student One",
            email=f"stu.{uuid4().hex[:6]}@mail.apu.edu.my",
        ) as student,
    ):
        # Role guard -> 403
        r = client.post(
            "/api/v3/collector/claim",
            json={"id": next_slots[0]["slot_code"]},
            cookies=auth_cookies_for(student.id),
        )
        assert r.status_code == 403

        # Unexpected field -> 422
        r = client.post(
            "/api/v3/collector/claim",
            json={"id": next_slots[0]["slot_code"], "extra": 1},
            cookies=auth_cookies_for(col75.id),
        )
        assert r.status_code == 422

        # Missing slot -> 400
        r = client.post(
            "/api/v3/collector/claim",
            json={"id": "SLT-999999"},
            cookies=auth_cookies_for(col75.id),
        )
        assert r.status_code == 400

        # Current week slot cannot be claimed -> 409
        r = client.post(
            "/api/v3/collector/claim",
            json={"id": cur_slots[0]["slot_code"]},
            cookies=auth_cookies_for(col75.id),
        )
        assert r.status_code == 409

        # Stake 0 -> cannot claim even 1 slot -> 409
        r = client.post(
            "/api/v3/collector/claim",
            json={"id": next_slots[0]["slot_code"]},
            cookies=auth_cookies_for(col0.id),
        )
        assert r.status_code == 409

        # Stake 75 -> claims 3 slots cleanly (204), 4th rejected (409)
        for idx in range(3):
            r = client.post(
                "/api/v3/collector/claim",
                json={"id": next_slots[idx]["slot_code"]},
                cookies=auth_cookies_for(col75.id),
            )
            assert r.status_code == 204

        r = client.post(
            "/api/v3/collector/claim",
            json={"id": next_slots[3]["slot_code"]},
            cookies=auth_cookies_for(col75.id),
        )
        assert r.status_code == 409
        assert "stake limit" in r.json()["message"].lower()

        # Already claimed slot rejected for another collector -> 409
        r = client.post(
            "/api/v3/collector/claim",
            json={"id": next_slots[0]["slot_code"]},
            cookies=auth_cookies_for(col25.id),
        )
        assert r.status_code == 409

        # Stake 25 -> claims 1 slot cleanly (204), 2nd rejected (409)
        r = client.post(
            "/api/v3/collector/claim",
            json={"id": next_slots[3]["slot_code"]},
            cookies=auth_cookies_for(col25.id),
        )
        assert r.status_code == 204

        r = client.post(
            "/api/v3/collector/claim",
            json={"id": next_slots[4]["slot_code"]},
            cookies=auth_cookies_for(col25.id),
        )
        assert r.status_code == 409

        # Verify SLOT_CLAIMED audit log recorded
        cur.execute(
            "SELECT COUNT(*) AS cnt FROM public.audit_logs WHERE actor_account_id = %s AND event_type = 'SLOT_CLAIMED'",
            (col75.id,),
        )
        assert cur.fetchone()["cnt"] == 3


def test_drop_request_notifies_admins_and_expires_at_sunday_lock(isolated_api):
    client, cur = isolated_api
    cur_monday = future_monday_myt(cur, weeks_ahead=12)
    next_monday = cur_monday + timedelta(days=7)
    fri_now = cur_monday + timedelta(days=4, hours=14)
    set_test_clock(cur, fri_now)

    next_roster_id, next_slots = ensure_weekly_roster_and_slots(
        cur, next_monday.date(), created_at=fri_now
    )

    with (
        temporary_auth_user(
            cur,
            role="ADMIN",
            full_name="Admin Watcher",
            email=f"adm.{uuid4().hex[:6]}@gmail.com",
        ) as admin,
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Dropper",
            email=f"col.drop.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=25,
        ) as col,
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Other",
            email=f"col.oth.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=75,
        ) as other_col,
    ):
        slot_code = next_slots[0]["slot_code"]
        slot_id = next_slots[0]["id"]

        # Claim 1 slot (reaches stake-25 cap of 1)
        assert (
            client.post(
                "/api/v3/collector/claim",
                json={"id": slot_code},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # Blank reason -> 422
        assert (
            client.post(
                "/api/v3/collector/drop",
                json={"id": slot_code, "reason": "   "},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 422
        )

        # Other collector cannot drop -> 409
        assert (
            client.post(
                "/api/v3/collector/drop",
                json={"id": slot_code, "reason": "Not my slot"},
                cookies=auth_cookies_for(other_col.id),
            ).status_code
            == 409
        )

        # Valid drop request -> 204
        r = client.post(
            "/api/v3/collector/drop",
            json={"id": slot_code, "reason": "Sudden exam clash"},
            cookies=auth_cookies_for(col.id),
        )
        assert r.status_code == 204

        # Slot is now PENDING_DROP and STILL counts toward stake-25 cap of 1
        cur.execute("SELECT status::text AS status FROM public.booth_slots WHERE id = %s", (slot_id,))
        assert cur.fetchone()["status"] == "PENDING_DROP"
        assert (
            client.post(
                "/api/v3/collector/claim",
                json={"id": next_slots[1]["slot_code"]},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )

        # Admin received SCHEDULE_COMPLIANCE notification with exact target_url + ref_id
        cur.execute(
            """
            SELECT notification_type, category::text AS category, target_url, ref_id
            FROM public.notifications
            WHERE recipient_account_id = %s AND notification_type = 'DROP_REQUESTED'
            """,
            (admin.id,),
        )
        notif = cur.fetchone()
        assert notif is not None
        assert notif["category"] == "SCHEDULE_COMPLIANCE"
        assert notif["target_url"] == f"/admin/schedule/{slot_code}"
        assert notif["ref_id"] == slot_code

        # Advance virtual clock to Sunday 00:00 MYT -> roster lock processes!
        sun_lock = next_monday - timedelta(days=1)
        set_test_clock(cur, sun_lock)
        process_myt_deadlines(cur)

        # Snapshot recorded 5 unclaimed slots, roster locked
        cur.execute(
            "SELECT empty_slots_at_lock, locked_at FROM public.weekly_rosters WHERE id = %s",
            (next_roster_id,),
        )
        roster_row = cur.fetchone()
        assert roster_row["empty_slots_at_lock"] == 5
        assert roster_row["locked_at"] is not None

        # Pending drop expired cleanly (reviewed_by_admin_id IS NULL) and slot returned to CLAIMED
        cur.execute(
            "SELECT status::text AS status, reviewed_by_admin_id, reviewed_at FROM public.slot_drop_requests WHERE booth_slot_id = %s",
            (slot_id,),
        )
        drop_row = cur.fetchone()
        assert drop_row["status"] == "EXPIRED"
        assert drop_row["reviewed_by_admin_id"] is None
        assert drop_row["reviewed_at"] is not None

        cur.execute("SELECT status::text AS status FROM public.booth_slots WHERE id = %s", (slot_id,))
        assert cur.fetchone()["status"] == "CLAIMED"

        # Unclaimed slots became TEMPORARILY_CLOSED
        cur.execute(
            "SELECT COUNT(*) AS cnt FROM public.booth_slots WHERE weekly_roster_id = %s AND status = 'TEMPORARILY_CLOSED'",
            (next_roster_id,),
        )
        assert cur.fetchone()["cnt"] == 5

        # Collector notified of DROP_DECISION
        cur.execute(
            "SELECT category::text AS category, ref_id FROM public.notifications WHERE recipient_account_id = %s AND notification_type = 'DROP_DECISION'",
            (col.id,),
        )
        col_notif = cur.fetchone()
        assert col_notif is not None
        assert col_notif["category"] == "SCHEDULE_COMPLIANCE"
        assert col_notif["ref_id"] == slot_code


def test_confirm_opening_window_and_t_minus_30_auto_close(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=14)
    # Create week while in prior week so slot starts on Monday 09:00 MYT
    sun_before = week_mon - timedelta(days=1)
    set_test_clock(cur, sun_before - timedelta(hours=2))
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot_a = slots[0]  # Mon 09:00
    slot_b = slots[1]  # Mon 15:00

    with (
        temporary_auth_user(
            cur,
            role="ADMIN",
            full_name="Admin Alert",
            email=f"adm.t30.{uuid4().hex[:6]}@gmail.com",
        ) as admin,
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Confirm",
            email=f"col.cfm.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=75,
        ) as col,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="Booked Student",
            email=f"stu.t30.{uuid4().hex[:6]}@mail.apu.edu.my",
        ) as donor,
    ):
        # Assign both slots to col before lock
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CLAIMED' WHERE id = ANY(%s)",
            (col.id, [slot_a["id"], slot_b["id"]]),
        )
        booking = create_priority_booking(cur, campus_user_id=donor.id, booth_slot_id=slot_b["id"])

        # T-121 min for slot_a (06:59 MYT) -> too early -> 409
        set_test_clock(cur, week_mon + timedelta(hours=6, minutes=59))
        r = client.post(
            "/api/v3/collector/confirmOpening",
            json={"id": slot_a["slot_code"]},
            cookies=auth_cookies_for(col.id),
        )
        assert r.status_code == 409

        # T-120 min exact (07:00 MYT) -> succeeds (204)
        set_test_clock(cur, week_mon + timedelta(hours=7, minutes=0))
        r = client.post(
            "/api/v3/collector/confirmOpening",
            json={"id": slot_a["slot_code"]},
            cookies=auth_cookies_for(col.id),
        )
        assert r.status_code == 204
        cur.execute(
            "SELECT status::text AS status, confirmed_opening_at FROM public.booth_slots WHERE id = %s",
            (slot_a["id"],),
        )
        row_a = cur.fetchone()
        assert row_a["status"] == "CONFIRMED"
        assert row_a["confirmed_opening_at"] is not None

        # Jump to Mon 14:30 MYT (exact T-30 for slot_b at 15:00) -> confirmOpening triggers T-30 no-show!
        # First close slot_a cleanly so slot_a doesn't also deduct stake
        cur.execute(
            "UPDATE public.booth_slots SET status = 'COMPLETED', completed_at = public.app_now() WHERE id = %s",
            (slot_a["id"],),
        )
        set_test_clock(cur, week_mon + timedelta(hours=14, minutes=30))
        r = client.post(
            "/api/v3/collector/confirmOpening",
            json={"id": slot_b["slot_code"]},
            cookies=auth_cookies_for(col.id),
        )
        # Route returns 409, AND deadline auto-close + -25 stake + booking cancel stay committed in savepoint!
        assert r.status_code == 409

        cur.execute(
            "SELECT status::text AS status, closed_reason FROM public.booth_slots WHERE id = %s",
            (slot_b["id"],),
        )
        row_b = cur.fetchone()
        assert row_b["status"] == "TEMPORARILY_CLOSED"
        assert "no-show" in (row_b["closed_reason"] or "").lower()

        cur.execute("SELECT deposit_stake_pts FROM public.staff_profiles WHERE account_id = %s", (col.id,))
        assert cur.fetchone()["deposit_stake_pts"] == 50

        # Priority booking cancelled with BOOTH_CLOSURE and ZERO strikes
        cur.execute(
            "SELECT status::text AS status, cancellation_type::text AS ctype FROM public.priority_bookings WHERE id = %s",
            (booking["id"],),
        )
        b_row = cur.fetchone()
        assert b_row["status"] == "CANCELLED"
        assert b_row["ctype"] == "BOOTH_CLOSURE"

        cur.execute("SELECT strike_count FROM public.campus_user_profiles WHERE account_id = %s", (donor.id,))
        assert cur.fetchone()["strike_count"] == 0

        # Urgent notification sent to donor & BOOTH_CLOSED_ALERT sent to admin
        cur.execute(
            "SELECT COUNT(*) AS cnt FROM public.notifications WHERE recipient_account_id = %s AND notification_type = 'URGENT_BOOTH_CLOSURE'",
            (donor.id,),
        )
        assert cur.fetchone()["cnt"] == 1
        cur.execute(
            "SELECT COUNT(*) AS cnt FROM public.notifications WHERE recipient_account_id = %s AND notification_type = 'BOOTH_CLOSED_ALERT'",
            (admin.id,),
        )
        assert cur.fetchone()["cnt"] == 1


def test_open_booth_materializes_bookings_handles_suspended_emergency_and_t_plus_15(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=16)
    set_test_clock(cur, week_mon + timedelta(hours=8, minutes=59))
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot_mon_am = slots[0]  # Mon 09:00
    slot_mon_pm = slots[1]  # Mon 15:00
    slot_wed_am = slots[2]  # Wed 09:00

    with (
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Opener",
            email=f"col.open.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=75,
        ) as col,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="Donor One",
            email=f"d1.{uuid4().hex[:6]}@mail.apu.edu.my",
        ) as donor1,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="Donor Suspended",
            email=f"d2.{uuid4().hex[:6]}@mail.apu.edu.my",
            status="ACTIVE",
        ) as donor2,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="Donor Three",
            email=f"d3.{uuid4().hex[:6]}@mail.apu.edu.my",
        ) as donor3,
    ):
        # Set up slot_mon_am as CONFIRMED with 3 bookings (B003, B002 suspended, B001)
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot_mon_am["id"]),
        )
        b3 = create_priority_booking(cur, campus_user_id=donor3.id, booth_slot_id=slot_mon_am["id"], priority_ticket_code="B003")
        b2 = create_priority_booking(cur, campus_user_id=donor2.id, booth_slot_id=slot_mon_am["id"], priority_ticket_code="B002")
        b1 = create_priority_booking(cur, campus_user_id=donor1.id, booth_slot_id=slot_mon_am["id"], priority_ticket_code="B001")

        # Suspend donor2 after booking was created (bypassing normal moderation hook to test open_booth safety recheck)
        cur.execute("UPDATE public.accounts SET status = 'SUSPENDED' WHERE id = %s", (donor2.id,))

        # Before T (08:59 MYT) -> 409
        r = client.post(
            "/api/v3/collector/open",
            json={"id": slot_mon_am["slot_code"]},
            cookies=auth_cookies_for(col.id),
        )
        assert r.status_code == 409

        # At T+5 min (09:05 MYT) -> succeeds (204)
        set_test_clock(cur, week_mon + timedelta(hours=9, minutes=5))
        r = client.post(
            "/api/v3/collector/open",
            json={"id": slot_mon_am["slot_code"]},
            cookies=auth_cookies_for(col.id),
        )
        assert r.status_code == 204

        cur.execute(
            "SELECT status::text AS status, active_checkin_code, checkin_code_expires_at FROM public.booth_slots WHERE id = %s",
            (slot_mon_am["id"],),
        )
        opened = cur.fetchone()
        assert opened["status"] == "OPEN"
        assert opened["active_checkin_code"] is not None
        assert len(opened["active_checkin_code"]) == 4
        assert opened["active_checkin_code"].isalnum()
        assert opened["checkin_code_expires_at"] is not None

        # Check materialized queue tickets: B001 then B003 (B002 cancelled without strike)
        cur.execute(
            """
            SELECT ticket_code, queue_type::text AS queue_type, entry_source::text AS entry_source,
                   status::text AS status, queue_position
            FROM public.queue_tickets
            WHERE booth_slot_id = %s
            ORDER BY queue_position ASC
            """,
            (slot_mon_am["id"],),
        )
        q_rows = cur.fetchall()
        assert [q["ticket_code"] for q in q_rows] == ["B001", "B003"]
        assert all(q["queue_type"] == "PRIORITY" and q["entry_source"] == "PRE_BOOKED" and q["status"] == "WAITING" for q in q_rows)

        cur.execute(
            "SELECT status::text AS status, cancellation_type::text AS ctype FROM public.priority_bookings WHERE id = %s",
            (b2["id"],),
        )
        b2_row = cur.fetchone()
        assert b2_row["status"] == "CANCELLED"
        assert b2_row["ctype"] == "ACCOUNT_MODERATION"
        assert b1["id"] != b3["id"]

        # Test emergency backup CLAIMED slot (reassigned at T-20 min) can open at T+3 min without confirmOpening!
        # First complete slot_mon_am cleanly so single-open-booth guard is clear
        cur.execute("DELETE FROM public.queue_tickets WHERE booth_slot_id = %s", (slot_mon_am["id"],))
        cur.execute(
            "UPDATE public.booth_slots SET status = 'COMPLETED', completed_at = public.app_now(), active_checkin_code = NULL, checkin_code_expires_at = NULL WHERE id = %s",
            (slot_mon_am["id"],),
        )
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CLAIMED' WHERE id = %s",
            (col.id, slot_mon_pm["id"]),
        )
        log_audit(
            cur,
            actor_account_id=None,
            actor_role="SYSTEM",
            event_type="SLOT_REASSIGNED",
            target_entity_type="booth_slots",
            target_entity_id=slot_mon_pm["id"],
            target_record_code=slot_mon_pm["slot_code"],
            after_data={"collector_id": str(col.id)},
            created_at=week_mon + timedelta(hours=14, minutes=40),  # T-20 min!
        )
        set_test_clock(cur, week_mon + timedelta(hours=15, minutes=3))
        r = client.post(
            "/api/v3/collector/open",
            json={"id": slot_mon_pm["slot_code"]},
            cookies=auth_cookies_for(col.id),
        )
        assert r.status_code == 204

        # Single-open-booth guard: cannot open another slot while slot_mon_pm is OPEN
        # Test T+15 auto-close on slot_wed_am (CONFIRMED)
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot_wed_am["id"]),
        )
        set_test_clock(cur, week_mon + timedelta(days=2, hours=9, minutes=15))  # Wed 09:15 (exact T+15)
        r = client.post(
            "/api/v3/collector/open",
            json={"id": slot_wed_am["slot_code"]},
            cookies=auth_cookies_for(col.id),
        )
        assert r.status_code == 409

        cur.execute("SELECT status::text AS status FROM public.booth_slots WHERE id = %s", (slot_wed_am["id"],))
        assert cur.fetchone()["status"] == "TEMPORARILY_CLOSED"
        cur.execute("SELECT deposit_stake_pts FROM public.staff_profiles WHERE account_id = %s", (col.id,))
        assert cur.fetchone()["deposit_stake_pts"] == 50  # 75 - 25


def test_t_plus_2h_auto_completion_stake_refill_and_weekly_miss_evaluation(isolated_api):
    _, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=18)
    # Create week and set 2 collectors:
    # - col_worker: stake 50, ops 0 -> completes 1st shift (+30 => +25 STAKE_TOP_UP to 75 + +5 SHIFT_REWARD!)
    # - col_idle_old: activated 40 days earlier, ops 15 -> 0 shifts, empty slots > 0 -> -10 WEEKLY_MISS_PENALTY
    # - col_idle_new: activated 5 days earlier (within 28d grace) -> exempt!
    # - col_idle_zero: activated 40 days earlier, ops 4 -> floor clamped to -4 (balance -> 0)!
    set_test_clock(cur, week_mon - timedelta(days=2))  # Saturday before week_mon
    roster_id, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())

    with (
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Worker",
            email=f"cw.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=50,
            ops_points_balance=0.0,
            activated_at=week_mon - timedelta(days=40),
        ) as col_worker,
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Idle Old",
            email=f"cio.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=75,
            ops_points_balance=15.0,
            activated_at=week_mon - timedelta(days=40),
        ) as col_idle_old,
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Idle New",
            email=f"cin.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=75,
            ops_points_balance=20.0,
            activated_at=week_mon - timedelta(days=5),
        ) as col_idle_new,
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Idle Low",
            email=f"cil.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=75,
            ops_points_balance=4.0,
            activated_at=week_mon - timedelta(days=40),
        ) as col_idle_low,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="NoShow Student",
            email=f"ns.{uuid4().hex[:6]}@mail.apu.edu.my",
        ) as noshow_student,
    ):
        # Assign ONLY slot 0 to col_worker (leaving 5 empty slots at lock!), put slot 0 in PAUSED state
        slot0 = slots[0]  # Mon 09:00-11:00
        cur.execute(
            """
            UPDATE public.booth_slots
            SET collector_id = %s,
                status = 'PAUSED',
                opened_at = %s,
                paused_at = %s
            WHERE id = %s
            """,
            (
                col_worker.id,
                week_mon + timedelta(hours=9),
                week_mon + timedelta(hours=10),
                slot0["id"],
            ),
        )
        # Un-checked-in CONFIRMED priority booking on slot0 -> becomes NO_SHOW + 1 strike at T+2h
        missed_bkg = create_priority_booking(
            cur,
            campus_user_id=noshow_student.id,
            booth_slot_id=slot0["id"],
            priority_ticket_code="B001",
        )

        # Jump to Mon 11:00 MYT (exact T+2h) -> triggers Sat snapshot + Sun lock + Mon 11:00 auto-complete
        set_test_clock(cur, week_mon + timedelta(hours=11))
        process_myt_deadlines(cur)

        # Slot 0 is COMPLETED with paused_at = NULL
        cur.execute(
            "SELECT status::text AS status, paused_at, completed_at FROM public.booth_slots WHERE id = %s",
            (slot0["id"],),
        )
        s0 = cur.fetchone()
        assert s0["status"] == "COMPLETED"
        assert s0["paused_at"] is None
        assert s0["completed_at"] is not None

        # col_worker stake refilled 50 -> 75 (+25) and excess +5 went to ops_points_balance, sharing 1 transaction_group_id!
        cur.execute(
            "SELECT deposit_stake_pts, ops_points_balance FROM public.staff_profiles WHERE account_id = %s",
            (col_worker.id,),
        )
        worker_prof = cur.fetchone()
        assert worker_prof["deposit_stake_pts"] == 75
        assert worker_prof["ops_points_balance"] == Decimal("5.00")

        cur.execute(
            """
            SELECT entry_type::text AS entry_type, amount, transaction_group_id
            FROM public.staff_ops_ledger_entries
            WHERE staff_account_id = %s AND booth_slot_id = %s
            ORDER BY entry_type ASC
            """,
            (col_worker.id, slot0["id"]),
        )
        ledger_rows = cur.fetchall()
        assert len(ledger_rows) == 2
        assert ledger_rows[0]["entry_type"] == "SHIFT_REWARD" and ledger_rows[0]["amount"] == Decimal("5.00")
        assert ledger_rows[1]["entry_type"] == "STAKE_TOP_UP" and ledger_rows[1]["amount"] == Decimal("25.00")
        assert ledger_rows[0]["transaction_group_id"] == ledger_rows[1]["transaction_group_id"]

        # Un-checked-in booking marked NO_SHOW + 1 strike issued
        cur.execute("SELECT status::text AS status FROM public.priority_bookings WHERE id = %s", (missed_bkg["id"],))
        assert cur.fetchone()["status"] == "NO_SHOW"
        cur.execute("SELECT strike_count, strikes_expire_at FROM public.campus_user_profiles WHERE account_id = %s", (noshow_student.id,))
        sp = cur.fetchone()
        assert sp["strike_count"] == 1
        assert sp["strikes_expire_at"] is not None

        # Jump to Sun 23:59 MYT at end of week_mon -> weekly empty-slot evaluation runs!
        sun_eval = week_mon + timedelta(days=6, hours=23, minutes=59)
        set_test_clock(cur, sun_eval)
        process_myt_deadlines(cur)

        cur.execute("SELECT attendance_evaluated_at FROM public.weekly_rosters WHERE id = %s", (roster_id,))
        assert cur.fetchone()["attendance_evaluated_at"] is not None

        # Worker -> exempt (still 5.00)
        cur.execute("SELECT ops_points_balance FROM public.staff_profiles WHERE account_id = %s", (col_worker.id,))
        assert cur.fetchone()["ops_points_balance"] == Decimal("5.00")

        # Idle Old -> penalized -10 (15.00 -> 5.00)
        cur.execute("SELECT ops_points_balance FROM public.staff_profiles WHERE account_id = %s", (col_idle_old.id,))
        assert cur.fetchone()["ops_points_balance"] == Decimal("5.00")

        # Idle New (grace period) -> exempt (still 20.00)
        cur.execute("SELECT ops_points_balance FROM public.staff_profiles WHERE account_id = %s", (col_idle_new.id,))
        assert cur.fetchone()["ops_points_balance"] == Decimal("20.00")

        # Idle Low (floor clamp) -> penalized -4 (4.00 -> 0.00)
        cur.execute("SELECT ops_points_balance FROM public.staff_profiles WHERE account_id = %s", (col_idle_low.id,))
        assert cur.fetchone()["ops_points_balance"] == Decimal("0.00")
