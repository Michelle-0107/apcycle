from datetime import timedelta
from uuid import uuid4

from app.core import events as core_events
from app.main import create_app
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
    future_monday_myt,
    set_test_clock,
    temporary_auth_user,
)

EXPECTED_CAMPUS_ROUTES: set[tuple[str, str]] = {
    ("POST", "/api/v3/campus/updateProfile"),
    ("POST", "/api/v3/campus/book"),
    ("POST", "/api/v3/campus/reschedule"),
    ("POST", "/api/v3/campus/cancel"),
    ("POST", "/api/v3/campus/leaveQueue"),
    ("POST", "/api/v3/campus/join"),
    ("POST", "/api/v3/campus/optIn"),
    ("POST", "/api/v3/campus/redeem"),
}


def _reset_clock_and_get_clean_week(cur, *, weeks_ahead: int):
    cur.execute(
        """
        UPDATE public.virtual_clock_state
        SET offset_ms = 0, is_virtual = false, updated_by_admin_id = NULL
        WHERE singleton_guard = true
        """
    )
    return future_monday_myt(cur, weeks_ahead=weeks_ahead)


def _claim_slot_for_booking(cur, slot_id, collector_id):
    cur.execute(
        """
        UPDATE public.booth_slots
        SET collector_id = %s,
            status = 'CLAIMED',
            paused_at = NULL,
            completed_at = NULL,
            closed_reason = NULL
        WHERE id = %s
        """,
        (collector_id, slot_id),
    )


def _sample_device(model: str = "Dell Latitude 5420", category: str = "LAPTOP", size_tier: str = "MEDIUM"):
    return {"category": category, "sizeTier": size_tier, "model": model}


def test_campus_routes_registered_and_role_status_guards(isolated_api):
    """Verify all 8 /api/v3/campus/* routes are mounted and enforce strict Campus User ACTIVE guards."""
    app = create_app()
    schema = app.openapi()
    mounted = {
        (method.upper(), path)
        for path, ops in schema["paths"].items()
        if path.startswith("/api/v3/campus/")
        for method in ops
        if method.upper() in ("GET", "POST")
    }
    assert mounted == EXPECTED_CAMPUS_ROUTES

    client, cur = isolated_api
    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Guard", email=f"cg.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="TECHNICIAN", full_name="Tech Guard", email=f"tg.{uuid4().hex[:6]}@gmail.com") as tech,
        temporary_auth_user(cur, role="ADMIN", full_name="Adm Guard", email=f"ag.{uuid4().hex[:6]}@gmail.com") as adm,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Susp Guard", email=f"sg.{uuid4().hex[:6]}@mail.apu.edu.my", status="SUSPENDED") as susp,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Ban Guard", email=f"bg.{uuid4().hex[:6]}@mail.apu.edu.my", status="BANNED") as banned,
    ):
        payloads = [
            ("/api/v3/campus/updateProfile", {"name": "Updated Name"}),
            ("/api/v3/campus/book", {"slotId": "SLT-0001", "items": [_sample_device()], "ownershipConfirmed": True}),
            ("/api/v3/campus/reschedule", {"id": "BKG-2027-001", "slotId": "SLT-0002"}),
            ("/api/v3/campus/cancel", {"id": "BKG-2027-001", "expectedLate": False}),
            ("/api/v3/campus/leaveQueue", {"id": str(uuid4())}),
            ("/api/v3/campus/join", {"code": "ABCD"}),
            ("/api/v3/campus/optIn", {"id": "BKG-2027-001"}),
            ("/api/v3/campus/redeem", {"id": "RWD-0001", "expectedVersion": 1, "expectedCost": 10, "idempotencyKey": "k1"}),
        ]

        for path, body in payloads:
            # Unauthenticated -> 403
            assert client.post(path, json=body).status_code == 403
            # Staff roles -> 403
            for staff in (col, tech, adm):
                assert client.post(path, json=body, cookies=auth_cookies_for(staff.id)).status_code == 403
            # SUSPENDED Campus User -> 403 on all mutations
            assert client.post(path, json=body, cookies=auth_cookies_for(susp.id)).status_code == 403
            # BANNED Campus User -> 403 ACCOUNT_BANNED
            r_ban = client.post(path, json=body, cookies=auth_cookies_for(banned.id))
            assert r_ban.status_code == 403
            assert r_ban.json()["code"] == "ACCOUNT_BANNED"

        # SUSPENDED Campus User still retains read-only access to shared dashboard
        d_susp = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(susp.id))
        assert d_susp.status_code == 200
        assert d_susp.json()["me"]["status"] == "SUSPENDED"


def test_campus_update_profile_happy_path_validation_and_sse(isolated_api, monkeypatch):
    client, cur = isolated_api
    published: list[tuple[str, str | None]] = []
    monkeypatch.setattr(core_events.event_broker, "publish", lambda topic, form_id=None: (published.append((topic, form_id)), 1)[1])

    with temporary_auth_user(
        cur,
        role="CAMPUS_USER",
        full_name="Original Student",
        email=f"prof.{uuid4().hex[:6]}@mail.apu.edu.my",
    ) as stu:
        cookies = auth_cookies_for(stu.id)

        # Validation failures -> 422
        for bad_body in (
            {"name": ""},
            {"name": "   "},
            {"name": "Bad\nName"},
            {"name": "A" * 121},
            {"name": "Valid Name", "extraField": True},
            {"name": 12345},
        ):
            assert client.post("/api/v3/campus/updateProfile", json=bad_body, cookies=cookies).status_code == 422

        # Happy path -> 204, trims name, writes audit log, publishes dashboard SSE
        r_ok = client.post("/api/v3/campus/updateProfile", json={"name": "  Aisyah Rahman  "}, cookies=cookies)
        assert r_ok.status_code == 204
        assert ("dashboard", None) in published

        cur.execute("SELECT full_name FROM public.accounts WHERE id = %s", (stu.id,))
        assert cur.fetchone()["full_name"] == "Aisyah Rahman"

        cur.execute(
            """
            SELECT event_type, before_data, after_data
            FROM public.audit_logs
            WHERE actor_account_id = %s AND event_type = 'PROFILE_UPDATED'
            """,
            (stu.id,),
        )
        audit = cur.fetchone()
        assert audit is not None
        assert audit["before_data"] == {"full_name": "Original Student"}
        assert audit["after_data"] == {"full_name": "Aisyah Rahman"}

        # Reflected in shared/dashboard
        dash = client.get("/api/v3/shared/dashboard", cookies=cookies)
        assert dash.status_code == 200
        assert dash.json()["me"]["name"] == "Aisyah Rahman"


def test_campus_book_window_capacity_reuse_reschedule_and_cutoff_cancel(isolated_api, monkeypatch):
    client, cur = isolated_api
    published: list[tuple[str, str | None]] = []
    monkeypatch.setattr(core_events.event_broker, "publish", lambda topic, form_id=None: (published.append((topic, form_id)), 1)[1])

    week_mon = _reset_clock_and_get_clean_week(cur, weeks_ahead=72)
    next_week_mon = week_mon + timedelta(days=7)
    sat_before = week_mon - timedelta(days=1, minutes=10)  # Sat 23:50 MYT (before Sun 00:00 lock)
    sun_open = week_mon - timedelta(days=1)  # Sun 00:00 MYT (booking window opens!)

    set_test_clock(cur, sat_before)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date(), created_at=sat_before)
    _, next_slots = ensure_weekly_roster_and_slots(cur, next_week_mon.date(), created_at=sat_before)
    slot_mon_am = slots[0]  # Mon 09:00-11:00 MYT
    slot_wed_am = slots[2]  # Wed 09:00-11:00 MYT
    slot_fri_am = slots[4]  # Fri 09:00-11:00 MYT (leave UNCLAIMED -> TEMPORARILY_CLOSED at Sun 00:00)

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Book", email=f"colb.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="User 1", email=f"u1.{uuid4().hex[:6]}@mail.apu.edu.my") as u1,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="User 2", email=f"u2.{uuid4().hex[:6]}@mail.apu.edu.my") as u2,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="User 3", email=f"u3.{uuid4().hex[:6]}@mail.apu.edu.my") as u3,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="User 4", email=f"u4.{uuid4().hex[:6]}@mail.apu.edu.my") as u4,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="User 5", email=f"u5.{uuid4().hex[:6]}@mail.apu.edu.my") as u5,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="User 6", email=f"u6.{uuid4().hex[:6]}@mail.apu.edu.my") as u6,
    ):
        _claim_slot_for_booking(cur, slot_mon_am["id"], col.id)
        _claim_slot_for_booking(cur, slot_wed_am["id"], col.id)
        _claim_slot_for_booking(cur, next_slots[0]["id"], col.id)

        # 1. Input validation errors -> 422, missing slot -> 400
        assert (
            client.post(
                "/api/v3/campus/book",
                json={"slotId": slot_mon_am["slot_code"], "items": [], "ownershipConfirmed": True},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/v3/campus/book",
                json={"slotId": slot_mon_am["slot_code"], "items": [_sample_device()] * 6, "ownershipConfirmed": True},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/v3/campus/book",
                json={"slotId": slot_mon_am["slot_code"], "items": [_sample_device()], "ownershipConfirmed": False},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/v3/campus/book",
                json={"slotId": "SLT-999999", "items": [_sample_device()], "ownershipConfirmed": True},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 400
        )

        # 2. Before Sunday 00:00 MYT -> booking window closed (409)
        assert (
            client.post(
                "/api/v3/campus/book",
                json={"slotId": slot_mon_am["slot_code"], "items": [_sample_device()], "ownershipConfirmed": True},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 409
        )

        # 3. Advance to Sunday 00:00 MYT -> booking opens; unstaffed Fri slot auto-locks to TEMPORARILY_CLOSED
        set_test_clock(cur, sun_open)
        assert (
            client.post(
                "/api/v3/campus/book",
                json={"slotId": slot_fri_am["slot_code"], "items": [_sample_device()], "ownershipConfirmed": True},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 409
        )

        # 4. Users 1..5 book Mon AM -> sequentially assigned B001..B005 (max 5 items supported too)
        five_items = [
            _sample_device("MacBook Air M1", "LAPTOP", "MEDIUM"),
            _sample_device("iPhone 12", "PHONE_TABLET", "SMALL"),
            _sample_device("Anker PowerCore", "BATTERY_POWERBANK", "SMALL"),
            _sample_device("USB-C Cable", "CHARGER_CABLE", "SMALL"),
            _sample_device("Dell 24in Monitor", "MONITOR", "LARGE"),
        ]
        r_b1 = client.post(
            "/api/v3/campus/book",
            json={"slotId": slot_mon_am["slot_code"], "items": five_items, "ownershipConfirmed": True},
            cookies=auth_cookies_for(u1.id),
        )
        assert r_b1.status_code == 200
        b1 = r_b1.json()
        assert b1["id"].startswith("BKG-")
        assert b1["slotId"] == slot_mon_am["slot_code"]
        assert b1["visitor"] == str(u1.id)
        assert b1["number"] == "B001"
        assert b1["status"] == "CONFIRMED"
        assert len(b1["items"]) == 5
        assert all(it["id"].startswith("DEC-") and it["status"] == "PENDING" for it in b1["items"])
        assert all("itemId" not in it and "rejectionId" not in it for it in b1["items"])
        assert ("dashboard", None) in published

        # Max 1 active booking per user -> u1 cannot book Wed AM too (409)
        assert (
            client.post(
                "/api/v3/campus/book",
                json={"slotId": slot_wed_am["slot_code"], "items": [_sample_device()], "ownershipConfirmed": True},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 409
        )

        bookings = [b1]
        for expected_num, usr in zip(("B002", "B003", "B004", "B005"), (u2, u3, u4, u5)):
            resp = client.post(
                "/api/v3/campus/book",
                json={"slotId": slot_mon_am["slot_code"], "items": [_sample_device(f"Item {expected_num}")], "ownershipConfirmed": True},
                cookies=auth_cookies_for(usr.id),
            )
            assert resp.status_code == 200
            assert resp.json()["number"] == expected_num
            bookings.append(resp.json())

        # 6th user on full Mon AM -> 409 Slot full
        r_full = client.post(
            "/api/v3/campus/book",
            json={"slotId": slot_mon_am["slot_code"], "items": [_sample_device()], "ownershipConfirmed": True},
            cookies=auth_cookies_for(u6.id),
        )
        assert r_full.status_code == 409

        # 5. Free cancellation by u2 (B002) before 23:59 MYT -> 0 strikes, frees B002!
        # Wrong expectedLate=True before cutoff -> 409 CUTOFF_CHANGED (booking stays CONFIRMED!)
        r_wrong_late = client.post(
            "/api/v3/campus/cancel",
            json={"id": bookings[1]["id"], "expectedLate": True},
            cookies=auth_cookies_for(u2.id),
        )
        assert r_wrong_late.status_code == 409
        assert r_wrong_late.json()["code"] == "CUTOFF_CHANGED"

        # Correct expectedLate=False before cutoff -> 204, 0 strikes
        r_free_cancel = client.post(
            "/api/v3/campus/cancel",
            json={"id": bookings[1]["id"], "expectedLate": False},
            cookies=auth_cookies_for(u2.id),
        )
        assert r_free_cancel.status_code == 204
        cur.execute("SELECT strike_count FROM public.campus_user_profiles WHERE account_id = %s", (u2.id,))
        assert cur.fetchone()["strike_count"] == 0

        # u6 can now book Mon AM and reuses freed B002!
        r_b6 = client.post(
            "/api/v3/campus/book",
            json={"slotId": slot_mon_am["slot_code"], "items": [_sample_device("Reused Slot Item")], "ownershipConfirmed": True},
            cookies=auth_cookies_for(u6.id),
        )
        assert r_b6.status_code == 200
        assert r_b6.json()["number"] == "B002"

        # 6. Reschedule tests for u1 (B001 -> Wed AM)
        # Cannot reschedule to same slot, closed slot, different week, or someone else's booking
        assert (
            client.post(
                "/api/v3/campus/reschedule",
                json={"id": b1["id"], "slotId": slot_mon_am["slot_code"]},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 409
        )
        assert (
            client.post(
                "/api/v3/campus/reschedule",
                json={"id": b1["id"], "slotId": slot_fri_am["slot_code"]},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 409
        )
        assert (
            client.post(
                "/api/v3/campus/reschedule",
                json={"id": b1["id"], "slotId": next_slots[0]["slot_code"]},
                cookies=auth_cookies_for(u1.id),
            ).status_code
            == 409
        )
        assert (
            client.post(
                "/api/v3/campus/reschedule",
                json={"id": b1["id"], "slotId": slot_wed_am["slot_code"]},
                cookies=auth_cookies_for(u2.id),
            ).status_code
            == 409
        )

        # Valid same-week reschedule -> preserves all 5 DEC-xxx codes and assigns B001 on Wed AM!
        r_resched = client.post(
            "/api/v3/campus/reschedule",
            json={"id": b1["id"], "slotId": slot_wed_am["slot_code"]},
            cookies=auth_cookies_for(u1.id),
        )
        assert r_resched.status_code == 200
        resched = r_resched.json()
        assert resched["id"] == b1["id"]
        assert resched["slotId"] == slot_wed_am["slot_code"]
        assert resched["number"] == "B001"
        assert [it["id"] for it in resched["items"]] == [it["id"] for it in b1["items"]]

        # 7. Advance to Sunday 23:59:00 MYT (exact cutoff for Mon AM slot)
        cutoff_mon = sun_open + timedelta(hours=23, minutes=59)
        set_test_clock(cur, cutoff_mon)

        # Booking on Mon AM is now blocked (409)
        assert (
            client.post(
                "/api/v3/campus/book",
                json={"slotId": slot_mon_am["slot_code"], "items": [_sample_device()], "ownershipConfirmed": True},
                cookies=auth_cookies_for(u2.id),
            ).status_code
            == 409
        )
        # Reschedule for u3 (still on Mon AM) is now disabled (409)
        assert (
            client.post(
                "/api/v3/campus/reschedule",
                json={"id": bookings[2]["id"], "slotId": slot_wed_am["slot_code"]},
                cookies=auth_cookies_for(u3.id),
            ).status_code
            == 409
        )
        # Cancel with stale expectedLate=False -> 409 CUTOFF_CHANGED (0 strikes!)
        r_stale = client.post(
            "/api/v3/campus/cancel",
            json={"id": bookings[2]["id"], "expectedLate": False},
            cookies=auth_cookies_for(u3.id),
        )
        assert r_stale.status_code == 409
        assert r_stale.json()["code"] == "CUTOFF_CHANGED"

        # Cancel with expectedLate=True -> 204, +1 Strike (LATE_CANCELLATION), rolling 6-month expiry + notification!
        r_late = client.post(
            "/api/v3/campus/cancel",
            json={"id": bookings[2]["id"], "expectedLate": True},
            cookies=auth_cookies_for(u3.id),
        )
        assert r_late.status_code == 204
        cur.execute(
            "SELECT strike_count, strikes_expire_at FROM public.campus_user_profiles WHERE account_id = %s",
            (u3.id,),
        )
        prof3 = cur.fetchone()
        assert prof3["strike_count"] == 1
        assert prof3["strikes_expire_at"] is not None

        cur.execute(
            """
            SELECT notification_type
            FROM public.notifications
            WHERE recipient_account_id = %s
            """,
            (u3.id,),
        )
        notif_types = {row["notification_type"] for row in cur.fetchall()}
        assert "STRIKE_ISSUED" in notif_types
        assert "BOOKING_CANCELLED" in notif_types

        # 8. Strike 3 escalation via late cancel -> auto-SUSPENDED, clock paused, blocks subsequent mutations!
        cur.execute(
            "UPDATE public.campus_user_profiles SET strike_count = 2, strikes_expire_at = %s WHERE account_id = %s",
            (cutoff_mon + timedelta(days=90), u4.id),
        )
        r_strike3 = client.post(
            "/api/v3/campus/cancel",
            json={"id": bookings[3]["id"], "expectedLate": True},
            cookies=auth_cookies_for(u4.id),
        )
        assert r_strike3.status_code == 204
        cur.execute(
            """
            SELECT a.status::text AS status, cp.strike_count, cp.strikes_expire_at
            FROM public.accounts a
            JOIN public.campus_user_profiles cp ON cp.account_id = a.id
            WHERE a.id = %s
            """,
            (u4.id,),
        )
        u4_state = cur.fetchone()
        assert u4_state["status"] == "SUSPENDED"
        assert u4_state["strike_count"] == 3
        assert u4_state["strikes_expire_at"] is None  # clock paused!
        # Suspended user now blocked (403) from booking
        assert (
            client.post(
                "/api/v3/campus/book",
                json={"slotId": slot_wed_am["slot_code"], "items": [_sample_device()], "ownershipConfirmed": True},
                cookies=auth_cookies_for(u4.id),
            ).status_code
            == 403
        )
