from datetime import datetime, timedelta
from decimal import Decimal
import re
from typing import Any
from uuid import UUID

from app.core.audit import log_audit
from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.db.clock import (
    QUEUE_COOLDOWN_SECONDS,
    SKIP_LOCK_MS,
    app_now,
    to_myt,
)
from app.db.pool import fetch_by_id_or_code, parse_uuid
from app.services.shared.deadlines import (
    complete_shift_and_settle_reward,
    rotate_checkin_code_if_expired,
)
from app.services.shared.strikes import is_eligible_donor, issue_strike

_ACTIVE_TICKET_STATUSES = ("WAITING", "CALLED", "SKIPPED", "SERVING")
_ACCOUNT_CODE_RE = re.compile(r"^ACC-[0-9]{4}-[0-9]{6,}$", re.IGNORECASE)
_CAMPUS_EMAIL_RE = re.compile(r"^[^@\s]+@(mail\.)?apu\.edu\.my$", re.IGNORECASE)


def _lock_ticket_and_slot(cur: Any, ticket_identifier: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """Lock the owning booth_slot FIRST, then re-fetch the target queue_ticket (deadlock-safe)."""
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

    return slot, ticket


def _lock_active_tickets(cur: Any, slot_id: UUID) -> list[dict[str, Any]]:
    """Return all active queue_tickets for slot_id locked in deterministic display order."""
    cur.execute(
        """
        SELECT *
        FROM public.queue_tickets
        WHERE booth_slot_id = %s
          AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
        ORDER BY queue_position ASC, created_at ASC, id ASC
        FOR UPDATE
        """,
        (slot_id,),
    )
    return cur.fetchall()


def _resequence_positions(cur: Any, ordered_tickets: list[dict[str, Any]], now_dt: datetime) -> None:
    """Assign clean contiguous spaced queue_position values (10, 20, 30, ...) to active tickets."""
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


def maybe_auto_complete_ended_shift(cur: Any, slot: dict[str, Any], now_dt: datetime) -> bool:
    """If an OPEN/PAUSED slot is past its 2-hour ends_at and has 0 active tickets, complete it."""
    if slot["status"] not in ("OPEN", "PAUSED"):
        return False
    if to_myt(now_dt) < to_myt(slot["ends_at"]):
        return False

    cur.execute(
        """
        SELECT COUNT(*) AS cnt
        FROM public.queue_tickets
        WHERE booth_slot_id = %s
          AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
        """,
        (slot["id"],),
    )
    if int(cur.fetchone()["cnt"]) > 0:
        return False

    complete_shift_and_settle_reward(cur, slot, completed_at=now_dt)
    return True


def pause_booth(cur: Any, actor: SessionActor, slot_identifier: str) -> None:
    """POST /api/v3/collector/pause — Pause an OPEN booth and freeze any CALLED 60s skip timer."""
    now_dt = app_now(cur)
    slot = fetch_by_id_or_code(cur, "booth_slots", slot_identifier, for_update=True)
    if slot is None:
        raise ApiError(400, "Record not found.")
    if slot["collector_id"] != actor.id or slot["status"] != "OPEN":
        raise ApiError(409, "Only your own open booth can be paused.")

    cur.execute(
        """
        UPDATE public.booth_slots
        SET status = 'PAUSED',
            paused_at = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, now_dt, slot["id"]),
    )

    # Freeze any currently CALLED ticket's active elapsed timer
    cur.execute(
        """
        SELECT id, skip_lock_accumulated_ms, skip_lock_resumed_at
        FROM public.queue_tickets
        WHERE booth_slot_id = %s
          AND status = 'CALLED'
        FOR UPDATE
        """,
        (slot["id"],),
    )
    called_ticket = cur.fetchone()
    if called_ticket is not None and called_ticket["skip_lock_resumed_at"] is not None:
        seg_ms = max(
            0,
            int((now_dt - to_myt(called_ticket["skip_lock_resumed_at"])).total_seconds() * 1000),
        )
        new_accum = min(SKIP_LOCK_MS, int(called_ticket["skip_lock_accumulated_ms"]) + seg_ms)
        cur.execute(
            """
            UPDATE public.queue_tickets
            SET skip_lock_accumulated_ms = %s,
                skip_lock_resumed_at = NULL,
                updated_at = %s
            WHERE id = %s
            """,
            (new_accum, now_dt, called_ticket["id"]),
        )


def resume_booth(cur: Any, actor: SessionActor, slot_identifier: str) -> None:
    """POST /api/v3/collector/resume — Resume a PAUSED booth and restart any CALLED 60s timer."""
    now_dt = app_now(cur)
    slot = fetch_by_id_or_code(cur, "booth_slots", slot_identifier, for_update=True)
    if slot is None:
        raise ApiError(400, "Record not found.")
    if slot["collector_id"] != actor.id or slot["status"] != "PAUSED":
        raise ApiError(409, "Only your own paused booth can be resumed.")

    cur.execute(
        """
        UPDATE public.booth_slots
        SET status = 'OPEN',
            paused_at = NULL,
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, slot["id"]),
    )
    slot["status"] = "OPEN"
    slot["paused_at"] = None

    # Refresh rotating 4-char check-in code if expired while paused (and still inside 2h window)
    rotate_checkin_code_if_expired(cur, slot, now_dt)

    # Resume frozen skip timer for any CALLED ticket
    cur.execute(
        """
        UPDATE public.queue_tickets
        SET skip_lock_resumed_at = %s,
            updated_at = %s
        WHERE booth_slot_id = %s
          AND status = 'CALLED'
        """,
        (now_dt, now_dt, slot["id"]),
    )


def call_ticket_internal(
    cur: Any,
    actor: SessionActor,
    slot: dict[str, Any],
    ticket_uid: UUID,
    now_dt: datetime,
) -> dict[str, Any]:
    """Call the first waiting/skipped active ticket on an already-locked OPEN slot."""
    if slot["collector_id"] != actor.id or slot["status"] != "OPEN":
        raise ApiError(409, "Booth must be open and owned by your account.")

    active_tickets = _lock_active_tickets(cur, slot["id"])
    if not active_tickets:
        raise ApiError(409, "No waiting tickets in the queue.")

    if any(t["status"] in ("CALLED", "SERVING") for t in active_tickets):
        raise ApiError(409, "Complete or skip the current active ticket before calling the next.")

    head = active_tickets[0]
    if head["id"] != ticket_uid:
        raise ApiError(409, "Only the next ticket at the front of the queue can be called.")
    if head["status"] not in ("WAITING", "SKIPPED"):
        raise ApiError(409, "This ticket is not waiting to be called.")

    if head["campus_user_id"] is not None and not is_eligible_donor(cur, head["campus_user_id"]):
        raise ApiError(409, "Verified active campus account required.")

    cur.execute(
        """
        UPDATE public.queue_tickets
        SET status = 'CALLED',
            called_at = %s,
            skip_lock_accumulated_ms = 0,
            skip_lock_resumed_at = %s,
            updated_at = %s
        WHERE id = %s
        RETURNING *
        """,
        (now_dt, now_dt, now_dt, head["id"]),
    )
    return cur.fetchone()


def call_ticket(cur: Any, actor: SessionActor, ticket_identifier: str) -> None:
    """POST /api/v3/collector/call — Call the next waiting/skipped ticket (starts 60s active timer)."""
    now_dt = app_now(cur)
    slot, ticket = _lock_ticket_and_slot(cur, ticket_identifier)
    if ticket["status"] not in _ACTIVE_TICKET_STATUSES:
        raise ApiError(409, "This ticket is no longer active.")
    call_ticket_internal(cur, actor, slot, ticket["id"], now_dt)


def serve_ticket(cur: Any, actor: SessionActor, ticket_identifier: str) -> None:
    """POST /api/v3/collector/serve — Begin counter collection for a CALLED ticket."""
    now_dt = app_now(cur)
    slot, ticket = _lock_ticket_and_slot(cur, ticket_identifier)

    if slot["collector_id"] != actor.id or slot["status"] != "OPEN":
        raise ApiError(409, "Booth must be open and owned by your account.")
    if ticket["status"] != "CALLED":
        raise ApiError(409, "Only the currently called ticket can be served.")
    if ticket["campus_user_id"] is not None and not is_eligible_donor(cur, ticket["campus_user_id"]):
        raise ApiError(409, "Verified active campus account required.")

    cur.execute(
        """
        UPDATE public.queue_tickets
        SET status = 'SERVING',
            serving_started_at = %s,
            skip_lock_resumed_at = NULL,
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, now_dt, ticket["id"]),
    )


def skip_ticket(cur: Any, actor: SessionActor, ticket_identifier: str) -> None:
    """POST /api/v3/collector/skip — Enforce 60s active lock, Priority rotation, evictions & strikes."""
    now_dt = app_now(cur)
    slot, ticket = _lock_ticket_and_slot(cur, ticket_identifier)

    if slot["collector_id"] != actor.id or slot["status"] != "OPEN":
        raise ApiError(409, "Booth must be open and owned by your account.")
    if ticket["status"] != "CALLED":
        raise ApiError(409, "Only the currently called ticket can be skipped.")

    resumed_at = ticket["skip_lock_resumed_at"]
    if resumed_at is None:
        raise ApiError(409, "Wait for the countdown.")

    seg_ms = max(0, int((now_dt - to_myt(resumed_at)).total_seconds() * 1000))
    elapsed_ms = int(ticket["skip_lock_accumulated_ms"]) + seg_ms
    if elapsed_ms < SKIP_LOCK_MS:
        raise ApiError(409, "Wait for the countdown.")

    active_tickets = _lock_active_tickets(cur, slot["id"])
    new_skips = int(ticket["skip_count"]) + 1
    queue_type: str = ticket["queue_type"]
    max_skips = 3 if queue_type == "PRIORITY" else (1 if queue_type == "NORMAL_GUEST" else 2)

    if new_skips >= max_skips:
        terminal_status = "NO_SHOW" if queue_type == "PRIORITY" else "EVICTED"
        cur.execute(
            """
            UPDATE public.queue_tickets
            SET status = %s,
                skip_count = %s,
                skip_lock_accumulated_ms = 0,
                skip_lock_resumed_at = NULL,
                updated_at = %s
            WHERE id = %s
            """,
            (terminal_status, new_skips, now_dt, ticket["id"]),
        )

        if queue_type == "PRIORITY":
            booking_id = ticket["priority_booking_id"]
            cur.execute(
                """
                UPDATE public.priority_bookings
                SET status = 'NO_SHOW',
                    updated_at = %s
                WHERE id = %s
                RETURNING booking_code
                """,
                (now_dt, booking_id),
            )
            booking_row = cur.fetchone()
            issue_strike(
                cur,
                ticket["campus_user_id"],
                "BOOKING_NO_SHOW",
                now_dt,
                priority_booking_id=booking_id,
                ref_code=booking_row["booking_code"] if booking_row else ticket["ticket_code"],
            )
        elif queue_type == "NORMAL_REGISTERED":
            cooldown_until = now_dt + timedelta(seconds=QUEUE_COOLDOWN_SECONDS)
            cur.execute(
                """
                UPDATE public.campus_user_profiles
                SET walkin_cooldown_until = %s,
                    updated_at = %s
                WHERE account_id = %s
                """,
                (cooldown_until, now_dt, ticket["campus_user_id"]),
            )
            issue_strike(
                cur,
                ticket["campus_user_id"],
                "NORMAL_QUEUE_NO_SHOW",
                now_dt,
                queue_ticket_id=ticket["id"],
                ref_code=ticket["ticket_code"],
            )
        else:
            # NORMAL_GUEST: server-enforced 5-min cooldown per guest session, 0 strikes
            if ticket["guest_session_id"] is not None:
                cooldown_until = now_dt + timedelta(seconds=QUEUE_COOLDOWN_SECONDS)
                cur.execute(
                    """
                    UPDATE public.guest_sessions
                    SET cooldown_until = %s,
                        updated_at = %s
                    WHERE id = %s
                    """,
                    (cooldown_until, now_dt, ticket["guest_session_id"]),
                )

        # If shift already passed T+2h and this eviction cleared the last active ticket, complete shift
        maybe_auto_complete_ended_shift(cur, slot, now_dt)
        return

    # Non-terminal skip: rotate position according to exact Priority / Normal rules
    cur.execute(
        """
        UPDATE public.queue_tickets
        SET status = 'SKIPPED',
            skip_count = %s,
            skip_lock_accumulated_ms = 0,
            skip_lock_resumed_at = NULL,
            updated_at = %s
        WHERE id = %s
        """,
        (new_skips, now_dt, ticket["id"]),
    )

    remaining = [t for t in active_tickets if t["id"] != ticket["id"]]
    if queue_type == "PRIORITY":
        # Find the first Normal user (N1) in Up Next; insert after N1 and any contiguous Priority block behind N1
        first_normal_idx = next(
            (idx for idx, row in enumerate(remaining) if row["priority_booking_id"] is None),
            None,
        )
        if first_normal_idx is not None:
            insert_idx = first_normal_idx + 1
            while (
                insert_idx < len(remaining)
                and remaining[insert_idx]["priority_booking_id"] is not None
            ):
                insert_idx += 1
            remaining.insert(insert_idx, ticket)
        else:
            remaining.append(ticket)
    else:
        # Normal Registered 1/2 -> back of queue
        remaining.append(ticket)

    _resequence_positions(cur, remaining, now_dt)


def start_direct_walkin(
    cur: Any,
    actor: SessionActor,
    *,
    visitor: str,
    override: bool,
) -> None:
    """POST /api/v3/collector/direct — Start an Empty-Queue Direct Walk-In visit (Registered or Guest)."""
    now_dt = app_now(cur)

    # Lock caller's live OPEN booth slot
    cur.execute(
        """
        SELECT *
        FROM public.booth_slots
        WHERE collector_id = %s
          AND status = 'OPEN'
        FOR UPDATE
        """,
        (actor.id,),
    )
    slot = cur.fetchone()
    if slot is None:
        raise ApiError(409, "Open your booth before starting a direct walk-in.")

    starts_at = to_myt(slot["starts_at"])
    ends_at = to_myt(slot["ends_at"])
    if not (starts_at <= now_dt < ends_at):
        raise ApiError(409, "Booth check-in window is closed.")

    # Queue must be completely empty
    active_tickets = _lock_active_tickets(cur, slot["id"])
    if active_tickets:
        raise ApiError(409, "The queue must be empty.")

    donor_id: UUID | None = None
    queue_type = "NORMAL_GUEST"

    if visitor != "":
        raw = visitor.strip()
        if not raw:
            raise ApiError(409, "Verified active campus account required.")

        if _ACCOUNT_CODE_RE.match(raw):
            cur.execute(
                """
                SELECT a.id, a.role::text AS role, a.status::text AS status,
                       u.email_confirmed_at, cp.walkin_cooldown_until
                FROM public.accounts a
                JOIN auth.users u ON u.id = a.id
                LEFT JOIN public.campus_user_profiles cp ON cp.account_id = a.id
                WHERE a.account_code = %s
                """,
                (raw.upper(),),
            )
            matches = cur.fetchall()
        elif _CAMPUS_EMAIL_RE.match(raw):
            cur.execute(
                """
                SELECT a.id, a.role::text AS role, a.status::text AS status,
                       u.email_confirmed_at, cp.walkin_cooldown_until
                FROM public.accounts a
                JOIN auth.users u ON u.id = a.id
                LEFT JOIN public.campus_user_profiles cp ON cp.account_id = a.id
                WHERE a.email = %s
                """,
                (raw.lower(),),
            )
            matches = cur.fetchall()
        else:
            raise ApiError(409, "Verified active campus account required.")

        if len(matches) > 1:
            raise ApiError(409, "Multiple accounts match this identifier. Contact an admin.")
        if not matches:
            raise ApiError(409, "Verified active campus account required.")

        acct = matches[0]
        if (
            acct["role"] != "CAMPUS_USER"
            or acct["status"] != "ACTIVE"
            or acct["email_confirmed_at"] is None
        ):
            raise ApiError(409, "Verified active campus account required.")

        cooldown_until = acct["walkin_cooldown_until"]
        if cooldown_until is not None and to_myt(cooldown_until) > now_dt:
            raise ApiError(409, "Already queued or on a five-minute cooldown.")

        donor_id = acct["id"]
        queue_type = "NORMAL_REGISTERED"

    # Allocate next slot-local Q001-Q999 ticket number under the slot lock
    cur.execute(
        """
        SELECT COALESCE(
          MAX(SUBSTRING(ticket_code FROM 2)::INTEGER),
          0
        ) AS max_q
        FROM public.queue_tickets
        WHERE booth_slot_id = %s
          AND ticket_code ~ '^Q[0-9]+$'
        """,
        (slot["id"],),
    )
    next_q = int(cur.fetchone()["max_q"]) + 1
    if next_q > 999:
        raise ApiError(409, "Queue number range exhausted.")
    ticket_code = f"Q{next_q:03d}"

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
          serving_started_at,
          created_at,
          updated_at
        )
        VALUES (%s, %s, %s, 'DIRECT_WALK_IN', NULL, %s, NULL, 'SERVING', 10.0000, 0, 0, %s, %s, %s)
        RETURNING id
        """,
        (slot["id"], ticket_code, queue_type, donor_id, now_dt, now_dt, now_dt),
    )
    ticket_id: UUID = cur.fetchone()["id"]

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="DIRECT_WALK_IN_STARTED",
        target_entity_type="queue_tickets",
        target_entity_id=ticket_id,
        target_record_code=ticket_code,
        after_data={
            "slot_code": slot["slot_code"],
            "queue_type": queue_type,
            "override": bool(override),
            "donor_account_id": str(donor_id) if donor_id else None,
        },
        created_at=now_dt,
    )
