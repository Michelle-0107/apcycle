from typing import Any, Literal

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from fastapi.responses import StreamingResponse

from app.core.auth import (
    SessionActor,
    create_guest_token,
    get_optional_actor,
    require_active_actor,
    require_authenticated,
    require_evidence_uploader,
    require_payout_staff,
    set_guest_cookie,
    verify_guest_token,
)
from app.core.config import get_settings
from app.core.errors import ApiError
from app.core.events import event_broker, publish_invalidation
from app.core.r2 import MAX_EVIDENCE_BYTES, upload_evidence_bytes
from app.db.pool import db_readonly, db_snapshot, db_tx
from app.services.admin.commands import require_admin
from app.services.admin.dashboard import admin_dashboard
from app.services.admin.host import check_write_request
from app.services.admin.postgres_commands import CommandStore, ReadTransaction
from app.services.admin.notifications import mark_read, read_target
from app.schemas.common import EvidenceOut, PayoutOut
from app.services.collector.photos import resolve_authorized_form
from app.services.shared.dashboard import (
    build_booth_status,
    build_shared_dashboard,
    parse_and_mark_notifications_read,
)
from app.services.shared.deadlines import run_deadlines_tx
from app.services.shared.guest import (
    GuestJoinRequest,
    get_guest_ticket,
    join_guest_queue,
    leave_guest_queue,
)
from app.services.shared.payouts import StaffPayoutRequest, execute_staff_payout

router = APIRouter(prefix="/api/v3", tags=["shared"])


@router.get("/guest/booth")
def get_public_guest_booth() -> dict[str, Any]:
    run_deadlines_tx()
    with db_tx() as cur:
        booth_status, _slot = build_booth_status(cur)
    return booth_status


@router.get("/guest/ticket")
def get_public_guest_ticket(request: Request) -> dict[str, Any] | None:
    run_deadlines_tx()
    guest_sid = verify_guest_token(request.cookies.get(get_settings().GUEST_COOKIE_NAME))
    with db_tx() as cur:
        return get_guest_ticket(cur, guest_sid)


@router.post("/guest/join")
def post_public_guest_join(
    body: GuestJoinRequest,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    run_deadlines_tx()
    guest_sid = verify_guest_token(request.cookies.get(get_settings().GUEST_COOKIE_NAME))
    with db_tx() as cur:
        session_id, dto = join_guest_queue(cur, guest_session_id=guest_sid, code=body.code)
    set_guest_cookie(response, create_guest_token(session_id))
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return dto


@router.post("/guest/leave", status_code=status.HTTP_204_NO_CONTENT)
def post_public_guest_leave(request: Request) -> Response:
    run_deadlines_tx()
    guest_sid = verify_guest_token(request.cookies.get(get_settings().GUEST_COOKIE_NAME))
    with db_tx() as cur:
        leave_guest_queue(cur, guest_sid)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/shared/dashboard")
def get_shared_dashboard(
    request: Request,
    response: Response,
    actor: SessionActor = Depends(require_authenticated),
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "private, no-store"
    if actor.role == "ADMIN" and actor.status != "ACTIVE":
        raise ApiError(403, "Active admin required.")
    run_deadlines_tx()
    if actor.role == "ADMIN":
        # Authorize and materialize against the same snapshot, then release it before R2 I/O.
        with db_snapshot() as cur:
            tx = ReadTransaction(cur)
            uid = require_admin(tx, str(actor.id))
            snapshot = tx.dashboard_scope(uid)
        return admin_dashboard(snapshot, uid, request.app.state.admin_images)
    with db_tx() as cur:
        return build_shared_dashboard(cur, actor)


@router.post("/shared/read", status_code=status.HTTP_204_NO_CONTENT)
async def post_shared_read(
    request: Request,
    actor: SessionActor = Depends(require_active_actor),
) -> Response:
    if actor.role == "ADMIN":
        check_write_request(request, get_settings().cors_origin_list)
        target = await read_target(request)
        store = CommandStore(db_tx=db_tx, publish=publish_invalidation)
        store.run(lambda tx: mark_read(tx, str(actor.id), target), None)
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    raw_body = await request.body()
    with db_tx() as cur:
        parse_and_mark_notifications_read(cur, actor, raw_body)
    publish_invalidation("dashboard")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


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
