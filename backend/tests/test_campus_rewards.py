from datetime import timedelta
import json
from uuid import uuid4

from app.core import events as core_events
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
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


def _insert_reward(cur, admin_id, *, name: str, category: str = "CAFETERIA_VOUCHER", cost: int = 50, stock: int = 2, valid_days: int = 14, is_active: bool = True):
    cur.execute(
        """
        INSERT INTO public.reward_catalog_items (
          name, category, points_cost, stock_quantity, valid_days, is_active, created_by_admin_id
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s)
        RETURNING id, reward_code, version, points_cost, stock_quantity
        """,
        (name, category, cost, stock, valid_days, is_active, admin_id),
    )
    return cur.fetchone()


def test_campus_redeem_atomic_idempotency_underflow_expiry_and_points_history(isolated_api, monkeypatch):
    client, cur = isolated_api
    published: list[tuple[str, str | None]] = []
    monkeypatch.setattr(core_events.event_broker, "publish", lambda topic, form_id=None: (published.append((topic, form_id)), 1)[1])

    week_mon = _reset_clock_and_get_clean_week(cur, weeks_ahead=82)
    t_now = week_mon + timedelta(hours=10)
    set_test_clock(cur, t_now)

    with (
        temporary_auth_user(cur, role="ADMIN", full_name="Admin Reward", email=f"admr.{uuid4().hex[:6]}@gmail.com") as admin,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Rich Student", email=f"rich.{uuid4().hex[:6]}@mail.apu.edu.my") as stu,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Other Student", email=f"oth.{uuid4().hex[:6]}@mail.apu.edu.my") as other,
    ):
        # Give stu 1200 lifetime Eco-Points and 80 spendable Reward Points
        cur.execute(
            "UPDATE public.campus_user_profiles SET eco_points_total = 1200, reward_points_balance = 80 WHERE account_id = %s",
            (stu.id,),
        )
        cur.execute(
            "UPDATE public.campus_user_profiles SET eco_points_total = 500, reward_points_balance = 500 WHERE account_id = %s",
            (other.id,),
        )

        rwd_single = _insert_reward(cur, admin.id, name="Cafe RM10 Digital Pass", category="CAFETERIA_VOUCHER", cost=50, stock=1, valid_days=7)
        rwd_inactive = _insert_reward(cur, admin.id, name="Retired Bookshop Pass", category="BOOKSHOP_VOUCHER", cost=10, stock=5, valid_days=7, is_active=False)
        rwd_expensive = _insert_reward(cur, admin.id, name="Premium Workshop Pass", category="WORKSHOP_PASS", cost=200, stock=5, valid_days=30)

        cookies = auth_cookies_for(stu.id)

        # 1. Input validation -> 422; unknown reward -> 400
        for bad in (
            {"id": rwd_single["reward_code"], "expectedVersion": 0, "expectedCost": 50, "idempotencyKey": "k"},
            {"id": rwd_single["reward_code"], "expectedVersion": 1, "expectedCost": 0, "idempotencyKey": "k"},
            {"id": rwd_single["reward_code"], "expectedVersion": True, "expectedCost": 50, "idempotencyKey": "k"},
            {"id": rwd_single["reward_code"], "expectedVersion": 1, "expectedCost": 50, "idempotencyKey": "   "},
            {"id": rwd_single["reward_code"], "expectedVersion": 1, "expectedCost": 50, "idempotencyKey": "k", "extra": 1},
        ):
            assert client.post("/api/v3/campus/redeem", json=bad, cookies=cookies).status_code == 422

        assert (
            client.post(
                "/api/v3/campus/redeem",
                json={"id": "RWD-999999", "expectedVersion": 1, "expectedCost": 50, "idempotencyKey": f"miss-{uuid4().hex}"},
                cookies=cookies,
            ).status_code
            == 400
        )

        # 2. Stale version or mismatched cost -> 409
        assert (
            client.post(
                "/api/v3/campus/redeem",
                json={"id": rwd_single["reward_code"], "expectedVersion": 2, "expectedCost": 50, "idempotencyKey": f"v-{uuid4().hex}"},
                cookies=cookies,
            ).status_code
            == 409
        )
        assert (
            client.post(
                "/api/v3/campus/redeem",
                json={"id": rwd_single["reward_code"], "expectedVersion": 1, "expectedCost": 45, "idempotencyKey": f"c-{uuid4().hex}"},
                cookies=cookies,
            ).status_code
            == 409
        )

        # 3. Inactive reward or insufficient reward_points_balance (even though eco_points=1200!) -> 409
        assert (
            client.post(
                "/api/v3/campus/redeem",
                json={"id": rwd_inactive["reward_code"], "expectedVersion": 1, "expectedCost": 10, "idempotencyKey": f"inact-{uuid4().hex}"},
                cookies=cookies,
            ).status_code
            == 409
        )
        assert (
            client.post(
                "/api/v3/campus/redeem",
                json={"id": rwd_expensive["reward_code"], "expectedVersion": 1, "expectedCost": 200, "idempotencyKey": f"exp-{uuid4().hex}"},
                cookies=cookies,
            ).status_code
            == 409
        )

        # 4. Happy path redemption -> deducts reward_points_balance ONLY (eco_points stays 1200!), stock 1 -> 0, version 1 -> 2
        idem_key = f"redeem-{uuid4().hex}"
        published.clear()
        r_ok = client.post(
            "/api/v3/campus/redeem",
            json={
                "id": rwd_single["reward_code"],
                "expectedVersion": 1,
                "expectedCost": 50,
                "idempotencyKey": idem_key,
            },
            cookies=cookies,
        )
        assert r_ok.status_code == 200
        vch = r_ok.json()
        assert vch["id"].startswith("VCH-") and vch["code"] == vch["id"]
        assert vch["rewardId"] == rwd_single["reward_code"]
        assert vch["userId"] == str(stu.id)
        assert vch["name"] == "Cafe RM10 Digital Pass"
        assert vch["category"] == "CAFETERIA_VOUCHER"
        assert vch["cost"] == 50
        assert vch["status"] == "ACTIVE"
        assert ("dashboard", None) in published

        cur.execute(
            "SELECT eco_points_total, reward_points_balance FROM public.campus_user_profiles WHERE account_id = %s",
            (stu.id,),
        )
        prof = cur.fetchone()
        assert prof["eco_points_total"] == 1200  # Lifetime Eco-Points NEVER deducted!
        assert prof["reward_points_balance"] == 30

        cur.execute(
            "SELECT stock_quantity, version FROM public.reward_catalog_items WHERE id = %s",
            (rwd_single["id"],),
        )
        rwd_after = cur.fetchone()
        assert rwd_after["stock_quantity"] == 0
        assert rwd_after["version"] == 2

        # 5. Exact idempotency replay by same user returns original voucher BEFORE stock/version/balance check!
        r_replay = client.post(
            "/api/v3/campus/redeem",
            json={
                "id": rwd_single["reward_code"],
                "expectedVersion": 1,
                "expectedCost": 50,
                "idempotencyKey": idem_key,
            },
            cookies=cookies,
        )
        assert r_replay.status_code == 200
        assert r_replay.json() == vch
        # Balance & stock untouched on replay!
        cur.execute("SELECT reward_points_balance FROM public.campus_user_profiles WHERE account_id = %s", (stu.id,))
        assert cur.fetchone()["reward_points_balance"] == 30

        # Idempotency conflict: changed parameters or different principal -> 409
        assert (
            client.post(
                "/api/v3/campus/redeem",
                json={"id": rwd_single["reward_code"], "expectedVersion": 2, "expectedCost": 50, "idempotencyKey": idem_key},
                cookies=cookies,
            ).status_code
            == 409
        )
        assert (
            client.post(
                "/api/v3/campus/redeem",
                json={"id": rwd_single["reward_code"], "expectedVersion": 1, "expectedCost": 50, "idempotencyKey": idem_key},
                cookies=auth_cookies_for(other.id),
            ).status_code
            == 409
        )

        # 6. Stock underflow guard: another user trying to redeem stock=0 reward -> 409 (stock stays 0!)
        assert (
            client.post(
                "/api/v3/campus/redeem",
                json={"id": rwd_single["reward_code"], "expectedVersion": 2, "expectedCost": 50, "idempotencyKey": f"o-{uuid4().hex}"},
                cookies=auth_cookies_for(other.id),
            ).status_code
            == 409
        )
        cur.execute("SELECT stock_quantity FROM public.reward_catalog_items WHERE id = %s", (rwd_single["id"],))
        assert cur.fetchone()["stock_quantity"] == 0

        # 7. Dashboard immediately shows voucher ACTIVE, Points History delta=-50, and VOUCHER_ISSUED notification!
        d1 = client.get("/api/v3/shared/dashboard", cookies=cookies)
        assert d1.status_code == 200
        dash1 = d1.json()
        assert dash1["me"]["ecoPoints"] == 1200
        assert dash1["me"]["rewardPoints"] == 30
        assert any(v["id"] == vch["id"] and v["status"] == "ACTIVE" for v in dash1["vouchers"])
        assert any(
            l["action"] == "REWARD_POINTS_REDEEMED" and l["ref"] == vch["id"] and l["delta"] == -50
            for l in dash1["auditLogs"]
        )
        assert any(n["kind"] == "VOUCHER_ISSUED" and n.get("refId") == vch["id"] for n in dash1["notifications"])

        # 8. Advance virtual clock past valid_days (7 days + 1 min) -> voucher auto-expires to EXPIRED!
        set_test_clock(cur, t_now + timedelta(days=7, minutes=1))
        d2 = client.get("/api/v3/shared/dashboard", cookies=cookies)
        assert d2.status_code == 200
        exp_v = next(v for v in d2.json()["vouchers"] if v["id"] == vch["id"])
        assert exp_v["status"] == "EXPIRED"


def test_campus_dashboard_strict_privacy_for_recycled_items(isolated_api):
    """Verify Campus User dashboard NEVER leaks Authorized Recyclers, handoverPhoto, or RCP-RB-xxx receipts."""
    client, cur = isolated_api
    week_mon = _reset_clock_and_get_clean_week(cur, weeks_ahead=84)
    t_now = week_mon + timedelta(hours=10)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date(), created_at=t_now)
    slot = slots[0]

    with (
        temporary_auth_user(cur, role="ADMIN", full_name="Admin Priv", email=f"admp.{uuid4().hex[:6]}@gmail.com") as admin,
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Priv", email=f"colpr.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="TECHNICIAN", full_name="Tech Priv", email=f"techp.{uuid4().hex[:6]}@gmail.com") as tech,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Privacy Student", email=f"privs.{uuid4().hex[:6]}@mail.apu.edu.my") as stu,
    ):
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'COMPLETED', completed_at = %s, paused_at = NULL WHERE id = %s",
            (col.id, t_now, slot["id"]),
        )
        cur.execute(
            """
            INSERT INTO public.queue_tickets (
              booth_slot_id, ticket_code, queue_type, entry_source, campus_user_id,
              status, queue_position, skip_count, skip_lock_accumulated_ms, created_at, updated_at
            )
            VALUES (%s, 'Q001', 'NORMAL_REGISTERED', 'QR_WALK_IN', %s, 'COMPLETED', 10, 0, 0, %s, %s)
            RETURNING id
            """,
            (slot["id"], stu.id, t_now, t_now),
        )
        ticket_id = cur.fetchone()["id"]

        cur.execute(
            """
            INSERT INTO public.authorized_recyclers (name, registration_contact_info, is_active)
            VALUES ('Secret Licensed Recycler Sdn Bhd', 'DOE-SECRET-999', true)
            RETURNING id, recycler_code
            """
        )
        rec = cur.fetchone()

        cur.execute(
            """
            INSERT INTO public.recycling_batches (
              tech_id, recycler_id, handover_photo_key, item_snapshots, status,
              irreversibility_confirmed_at, submitted_at, confirmed_by_admin_id, confirmed_at
            )
            VALUES (%s, %s, 'evidence/secret-handover-proof.jpg', %s::jsonb, 'CONFIRMED', %s, %s, %s, %s)
            RETURNING id, batch_code
            """,
            (tech.id, rec["id"], json.dumps([{"id": "APC-PLACEHOLDER"}]), t_now, t_now, admin.id, t_now),
        )
        batch = cur.fetchone()

        cur.execute(
            """
            INSERT INTO public.electronic_recycle_receipts (
              receipt_code, batch_id, recycler_code_snapshot, recycler_name_snapshot,
              item_count_snapshot, total_metals_kg, total_plastics_kg, total_pcb_kg,
              total_batteries_kg, total_other_kg, total_weight_kg, status_stamp, generated_at, confirmed_at
            )
            VALUES (%s, %s, %s, 'Secret Licensed Recycler Sdn Bhd', 1, 1.00, 0.50, 0.25, 0.25, 0.00, 2.00, 'CONFIRMED', %s, %s)
            """,
            (f"RCP-{batch['batch_code']}", batch["id"], rec["recycler_code"], t_now, t_now),
        )

        cur.execute(
            """
            INSERT INTO public.ewaste_items (
              booth_slot_id, queue_ticket_id, donor_account_id, collected_by_collector_id,
              owner_tech_id, disposed_by_tech_id, batch_id, category, size_tier,
              model_description, is_hazardous, intake_photo_key, status,
              initial_weight_kg, actual_weight_kg, data_wipe_status, disposition,
              collected_at, received_by_tech_at, sla_due_at, sla_evaluated, sla_met,
              sla_evaluated_at, disposed_at, recycled_at
            )
            VALUES (
              %s, %s, %s, %s, %s, %s, %s, 'LAPTOP', 'MEDIUM', 'Old ThinkPad', false,
              'evidence/intake-public.jpg', 'RECYCLED', 2.00, 2.00, 'DATA_WIPED', 'DIRECT_RECYCLE',
              %s, %s, %s, true, true, %s, %s, %s
            )
            RETURNING item_code
            """,
            (
                slot["id"], ticket_id, stu.id, col.id, tech.id, tech.id, batch["id"],
                t_now, t_now, t_now + timedelta(hours=120), t_now, t_now, t_now,
            ),
        )
        item_code = cur.fetchone()["item_code"]

        dash = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(stu.id))
        assert dash.status_code == 200
        raw_text = dash.text
        data = dash.json()

        # Private recycling details MUST NEVER appear anywhere in Campus User payload!
        assert "Secret Licensed Recycler Sdn Bhd" not in raw_text
        assert rec["recycler_code"] not in raw_text
        assert "secret-handover-proof.jpg" not in raw_text
        assert f"RCP-{batch['batch_code']}" not in raw_text
        assert batch["batch_code"] not in raw_text
        assert data["batches"] == []
        assert data["handovers"] == []
        assert data["settings"] is None

        recycled_item = next(i for i in data["items"] if i["id"] == item_code)
        assert recycled_item["status"] == "RECYCLED"
        assert recycled_item["collectorId"] is None
        assert recycled_item["ownerTechId"] is None
        assert recycled_item["batchId"] is None
        assert recycled_item["materials"] is None
        assert recycled_item["slaOutcome"] is None
        assert recycled_item["settledOpsPoints"] == 0.0
