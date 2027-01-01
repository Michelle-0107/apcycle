from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import Field, StrictStr, field_validator

from app.core.errors import ApiError
from app.db.clock import SKIP_LOCK_MS, app_now, to_iso, to_myt
from app.schemas.common import StrictModel
from app.services.collector.intake import _ticket_has_cap_override
from app.services.collector.queue import maybe_auto_complete_ended_shift
from app.services.shared.dashboard import build_booth_status
from app.services.shared.deadlines import rotate_checkin_code_if_expired


class GuestJoinRequest(StrictModel):
    code: StrictStr = Field(..., min_length=1, max_length=16)

    @field_validator("code")
    @classmethod
    def _clean_code(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Enter a booth code.")
        return trimmed


def _build_guest_queue_board(cur: Any, slot_id: UUID, ticket_id: UUID) -> dict[str, Any]:
    cur.execute(
        """
        SELECT id, ticket_code, status::text AS status
        FROM public.queue_tickets
        WHERE booth_slot_id = %s
          AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
        ORDER BY queue_position ASC, created_at ASC, id ASC
        """,
        (slot_id,),
    )
    rows = cur.fetchall()
    current = next((r for r in rows if r["status"] in ("CALLED", "SERVING")), None)
    waiting = [r for r in rows if current is None or r["id"] != current["id"]]
    pos: int | None = None
    for idx, r in enumerate(waiting, start=1):
        if r["id"] == ticket_id:
            pos = idx
            break
    return {
        "nowCalling": current["ticket_code"] if current else None,
        "position": pos,
        "upNext": [r["ticket_code"] for r in waiting],
    }


def _project_guest_ticket(
    cur: Any,
    ticket: dict[str, Any],
    *,
    slot_code: str,
    cooldown_until: datetime | None,
    booth_status: dict[str, Any],
    now_dt: datetime,
) -> dict[str, Any]:
    t_status = ticket["status"]
    if t_status == "CALLED":
        accum = int(ticket["skip_lock_accumulated_ms"] or 0)
        if ticket["skip_lock_resumed_at"] is not None:
            resumed = to_myt(ticket["skip_lock_resumed_at"])
            seg = max(0, int((now_dt - resumed).total_seconds() * 1000))
            remaining = max(0, SKIP_LOCK_MS - (accum + seg))
            deadline_dt = resumed + timedelta(milliseconds=max(0, SKIP_LOCK_MS - accum))
            deadline: int | None = int(deadline_dt.timestamp() * 1000)
        else:
            remaining = max(0, SKIP_LOCK_MS - accum)
            deadline = None
    elif t_status in ("COMPLETED", "NO_SHOW", "EVICTED", "LEFT"):
        remaining = 0
        deadline = None
    else:
        remaining = SKIP_LOCK_MS
        deadline = None

    dto: dict[str, Any] = {
        "serverTime": to_iso(now_dt),
        "id": str(ticket["id"]),
        "slotId": slot_code,
        "ticketCode": ticket["ticket_code"],
        "number": ticket["ticket_code"],
        "status": t_status,
        "visitorType": "NORMAL_GUEST",
        "entrySource": ticket["entry_source"],
        "donorUserId": None,
        "skips": int(ticket["skip_count"] or 0),
        "deadline": deadline,
        "remaining": remaining,
        "override": _ticket_has_cap_override(cur, ticket),
        "queueBoard": _build_guest_queue_board(cur, ticket["booth_slot_id"], ticket["id"]),
        "booth": booth_status,
    }
    if t_status == "EVICTED" and cooldown_until is not None and to_myt(cooldown_until) > now_dt:
        dto["cooldownUntil"] = to_iso(cooldown_until)
    return dto


def get_guest_ticket(cur: Any, guest_session_id: UUID | None) -> dict[str, Any] | None:
    """GET /api/v3/guest/ticket — Return active or cooling-down GuestQueueTicket, or None."""
    if guest_session_id is None:
        return None
    now_dt = app_now(cur)
    cur.execute(
        """
        SELECT qt.*, bs.slot_code, gs.cooldown_until
        FROM public.queue_tickets qt
        JOIN public.booth_slots bs ON bs.id = qt.booth_slot_id
        JOIN public.guest_sessions gs ON gs.id = qt.guest_session_id
        WHERE qt.guest_session_id = %s
          AND qt.queue_type = 'NORMAL_GUEST'
          AND (
            qt.status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
            OR (qt.status = 'EVICTED' AND gs.cooldown_until IS NOT NULL AND gs.cooldown_until > %s)
          )
        ORDER BY qt.created_at DESC
        LIMIT 1
        """,
        (guest_session_id, now_dt),
    )
    row = cur.fetchone()
    if row is None:
        return None
    booth_status, _live = build_booth_status(cur, now_dt)
    return _project_guest_ticket(
        cur,
        row,
        slot_code=row["slot_code"],
        cooldown_until=row["cooldown_until"],
        booth_status=booth_status,
        now_dt=now_dt,
    )


def join_guest_queue(
    cur: Any,
    *,
    guest_session_id: UUID | None,
    code: str,
) -> tuple[UUID, dict[str, Any]]:
    """POST /api/v3/guest/join — Join live OPEN booth normal queue as an anonymous Guest."""
    now_dt = app_now(cur)
    clean_code = code.strip().upper()
    if not clean_code:
        raise ApiError(422, "Enter a booth code.")

    # Lock live OPEN booth slot
    cur.execute(
        """
        SELECT *
        FROM public.booth_slots
        WHERE status = 'OPEN'
        ORDER BY starts_at ASC
        LIMIT 1
        FOR UPDATE
        """
    )
    slot = cur.fetchone()
    if slot is None:
        raise ApiError(409, "Booth closed or code expired.")

    starts_at = to_myt(slot["starts_at"])
    ends_at = to_myt(slot["ends_at"])
    if not (starts_at <= now_dt < ends_at):
        raise ApiError(409, "Booth closed or code expired.")

    active_code, _exp = rotate_checkin_code_if_expired(cur, slot, now_dt)
    if not active_code or active_code.upper() != clean_code:
        raise ApiError(409, "Booth closed or code expired.")

    # Resolve or create guest_sessions row
    session_id = guest_session_id
    if session_id is not None:
        cur.execute(
            "SELECT id, cooldown_until FROM public.guest_sessions WHERE id = %s FOR UPDATE",
            (session_id,),
        )
        gs = cur.fetchone()
        if gs is None:
            session_id = None
        else:
            if gs["cooldown_until"] is not None and to_myt(gs["cooldown_until"]) > now_dt:
                raise ApiError(409, "Already queued or on a five-minute cooldown.")
            cur.execute(
                """
                SELECT 1
                FROM public.queue_tickets
                WHERE guest_session_id = %s
                  AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
                LIMIT 1
                """,
                (session_id,),
            )
            if cur.fetchone():
                raise ApiError(409, "Already queued or on a five-minute cooldown.")

    if session_id is None:
        cur.execute(
            "INSERT INTO public.guest_sessions (created_at, updated_at) VALUES (%s, %s) RETURNING id",
            (now_dt, now_dt),
        )
        session_id = cur.fetchone()["id"]

    # Allocate next slot-local Q001-Q999 and tail queue_position
    cur.execute(
        """
        SELECT
          COALESCE(MAX(CASE WHEN ticket_code ~ '^Q[0-9]+$' THEN SUBSTRING(ticket_code FROM 2)::INTEGER ELSE 0 END), 0) AS max_q,
          COALESCE(MAX(CASE WHEN status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING') THEN queue_position ELSE 0 END), 0) AS max_pos
        FROM public.queue_tickets
        WHERE booth_slot_id = %s
        """,
        (slot["id"],),
    )
    seq = cur.fetchone()
    next_q = int(seq["max_q"]) + 1
    if next_q > 999:
        raise ApiError(409, "Queue number range exhausted.")
    ticket_code = f"Q{next_q:03d}"
    next_pos = Decimal(seq["max_pos"]) + Decimal("10.0000")

    cur.execute(
        """
        INSERT INTO public.queue_tickets (
          booth_slot_id,
          ticket_code,
          queue_type,
          entry_source,
          priority_booking_id,
          campus_user_id,
          guest_session_id,
          status,
          queue_position,
          skip_count,
          skip_lock_accumulated_ms,
          created_at,
          updated_at
        )
        VALUES (%s, %s, 'NORMAL_GUEST', 'QR_WALK_IN', NULL, NULL, %s, 'WAITING', %s, 0, 0, %s, %s)
        RETURNING *
        """,
        (slot["id"], ticket_code, session_id, next_pos, now_dt, now_dt),
    )
    ticket = cur.fetchone()
    booth_status, _live = build_booth_status(cur, now_dt)
    dto = _project_guest_ticket(
        cur,
        ticket,
        slot_code=slot["slot_code"],
        cooldown_until=None,
        booth_status=booth_status,
        now_dt=now_dt,
    )
    return session_id, dto


def leave_guest_queue(cur: Any, guest_session_id: UUID | None) -> None:
    """POST /api/v3/guest/leave — Leave the normal queue (blocked once SERVING)."""
    if guest_session_id is None:
        raise ApiError(409, "No active guest ticket found.")
    now_dt = app_now(cur)
    cur.execute(
        """
        SELECT qt.*
        FROM public.queue_tickets qt
        WHERE qt.guest_session_id = %s
          AND qt.queue_type = 'NORMAL_GUEST'
          AND qt.status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
        ORDER BY qt.created_at DESC
        LIMIT 1
        FOR UPDATE
        """,
        (guest_session_id,),
    )
    ticket = cur.fetchone()
    if ticket is None or ticket["status"] == "SERVING":
        raise ApiError(409, "Cannot leave queue right now.")

    cur.execute(
        "SELECT * FROM public.booth_slots WHERE id = %s FOR UPDATE",
        (ticket["booth_slot_id"],),
    )
    slot = cur.fetchone()

    cur.execute(
        """
        UPDATE public.queue_tickets
        SET status = 'LEFT',
            skip_lock_resumed_at = NULL,
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, ticket["id"]),
    )
    if slot is not None:
        maybe_auto_complete_ended_shift(cur, slot, now_dt)
