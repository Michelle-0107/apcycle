from fastapi import APIRouter, Depends, Response, status

from app.core.auth import SessionActor, require_active_collector
from app.core.events import publish_invalidation
from app.db.pool import db_tx
from app.schemas.collector import DropSlotRequest, SlotIdRequest
from app.services.collector.schedule import claim_slot, confirm_opening, open_booth, request_drop
from app.services.shared.deadlines import run_deadlines_tx

router = APIRouter(prefix="/api/v3/collector", tags=["collector"])


@router.post("/claim", status_code=status.HTTP_204_NO_CONTENT)
def post_claim_slot(
    body: SlotIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        claim_slot(cur, actor, body.id)
    publish_invalidation("dashboard")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/drop", status_code=status.HTTP_204_NO_CONTENT)
def post_drop_slot(
    body: DropSlotRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        request_drop(cur, actor, body.id, body.reason)
    publish_invalidation("dashboard")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/confirmOpening", status_code=status.HTTP_204_NO_CONTENT)
def post_confirm_opening(
    body: SlotIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        confirm_opening(cur, actor, body.id)
    publish_invalidation("dashboard")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/open", status_code=status.HTTP_204_NO_CONTENT)
def post_open_booth(
    body: SlotIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        open_booth(cur, actor, body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
