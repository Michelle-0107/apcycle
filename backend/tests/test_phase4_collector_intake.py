from datetime import timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from app.core import r2
from app.core.config import get_settings
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
    create_priority_booking,
    future_monday_myt,
    set_test_clock,
    temporary_auth_user,
)


def _owned_photo(actor_id: UUID) -> str:
    key = f"evidence/{actor_id}/{uuid4().hex}.png"
    r2.register_uploaded_object(key, mime_type="image/png", size_bytes=12345, uploader_id=actor_id)
    return f"{get_settings().r2_public_base}/{key}"


def test_priority_visit_accept_reject_missing_and_complete_call_next(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=32)
    t_now = week_mon + timedelta(hours=9, minutes=5)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Intake", email=f"ci.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Aisyah Priority", email=f"ap.{uuid4().hex[:6]}@mail.apu.edu.my") as d_prio,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Kevin Next", email=f"kn.{uuid4().hex[:6]}@mail.apu.edu.my") as d_next,
    ):
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        bkg = create_priority_booking(cur, campus_user_id=d_prio.id, booth_slot_id=slot["id"], priority_ticket_code="B001")
        dec1_code = bkg["declared"]["declared_code"]
        cur.execute(
            """
            INSERT INTO public.declared_booking_items (priority_booking_id, category, size_tier, model_description)
            VALUES (%s, 'CHARGER_CABLE', 'SMALL', 'Plastic Bottle'),
                   (%s, 'PHONE_TABLET', 'SMALL', 'Old iPad')
            RETURNING declared_code
            """,
            (bkg["id"], bkg["id"]),
        )
        extra_decs = [r["declared_code"] for r in cur.fetchall()]
        dec2_code, dec3_code = extra_decs[0], extra_decs[1]

        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'B001'", (slot["id"],))
        prio_tid = str(cur.fetchone()["id"])

        # Add a waiting Normal ticket Q001 behind B001
        cur.execute(
            """
            INSERT INTO public.queue_tickets (
              booth_slot_id, ticket_code, queue_type, entry_source,
              campus_user_id, status, queue_position, skip_count, skip_lock_accumulated_ms
            )
            VALUES (%s, 'Q001', 'NORMAL_REGISTERED', 'QR_WALK_IN', %s, 'WAITING', 20.0000, 0, 0)
            RETURNING id
            """,
            (slot["id"], d_next.id),
        )
        q1_tid = str(cur.fetchone()["id"])

        # Call and serve B001
        assert client.post("/api/v3/collector/call", json={"id": prio_tid}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/serve", json={"id": prio_tid}, cookies=auth_cookies_for(col.id)).status_code == 204

        # Upload phone-sync photo on dec1 -> v1, then test stale expectedVersion=0 -> 409 PHOTO_VERSION_CONFLICT
        p1 = _owned_photo(col.id)
        up1 = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={"formId": dec1_code, "photo": p1, "expectedVersion": 0},
            cookies=auth_cookies_for(col.id),
        )
        assert up1.status_code == 200 and up1.json()["version"] == 1

        r_stale = client.post(
            "/api/v3/collector/accept",
            json={
                "id": prio_tid,
                "declaration": dec1_code,
                "device": {"category": "BATTERY_POWERBANK", "sizeTier": "SMALL", "model": "Swollen Anker", "isHazardous": True, "photo": p1},
                "expectedVersion": 0,
            },
            cookies=auth_cookies_for(col.id),
        )
        assert r_stale.status_code == 409 and r_stale.json()["code"] == "PHOTO_VERSION_CONFLICT"

        # Accept dec1 with expectedVersion=1 -> 200 ItemOut (hazardous -> dataWipeStatus=EXEMPT, pending photo cleared!)
        r_acc = client.post(
            "/api/v3/collector/accept",
            json={
                "id": prio_tid,
                "declaration": dec1_code,
                "device": {"category": "BATTERY_POWERBANK", "sizeTier": "SMALL", "model": "Swollen Anker", "isHazardous": True, "photo": p1},
                "expectedVersion": 1,
            },
            cookies=auth_cookies_for(col.id),
        )
        assert r_acc.status_code == 200
        item_dto = r_acc.json()
        assert item_dto["id"].startswith("APC-")
        assert item_dto["isHazardous"] is True
        assert item_dto["dataWipeStatus"] == "EXEMPT"
        assert item_dto["donorUserId"] == str(d_prio.id)
        assert item_dto["donorName"] == "Aisyah Priority"
        assert item_dto["status"] == "RECEIVED"
        assert item_dto["initialWeightKg"] is None and item_dto["actualWeightKg"] is None

        # Pending photo cleared from DB; ITEM_RECEIVED notification sent to donor
        cur.execute("SELECT COUNT(*) AS cnt FROM public.pending_photos WHERE collector_id = %s", (col.id,))
        assert cur.fetchone()["cnt"] == 0
        cur.execute(
            "SELECT category::text AS cat, ref_id FROM public.notifications WHERE recipient_account_id = %s AND notification_type = 'ITEM_RECEIVED'",
            (d_prio.id,),
        )
        notif = cur.fetchone()
        assert notif is not None and notif["cat"] == "OPERATIONS" and notif["ref_id"] == item_dto["id"]

        # Reject dec2 (COL-15) -> 204, 0 strikes
        p2 = _owned_photo(col.id)
        r_rej = client.post(
            "/api/v3/collector/reject",
            json={
                "id": prio_tid,
                "declaration": dec2_code,
                "reason": "HOUSEHOLD_PLASTIC_PACKAGING",
                "notes": "Empty water bottle, not e-waste",
                "photo": p2,
                "expectedVersion": 0,
            },
            cookies=auth_cookies_for(col.id),
        )
        assert r_rej.status_code == 204
        cur.execute("SELECT strike_count FROM public.campus_user_profiles WHERE account_id = %s", (d_prio.id,))
        assert cur.fetchone()["strike_count"] == 0

        # Trying completeVisitAndCallNext while dec3 is still PENDING -> 409
        assert client.post("/api/v3/collector/completeVisitAndCallNext", json={"id": prio_tid}, cookies=auth_cookies_for(col.id)).status_code == 409

        # Trying finish on Priority visit -> 409
        assert client.post("/api/v3/collector/finish", json={"id": prio_tid}, cookies=auth_cookies_for(col.id)).status_code == 409

        # Mark dec3 MISSING (no photo needed) -> 204
        assert (
            client.post(
                "/api/v3/collector/missing",
                json={"id": prio_tid, "declaration": dec3_code, "expectedVersion": 0},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # Now completeVisitAndCallNext -> completes B001 + booking AND atomically calls Q001!
        assert client.post("/api/v3/collector/completeVisitAndCallNext", json={"id": prio_tid}, cookies=auth_cookies_for(col.id)).status_code == 204

        cur.execute("SELECT status::text AS status FROM public.priority_bookings WHERE id = %s", (bkg["id"],))
        assert cur.fetchone()["status"] == "COMPLETED"
        cur.execute("SELECT status::text AS status FROM public.queue_tickets WHERE id = %s", (prio_tid,))
        assert cur.fetchone()["status"] == "COMPLETED"
        cur.execute("SELECT status::text AS status, called_at FROM public.queue_tickets WHERE id = %s", (q1_tid,))
        q1_row = cur.fetchone()
        assert q1_row["status"] == "CALLED" and q1_row["called_at"] is not None


def test_normal_visit_5_item_cap_direct_override_and_auto_shift_end(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=34)
    t_now = week_mon + timedelta(hours=9, minutes=5)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]  # Mon 09:00-11:00

    with temporary_auth_user(
        cur,
        role="COLLECTOR",
        full_name="Col Cap",
        email=f"ccap.{uuid4().hex[:6]}@gmail.com",
        deposit_stake_pts=50,
        ops_points_balance=0.0,
    ) as col:
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204

        # 1. Start Guest Direct Walk-In with override=False -> strictly capped at 5 combined items
        assert client.post("/api/v3/collector/direct", json={"visitor": "", "override": False}, cookies=auth_cookies_for(col.id)).status_code == 204
        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND status = 'SERVING'", (slot["id"],))
        t1_id = str(cur.fetchone()["id"])

        # Accept 3 + Reject 2 = 5 items (each accept/reject consumes version 0 -> 1 -> 2 -> 3 -> 4 -> 5!)
        ver = 0
        for i in range(3):
            r = client.post(
                "/api/v3/collector/accept",
                json={
                    "id": t1_id,
                    "device": {"category": "CHARGER_CABLE", "sizeTier": "SMALL", "model": f"Cable {i}", "isHazardous": False, "photo": _owned_photo(col.id)},
                    "expectedVersion": ver,
                },
                cookies=auth_cookies_for(col.id),
            )
            assert r.status_code == 200
            dto = r.json()
            assert dto["donorUserId"] is None and "donorName" not in dto
            ver += 1
        for i in range(2):
            r = client.post(
                "/api/v3/collector/reject",
                json={
                    "id": t1_id,
                    "reason": "GENERAL_HOUSEHOLD_TRASH",
                    "notes": f"Trash {i}",
                    "photo": _owned_photo(col.id),
                    "expectedVersion": ver,
                },
                cookies=auth_cookies_for(col.id),
            )
            assert r.status_code == 204
            ver += 1

        # 6th item (accept OR reject) blocked with 409!
        assert (
            client.post(
                "/api/v3/collector/accept",
                json={
                    "id": t1_id,
                    "device": {"category": "PERIPHERAL", "sizeTier": "SMALL", "model": "Mouse 6", "isHazardous": False, "photo": _owned_photo(col.id)},
                    "expectedVersion": ver,
                },
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )
        assert (
            client.post(
                "/api/v3/collector/reject",
                json={
                    "id": t1_id,
                    "reason": "OTHER_NON_EWASTE",
                    "notes": "Item 6",
                    "photo": _owned_photo(col.id),
                    "expectedVersion": ver,
                },
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )

        # Finish visit 1 -> COMPLETED (still before T+2h so booth remains OPEN)
        assert client.post("/api/v3/collector/finish", json={"id": t1_id}, cookies=auth_cookies_for(col.id)).status_code == 204
        cur.execute("SELECT status::text AS status FROM public.booth_slots WHERE id = %s", (slot["id"],))
        assert cur.fetchone()["status"] == "OPEN"

        # 2. Start Guest Direct Walk-In with override=True -> allows 6 items!
        assert client.post("/api/v3/collector/direct", json={"visitor": "", "override": True}, cookies=auth_cookies_for(col.id)).status_code == 204
        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND status = 'SERVING'", (slot["id"],))
        t2_id = str(cur.fetchone()["id"])

        for i in range(6):
            r = client.post(
                "/api/v3/collector/accept",
                json={
                    "id": t2_id,
                    "device": {"category": "AUDIO_ACCESSORY", "sizeTier": "SMALL", "model": f"Headset {i}", "isHazardous": False, "photo": _owned_photo(col.id)},
                    "expectedVersion": i,
                },
                cookies=auth_cookies_for(col.id),
            )
            assert r.status_code == 200

        # Advance clock past T+2h (11:05 MYT) -> finish last visitor triggers AUTO SHIFT-END + stake refill (+25 stake, +5 ops)!
        set_test_clock(cur, week_mon + timedelta(hours=11, minutes=5))
        assert client.post("/api/v3/collector/finish", json={"id": t2_id}, cookies=auth_cookies_for(col.id)).status_code == 204

        cur.execute("SELECT status::text AS status, completed_at FROM public.booth_slots WHERE id = %s", (slot["id"],))
        s_row = cur.fetchone()
        assert s_row["status"] == "COMPLETED" and s_row["completed_at"] is not None

        cur.execute("SELECT deposit_stake_pts, ops_points_balance FROM public.staff_profiles WHERE account_id = %s", (col.id,))
        prof = cur.fetchone()
        assert prof["deposit_stake_pts"] == 75
        assert prof["ops_points_balance"] == Decimal("5.00")


def test_pre_handover_edit_updates_fields_audits_diff_and_bumps_version(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=36)
    t_now = week_mon + timedelta(hours=9, minutes=5)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]

    with temporary_auth_user(cur, role="COLLECTOR", full_name="Col Edit", email=f"ced.{uuid4().hex[:6]}@gmail.com") as col:
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/direct", json={"visitor": "", "override": False}, cookies=auth_cookies_for(col.id)).status_code == 204
        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND status = 'SERVING'", (slot["id"],))
        tid = str(cur.fetchone()["id"])

        orig_photo = _owned_photo(col.id)
        item_dto = client.post(
            "/api/v3/collector/accept",
            json={
                "id": tid,
                "device": {"category": "LAPTOP", "sizeTier": "MEDIUM", "model": "HP ProBook", "isHazardous": False, "photo": orig_photo},
                "expectedVersion": 0,
            },
            cookies=auth_cookies_for(col.id),
        ).json()
        item_code = item_dto["id"]

        # Blank edit reason -> 422
        assert (
            client.post(
                "/api/v3/collector/edit",
                json={
                    "id": item_code,
                    "device": {"category": "LAPTOP", "sizeTier": "LARGE", "model": "HP ProBook 16", "isHazardous": False, "photo": orig_photo},
                    "reason": "   ",
                    "expectedVersion": 0,
                },
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 422
        )

        # Edit 1: keep existing saved photo, toggle isHazardous True -> data_wipe_status flips to EXEMPT, version bumps 1 -> 2!
        assert (
            client.post(
                "/api/v3/collector/edit",
                json={
                    "id": item_code,
                    "device": {"category": "BATTERY_POWERBANK", "sizeTier": "LARGE", "model": "HP Swollen Battery", "isHazardous": True, "photo": orig_photo},
                    "reason": "Battery found swollen during secondary check",
                    "expectedVersion": 0,
                },
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )
        cur.execute(
            "SELECT category::text AS cat, size_tier::text AS st, is_hazardous, data_wipe_status::text AS dw, version FROM public.ewaste_items WHERE item_code = %s",
            (item_code,),
        )
        i_row = cur.fetchone()
        assert i_row["cat"] == "BATTERY_POWERBANK"
        assert i_row["st"] == "LARGE"
        assert i_row["is_hazardous"] is True
        assert i_row["dw"] == "EXEMPT"
        assert i_row["version"] == 2

        # Audit log recorded before_data & after_data diff
        cur.execute(
            "SELECT reason, before_data, after_data FROM public.audit_logs WHERE event_type = 'INTAKE_EDITED' AND target_record_code = %s",
            (item_code,),
        )
        audit = cur.fetchone()
        assert audit is not None
        assert audit["before_data"]["category"] == "LAPTOP" and audit["before_data"]["is_hazardous"] is False
        assert audit["after_data"]["category"] == "BATTERY_POWERBANK" and audit["after_data"]["is_hazardous"] is True

        # Edit 2: upload new pending photo (version 1 -> 2 on photo sync) and submit edit -> succeeds (204)!
        new_photo = _owned_photo(col.id)
        up = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={"formId": item_code, "photo": new_photo, "expectedVersion": 1},
            cookies=auth_cookies_for(col.id),
        )
        assert up.status_code == 200 and up.json()["version"] == 2
        assert (
            client.post(
                "/api/v3/collector/edit",
                json={
                    "id": item_code,
                    "device": {"category": "LAPTOP", "sizeTier": "MEDIUM", "model": "HP Clean", "isHazardous": False, "photo": new_photo},
                    "reason": "Re-checked photo",
                    "expectedVersion": 2,
                },
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # Once status leaves RECEIVED (e.g., HANDOVER_SUBMITTED), edit is strictly forbidden (409)!
        cur.execute("UPDATE public.ewaste_items SET status = 'HANDOVER_SUBMITTED' WHERE item_code = %s", (item_code,))
        assert (
            client.post(
                "/api/v3/collector/edit",
                json={
                    "id": item_code,
                    "device": {"category": "LAPTOP", "sizeTier": "MEDIUM", "model": "Tamper", "isHazardous": False, "photo": new_photo},
                    "reason": "Post-handover tamper",
                    "expectedVersion": 3,
                },
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )
