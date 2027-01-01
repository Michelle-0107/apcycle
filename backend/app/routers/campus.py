from fastapi import APIRouter, Depends, Response, status

from app.core.auth import SessionActor, require_active_campus_user
from app.core.events import publish_invalidation
from app.db.pool import db_tx
from app.schemas.campus import (
    BookingOut,
    BookSlotRequest,
    CancelBookingRequest,
    DigitalVoucherOut,
    JoinQueueRequest,
    LeaveQueueRequest,
    OptInQueueRequest,
    QueueTicketOut,
    RedeemRewardRequest,
    RescheduleBookingRequest,
    UpdateProfileRequest,
)
from app.services.campus.booking import book_slot, cancel_booking, reschedule_booking
from app.services.campus.profile import update_profile
from app.services.campus.queue import join_queue, leave_queue, opt_in_normal_queue
from app.services.campus.rewards import redeem_reward
from app.services.shared.deadlines import run_deadlines_tx

router = APIRouter(prefix="/api/v3/campus", tags=["campus"])


@router.post("/updateProfile", status_code=status.HTTP_204_NO_CONTENT)
def post_campus_update_profile(
    body: UpdateProfileRequest,
    actor: SessionActor = Depends(require_active_campus_user),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        update_profile(cur, actor, name=body.name)
    publish_invalidation("dashboard")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/book", response_model=BookingOut)
def post_campus_book(
    body: BookSlotRequest,
    actor: SessionActor = Depends(require_active_campus_user),
) -> BookingOut:
    run_deadlines_tx()
    with db_tx() as cur:
        booking = book_slot(
            cur,
            actor,
            slot_identifier=body.slotId,
            items=body.items,
            ownership_confirmed=body.ownershipConfirmed,
        )
    publish_invalidation("dashboard")
    return booking


@router.post("/reschedule", response_model=BookingOut)
def post_campus_reschedule(
    body: RescheduleBookingRequest,
    actor: SessionActor = Depends(require_active_campus_user),
) -> BookingOut:
    run_deadlines_tx()
    with db_tx() as cur:
        booking = reschedule_booking(
            cur,
            actor,
            booking_identifier=body.id,
            target_slot_identifier=body.slotId,
        )
    publish_invalidation("dashboard")
    return booking


@router.post("/cancel", status_code=status.HTTP_204_NO_CONTENT)
def post_campus_cancel(
    body: CancelBookingRequest,
    actor: SessionActor = Depends(require_active_campus_user),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        cancel_booking(
            cur,
            actor,
            booking_identifier=body.id,
            expected_late=body.expectedLate,
        )
    publish_invalidation("dashboard")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/leaveQueue", status_code=status.HTTP_204_NO_CONTENT)
def post_campus_leave_queue(
    body: LeaveQueueRequest,
    actor: SessionActor = Depends(require_active_campus_user),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        leave_queue(cur, actor, ticket_identifier=body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/join", response_model=QueueTicketOut)
def post_campus_join_queue(
    body: JoinQueueRequest,
    actor: SessionActor = Depends(require_active_campus_user),
) -> QueueTicketOut:
    run_deadlines_tx()
    with db_tx() as cur:
        ticket = join_queue(cur, actor, code=body.code)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return ticket


@router.post("/optIn", status_code=status.HTTP_204_NO_CONTENT)
def post_campus_opt_in(
    body: OptInQueueRequest,
    actor: SessionActor = Depends(require_active_campus_user),
) -> Response:
    run_deadlines_tx()
    with db_tx() as cur:
        opt_in_normal_queue(cur, actor, booking_identifier=body.id)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/redeem", response_model=DigitalVoucherOut)
def post_campus_redeem(
    body: RedeemRewardRequest,
    actor: SessionActor = Depends(require_active_campus_user),
) -> DigitalVoucherOut:
    run_deadlines_tx()
    with db_tx() as cur:
        voucher = redeem_reward(
            cur,
            actor,
            reward_identifier=body.id,
            expected_version=body.expectedVersion,
            expected_cost=body.expectedCost,
            idempotency_key=body.idempotencyKey,
        )
    publish_invalidation("dashboard")
    return voucher
