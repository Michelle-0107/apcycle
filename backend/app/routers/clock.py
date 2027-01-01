from fastapi import APIRouter, Depends

from app.core.auth import SessionActor, require_active_actor
from app.core.email import send_email
from app.core.events import publish_invalidation
from app.db.pool import db_readonly, db_tx
from app.services.shared.clock_service import (
    ClockJumpRequest,
    ClockSetRequest,
    ClockShiftRequest,
    ClockStatusOut,
    ensure_virtual_clock_enabled,
    get_clock_status,
    jump_virtual_clock,
    reset_virtual_clock,
    set_virtual_clock,
    shift_virtual_clock,
)

router = APIRouter(prefix="/api/v3/clock", tags=["clock"])


def _require_clock_access(
    actor: SessionActor = Depends(require_active_actor),
) -> SessionActor:
    ensure_virtual_clock_enabled()
    return actor


@router.get("/status", response_model=ClockStatusOut)
def get_api_clock_status(
    _actor: SessionActor = Depends(_require_clock_access),
) -> ClockStatusOut:
    with db_readonly() as cur:
        return get_clock_status(cur)


@router.post("/set", response_model=ClockStatusOut)
def post_api_clock_set(
    body: ClockSetRequest,
    actor: SessionActor = Depends(_require_clock_access),
) -> ClockStatusOut:
    with db_tx() as cur:
        status_out, email_jobs = set_virtual_clock(cur, actor, target_iso=body.now)
    for job in email_jobs:
        send_email(**job)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return status_out


@router.post("/shift", response_model=ClockStatusOut)
def post_api_clock_shift(
    body: ClockShiftRequest,
    actor: SessionActor = Depends(_require_clock_access),
) -> ClockStatusOut:
    with db_tx() as cur:
        status_out, email_jobs = shift_virtual_clock(cur, actor, delta_ms=body.deltaMs)
    for job in email_jobs:
        send_email(**job)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return status_out


@router.post("/jump", response_model=ClockStatusOut)
def post_api_clock_jump(
    body: ClockJumpRequest,
    actor: SessionActor = Depends(_require_clock_access),
) -> ClockStatusOut:
    with db_tx() as cur:
        status_out, email_jobs = jump_virtual_clock(cur, actor, target=body.target)
    for job in email_jobs:
        send_email(**job)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return status_out


@router.post("/reset", response_model=ClockStatusOut)
def post_api_clock_reset(
    actor: SessionActor = Depends(_require_clock_access),
) -> ClockStatusOut:
    with db_tx() as cur:
        status_out = reset_virtual_clock(cur, actor)
    publish_invalidation("dashboard")
    publish_invalidation("guest")
    return status_out
