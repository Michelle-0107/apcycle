from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID

from app.core.audit import create_notification, log_audit
from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.db.clock import SKIP_LOCK_MS, app_now, to_iso, to_myt
from app.db.pool import fetch_by_id_or_code, parse_uuid
from app.schemas.campus import BoothStatusOut, QueueBoardOut, QueueTicketOut
from app.services.campus.profile import lock_active_campus_user
from app.services.collector.intake import _ticket_has_cap_override
from app.services.collector.queue import maybe_auto_complete_ended_shift
from app.services.shared.dashboard import build_booth_status
from app.services.shared.deadlines import rotate_checkin_code_if_expired
from app.services.shared.strikes import issue_strike

_ACTIVE_TICKET_STATUSES = ("WAITING", "CALLED", "SKIPPED", "SERVING")


def _build_campus_queue_board(cur: Any, slot_id: UUID, campus_user_id: UUID) -> QueueBoardOut:
    cur.execute(
        """
        SELECT id, ticket_code, status::text AS status, campus_user_id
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
        if r["campus_user_id"] == campus_user_id:
            pos = idx
            break
    return QueueBoardOut(
        nowCalling=current["ticket_code"] if current else None,
        position=pos,
        upNext=[r["ticket_code"] for r in waiting],
    )


def _allocate_next_normal_ticket(cur: Any, slot_id: UUID) -> tuple[str, Decimal]:
    """Allocate slot-local Q001-Q999 and tail queue_position under booth_slots FOR UPDATE lock."""
    cur.execute(
        """
        SELECT
          COALESCE(MAX(CASE WHEN ticket_code ~ '^Q[0-9]+$' THEN SUBSTRING(ticket_code FROM 2)::INTEGER ELSE 0 END), 0) AS max_q,
          COALESCE(MAX(CASE WHEN status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING') THEN queue_position ELSE 0 END), 0) AS max_pos
        FROM public.queue_tickets
        WHERE booth_slot_id = %s
        """,
        (slot_id,),
    )
    seq = cur.fetchone()
    next_q = int(seq["max_q"]) + 1
    if next_q > 999:
        raise ApiError(409, "Queue number range exhausted.")
    ticket_code = f"Q{next_q:03d}"
    next_pos = Decimal(seq["max_pos"]) + Decimal("10.0000")
    return ticket_code, next_pos


def _resequence_active_tickets(cur: Any, ordered_tickets: list[dict[str, Any]], now_dt: datetime) -> None:
    for idx, row in enumerate(ordered_tickets, start=1):
        new_pos = Decimal(idx * 10)
        if Decimal(row["queue_position"]) != new_pos:
            cur.execute(
                """
                UPDATE public.queue_tickets
                SET queue_position = %s,
                    updated_at = %s
                WHERE id = %s
                """,
                (new_pos, now_dt, row["id"]),
            )
            row["queue_position"] = new_pos


def _project_campus_ticket(
    cur: Any,
    ticket: dict[str, Any],
    *,
    slot_code: str,
    booking_code: str | None,
    cooldown_until: datetime | None,
    booth_status: dict[str, Any],
    now_dt: datetime,
) -> QueueTicketOut:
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

    cd_iso: str | None = None
    if t_status == "EVICTED" and cooldown_until is not None and to_myt(cooldown_until) > now_dt:
        cd_iso = to_iso(cooldown_until)

    campus_uid: UUID = ticket["campus_user_id"]
    return QueueTicketOut(
        id=str(ticket["id"]),
        ticketCode=ticket["ticket_code"],
        slotId=slot_code,
        visitor=str(campus_uid),
        number=ticket["ticket_code"],
        bookingId=booking_code,
        status=t_status,
        visitorType=ticket["queue_type"],
        entrySource=ticket["entry_source"],
        donorUserId=str(campus_uid),
        skips=int(ticket["skip_count"] or 0),
        deadline=deadline,
        remaining=remaining,
        override=_ticket_has_cap_override(cur, ticket),
        cooldownUntil=cd_iso,
        queueBoard=_build_campus_queue_board(cur, ticket["booth_slot_id"], campus_uid),
        booth=BoothStatusOut(**booth_status),
    )


def _check_not_queued_or_cooling_down(
    cur: Any,
    user_row: dict[str, Any],
    now_dt: datetime,
) -> None:
    cd = user_row["walkin_cooldown_until"]
    if cd is not None and to_myt(cd) > now_dt:
        raise ApiError(409, "Already queued or on a five-minute cooldown.")

    cur.execute(
        """
        SELECT 1
        FROM public.queue_tickets
        WHERE campus_user_id = %s
          AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
        LIMIT 1
        """,
        (user_row["id"],),
    )
    if cur.fetchone() is not None:
        raise ApiError(409, "Already queued or on a five-minute cooldown.")


def join_queue(cur: Any, actor: SessionActor, *, code: str) -> QueueTicketOut:
    """POST /api/v3/campus/join — Join live OPEN booth Normal Queue with rotating 4-char code."""
    now_dt = app_now(cur)
    clean_code = code.strip().upper()
    if not clean_code:
        raise ApiError(422, "Enter a booth code.")

    # Lock order: booth_slots FIRST -> accounts/campus_user_profiles (deadlock-safe with Collector & Guest)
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

    user = lock_active_campus_user(cur, actor.id)
    _check_not_queued_or_cooling_down(cur, user, now_dt)

    # Check if user has an un-materialized CONFIRMED Priority booking on this exact OPEN slot
    cur.execute(
        """
        SELECT id, booking_code, priority_ticket_code
        FROM public.priority_bookings
        WHERE booth_slot_id = %s
          AND campus_user_id = %s
          AND status = 'CONFIRMED'
        LIMIT 1
        FOR UPDATE
        """,
        (slot["id"], actor.id),
    )
    confirmed_booking = cur.fetchone()

    if confirmed_booking is not None:
        cur.execute(
            "SELECT 1 FROM public.queue_tickets WHERE priority_booking_id = %s LIMIT 1",
            (confirmed_booking["id"],),
        )
        if cur.fetchone() is not None:
            raise ApiError(409, "This booking already has a queue ticket.")

        # Lock active queue to place Priority ticket ahead of waiting/skipped Normal tickets
        cur.execute(
            """
            SELECT *
            FROM public.queue_tickets
            WHERE booth_slot_id = %s
              AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
            ORDER BY queue_position ASC, created_at ASC, id ASC
            FOR UPDATE
            """,
            (slot["id"],),
        )
        active_rows = cur.fetchall()
        tail_pos = (
            Decimal(active_rows[-1]["queue_position"]) + Decimal("10.0000")
            if active_rows
            else Decimal("10.0000")
        )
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
            VALUES (%s, %s, 'PRIORITY', 'PRE_BOOKED', %s, %s, NULL, 'WAITING', %s, 0, 0, %s, %s)
            RETURNING *
            """,
            (
                slot["id"],
                confirmed_booking["priority_ticket_code"],
                confirmed_booking["id"],
                actor.id,
                tail_pos,
                now_dt,
                now_dt,
            ),
        )
        ticket = cur.fetchone()
        insert_idx = next(
            (
                idx
                for idx, row in enumerate(active_rows)
                if row["status"] in ("WAITING", "SKIPPED") and row["priority_booking_id"] is None
            ),
            len(active_rows),
        )
        active_rows.insert(insert_idx, ticket)
        _resequence_active_tickets(cur, active_rows, now_dt)

        booth_status, _live = build_booth_status(cur, now_dt)
        return _project_campus_ticket(
            cur,
            ticket,
            slot_code=slot["slot_code"],
            booking_code=confirmed_booking["booking_code"],
            cooldown_until=user["walkin_cooldown_until"],
            booth_status=booth_status,
            now_dt=now_dt,
        )

    # Missed Priority booking guard: must opt-in to Normal Queue explicitly first
    cur.execute(
        """
        SELECT 1
        FROM public.priority_bookings
        WHERE booth_slot_id = %s
          AND campus_user_id = %s
          AND status = 'NO_SHOW'
        LIMIT 1
        """,
        (slot["id"], actor.id),
    )
    if cur.fetchone() is not None:
        cur.execute(
            """
            SELECT 1
            FROM public.queue_tickets
            WHERE booth_slot_id = %s
              AND campus_user_id = %s
              AND priority_booking_id IS NULL
            LIMIT 1
            """,
            (slot["id"], actor.id),
        )
        if cur.fetchone() is None:
            raise ApiError(409, "Choose normal queue after a missed booking.")

    ticket_code, next_pos = _allocate_next_normal_ticket(cur, slot["id"])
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
        VALUES (%s, %s, 'NORMAL_REGISTERED', 'QR_WALK_IN', NULL, %s, NULL, 'WAITING', %s, 0, 0, %s, %s)
        RETURNING *
        """,
        (slot["id"], ticket_code, actor.id, next_pos, now_dt, now_dt),
    )
    ticket = cur.fetchone()
    booth_status, _live = build_booth_status(cur, now_dt)
    return _project_campus_ticket(
        cur,
        ticket,
        slot_code=slot["slot_code"],
        booking_code=None,
        cooldown_until=user["walkin_cooldown_until"],
        booth_status=booth_status,
        now_dt=now_dt,
    )


def opt_in_normal_queue(cur: Any, actor: SessionActor, *, booking_identifier: str) -> None:
    """POST /api/v3/campus/optIn — After 3/3 Priority NO_SHOW on a live OPEN slot, join Normal Queue."""
    now_dt = app_now(cur)

    probe_booking = fetch_by_id_or_code(cur, "priority_bookings", booking_identifier, for_update=False)
    if probe_booking is None:
        raise ApiError(400, "Record not found.")

    # Lock order: booth_slots -> priority_bookings -> accounts/campus_user_profiles
    cur.execute(
        "SELECT * FROM public.booth_slots WHERE id = %s FOR UPDATE",
        (probe_booking["booth_slot_id"],),
    )
    slot = cur.fetchone()
    if slot is None:
        raise ApiError(400, "Record not found.")

    cur.execute(
        "SELECT * FROM public.priority_bookings WHERE id = %s FOR UPDATE",
        (probe_booking["id"],),
    )
    booking = cur.fetchone()
    if booking is None:
        raise ApiError(400, "Record not found.")

    user = lock_active_campus_user(cur, actor.id)

    if booking["campus_user_id"] != actor.id or booking["status"] != "NO_SHOW":
        raise ApiError(409, "Only a missed priority booking on an open booth can opt in.")

    starts_at = to_myt(slot["starts_at"])
    ends_at = to_myt(slot["ends_at"])
    if slot["status"] != "OPEN" or not (starts_at <= now_dt < ends_at):
        raise ApiError(409, "Booth closed or code expired.")

    _check_not_queued_or_cooling_down(cur, user, now_dt)

    # One opt-in per missed booking slot (cannot opt in twice for the same slot)
    cur.execute(
        """
        SELECT 1
        FROM public.queue_tickets
        WHERE booth_slot_id = %s
          AND campus_user_id = %s
          AND priority_booking_id IS NULL
        LIMIT 1
        """,
        (slot["id"], actor.id),
    )
    if cur.fetchone() is not None:
        raise ApiError(409, "Already opted in to the normal queue for this slot.")

    ticket_code, next_pos = _allocate_next_normal_ticket(cur, slot["id"])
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
        VALUES (%s, %s, 'NORMAL_REGISTERED', 'MISSED_BOOKING_OPT_IN', NULL, %s, NULL, 'WAITING', %s, 0, 0, %s, %s)
        """,
        (slot["id"], ticket_code, actor.id, next_pos, now_dt, now_dt),
    )


def leave_queue(cur: Any, actor: SessionActor, *, ticket_identifier: str) -> None:
    """POST /api/v3/campus/leaveQueue — Leave active queue (+1 Strike if Priority; 0 if Normal)."""
    now_dt = app_now(cur)
    ticket_uid = parse_uuid(ticket_identifier)
    if ticket_uid is None:
        raise ApiError(400, "Record not found.")

    cur.execute(
        "SELECT id, booth_slot_id FROM public.queue_tickets WHERE id = %s",
        (ticket_uid,),
    )
    probe = cur.fetchone()
    if probe is None:
        raise ApiError(400, "Record not found.")

    # Lock order: booth_slots -> queue_tickets -> priority_bookings -> accounts/campus_user_profiles
    cur.execute(
        "SELECT * FROM public.booth_slots WHERE id = %s FOR UPDATE",
        (probe["booth_slot_id"],),
    )
    slot = cur.fetchone()
    if slot is None:
        raise ApiError(400, "Record not found.")

    cur.execute(
        "SELECT * FROM public.queue_tickets WHERE id = %s FOR UPDATE",
        (ticket_uid,),
    )
    ticket = cur.fetchone()
    if ticket is None:
        raise ApiError(400, "Record not found.")

    booking: dict[str, Any] | None = None
    if ticket["priority_booking_id"] is not None:
        cur.execute(
            "SELECT * FROM public.priority_bookings WHERE id = %s FOR UPDATE",
            (ticket["priority_booking_id"],),
        )
        booking = cur.fetchone()

    lock_active_campus_user(cur, actor.id)

    if ticket["status"] not in _ACTIVE_TICKET_STATUSES:
        raise ApiError(409, "This ticket is no longer active.")
    if ticket["campus_user_id"] != actor.id:
        raise ApiError(409, "You can only leave your own queue ticket.")
    if ticket["status"] == "SERVING":
        raise ApiError(409, "Cannot leave queue while being served.")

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
    cur.execute("DELETE FROM public.pending_photos WHERE queue_ticket_id = %s", (ticket["id"],))

    # Leaving an active Priority ticket cancels the booking and issues +1 Strike (LATE_CANCELLATION)
    if booking is not None:
        if booking["status"] == "CONFIRMED":
            cur.execute(
                """
                UPDATE public.priority_bookings
                SET status = 'CANCELLED',
                    cancelled_at = %s,
                    cancellation_type = 'LATE_USER_CANCEL',
                    updated_at = %s
                WHERE id = %s
                """,
                (now_dt, now_dt, booking["id"]),
            )
        booking_code: str = booking["booking_code"]
        issue_strike(
            cur,
            actor.id,
            "LATE_CANCELLATION",
            now_dt,
            priority_booking_id=booking["id"],
            ref_code=booking_code,
        )
        create_notification(
            cur,
            recipient_account_id=actor.id,
            notification_type="BOOKING_CANCELLED",
            category="SCHEDULE_COMPLIANCE",
            title="Booking cancelled",
            message=f"Booking cancelled · {booking_code}",
            target_url=f"/campus/bookings/{booking_code}",
            ref_id=booking_code,
            created_at=now_dt,
        )
        log_audit(
            cur,
            actor_account_id=actor.id,
            actor_role="CAMPUS_USER",
            event_type="BOOKING_CANCELLED",
            target_entity_type="priority_bookings",
            target_entity_id=booking["id"],
            target_record_code=booking_code,
            before_data={"status": booking["status"]},
            after_data={"status": "CANCELLED", "cancellation_type": "LATE_USER_CANCEL", "left_queue": True},
            created_at=now_dt,
        )

    maybe_auto_complete_ended_shift(cur, slot, now_dt)
