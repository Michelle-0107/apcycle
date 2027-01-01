from datetime import timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from app.core import r2
from app.core.config import get_settings
from app.main import create_app
from app.services.collector.handover import compute_slot_handover_revision
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
    create_priority_booking,
    future_monday_myt,
    set_test_clock,
    temporary_auth_user,
)

EXPECTED_ROUTES: set[tuple[str, str]] = {
    ("GET", "/health"),
    # Virtual Clock (5)
    ("GET", "/api/v3/clock/status"),
    ("POST", "/api/v3/clock/set"),
    ("POST", "/api/v3/clock/shift"),
    ("POST", "/api/v3/clock/jump"),
    ("POST", "/api/v3/clock/reset"),
    # Auth (9)
    ("GET", "/api/v3/auth/session"),
    ("POST", "/api/v3/auth/login"),
    ("POST", "/api/v3/auth/logout"),
    ("POST", "/api/v3/auth/register"),
    ("POST", "/api/v3/auth/resendVerification"),
    ("POST", "/api/v3/auth/verifyEmail"),
    ("POST", "/api/v3/auth/activate"),
    ("POST", "/api/v3/auth/recover"),
    ("POST", "/api/v3/auth/resetPassword"),
    # Shared & Guest Queue (9)
    ("GET", "/api/v3/guest/booth"),
    ("GET", "/api/v3/guest/ticket"),
    ("POST", "/api/v3/guest/join"),
    ("POST", "/api/v3/guest/leave"),
    ("GET", "/api/v3/shared/dashboard"),
    ("POST", "/api/v3/shared/read"),
    ("POST", "/api/v3/uploads/evidence"),
    ("GET", "/api/v3/events"),
    ("POST", "/api/v3/staff/payout"),
    # Collector Phase 1 (4)
    ("POST", "/api/v3/collector/claim"),
    ("POST", "/api/v3/collector/drop"),
    ("POST", "/api/v3/collector/confirmOpening"),
    ("POST", "/api/v3/collector/open"),
    # Collector Phase 2 (6)
    ("POST", "/api/v3/collector/pause"),
    ("POST", "/api/v3/collector/resume"),
    ("POST", "/api/v3/collector/call"),
    ("POST", "/api/v3/collector/skip"),
    ("POST", "/api/v3/collector/serve"),
    ("POST", "/api/v3/collector/direct"),
    # Collector Phase 3 (3)
    ("GET", "/api/v3/collector/getPendingPhoto"),
    ("POST", "/api/v3/collector/uploadPendingPhoto"),
    ("POST", "/api/v3/collector/clearPendingPhoto"),
    # Collector Phase 4 (6)
    ("POST", "/api/v3/collector/accept"),
    ("POST", "/api/v3/collector/reject"),
    ("POST", "/api/v3/collector/missing"),
    ("POST", "/api/v3/collector/completeVisitAndCallNext"),
    ("POST", "/api/v3/collector/finish"),
    ("POST", "/api/v3/collector/edit"),
    # Collector Phase 5 (2)
    ("POST", "/api/v3/collector/handover"),
    ("POST", "/api/v3/collector/cancelHandover"),
}


def _owned_photo(actor_id: UUID) -> str:
    key = f"evidence/{actor_id}/{uuid4().hex}.png"
    r2.register_uploaded_object(key, mime_type="image/png", size_bytes=12345, uploader_id=actor_id)
    return f"{get_settings().r2_public_base}/{key}"


def test_all_21_collector_and_3_shared_routes_and_strict_cors(client):
    app = create_app()
    schema = app.openapi()
    registered: set[tuple[str, str]] = set()
    for path, operations in schema["paths"].items():
        for method in operations:
            upper = method.upper()
            if upper in ("GET", "POST"):
                registered.add((upper, path))

    missing = EXPECTED_ROUTES - registered
    assert not missing, f"Missing expected API contract routes: {sorted(missing)}"

    # Strict CORS check: allowed local Vite origin gets credentials=true; evil origin rejected
    allowed_origin = get_settings().cors_origin_list[0]
    ok_cors = client.options(
        "/api/v3/collector/claim",
        headers={
            "Origin": allowed_origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )
    assert ok_cors.status_code == 200
    assert ok_cors.headers.get("access-control-allow-origin") == allowed_origin
    assert ok_cors.headers.get("access-control-allow-credentials") == "true"

    bad_cors = client.options(
        "/api/v3/collector/claim",
        headers={
            "Origin": "https://evil.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert bad_cors.headers.get("access-control-allow-origin") is None


def test_full_collector_shift_lifecycle_end_to_end(isolated_api):
    """Single continuous lifecycle from next-week claim -> open -> queue -> intake -> edit -> handover -> payout."""
    client, cur = isolated_api
    # Isolate from any live seeded technicians inside this rolled-back test transaction
    cur.execute("UPDATE public.accounts SET status = 'DEACTIVATED' WHERE role = 'TECHNICIAN' AND status = 'ACTIVE'")
    cur_mon = future_monday_myt(cur, weeks_ahead=42)
    next_mon = cur_mon + timedelta(days=7)

    # 1. Wednesday of current week: claim Monday 09:00-11:00 slot for next week
    set_test_clock(cur, cur_mon + timedelta(days=2, hours=10))
    _, next_slots = ensure_weekly_roster_and_slots(cur, next_mon.date())
    slot = next_slots[0]  # Mon 09:00-11:00 MYT

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="E2E Collector", email=f"e2ec.{uuid4().hex[:6]}@gmail.com", deposit_stake_pts=75, ops_points_balance=0.0) as col,
        temporary_auth_user(cur, role="TECHNICIAN", full_name="E2E Tech", email=f"e2et.{uuid4().hex[:6]}@gmail.com") as tech,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="E2E Prio Student", email=f"e2ep.{uuid4().hex[:6]}@mail.apu.edu.my") as d_prio,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="E2E Normal Staff", email=f"e2en.{uuid4().hex[:6]}@apu.edu.my") as d_norm,
    ):
        assert client.post("/api/v3/collector/claim", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204

        # Campus user books B001 with 3 declarations
        bkg = create_priority_booking(cur, campus_user_id=d_prio.id, booth_slot_id=slot["id"], priority_ticket_code="B001")
        dec1 = bkg["declared"]["declared_code"]
        cur.execute(
            """
            INSERT INTO public.declared_booking_items (priority_booking_id, category, size_tier, model_description)
            VALUES (%s, 'CHARGER_CABLE', 'SMALL', 'Cardboard Box'),
                   (%s, 'PERIPHERAL', 'SMALL', 'Missing Mouse')
            RETURNING declared_code
            """,
            (bkg["id"], bkg["id"]),
        )
        dec2, dec3 = [r["declared_code"] for r in cur.fetchall()]

        # 2. Monday 08:00 MYT (T-60 min): confirm opening
        set_test_clock(cur, next_mon + timedelta(hours=8))
        assert client.post("/api/v3/collector/confirmOpening", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204

        # 3. Monday 09:02 MYT (T+2 min): open booth -> B001 materialized
        t_cur = next_mon + timedelta(hours=9, minutes=2)
        set_test_clock(cur, t_cur)
        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204

        # Add walk-in ticket Q001 behind B001
        cur.execute(
            """
            INSERT INTO public.queue_tickets (
              booth_slot_id, ticket_code, queue_type, entry_source,
              campus_user_id, status, queue_position, skip_count, skip_lock_accumulated_ms
            )
            VALUES (%s, 'Q001', 'NORMAL_REGISTERED', 'QR_WALK_IN', %s, 'WAITING', 20.0000, 0, 0)
            RETURNING id
            """,
            (slot["id"], d_norm.id),
        )
        q1_id = str(cur.fetchone()["id"])
        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'B001'", (slot["id"],))
        b1_id = str(cur.fetchone()["id"])

        # 4. Pause & resume booth, then call & serve B001
        assert client.post("/api/v3/collector/pause", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/resume", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/call", json={"id": b1_id}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/serve", json={"id": b1_id}, cookies=auth_cookies_for(col.id)).status_code == 204

        # 5. Phone photo sync on dec1 -> accept hazardous item (APC-...) -> reject dec2 -> missing dec3
        p1 = _owned_photo(col.id)
        sync_res = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={"formId": dec1, "photo": p1, "expectedVersion": 0},
            cookies=auth_cookies_for(col.id),
        )
        assert sync_res.status_code == 200 and sync_res.json()["version"] == 1

        acc1 = client.post(
            "/api/v3/collector/accept",
            json={
                "id": b1_id,
                "declaration": dec1,
                "device": {"category": "BATTERY_POWERBANK", "sizeTier": "SMALL", "model": "Swollen Pack", "isHazardous": True, "photo": p1},
                "expectedVersion": 1,
            },
            cookies=auth_cookies_for(col.id),
        )
        assert acc1.status_code == 200
        item1_code = acc1.json()["id"]

        assert (
            client.post(
                "/api/v3/collector/reject",
                json={
                    "id": b1_id,
                    "declaration": dec2,
                    "reason": "CARDBOARD_PAPER_BOX",
                    "notes": "Empty shipping carton",
                    "photo": _owned_photo(col.id),
                    "expectedVersion": 0,
                },
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )
        assert (
            client.post(
                "/api/v3/collector/missing",
                json={"id": b1_id, "declaration": dec3, "expectedVersion": 0},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # 6. Complete Priority visit & atomically call Q001
        assert client.post("/api/v3/collector/completeVisitAndCallNext", json={"id": b1_id}, cookies=auth_cookies_for(col.id)).status_code == 204

        # 7. Skip Q001 after 61s (1/2 -> SKIPPED), then call & serve Q001, accept 1 normal laptop
        t_cur += timedelta(seconds=61)
        set_test_clock(cur, t_cur)
        assert client.post("/api/v3/collector/skip", json={"id": q1_id}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/call", json={"id": q1_id}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/serve", json={"id": q1_id}, cookies=auth_cookies_for(col.id)).status_code == 204

        p2 = _owned_photo(col.id)
        acc2 = client.post(
            "/api/v3/collector/accept",
            json={
                "id": q1_id,
                "device": {"category": "LAPTOP", "sizeTier": "MEDIUM", "model": "ThinkPad T14", "isHazardous": False, "photo": p2},
                "expectedVersion": 0,
            },
            cookies=auth_cookies_for(col.id),
        )
        assert acc2.status_code == 200
        item2_code = acc2.json()["id"]

        # 8. Advance past T+2h (11:05 MYT) and finish Q001 -> AUTO SHIFT-END + +30 Ops Points!
        set_test_clock(cur, next_mon + timedelta(hours=11, minutes=5))
        assert client.post("/api/v3/collector/finish", json={"id": q1_id}, cookies=auth_cookies_for(col.id)).status_code == 204

        cur.execute("SELECT status::text AS status FROM public.booth_slots WHERE id = %s", (slot["id"],))
        assert cur.fetchone()["status"] == "COMPLETED"
        cur.execute("SELECT ops_points_balance FROM public.staff_profiles WHERE account_id = %s", (col.id,))
        assert cur.fetchone()["ops_points_balance"] == Decimal("30.00")

        # 9. Pre-handover edit on item2 (keeping existing photo) -> bumps handoverRevision
        assert (
            client.post(
                "/api/v3/collector/edit",
                json={
                    "id": item2_code,
                    "device": {"category": "LAPTOP", "sizeTier": "MEDIUM", "model": "ThinkPad T14 Gen 3", "isHazardous": False, "photo": p2},
                    "reason": "Added exact generation label",
                    "expectedVersion": 0,
                },
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 204
        )

        # 10. Submit handover -> cancel -> re-submit with incremented revision!
        rev_before = compute_slot_handover_revision(cur, slot["id"])
        h1 = client.post(
            "/api/v3/collector/handover",
            json={"slotId": slot["slot_code"], "ids": [item1_code, item2_code], "placementConfirmed": True, "expectedRevision": rev_before},
            cookies=auth_cookies_for(col.id),
        )
        assert h1.status_code == 200 and h1.json()["assignedTechId"] == str(tech.id)
        h1_code = h1.json()["id"]

        assert client.post("/api/v3/collector/cancelHandover", json={"id": h1_code}, cookies=auth_cookies_for(col.id)).status_code == 204

        rev_after_cancel = compute_slot_handover_revision(cur, slot["id"])
        assert rev_after_cancel > rev_before
        h2 = client.post(
            "/api/v3/collector/handover",
            json={"slotId": slot["slot_code"], "ids": [item1_code, item2_code], "placementConfirmed": True, "expectedRevision": rev_after_cancel},
            cookies=auth_cookies_for(col.id),
        )
        assert h2.status_code == 200 and h2.json()["status"] == "AWAITING"

        # 11. Withdraw 20.00 Ops Points (1 pt = RM 1.00) with idempotent retry!
        idem = f"e2e-pay-{uuid4().hex}"
        pay1 = client.post("/api/v3/staff/payout", json={"amount": 20.0, "idempotencyKey": idem}, cookies=auth_cookies_for(col.id))
        pay2 = client.post("/api/v3/staff/payout", json={"amount": 20.0, "idempotencyKey": idem}, cookies=auth_cookies_for(col.id))
        assert pay1.status_code == 200 and pay2.status_code == 200
        assert pay1.json() == pay2.json()
        assert pay1.json()["id"].startswith("PAY-")
        assert pay1.json()["status"] == "PAID"

        cur.execute("SELECT ops_points_balance, deposit_stake_pts FROM public.staff_profiles WHERE account_id = %s", (col.id,))
        final_prof = cur.fetchone()
        assert final_prof["ops_points_balance"] == Decimal("10.00")
        assert final_prof["deposit_stake_pts"] == 75
