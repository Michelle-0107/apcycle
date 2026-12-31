from fastapi import APIRouter, Depends, Query, Response, status

from app.core.auth import SessionActor, require_active_collector
from app.core.events import publish_invalidation
from app.db.pool import db_tx
from app.schemas.collector import (
    AcceptItemRequest,
    ClearPendingPhotoRequest,
    DirectWalkInRequest,
    DropSlotRequest,
    EditItemRequest,
    HandoverIdRequest,
    MissingDeclarationRequest,
    RejectItemRequest,
    SlotIdRequest,
    SubmitHandoverRequest,
    TicketIdRequest,
    UploadPendingPhotoRequest,
)
from app.schemas.common import HandoverOut, ItemOut, PendingPhotoOut
from app.services.collector.handover import cancel_handover, submit_handover
from app.services.collector.intake import (
    accept_item,
    complete_visit_and_call_next,
    edit_received_item,
    finish_normal_visit,
    mark_declaration_missing,
    reject_item,
)
from app.services.collector.photos import (
    clear_pending_photo,
    get_pending_photo,
    upload_pending_photo,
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


# ---------------------------------------------------------------------------
# Phase 3: Same-Form Phone Photo Sync
# ---------------------------------------------------------------------------


@router.get("/getPendingPhoto", response_model=PendingPhotoOut)
def get_collector_pending_photo(
    formId: str = Query(..., min_length=1, max_length=64),
    actor: SessionActor = Depends(require_active_collector),
) -> PendingPhotoOut:
    with db_tx() as cur:
        return get_pending_photo(cur, actor, formId)


@router.post("/uploadPendingPhoto", response_model=PendingPhotoOut)
def post_upload_pending_photo(
    body: UploadPendingPhotoRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> PendingPhotoOut:
    with db_tx() as cur:
        dto, commit_mem = upload_pending_photo(
            cur,
            actor,
            form_id=body.formId,
            photo_url=body.photo,
            expected_version=body.expectedVersion,
        )
    commit_mem()
    publish_invalidation("pending-photo", form_id=dto.formId)
    return dto


@router.post("/clearPendingPhoto", response_model=PendingPhotoOut)
def post_clear_pending_photo(
    body: ClearPendingPhotoRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> PendingPhotoOut:
    with db_tx() as cur:
        dto, commit_mem = clear_pending_photo(
            cur,
            actor,
            form_id=body.formId,
            expected_version=body.expectedVersion,
        )
    commit_mem()
    publish_invalidation("pending-photo", form_id=dto.formId)
    return dto


# ---------------------------------------------------------------------------
# Phase 4: Counter Intake, Rejections, Auto Shift-End & Pre-Handover Edits
# ---------------------------------------------------------------------------


@router.post("/accept", response_model=ItemOut)
def post_accept_item(
    body: AcceptItemRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> ItemOut:
    run_deadlines_tx()
    with db_tx() as cur:
        item_out, form_id, commit_mem = accept_item(
            cur,
            actor,
            ticket_identifier=body.id,
            declaration=body.declaration,
            device=body.device,
            expected_version=body.expectedVersion,
        )
    commit_mem()
    publish_invalidation("dashboard")
    publish_invalidation("pending-photo", form_id=form_id)
    return item_out


@router.post("/reject", status_code=status.HTTP_204_NO_CONTENT)
def post_reject_item(
    body: RejectItemRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        form_id, commit_mem = reject_item(
            cur,
            actor,
            ticket_identifier=body.id,
            declaration=body.declaration,
            reason=body.reason,
            notes=body.notes,
            photo=body.photo,
            expected_version=body.expectedVersion,
        )
    commit_mem()
    publish_invalidation("dashboard")
    publish_invalidation("pending-photo", form_id=form_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/missing", status_code=status.HTTP_204_NO_CONTENT)
def post_missing_declaration(
    body: MissingDeclarationRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        form_id, commit_mem = mark_declaration_missing(
            cur,
            actor,
            ticket_identifier=body.id,
            declaration=body.declaration,
            expected_version=body.expectedVersion,
        )
    commit_mem()
    publish_invalidation("dashboard")
    publish_invalidation("pending-photo", form_id=form_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/completeVisitAndCallNext", status_code=status.HTTP_204_NO_CONTENT)
def post_complete_visit_and_call_next(
    body: TicketIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        complete_visit_and_call_next(cur, actor, body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/finish", status_code=status.HTTP_204_NO_CONTENT)
def post_finish_normal_visit(
    body: TicketIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        finish_normal_visit(cur, actor, body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/edit", status_code=status.HTTP_204_NO_CONTENT)
def post_edit_received_item(
    body: EditItemRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        form_id, commit_mem = edit_received_item(
            cur,
            actor,
            item_identifier=body.id,
            device=body.device,
            reason=body.reason,
            expected_version=body.expectedVersion,
        )
    commit_mem()
    publish_invalidation("dashboard")
    publish_invalidation("pending-photo", form_id=form_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Phase 5: Shift-End 2-Box Handover & Cancel Handover
# ---------------------------------------------------------------------------


@router.post("/handover", response_model=HandoverOut)
def post_submit_handover(
    body: SubmitHandoverRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> HandoverOut:
    run_deadlines_tx()
    with db_tx() as cur:
        handover_out = submit_handover(
            cur,
            actor,
            slot_identifier=body.slotId,
            item_identifiers=body.ids,
            placement_confirmed=body.placementConfirmed,
            expected_revision=body.expectedRevision,
        )
    publish_invalidation("dashboard")
    return handover_out


@router.post("/cancelHandover", status_code=status.HTTP_204_NO_CONTENT)
def post_cancel_handover(
    body: HandoverIdRequest,
    actor: SessionActor = Depends(require_active_collector),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        cancel_handover(cur, actor, body.id)
    publish_invalidation("dashboard")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
