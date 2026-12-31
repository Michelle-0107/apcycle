from datetime import timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from app.core import r2
from app.core.config import get_settings
from app.services.collector.handover import compute_slot_handover_revision
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
    future_monday_myt,
    set_test_clock,
    temporary_auth_user,
)


def _owned_photo(actor_id: UUID) -> str:
    key = f"evidence/{actor_id}/{uuid4().hex}.png"
    r2.register_uploaded_object(key, mime_type="image/png", size_bytes=12345, uploader_id=actor_id)
    return f"{get_settings().r2_public_base}/{key}"


def test_handover_least_loaded_tech_tiebreaker_revision_and_cancel(isolated_api):
    client, cur = isolated_api
    # Isolate tie-breaker assertions from any live seeded technicians inside this rolled-back transaction
    cur.execute("UPDATE public.accounts SET status = 'DEACTIVATED' WHERE role = 'TECHNICIAN' AND status = 'ACTIVE'")
    week_mon = future_monday_myt(cur, weeks_ahead=38)
    t_now = week_mon + timedelta(hours=9, minutes=5)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Handover", email=f"ch.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Other", email=f"cho.{uuid4().hex[:6]}@gmail.com") as col_other,
        temporary_auth_user(cur, role="ADMIN", full_name="Admin Reassigner", email=f"admr.{uuid4().hex[:6]}@gmail.com") as admin,
        temporary_auth_user(cur, role="TECHNICIAN", full_name="Tech Busy", email=f"tb.{uuid4().hex[:6]}@gmail.com") as tech_busy,
        temporary_auth_user(cur, role="TECHNICIAN", full_name="Tech Confirmed Recently", email=f"tcr.{uuid4().hex[:6]}@gmail.com") as tech_recent,
        temporary_auth_user(cur, role="TECHNICIAN", full_name="Tech Never Confirmed", email=f"tnc.{uuid4().hex[:6]}@gmail.com") as tech_never,
        temporary_auth_user(cur, role="TECHNICIAN", full_name="Tech Deactivated", email=f"td.{uuid4().hex[:6]}@gmail.com", status="DEACTIVATED") as tech_deact,
    ):
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/direct", json={"visitor": "", "override": False}, cookies=auth_cookies_for(col.id)).status_code == 204
        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND status = 'SERVING'", (slot["id"],))
        tid = str(cur.fetchone()["id"])

        # Accept 2 items (1 normal + 1 hazardous)
        i1 = client.post(
            "/api/v3/collector/accept",
            json={"id": tid, "device": {"category": "LAPTOP", "sizeTier": "MEDIUM", "model": "MacBook", "isHazardous": False, "photo": _owned_photo(col.id)}, "expectedVersion": 0},
            cookies=auth_cookies_for(col.id),
        ).json()
        i2 = client.post(
            "/api/v3/collector/accept",
            json={"id": tid, "device": {"category": "BATTERY_POWERBANK", "sizeTier": "SMALL", "model": "Swollen Pack", "isHazardous": True, "photo": _owned_photo(col.id)}, "expectedVersion": 1},
            cookies=auth_cookies_for(col.id),
        ).json()
        assert client.post("/api/v3/collector/finish", json={"id": tid}, cookies=auth_cookies_for(col.id)).status_code == 204

        # Give tech_busy 1 open INSPECTING item in a different slot so tech_busy has active_load = 1
        slot_other = slots[1]
        cur.execute("UPDATE public.booth_slots SET collector_id = %s, status = 'COMPLETED', completed_at = public.app_now() WHERE id = %s", (col_other.id, slot_other["id"]))
        cur.execute(
            """
            INSERT INTO public.queue_tickets (booth_slot_id, ticket_code, queue_type, entry_source, status, queue_position)
            VALUES (%s, 'Q001', 'NORMAL_GUEST', 'DIRECT_WALK_IN', 'COMPLETED', 10.0000)
            RETURNING id
            """,
            (slot_other["id"],),
        )
        other_tid = cur.fetchone()["id"]
        cur.execute(
            """
            INSERT INTO public.ewaste_items (
              booth_slot_id, queue_ticket_id, collected_by_collector_id, owner_tech_id,
              category, size_tier, model_description, is_hazardous, intake_photo_key,
              status, data_wipe_status
            )
            VALUES (%s, %s, %s, %s, 'MONITOR', 'LARGE', 'Dell 24', false, %s, 'INSPECTING', 'PENDING')
            RETURNING id
            """,
            (slot_other["id"], other_tid, col_other.id, tech_busy.id, f"evidence/{col_other.id}/a.png"),
        )
        busy_item_id = cur.fetchone()["id"]

        # Give tech_recent a CONFIRMED COLLECTOR handover (active_load = 0, last_collector_confirmed_at != NULL)
        # while tech_never has active_load = 0 AND last_collector_confirmed_at IS NULL -> tech_never MUST win tie-breaker!
        # (tech_deact is DEACTIVATED so must be excluded!)
        cur.execute(
            """
            INSERT INTO public.handovers (
              origin, booth_slot_id, collector_id, assigned_tech_id,
              status, placement_confirmed_at, submitted_at, confirmed_at
            )
            VALUES ('COLLECTOR', %s, %s, %s, 'CONFIRMED', %s, %s, %s)
            """,
            (slot_other["id"], col_other.id, tech_recent.id, t_now - timedelta(hours=2), t_now - timedelta(hours=2), t_now - timedelta(hours=1)),
        )

        # Current revision after 2 accepts = 2
        rev0 = compute_slot_handover_revision(cur, slot["id"])
        assert rev0 == 2

        # Validation & concurrency checks:
        # 1. placementConfirmed=False -> 422
        assert (
            client.post(
                "/api/v3/collector/handover",
                json={"slotId": slot["slot_code"], "ids": [i1["id"], i2["id"]], "placementConfirmed": False, "expectedRevision": rev0},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 422
        )
        # 2. Stale expectedRevision -> 409
        assert (
            client.post(
                "/api/v3/collector/handover",
                json={"slotId": slot["slot_code"], "ids": [i1["id"], i2["id"]], "placementConfirmed": True, "expectedRevision": rev0 - 1},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )
        # 3. Subset of shift items (missing i2) -> 409
        assert (
            client.post(
                "/api/v3/collector/handover",
                json={"slotId": slot["slot_code"], "ids": [i1["id"]], "placementConfirmed": True, "expectedRevision": rev0},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )

        # 4. Valid submission -> 200 HandoverOut, assigned to tech_never (tie-breaker winner!)
        res = client.post(
            "/api/v3/collector/handover",
            json={"slotId": slot["slot_code"], "ids": [i1["id"], i2["id"]], "placementConfirmed": True, "expectedRevision": rev0},
            cookies=auth_cookies_for(col.id),
        )
        assert res.status_code == 200
        h_dto = res.json()
        assert h_dto["id"].startswith("HND-")
        assert h_dto["origin"] == "COLLECTOR"
        assert h_dto["slotId"] == slot["slot_code"]
        assert h_dto["collectorId"] == str(col.id)
        assert h_dto["assignedTechId"] == str(tech_never.id)
        assert h_dto["status"] == "AWAITING"
        assert h_dto["confirmedAt"] is None
        assert h_dto["itemCount"] == 2
        assert h_dto["collectorAccountCode"] == col.account_code
        assert h_dto["assignedTechAccountCode"] == tech_never.account_code
        assert set(h_dto["items"]) == {i1["id"], i2["id"]}
        # Strict contract: omit ADMIN_REASSIGN-only fields on COLLECTOR handovers!
        assert "sourceAccountCode" not in h_dto
        assert "sourceDisplayName" not in h_dto
        assert "reassignmentReason" not in h_dto

        # Verify items transitioned to HANDOVER_SUBMITTED with owner_tech_id = NULL & Tech notified
        cur.execute(
            "SELECT status::text AS status, owner_tech_id FROM public.ewaste_items WHERE item_code = ANY(%s)",
            ([i1["id"], i2["id"]],),
        )
        rows = cur.fetchall()
        assert all(r["status"] == "HANDOVER_SUBMITTED" and r["owner_tech_id"] is None for r in rows)

        cur.execute(
            "SELECT category::text AS cat, ref_id FROM public.notifications WHERE recipient_account_id = %s AND notification_type = 'HANDOVER_AWAITING'",
            (tech_never.id,),
        )
        notif = cur.fetchone()
        assert notif is not None and notif["cat"] == "OPERATIONS" and notif["ref_id"] == h_dto["id"]

        # Revision strictly increased after submit
        rev1 = compute_slot_handover_revision(cur, slot["id"])
        assert rev1 > rev0

        # Another Collector trying to cancel -> 403
        assert (
            client.post(
                "/api/v3/collector/cancelHandover",
                json={"id": h_dto["id"]},
                cookies=auth_cookies_for(col_other.id),
            ).status_code
            == 403
        )

        # Submitting Collector cancels AWAITING handover -> 204, items revert to RECEIVED, revision advances!
        assert (
            client.post(
                "/api/v3/collector/cancelHandover",
                json={"id": h_dto["id"]},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )
        cur.execute("SELECT status::text AS status, cancelled_at FROM public.handovers WHERE handover_code = %s", (h_dto["id"],))
        h_cancelled = cur.fetchone()
        assert h_cancelled["status"] == "CANCELLED" and h_cancelled["cancelled_at"] is not None

        cur.execute("SELECT status::text AS status FROM public.ewaste_items WHERE item_code = ANY(%s)", ([i1["id"], i2["id"]],))
        assert all(r["status"] == "RECEIVED" for r in cur.fetchall())

        rev2 = compute_slot_handover_revision(cur, slot["id"])
        assert rev2 > rev1

        # Re-submitting with updated rev2 succeeds!
        res2 = client.post(
            "/api/v3/collector/handover",
            json={"slotId": slot["slot_code"], "ids": [i1["id"], i2["id"]], "placementConfirmed": True, "expectedRevision": rev2},
            cookies=auth_cookies_for(col.id),
        )
        assert res2.status_code == 200
        h2_code = res2.json()["id"]

        # Once Technician confirms handover -> cancelHandover rejected with 409!
        cur.execute("UPDATE public.handovers SET status = 'CONFIRMED', confirmed_at = public.app_now() WHERE handover_code = %s", (h2_code,))
        assert (
            client.post(
                "/api/v3/collector/cancelHandover",
                json={"id": h2_code},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )

        # Admin transfer handover (ADMIN_REASSIGN) -> Collector cancel strictly rejected with 403!
        cur.execute(
            """
            INSERT INTO public.handovers (
              origin, booth_slot_id, collector_id,
              source_tech_id, reassigned_by_admin_id, reassignment_reason,
              assigned_tech_id, status, placement_confirmed_at, submitted_at
            )
            VALUES ('ADMIN_REASSIGN', NULL, NULL, %s, %s, 'Medical leave rebalancing', %s, 'AWAITING', NULL, public.app_now())
            RETURNING id, handover_code
            """,
            (tech_busy.id, admin.id, tech_recent.id),
        )
        admin_h = cur.fetchone()
        cur.execute("INSERT INTO public.handover_items (handover_id, ewaste_item_id) VALUES (%s, %s)", (admin_h["id"], busy_item_id))

        assert (
            client.post(
                "/api/v3/collector/cancelHandover",
                json={"id": admin_h["handover_code"]},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 403
        )
        assert tech_deact.status == "DEACTIVATED"


def test_staff_payout_idempotency_deactivated_staff_and_stake_isolation(isolated_api):
    client, cur = isolated_api
    with (
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Cashout",
            email=f"cco.{uuid4().hex[:6]}@gmail.com",
            deposit_stake_pts=75,
            ops_points_balance=30.00,
        ) as col,
        temporary_auth_user(
            cur,
            role="TECHNICIAN",
            full_name="Tech Deact Cashout",
            email=f"tdc.{uuid4().hex[:6]}@gmail.com",
            status="DEACTIVATED",
            ops_points_balance=18.50,
        ) as tech_deact,
        temporary_auth_user(
            cur,
            role="ADMIN",
            full_name="Admin No Payout",
            email=f"anp.{uuid4().hex[:6]}@gmail.com",
        ) as admin,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="Student No Payout",
            email=f"snp.{uuid4().hex[:6]}@mail.apu.edu.my",
        ) as student,
    ):
        # Admin & Campus User blocked (403)
        for denied in (admin, student):
            assert (
                client.post(
                    "/api/v3/staff/payout",
                    json={"amount": 10, "idempotencyKey": f"k-{uuid4().hex}"},
                    cookies=auth_cookies_for(denied.id),
                ).status_code
                == 403
            )

        # Validation failures (422): 0, negative, 3 decimal places, boolean, > ops_points_balance (even though deposit_stake_pts=75!)
        for bad_amt in (0, -5, 10.125, True, 35.00):
            assert (
                client.post(
                    "/api/v3/staff/payout",
                    json={"amount": bad_amt, "idempotencyKey": f"k-{uuid4().hex}"},
                    cookies=auth_cookies_for(col.id),
                ).status_code
                == 422
            )

        # Valid Collector payout of 25.50 -> 200 PAID, stake remains 75, ops drops 30.00 -> 4.50
        idem_key = f"pay-{uuid4().hex}"
        r1 = client.post(
            "/api/v3/staff/payout",
            json={"amount": 25.50, "idempotencyKey": idem_key},
            cookies=auth_cookies_for(col.id),
        )
        assert r1.status_code == 200
        p1 = r1.json()
        assert p1["id"].startswith("PAY-")
        assert p1["userId"] == str(col.id)
        assert p1["amount"] == 25.5
        assert p1["status"] == "PAID"
        assert p1["at"]

        cur.execute("SELECT deposit_stake_pts, ops_points_balance FROM public.staff_profiles WHERE account_id = %s", (col.id,))
        prof = cur.fetchone()
        assert prof["deposit_stake_pts"] == 75
        assert prof["ops_points_balance"] == Decimal("4.50")

        # Double-entry ledger row verified (STAFF_OPS_POINTS -> PAYOUT_DISBURSED)
        cur.execute(
            """
            SELECT debit_account::text AS d, credit_account::text AS c, entry_type::text AS et, amount
            FROM public.staff_ops_ledger_entries
            WHERE staff_account_id = %s AND entry_type = 'CASH_PAYOUT'
            """,
            (col.id,),
        )
        le = cur.fetchone()
        assert le == {"d": "STAFF_OPS_POINTS", "c": "PAYOUT_DISBURSED", "et": "CASH_PAYOUT", "amount": Decimal("25.50")}

        # Exact idempotent retry (even though remaining balance is only 4.50 < 25.50!) -> returns original PAY-xxxx!
        r_retry = client.post(
            "/api/v3/staff/payout",
            json={"amount": 25.50, "idempotencyKey": idem_key},
            cookies=auth_cookies_for(col.id),
        )
        assert r_retry.status_code == 200
        assert r_retry.json() == p1

        cur.execute("SELECT ops_points_balance FROM public.staff_profiles WHERE account_id = %s", (col.id,))
        assert cur.fetchone()["ops_points_balance"] == Decimal("4.50")  # NOT deducted twice!

        # Same idempotencyKey with DIFFERENT amount -> 409!
        assert (
            client.post(
                "/api/v3/staff/payout",
                json={"amount": 1.00, "idempotencyKey": idem_key},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )

        # DEACTIVATED Technician CAN withdraw their earned 18.50 Ops Points!
        r_deact = client.post(
            "/api/v3/staff/payout",
            json={"amount": 18.50, "idempotencyKey": f"pay-deact-{uuid4().hex}"},
            cookies=auth_cookies_for(tech_deact.id),
        )
        assert r_deact.status_code == 200
        assert r_deact.json()["status"] == "PAID"
        cur.execute("SELECT ops_points_balance FROM public.staff_profiles WHERE account_id = %s", (tech_deact.id,))
        assert cur.fetchone()["ops_points_balance"] == Decimal("0.00")
