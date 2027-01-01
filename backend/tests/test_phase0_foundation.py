import asyncio
from datetime import date, datetime, timedelta
from io import BytesIO
from uuid import uuid4

from fastapi import Depends
from fastapi.testclient import TestClient
from PIL import Image
import pytest

from app.core.audit import create_notification, log_audit
from app.core.auth import (
    SessionActor,
    create_guest_token,
    create_session_token,
    load_actor_by_id,
    require_active_collector,
    verify_guest_token,
    verify_session_token,
)
from app.core.config import get_settings
from app.core.errors import ApiError
from app.core.events import EventBroker
from app.core.r2 import (
    extract_storage_key,
    is_valid_evidence_url,
    storage_key_to_url,
    validate_evidence_image,
)
from app.db.clock import (
    MYT,
    app_now,
    before_booking_cutoff,
    claim_limit,
    myt_booking_cutoff_at,
    myt_empty_slot_snapshot_at,
    myt_roster_lock_at,
    myt_week_start,
    to_iso,
)
from app.db.pool import fetch_by_id_or_code
from app.main import create_app
from app.schemas.common import HandoverOut, ItemOut, PendingPhotoOut, StrictModel
from tests.conftest import temporary_auth_user


def _make_image_bytes(width: int, height: int, fmt: str = "JPEG") -> bytes:
    buf = BytesIO()
    img = Image.new("RGB", (width, height), color=(34, 139, 34))
    img.save(buf, format=fmt)
    return buf.getvalue()


def test_config_and_health(client: TestClient) -> None:
    settings = get_settings()
    assert settings.DATABASE_URL.startswith("postgresql://")
    assert settings.SUPABASE_URL.startswith("https://")
    assert settings.SESSION_SECRET
    assert "*" not in settings.cors_origin_list

    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_live_db_app_now_and_rollback_isolation(rollback_cursor) -> None:
    now_dt = app_now(rollback_cursor)
    assert now_dt.tzinfo == MYT
    iso_str = to_iso(now_dt)
    assert iso_str is not None and iso_str.endswith("+08:00")

    with temporary_auth_user(
        rollback_cursor,
        role="COLLECTOR",
        full_name="Phase0 Collector",
        email=f"phase0.{uuid4().hex[:8]}@example.com",
    ) as actor:
        loaded = load_actor_by_id(rollback_cursor, actor.id)
        assert loaded is not None
        assert loaded.role == "COLLECTOR"
        assert loaded.deposit_stake_pts == 75
        assert loaded.account_code.startswith("ACC-")

        by_code = fetch_by_id_or_code(rollback_cursor, "accounts", actor.account_code)
        by_uuid = fetch_by_id_or_code(rollback_cursor, "accounts", str(actor.id))
        assert by_code is not None and by_uuid is not None
        assert by_code["id"] == by_uuid["id"] == actor.id

        log_code = log_audit(
            rollback_cursor,
            actor_account_id=actor.id,
            actor_role="COLLECTOR",
            event_type="PHASE0_TEST",
            target_entity_type="ACCOUNT",
            target_entity_id=actor.id,
            target_record_code=actor.account_code,
        )
        assert log_code.startswith("LOG-")

        notif_id = create_notification(
            rollback_cursor,
            recipient_account_id=actor.id,
            notification_type="STAKE_RESET",
            category="ACCOUNTS_REWARDS",
            title="Test",
            message="Phase 0 notification test",
            target_url="/collector/payouts",
            ref_id=actor.account_code,
        )
        assert notif_id is not None

        with pytest.raises(ValueError):
            create_notification(
                rollback_cursor,
                recipient_account_id=actor.id,
                notification_type="CALLED",
                category="OPERATIONS",
                title="Blocked",
                message="Must never store live queue push",
            )


def test_session_and_guest_cookie_tokens() -> None:
    uid = uuid4()
    tok = create_session_token(uid)
    assert verify_session_token(tok) == uid
    assert verify_guest_token(tok) is None  # cross-kind rejected

    tampered = tok[:-2] + ("AA" if not tok.endswith("AA") else "BB")
    assert verify_session_token(tampered) is None

    gid = uuid4()
    gtok = create_guest_token(gid)
    assert verify_guest_token(gtok) == gid
    assert verify_session_token(gtok) is None


def test_role_guard_and_strict_422_error_shape() -> None:
    app = create_app()

    class _DemoIn(StrictModel):
        id: str

    @app.post("/api/v3/collector/_phase0_probe")
    def _probe(body: _DemoIn, actor: SessionActor = Depends(require_active_collector)):
        return {"id": body.id, "collector": str(actor.id)}

    @app.get("/api/v3/collector/_phase0_err")
    def _err():
        raise ApiError(409, "Photo version mismatch.", code="PHOTO_VERSION_CONFLICT")

    with TestClient(app) as tc:
        # Unauthenticated -> 403 (auth runs before revealing schema validation details)
        r_unauth = tc.post("/api/v3/collector/_phase0_probe", json={"id": "SLT-0001"})
        assert r_unauth.status_code == 403
        assert "message" in r_unauth.json()

        # Authenticated Collector: valid body -> 200, unexpected extra field -> 422
        fake_actor = SessionActor(
            id=uuid4(),
            account_code="ACC-2026-000001",
            role="COLLECTOR",
            full_name="Test Collector",
            email="collector@example.com",
            status="ACTIVE",
            deposit_stake_pts=75,
            ops_points_balance=None,
        )
        app.dependency_overrides[require_active_collector] = lambda: fake_actor

        r_ok = tc.post("/api/v3/collector/_phase0_probe", json={"id": "SLT-0001"})
        assert r_ok.status_code == 200
        assert r_ok.json()["id"] == "SLT-0001"

        r_extra = tc.post("/api/v3/collector/_phase0_probe", json={"id": "SLT-0001", "hack": 1})
        assert r_extra.status_code == 422
        assert "Unexpected field" in r_extra.json()["message"]

        # ApiError -> exact contract JSON
        r_err = tc.get("/api/v3/collector/_phase0_err")
        assert r_err.status_code == 409
        assert r_err.json() == {"message": "Photo version mismatch.", "code": "PHOTO_VERSION_CONFLICT"}


def test_myt_clock_and_claim_cap_helpers() -> None:
    # Wed 23 Dec 2026 10:00 MYT -> Mon 21 Dec 2026
    wed = datetime(2026, 12, 23, 10, 0, tzinfo=MYT)
    wk = myt_week_start(wed)
    assert wk == date(2026, 12, 21)
    assert myt_empty_slot_snapshot_at(wk) == datetime(2026, 12, 19, 23, 59, tzinfo=MYT)
    assert myt_roster_lock_at(wk) == datetime(2026, 12, 20, 0, 0, tzinfo=MYT)

    slot_start = datetime(2026, 12, 23, 9, 0, tzinfo=MYT)
    cutoff = myt_booking_cutoff_at(slot_start)
    assert cutoff == datetime(2026, 12, 22, 23, 59, tzinfo=MYT)
    assert before_booking_cutoff(cutoff - timedelta(seconds=1), slot_start) is True
    assert before_booking_cutoff(cutoff, slot_start) is False

    assert claim_limit(75) == 3
    assert claim_limit(50) == 2
    assert claim_limit(25) == 1
    assert claim_limit(24) == 0
    assert claim_limit(0) == 0
    assert claim_limit(None) == 0


def test_r2_image_validator_and_url_helpers() -> None:
    ok_jpg = _make_image_bytes(1400, 1050, "JPEG")
    mime, ext, w, h = validate_evidence_image(ok_jpg)
    assert (mime, ext, w, h) == ("image/jpeg", "jpg", 1400, 1050)

    ok_webp = _make_image_bytes(1280, 720, "WEBP")
    assert validate_evidence_image(ok_webp)[0] == "image/webp"

    # Too small (< 1280px)
    with pytest.raises(ApiError) as e_small:
        validate_evidence_image(_make_image_bytes(800, 600, "JPEG"))
    assert e_small.value.status_code == 422

    # Too big (> 1600px)
    with pytest.raises(ApiError) as e_big:
        validate_evidence_image(_make_image_bytes(1800, 1200, "JPEG"))
    assert e_big.value.status_code == 422

    # Non-image payload
    with pytest.raises(ApiError) as e_bad:
        validate_evidence_image(b"%PDF-1.4 fake pdf")
    assert e_bad.value.status_code == 422

    assert is_valid_evidence_url("https://assets.apcycle.tech/evidence/u1/a.jpg") is True
    assert is_valid_evidence_url("http://assets.apcycle.tech/evidence/u1/a.jpg") is False
    key = extract_storage_key("https://assets.apcycle.tech/evidence/u1/a.jpg")
    assert key == "evidence/u1/a.jpg"
    assert storage_key_to_url(key) == "https://assets.apcycle.tech/evidence/u1/a.jpg"


def test_contract_dto_none_vs_undefined_serialization() -> None:
    h = HandoverOut(
        id="HND-201",
        origin="COLLECTOR",
        slotId="SLT-7832",
        collectorId=str(uuid4()),
        assignedTechId=str(uuid4()),
        status="AWAITING",
        submittedAt="2026-12-30T10:00:00+08:00",
        confirmedAt=None,
        items=["APC-000101"],
    ).model_dump()
    # Explicit null preserved for confirmedAt, while ADMIN_REASSIGN-only fields omitted!
    assert "confirmedAt" in h and h["confirmedAt"] is None
    assert "sourceAccountCode" not in h
    assert "sourceDisplayName" not in h
    assert "reassignmentReason" not in h

    p = PendingPhotoOut(formId="ticket-1", version=0, url=None, updatedAt=None).model_dump()
    assert p == {"formId": "ticket-1", "version": 0, "url": None, "updatedAt": None}
    assert "savedUrl" not in p

    item = ItemOut(
        id="APC-000101",
        category="LAPTOP",
        sizeTier="MEDIUM",
        model="ThinkPad T14",
        isHazardous=False,
        photo="https://assets.apcycle.tech/evidence/a.jpg",
        donorUserId=None,
        collectorId=str(uuid4()),
        ticketId=str(uuid4()),
        createdAt="2026-12-30T10:00:00+08:00",
        status="RECEIVED",
        handoverId=None,
        ownerTechId=None,
        initialWeightKg=None,
        actualWeightKg=None,
        slaDueAt=None,
        dataWipeStatus="PENDING",
        tracks=[],
        batchId=None,
        materials=None,
        activeRepairTrack=None,
        outcome=None,
        slaEvaluated=False,
        slaOutcome=None,
        disposedAt=None,
        settledEcoPoints=0,
        settledRewardPoints=0,
        settledOpsPoints=0,
    ).model_dump()
    assert "donorName" not in item
    assert item["initialWeightKg"] is None


def test_event_broker_pubsub() -> None:
    broker = EventBroker()

    async def _run() -> list[str]:
        received: list[str] = []
        gen = broker.subscribe("pending-photo", "DEC-101", heartbeat_seconds=5.0)
        first = await anext(gen)
        received.append(first)
        delivered = broker.publish("pending-photo", "DEC-101")
        assert delivered == 1
        second = await anext(gen)
        received.append(second)
        await gen.aclose()
        return received

    chunks = asyncio.run(_run())
    assert chunks[0] == ": connected\n\n"
    assert "event: invalidate" in chunks[1]
    assert "DEC-101" in chunks[1]
