from datetime import datetime
from typing import Any
from uuid import UUID

from app.core.audit import create_notification, log_audit
from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.db.clock import app_now, before_booking_cutoff, myt_roster_lock_at
from app.db.pool import fetch_by_id_or_code
from app.schemas.campus import BookingOut, DeclaredItemOut
from app.schemas.common import DeviceIn
from app.services.campus.profile import lock_active_campus_user
from app.services.shared.strikes import issue_strike

_PRIORITY_TICKET_CODES: tuple[str, ...] = ("B001", "B002", "B003", "B004", "B005")


def _load_booking_out(cur: Any, booking_id: UUID, slot_code: str) -> BookingOut:
    cur.execute(
        """
        SELECT id, booking_code, campus_user_id, priority_ticket_code, status::text AS status
        FROM public.priority_bookings
        WHERE id = %s
        """,
        (booking_id,),
    )
    booking = cur.fetchone()
    if booking is None:
        raise ApiError(400, "Record not found.")

    cur.execute(
        """
        SELECT
          d.declared_code,
          d.status::text AS status,
          d.category::text AS category,
          d.size_tier::text AS size_tier,
          d.model_description,
          ei.item_code,
          rej.rejection_code
        FROM public.declared_booking_items d
        LEFT JOIN public.ewaste_items ei ON ei.declared_item_id = d.id
        LEFT JOIN public.non_ewaste_rejections rej ON rej.declared_item_id = d.id
        WHERE d.priority_booking_id = %s
        ORDER BY d.created_at ASC, d.declared_code ASC
        """,
        (booking_id,),
    )
    items = [
        DeclaredItemOut(
            id=row["declared_code"],
            status=row["status"],
            category=row["category"],
            sizeTier=row["size_tier"],
            model=row["model_description"],
            itemId=row["item_code"],
            rejectionId=row["rejection_code"],
        )
        for row in cur.fetchall()
    ]
    return BookingOut(
        id=booking["booking_code"],
        slotId=slot_code,
        visitor=str(booking["campus_user_id"]),
        number=booking["priority_ticket_code"],
        status=booking["status"],
        items=items,
    )


def _allocate_priority_number(cur: Any, slot: dict[str, Any], now_dt: datetime) -> str:
    """Validate slot booking window and allocate lowest free B001-B005 under slot FOR UPDATE lock."""
    cur.execute(
        "SELECT week_start_date FROM public.weekly_rosters WHERE id = %s",
        (slot["weekly_roster_id"],),
    )
    roster = cur.fetchone()
    if roster is None:
        raise ApiError(400, "Weekly roster not found.")

    lock_at = myt_roster_lock_at(roster["week_start_date"])
    if (
        now_dt < lock_at
        or not before_booking_cutoff(now_dt, slot["starts_at"])
        or slot["status"] != "CLAIMED"
    ):
        raise ApiError(409, "Booking window closed.")

    cur.execute(
        """
        SELECT priority_ticket_code
        FROM public.priority_bookings
        WHERE booth_slot_id = %s
          AND status <> 'CANCELLED'
        """,
        (slot["id"],),
    )
    used = {row["priority_ticket_code"] for row in cur.fetchall()}
    for code in _PRIORITY_TICKET_CODES:
        if code not in used:
            return code
    raise ApiError(409, "Slot full.")


def _has_active_ticket(cur: Any, campus_user_id: UUID) -> bool:
    cur.execute(
        """
        SELECT 1
        FROM public.queue_tickets
        WHERE campus_user_id = %s
          AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
        LIMIT 1
        """,
        (campus_user_id,),
    )
    return cur.fetchone() is not None


def book_slot(
    cur: Any,
    actor: SessionActor,
    *,
    slot_identifier: str,
    items: list[DeviceIn],
    ownership_confirmed: bool,
) -> BookingOut:
    """POST /api/v3/campus/book — Atomically reserve Priority slot (B001-B005) + 1-5 DEC-xxx items."""
    if ownership_confirmed is not True or not (1 <= len(items) <= 5):
        raise ApiError(422, "Declare 1 to 5 items and confirm ownership transfer.")

    now_dt = app_now(cur)

    # Lock order: booth_slots FIRST -> accounts/campus_user_profiles (deadlock-safe with Collector)
    slot = fetch_by_id_or_code(cur, "booth_slots", slot_identifier, for_update=True)
    if slot is None:
        raise ApiError(400, "Record not found.")

    lock_active_campus_user(cur, actor.id)

    # Enforce max 1 active CONFIRMED booking and no active queue ticket
    cur.execute(
        """
        SELECT 1
        FROM public.priority_bookings
        WHERE campus_user_id = %s
          AND status = 'CONFIRMED'
        LIMIT 1
        """,
        (actor.id,),
    )
    if cur.fetchone() is not None or _has_active_ticket(cur, actor.id):
        raise ApiError(409, "Already booked.")

    ticket_number = _allocate_priority_number(cur, slot, now_dt)

    cur.execute(
        """
        INSERT INTO public.priority_bookings (
          campus_user_id,
          booth_slot_id,
          priority_ticket_code,
          status,
          ownership_transfer_accepted_at,
          booked_at,
          created_at,
          updated_at
        )
        VALUES (%s, %s, %s, 'CONFIRMED', %s, %s, %s, %s)
        RETURNING id, booking_code
        """,
        (actor.id, slot["id"], ticket_number, now_dt, now_dt, now_dt, now_dt),
    )
    booking = cur.fetchone()
    booking_id: UUID = booking["id"]
    booking_code: str = booking["booking_code"]

    declared_out: list[DeclaredItemOut] = []
    for device in items:
        cur.execute(
            """
            INSERT INTO public.declared_booking_items (
              priority_booking_id,
              category,
              size_tier,
              model_description,
              status,
              created_at
            )
            VALUES (%s, %s, %s, %s, 'PENDING', %s)
            RETURNING declared_code, status::text AS status, category::text AS category,
                      size_tier::text AS size_tier, model_description
            """,
            (booking_id, device.category, device.sizeTier, device.model, now_dt),
        )
        dec = cur.fetchone()
        declared_out.append(
            DeclaredItemOut(
                id=dec["declared_code"],
                status=dec["status"],
                category=dec["category"],
                sizeTier=dec["size_tier"],
                model=dec["model_description"],
            )
        )

    create_notification(
        cur,
        recipient_account_id=actor.id,
        notification_type="BOOKING_CONFIRMED",
        category="SCHEDULE_COMPLIANCE",
        title="Booking confirmed",
        message=f"Booking confirmed · {booking_code}",
        target_url=f"/campus/bookings/{booking_code}",
        ref_id=booking_code,
        created_at=now_dt,
    )
    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="CAMPUS_USER",
        event_type="BOOKING_CONFIRMED",
        target_entity_type="priority_bookings",
        target_entity_id=booking_id,
        target_record_code=booking_code,
        after_data={
            "slot_code": slot["slot_code"],
            "priority_ticket_code": ticket_number,
            "declared_codes": [d.id for d in declared_out],
        },
        created_at=now_dt,
    )

    return BookingOut(
        id=booking_code,
        slotId=slot["slot_code"],
        visitor=str(actor.id),
        number=ticket_number,
        status="CONFIRMED",
        items=declared_out,
    )


def reschedule_booking(
    cur: Any,
    actor: SessionActor,
    *,
    booking_identifier: str,
    target_slot_identifier: str,
) -> BookingOut:
    """POST /api/v3/campus/reschedule — Move an active booking to another open slot in the same week."""
    now_dt = app_now(cur)

    # Probe IDs first so we can lock both booth_slots in deterministic UUID order (deadlock-free)
    probe_booking = fetch_by_id_or_code(cur, "priority_bookings", booking_identifier, for_update=False)
    if probe_booking is None:
        raise ApiError(400, "Record not found.")
    probe_target = fetch_by_id_or_code(cur, "booth_slots", target_slot_identifier, for_update=False)
    if probe_target is None:
        raise ApiError(400, "Record not found.")

    slot_ids = sorted({probe_booking["booth_slot_id"], probe_target["id"]})
    cur.execute(
        "SELECT * FROM public.booth_slots WHERE id = ANY(%s) ORDER BY id ASC FOR UPDATE",
        (slot_ids,),
    )
    locked_slots = {row["id"]: row for row in cur.fetchall()}

    cur.execute(
        "SELECT * FROM public.priority_bookings WHERE id = %s FOR UPDATE",
        (probe_booking["id"],),
    )
    booking = cur.fetchone()
    if booking is None:
        raise ApiError(400, "Record not found.")

    # If another concurrent transaction moved booking to a third slot, lock it cleanly
    old_slot = locked_slots.get(booking["booth_slot_id"])
    if old_slot is None:
        cur.execute("SELECT * FROM public.booth_slots WHERE id = %s FOR UPDATE", (booking["booth_slot_id"],))
        old_slot = cur.fetchone()
    target_slot = locked_slots.get(probe_target["id"])
    if old_slot is None or target_slot is None:
        raise ApiError(400, "Record not found.")

    lock_active_campus_user(cur, actor.id)

    if (
        booking["campus_user_id"] != actor.id
        or booking["status"] != "CONFIRMED"
        or _has_active_ticket(cur, actor.id)
        or old_slot["id"] == target_slot["id"]
        or old_slot["weekly_roster_id"] != target_slot["weekly_roster_id"]
        or not before_booking_cutoff(now_dt, old_slot["starts_at"])
    ):
        raise ApiError(409, "This booking cannot be rescheduled.")

    new_number = _allocate_priority_number(cur, target_slot, now_dt)
    old_number = booking["priority_ticket_code"]

    cur.execute(
        """
        UPDATE public.priority_bookings
        SET booth_slot_id = %s,
            priority_ticket_code = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (target_slot["id"], new_number, now_dt, booking["id"]),
    )

    booking_code: str = booking["booking_code"]
    create_notification(
        cur,
        recipient_account_id=actor.id,
        notification_type="BOOKING_RESCHEDULED",
        category="SCHEDULE_COMPLIANCE",
        title="Booking rescheduled",
        message=f"Booking rescheduled · {booking_code}",
        target_url=f"/campus/bookings/{booking_code}",
        ref_id=booking_code,
        created_at=now_dt,
    )
    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="CAMPUS_USER",
        event_type="BOOKING_RESCHEDULED",
        target_entity_type="priority_bookings",
        target_entity_id=booking["id"],
        target_record_code=booking_code,
        before_data={"slot_code": old_slot["slot_code"], "priority_ticket_code": old_number},
        after_data={"slot_code": target_slot["slot_code"], "priority_ticket_code": new_number},
        created_at=now_dt,
    )

    return _load_booking_out(cur, booking["id"], target_slot["slot_code"])


def cancel_booking(
    cur: Any,
    actor: SessionActor,
    *,
    booking_identifier: str,
    expected_late: bool,
) -> None:
    """POST /api/v3/campus/cancel — Free cancel before 23:59 MYT, or +1 Strike (CUTOFF_CHANGED guarded)."""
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

    # If booking was rescheduled between probe and lock, lock its actual slot
    if booking["booth_slot_id"] != slot["id"]:
        cur.execute("SELECT * FROM public.booth_slots WHERE id = %s FOR UPDATE", (booking["booth_slot_id"],))
        slot = cur.fetchone()
        if slot is None:
            raise ApiError(400, "Record not found.")

    lock_active_campus_user(cur, actor.id)

    if booking["campus_user_id"] != actor.id or booking["status"] != "CONFIRMED":
        raise ApiError(409, "This booking can no longer be cancelled.")

    cur.execute(
        """
        SELECT 1
        FROM public.queue_tickets
        WHERE priority_booking_id = %s
          AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
        LIMIT 1
        """,
        (booking["id"],),
    )
    if cur.fetchone() is not None:
        raise ApiError(409, "Leave the live queue to cancel an active booth visit.")

    is_late = not before_booking_cutoff(now_dt, slot["starts_at"])
    if is_late != expected_late:
        raise ApiError(409, "Review the cancellation penalty.", code="CUTOFF_CHANGED")

    cancellation_type = "LATE_USER_CANCEL" if is_late else "FREE_USER_CANCEL"
    cur.execute(
        """
        UPDATE public.priority_bookings
        SET status = 'CANCELLED',
            cancelled_at = %s,
            cancellation_type = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, cancellation_type, now_dt, booking["id"]),
    )

    booking_code: str = booking["booking_code"]
    if is_late:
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
        before_data={"status": "CONFIRMED"},
        after_data={
            "status": "CANCELLED",
            "cancellation_type": cancellation_type,
            "late": is_late,
        },
        created_at=now_dt,
    )
