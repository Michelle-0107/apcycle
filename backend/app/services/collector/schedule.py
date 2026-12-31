from datetime import timedelta
from decimal import Decimal
from typing import Any

from app.core.audit import log_audit, notify_active_admins
from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.db.clock import (
    CHECKIN_CODE_ROTATION_SECONDS,
    app_now,
    claim_limit,
    myt_roster_lock_at,
    myt_week_start,
    to_myt,
)
from app.db.pool import fetch_by_id_or_code
from app.services.shared.deadlines import generate_checkin_code, is_emergency_backup_slot
from app.services.shared.strikes import is_eligible_donor, release_active_visits_and_bookings


def _load_slot_with_roster(cur: Any, slot_identifier: str) -> tuple[dict[str, Any], dict[str, Any]]:
    slot = fetch_by_id_or_code(cur, "booth_slots", slot_identifier, for_update=True)
    if slot is None:
        raise ApiError(400, "Record not found.")
    cur.execute(
        """
        SELECT id, week_start_date, empty_slots_at_lock, locked_at, attendance_evaluated_at
        FROM public.weekly_rosters
        WHERE id = %s
        """,
        (slot["weekly_roster_id"],),
    )
    roster = cur.fetchone()
    if roster is None:
        raise ApiError(400, "Weekly roster not found.")
    return slot, roster


def claim_slot(cur: Any, actor: SessionActor, slot_identifier: str) -> None:
    """POST /api/v3/collector/claim — Claim an UNCLAIMED next-week slot before Sun 00:00 MYT."""
    now_dt = app_now(cur)
    slot, roster = _load_slot_with_roster(cur, slot_identifier)

    next_week = myt_week_start(now_dt) + timedelta(days=7)
    lock_at = myt_roster_lock_at(next_week)

    if slot["status"] != "UNCLAIMED" or slot["collector_id"] is not None:
        raise ApiError(409, "This slot is no longer available to claim.")
    if roster["week_start_date"] != next_week or roster["locked_at"] is not None or now_dt >= lock_at:
        raise ApiError(409, "Only next week's slots can be claimed before Sunday 00:00 MYT.")

    # Lock caller's staff_profiles row to serialize concurrent claim-limit checks
    cur.execute(
        """
        SELECT deposit_stake_pts
        FROM public.staff_profiles
        WHERE account_id = %s
        FOR UPDATE
        """,
        (actor.id,),
    )
    staff = cur.fetchone()
    if staff is None:
        raise ApiError(403, "Active collector profile required.")

    cap = claim_limit(staff["deposit_stake_pts"])
    cur.execute(
        """
        SELECT COUNT(*) AS cnt
        FROM public.booth_slots
        WHERE weekly_roster_id = %s
          AND collector_id = %s
          AND status <> 'TEMPORARILY_CLOSED'
        """,
        (roster["id"], actor.id),
    )
    claimed_count = int(cur.fetchone()["cnt"])
    if claimed_count >= cap:
        raise ApiError(409, "Weekly stake limit reached.")

    # Never reassign a slot to a Collector who already has an attendance/no-show record on it
    cur.execute(
        """
        SELECT 1
        FROM public.staff_ops_ledger_entries
        WHERE booth_slot_id = %s
          AND staff_account_id = %s
          AND entry_type IN ('NO_SHOW_PENALTY', 'STAKE_TOP_UP', 'SHIFT_REWARD')
        LIMIT 1
        """,
        (slot["id"], actor.id),
    )
    if cur.fetchone():
        raise ApiError(409, "This slot already has an attendance record for your account.")

    cur.execute(
        """
        UPDATE public.booth_slots
        SET collector_id = %s,
            status = 'CLAIMED',
            closed_reason = NULL,
            updated_at = %s
        WHERE id = %s
        """,
        (actor.id, now_dt, slot["id"]),
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="SLOT_CLAIMED",
        target_entity_type="booth_slots",
        target_entity_id=slot["id"],
        target_record_code=slot["slot_code"],
        after_data={"collector_id": str(actor.id), "status": "CLAIMED"},
        created_at=now_dt,
    )


def request_drop(cur: Any, actor: SessionActor, slot_identifier: str, reason: str) -> None:
    """POST /api/v3/collector/drop — Request a drop on own CLAIMED next-week slot before Sun 00:00."""
    clean_reason = reason.strip()
    if not clean_reason:
        raise ApiError(422, "Drop reason is required.")

    now_dt = app_now(cur)
    slot, roster = _load_slot_with_roster(cur, slot_identifier)

    if slot["collector_id"] != actor.id or slot["status"] != "CLAIMED":
        raise ApiError(409, "Only your own claimed slots can be requested to drop.")

    next_week = myt_week_start(now_dt) + timedelta(days=7)
    lock_at = myt_roster_lock_at(next_week)
    if roster["week_start_date"] != next_week or roster["locked_at"] is not None or now_dt >= lock_at:
        raise ApiError(409, "Drop requests are only allowed before Sunday 00:00 MYT.")

    cur.execute(
        """
        INSERT INTO public.slot_drop_requests (
          booth_slot_id,
          requester_collector_id,
          reason,
          status,
          requested_at
        )
        VALUES (%s, %s, %s, 'PENDING', %s)
        """,
        (slot["id"], actor.id, clean_reason, now_dt),
    )

    cur.execute(
        """
        UPDATE public.booth_slots
        SET status = 'PENDING_DROP',
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, slot["id"]),
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="DROP_REQUESTED",
        target_entity_type="booth_slots",
        target_entity_id=slot["id"],
        target_record_code=slot["slot_code"],
        reason=clean_reason,
        before_data={"status": "CLAIMED"},
        after_data={"status": "PENDING_DROP"},
        created_at=now_dt,
    )
    notify_active_admins(
        cur,
        notification_type="DROP_REQUESTED",
        category="SCHEDULE_COMPLIANCE",
        title="Drop requested",
        message=f"Drop requested · {slot['slot_code']}",
        target_url=f"/admin/schedule/{slot['slot_code']}",
        ref_id=slot["slot_code"],
        created_at=now_dt,
    )


def confirm_opening(cur: Any, actor: SessionActor, slot_identifier: str) -> None:
    """POST /api/v3/collector/confirmOpening — Confirm pre-shift opening in (T-120 min, T-30 min)."""
    now_dt = app_now(cur)
    slot = fetch_by_id_or_code(cur, "booth_slots", slot_identifier, for_update=True)
    if slot is None:
        raise ApiError(400, "Record not found.")

    if slot["collector_id"] != actor.id or slot["status"] != "CLAIMED":
        raise ApiError(409, "Only your own claimed slot can be confirmed for opening.")

    diff = to_myt(slot["starts_at"]) - now_dt
    if not (timedelta(minutes=30) < diff <= timedelta(hours=2)):
        raise ApiError(409, "Confirm between 120 and 30 minutes before opening.")

    cur.execute(
        """
        UPDATE public.booth_slots
        SET status = 'CONFIRMED',
            confirmed_opening_at = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, now_dt, slot["id"]),
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="OPENING_CONFIRMED",
        target_entity_type="booth_slots",
        target_entity_id=slot["id"],
        target_record_code=slot["slot_code"],
        before_data={"status": "CLAIMED"},
        after_data={"status": "CONFIRMED"},
        created_at=now_dt,
    )


def open_booth(cur: Any, actor: SessionActor, slot_identifier: str) -> None:
    """POST /api/v3/collector/open — Open booth in [T, T+15 min) and materialize Priority tickets."""
    now_dt = app_now(cur)
    slot = fetch_by_id_or_code(cur, "booth_slots", slot_identifier, for_update=True)
    if slot is None:
        raise ApiError(400, "Record not found.")

    emergency_ready = slot["status"] == "CLAIMED" and is_emergency_backup_slot(cur, slot)
    if slot["collector_id"] != actor.id or not (slot["status"] == "CONFIRMED" or emergency_ready):
        raise ApiError(409, "This slot is not ready to be opened by your account.")

    starts_at = to_myt(slot["starts_at"])
    ends_at = to_myt(slot["ends_at"])
    diff = now_dt - starts_at
    if not (timedelta(0) <= diff < timedelta(minutes=15)):
        raise ApiError(409, "Open from start time until before +15 minutes.")

    # Single active booth invariant across the whole campus
    cur.execute(
        """
        SELECT id
        FROM public.booth_slots
        WHERE status IN ('OPEN', 'PAUSED')
          AND id <> %s
        FOR UPDATE
        """,
        (slot["id"],),
    )
    if cur.fetchone():
        raise ApiError(409, "Another booth shift is already open or paused.")

    checkin_code = generate_checkin_code()
    code_expires_at = min(ends_at, now_dt + timedelta(seconds=CHECKIN_CODE_ROTATION_SECONDS))

    cur.execute(
        """
        UPDATE public.booth_slots
        SET status = 'OPEN',
            opened_at = %s,
            paused_at = NULL,
            completed_at = NULL,
            closed_reason = NULL,
            active_checkin_code = %s,
            checkin_code_expires_at = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, checkin_code, code_expires_at, now_dt, slot["id"]),
    )

    # Materialize all CONFIRMED Priority bookings (B001-B005) into WAITING queue_tickets
    cur.execute(
        """
        SELECT id, booking_code, campus_user_id, priority_ticket_code
        FROM public.priority_bookings
        WHERE booth_slot_id = %s
          AND status = 'CONFIRMED'
        ORDER BY priority_ticket_code ASC, booked_at ASC
        FOR UPDATE
        """,
        (slot["id"],),
    )
    bookings = cur.fetchall()
    position = 0
    for booking in bookings:
        donor_id = booking["campus_user_id"]
        if not is_eligible_donor(cur, donor_id):
            release_active_visits_and_bookings(
                cur,
                donor_id,
                now_dt,
                cancellation_type="ACCOUNT_MODERATION",
            )
            continue

        cur.execute(
            "SELECT 1 FROM public.queue_tickets WHERE priority_booking_id = %s",
            (booking["id"],),
        )
        if cur.fetchone():
            continue

        position += 1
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
            """,
            (
                slot["id"],
                booking["priority_ticket_code"],
                booking["id"],
                donor_id,
                Decimal(position * 10),
                now_dt,
                now_dt,
            ),
        )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="BOOTH_OPENED",
        target_entity_type="booth_slots",
        target_entity_id=slot["id"],
        target_record_code=slot["slot_code"],
        after_data={"status": "OPEN", "materialized_priority_tickets": position},
        created_at=now_dt,
    )
