from typing import Literal

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile
from fastapi.responses import StreamingResponse

from app.core.auth import (
    SessionActor,
    get_optional_actor,
    require_evidence_uploader,
    require_payout_staff,
)
from app.core.errors import ApiError
from app.core.events import event_broker, publish_invalidation
from app.core.r2 import MAX_EVIDENCE_BYTES, upload_evidence_bytes
from app.db.pool import db_readonly, db_tx
from app.schemas.common import EvidenceOut, PayoutOut
from app.services.collector.photos import resolve_authorized_form
from app.services.shared.payouts import StaffPayoutRequest, execute_staff_payout

router = APIRouter(prefix="/api/v3", tags=["shared"])


@router.post("/uploads/evidence", response_model=EvidenceOut)
async def post_upload_evidence(
    file: UploadFile = File(...),
    actor: SessionActor = Depends(require_evidence_uploader),
) -> EvidenceOut:
    # Read at most MAX_EVIDENCE_BYTES + 1 bytes to prevent oversized uploads exhausting RAM
    raw_bytes = await file.read(MAX_EVIDENCE_BYTES + 1)
    uploaded = upload_evidence_bytes(raw_bytes, uploader_id=actor.id, folder="evidence")
    return EvidenceOut(key=str(uploaded["key"]), url=str(uploaded["url"]))


@router.get("/events")
async def get_realtime_events(
    request: Request,
    topic: Literal["dashboard", "guest", "pending-photo"] = Query(...),
    formId: str | None = Query(default=None),
) -> StreamingResponse:
    clean_form_id: str | None = None

    if topic == "dashboard":
        actor = get_optional_actor(request)
        if actor is None:
            raise ApiError(403, "Sign in to subscribe to dashboard updates.")
    elif topic == "pending-photo":
        actor = get_optional_actor(request)
        if actor is None or actor.role != "COLLECTOR" or actor.status != "ACTIVE":
            raise ApiError(403, "Active collector access required for pending-photo events.")
        if not formId or not formId.strip():
            raise ApiError(422, "formId is required for pending-photo events.")
        clean_form_id = formId.strip()
        with db_readonly() as cur:
            resolve_authorized_form(cur, actor, clean_form_id)
    else:
        # topic == "guest": open to guest browsers (with or without guest cookie) and signed-in users
        pass

    return StreamingResponse(
        event_broker.subscribe(topic, form_id=clean_form_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/staff/payout", response_model=PayoutOut)
def post_staff_payout(
    body: StaffPayoutRequest,
    actor: SessionActor = Depends(require_payout_staff),
) -> PayoutOut:
    with db_tx() as cur:
        payout = execute_staff_payout(
            cur,
            actor,
            amount=body.amount,
            idempotency_key=body.idempotencyKey,
        )
    publish_invalidation("dashboard")
    return payout
