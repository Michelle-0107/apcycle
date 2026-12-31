from fastapi import APIRouter, Depends, Response, status

from app.core.auth import SessionActor, require_active_collector
from app.core.events import publish_invalidation
from app.db.pool import db_tx
from app.schemas.collector import (
    DirectWalkInRequest,
    DropSlotRequest,
    SlotIdRequest,
    TicketIdRequest,
)
from app.services.collector.queue import (
    call_ticket,
    pause_booth,
    resume_booth,
    serve_ticket,
    skip_ticket,
    start_direct_walkin,
)
from app.services.collector.schedule import claim_slot, confirm_opening, open_booth, request_drop
from app.services.shared.deadlines import run_deadlines_tx

router = APIRouter(prefix="/api/v3/collector", tags=["collector"])


# ---------------------------------------------------------------------------
# Phase 1: Weekly Schedule, Drop Requests & Pre-Shift Booth Opening
# ---------------------------------------------------------------------------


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


# ---------------------------------------------------------------------------
# Phase 2: Live Booth & Queue Controls
# ---------------------------------------------------------------------------


@router.post("/pause", status_code=status.HTTP_204_NO_CONTENT)
def post_pause_booth(
    body: SlotIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        pause_booth(cur, actor, body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/resume", status_code=status.HTTP_204_NO_CONTENT)
def post_resume_booth(
    body: SlotIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        resume_booth(cur, actor, body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/call", status_code=status.HTTP_204_NO_CONTENT)
def post_call_ticket(
    body: TicketIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        call_ticket(cur, actor, body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/skip", status_code=status.HTTP_204_NO_CONTENT)
def post_skip_ticket(
    body: TicketIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        skip_ticket(cur, actor, body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/serve", status_code=status.HTTP_204_NO_CONTENT)
def post_serve_ticket(
    body: TicketIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        serve_ticket(cur, actor, body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/direct", status_code=status.HTTP_204_NO_CONTENT)
def post_direct_walkin(
    body: DirectWalkInRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        start_direct_walkin(cur, actor, visitor=body.visitor, override=body.override)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
