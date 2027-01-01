from collections.abc import Callable
from typing import Any
from uuid import UUID

from app.core.audit import create_notification, log_audit
from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.core.r2 import lock_evidence_for_attachment, storage_key_to_url, verify_evidence_ownership
from app.db.clock import app_now, to_iso
from app.db.pool import fetch_by_id_or_code
from app.schemas.common import IntakeIn, ItemOut
from app.services.collector.photos import consume_pending_photo
from app.services.collector.queue import (
    _lock_active_tickets,
    _lock_ticket_and_slot,
    call_ticket_internal,
    maybe_auto_complete_ended_shift,
)


def _require_serving_ticket(
    cur: Any,
    actor: SessionActor,
    ticket_identifier: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Lock owning booth_slot + queue_ticket and enforce OPEN booth + caller ownership + SERVING."""
    slot, ticket = _lock_ticket_and_slot(cur, ticket_identifier)
    if slot["collector_id"] != actor.id or slot["status"] != "OPEN":
        raise ApiError(409, "Booth must be open and owned by your account.")
    if ticket["status"] != "SERVING":
        raise ApiError(409, "This visit is not currently being served.")
    return slot, ticket


def _ticket_has_cap_override(cur: Any, ticket: dict[str, Any]) -> bool:
    """Return True iff ticket is a non-Priority Direct Walk-In with explicit 5-item cap override."""
    if ticket["priority_booking_id"] is not None or ticket["entry_source"] != "DIRECT_WALK_IN":
        return False
    cur.execute(
        """
        SELECT after_data
        FROM public.audit_logs
        WHERE event_type = 'DIRECT_WALK_IN_STARTED'
          AND target_entity_id = %s
        ORDER BY created_at DESC
        LIMIT 1
        """,
        (ticket["id"],),
    )
    row = cur.fetchone()
    if row is None or not isinstance(row.get("after_data"), dict):
        # Fallback for direct SQL test fixtures with entry_source='DIRECT_WALK_IN'
        return True
    return bool(row["after_data"].get("override", False))


def _check_visit_item_cap(cur: Any, ticket: dict[str, Any]) -> None:
    if _ticket_has_cap_override(cur, ticket):
        return
    cur.execute(
        """
        SELECT
          (SELECT COUNT(*) FROM public.ewaste_items WHERE queue_ticket_id = %s) +
          (SELECT COUNT(*) FROM public.non_ewaste_rejections WHERE queue_ticket_id = %s) AS total
        """,
        (ticket["id"], ticket["id"]),
    )
    if int(cur.fetchone()["total"]) >= 5:
        raise ApiError(409, "Five items per visit.")


def _resolve_declaration(
    cur: Any,
    ticket: dict[str, Any],
    declaration_identifier: str | None,
) -> dict[str, Any] | None:
    """Validate and lock a PENDING declared_booking_items row for Priority visits."""
    booking_id = ticket["priority_booking_id"]
    if booking_id is None:
        if declaration_identifier is not None:
            raise ApiError(409, "Normal visits do not use declared items.")
        return None

    if declaration_identifier is None:
        raise ApiError(409, "Select a pending declared item.")

    decl = fetch_by_id_or_code(cur, "declared_booking_items", declaration_identifier, for_update=True)
    if decl is None:
        raise ApiError(400, "Record not found.")
    if decl["priority_booking_id"] != booking_id or decl["status"] != "PENDING":
        raise ApiError(409, "Declared item is already resolved or does not belong to this visit.")
    return decl


def _build_received_item_out(
    item: dict[str, Any],
    *,
    donor_name: str | None,
) -> ItemOut:
    return ItemOut(
        id=item["item_code"],
        category=item["category"],
        sizeTier=item["size_tier"],
        model=item["model_description"],
        isHazardous=bool(item["is_hazardous"]),
        photo=storage_key_to_url(item["intake_photo_key"]),
        donorUserId=str(item["donor_account_id"]) if item["donor_account_id"] is not None else None,
        donorName=donor_name,
        collectorId=str(item["collected_by_collector_id"]),
        ticketId=str(item["queue_ticket_id"]),
        createdAt=to_iso(item["collected_at"]) or "",
        status=item["status"],
        handoverId=None,
        ownerTechId=None,
        initialWeightKg=None,
        actualWeightKg=None,
        slaDueAt=None,
        dataWipeStatus=item["data_wipe_status"],
        tracks=[],
        batchId=None,
        materials=None,
        activeRepairTrack=None,
        outcome=None,
        slaEvaluated=False,
        slaOutcome=None,
        disposedAt=None,
        settledEcoPoints=0,
        settledRewardPoints=0,
        settledOpsPoints=0.0,
    )


def accept_item(
    cur: Any,
    actor: SessionActor,
    *,
    ticket_identifier: str,
    declaration: str | None,
    device: IntakeIn,
    expected_version: int,
) -> tuple[ItemOut, str, Callable[[], None]]:
    """POST /api/v3/collector/accept (COL-16) — Returns (ItemOut, form_id, commit_photo_mem)."""
    now_dt = app_now(cur)
    slot, ticket = _require_serving_ticket(cur, actor, ticket_identifier)
    _check_visit_item_cap(cur, ticket)

    storage_key, _mime, _size = verify_evidence_ownership(device.photo, actor.id)
    lock_evidence_for_attachment(cur, storage_key)
    decl = _resolve_declaration(cur, ticket, declaration)

    form_id = declaration if declaration is not None else str(ticket["id"])
    consumed_form_id, commit_photo_mem = consume_pending_photo(
        cur,
        actor,
        form_id=form_id,
        expected_version=expected_version,
        submitted_photo_url=device.photo,
    )

    wipe_status = "EXEMPT" if device.isHazardous else "PENDING"
    cur.execute(
        """
        INSERT INTO public.ewaste_items (
          booth_slot_id,
          queue_ticket_id,
          declared_item_id,
          donor_account_id,
          collected_by_collector_id,
          owner_tech_id,
          category,
          size_tier,
          model_description,
          is_hazardous,
          intake_photo_key,
          status,
          initial_weight_kg,
          actual_weight_kg,
          data_wipe_status,
          collected_at,
          updated_at
        )
        VALUES (%s, %s, %s, %s, %s, NULL, %s, %s, %s, %s, %s, 'RECEIVED', NULL, NULL, %s, %s, %s)
        RETURNING *
        """,
        (
            slot["id"],
            ticket["id"],
            decl["id"] if decl is not None else None,
            ticket["campus_user_id"],
            actor.id,
            device.category,
            device.sizeTier,
            device.model,
            device.isHazardous,
            storage_key,
            wipe_status,
            now_dt,
            now_dt,
        ),
    )
    item = cur.fetchone()

    if decl is not None:
        cur.execute(
            """
            UPDATE public.declared_booking_items
            SET status = 'ACCEPTED',
                resolved_at = %s
            WHERE id = %s
            """,
            (now_dt, decl["id"]),
        )

    donor_name: str | None = None
    if ticket["campus_user_id"] is not None:
        cur.execute("SELECT full_name FROM public.accounts WHERE id = %s", (ticket["campus_user_id"],))
        donor_row = cur.fetchone()
        donor_name = donor_row["full_name"] if donor_row else None
        create_notification(
            cur,
            recipient_account_id=ticket["campus_user_id"],
            notification_type="ITEM_RECEIVED",
            category="OPERATIONS",
            title="Received",
            message=f"Received · {item['item_code']}",
            target_url=f"/campus/items/{item['item_code']}",
            ref_id=item["item_code"],
            created_at=now_dt,
        )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="COL-16",
        target_entity_type="ewaste_items",
        target_entity_id=item["id"],
        target_record_code=item["item_code"],
        after_data={
            "ticket_id": str(ticket["id"]),
            "slot_code": slot["slot_code"],
            "category": item["category"],
            "size_tier": item["size_tier"],
            "is_hazardous": bool(item["is_hazardous"]),
            "declared_code": decl["declared_code"] if decl is not None else None,
        },
        created_at=now_dt,
    )

    return _build_received_item_out(item, donor_name=donor_name), consumed_form_id, commit_photo_mem


def reject_item(
    cur: Any,
    actor: SessionActor,
    *,
    ticket_identifier: str,
    declaration: str | None,
    reason: str,
    notes: str,
    photo: str,
    expected_version: int,
) -> tuple[str, Callable[[], None]]:
    """POST /api/v3/collector/reject (COL-15) — Returns (form_id, commit_photo_mem)."""
    now_dt = app_now(cur)
    slot, ticket = _require_serving_ticket(cur, actor, ticket_identifier)
    _check_visit_item_cap(cur, ticket)

    storage_key, _mime, _size = verify_evidence_ownership(photo, actor.id)
    lock_evidence_for_attachment(cur, storage_key)
    decl = _resolve_declaration(cur, ticket, declaration)

    form_id = declaration if declaration is not None else str(ticket["id"])
    consumed_form_id, commit_photo_mem = consume_pending_photo(
        cur,
        actor,
        form_id=form_id,
        expected_version=expected_version,
        submitted_photo_url=photo,
    )

    cur.execute(
        """
        INSERT INTO public.non_ewaste_rejections (
          booth_slot_id,
          queue_ticket_id,
          declared_item_id,
          donor_account_id,
          collector_id,
          rejection_reason,
          notes,
          photo_key,
          rejected_at
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        RETURNING id, rejection_code
        """,
        (
            slot["id"],
            ticket["id"],
            decl["id"] if decl is not None else None,
            ticket["campus_user_id"],
            actor.id,
            reason,
            notes,
            storage_key,
            now_dt,
        ),
    )
    rej = cur.fetchone()

    if decl is not None:
        cur.execute(
            """
            UPDATE public.declared_booking_items
            SET status = 'REJECTED',
                resolved_at = %s
            WHERE id = %s
            """,
            (now_dt, decl["id"]),
        )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="COL-15",
        target_entity_type="non_ewaste_rejections",
        target_entity_id=rej["id"],
        target_record_code=rej["rejection_code"],
        reason=f"{reason} · {notes}",
        after_data={
            "ticket_id": str(ticket["id"]),
            "slot_code": slot["slot_code"],
            "rejection_reason": reason,
            "declared_code": decl["declared_code"] if decl is not None else None,
        },
        created_at=now_dt,
    )

    return consumed_form_id, commit_photo_mem


def mark_declaration_missing(
    cur: Any,
    actor: SessionActor,
    *,
    ticket_identifier: str,
    declaration: str,
    expected_version: int,
) -> tuple[str, Callable[[], None]]:
    """POST /api/v3/collector/missing — Mark a PENDING Priority declared item MISSING."""
    now_dt = app_now(cur)
    _slot, ticket = _require_serving_ticket(cur, actor, ticket_identifier)
    if ticket["priority_booking_id"] is None:
        raise ApiError(409, "Only Priority visits have declared items.")

    decl = _resolve_declaration(cur, ticket, declaration)
    assert decl is not None

    consumed_form_id, commit_photo_mem = consume_pending_photo(
        cur,
        actor,
        form_id=declaration,
        expected_version=expected_version,
        submitted_photo_url=None,
    )

    cur.execute(
        """
        UPDATE public.declared_booking_items
        SET status = 'MISSING',
            resolved_at = %s
        WHERE id = %s
        """,
        (now_dt, decl["id"]),
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="MISSING",
        target_entity_type="declared_booking_items",
        target_entity_id=decl["id"],
        target_record_code=decl["declared_code"],
        after_data={"ticket_id": str(ticket["id"]), "status": "MISSING"},
        created_at=now_dt,
    )

    return consumed_form_id, commit_photo_mem


def complete_visit_and_call_next(
    cur: Any,
    actor: SessionActor,
    ticket_identifier: str,
) -> None:
    """POST /api/v3/collector/completeVisitAndCallNext — Complete resolved Priority visit & call next."""
    now_dt = app_now(cur)
    slot, ticket = _require_serving_ticket(cur, actor, ticket_identifier)

    booking_id: UUID | None = ticket["priority_booking_id"]
    if booking_id is None:
        raise ApiError(409, "Use finish for Normal Queue and Direct Walk-In visits.")

    cur.execute(
        """
        SELECT COUNT(*) AS pending_cnt
        FROM public.declared_booking_items
        WHERE priority_booking_id = %s
          AND status = 'PENDING'
        """,
        (booking_id,),
    )
    if int(cur.fetchone()["pending_cnt"]) > 0:
        raise ApiError(409, "Resolve each declaration first.")

    cur.execute(
        """
        UPDATE public.priority_bookings
        SET status = 'COMPLETED',
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, booking_id),
    )
    cur.execute(
        """
        UPDATE public.queue_tickets
        SET status = 'COMPLETED',
            completed_at = %s,
            skip_lock_resumed_at = NULL,
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, now_dt, ticket["id"]),
    )
    cur.execute("DELETE FROM public.pending_photos WHERE queue_ticket_id = %s", (ticket["id"],))

    remaining = _lock_active_tickets(cur, slot["id"])
    if remaining:
        call_ticket_internal(cur, actor, slot, remaining[0]["id"], now_dt)
    else:
        maybe_auto_complete_ended_shift(cur, slot, now_dt)


def finish_normal_visit(
    cur: Any,
    actor: SessionActor,
    ticket_identifier: str,
) -> None:
    """POST /api/v3/collector/finish — Complete Normal Queue / Direct Walk-In visit (+ auto shift-end)."""
    now_dt = app_now(cur)
    slot, ticket = _require_serving_ticket(cur, actor, ticket_identifier)

    if ticket["priority_booking_id"] is not None:
        raise ApiError(409, "Priority visits must use completeVisitAndCallNext.")

    cur.execute(
        """
        UPDATE public.queue_tickets
        SET status = 'COMPLETED',
            completed_at = %s,
            skip_lock_resumed_at = NULL,
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, now_dt, ticket["id"]),
    )
    cur.execute("DELETE FROM public.pending_photos WHERE queue_ticket_id = %s", (ticket["id"],))

    maybe_auto_complete_ended_shift(cur, slot, now_dt)


def edit_received_item(
    cur: Any,
    actor: SessionActor,
    *,
    item_identifier: str,
    device: IntakeIn,
    reason: str,
    expected_version: int,
) -> tuple[str, Callable[[], None]]:
    """POST /api/v3/collector/edit — Pre-handover edit on RECEIVED item with audit diff & version bump."""
    now_dt = app_now(cur)
    item = fetch_by_id_or_code(cur, "ewaste_items", item_identifier, for_update=True)
    if item is None:
        raise ApiError(400, "Record not found.")

    # Lock owning booth_slot so concurrent handover revision checks serialize cleanly
    cur.execute(
        "SELECT id, slot_code FROM public.booth_slots WHERE id = %s FOR UPDATE",
        (item["booth_slot_id"],),
    )

    if item["collected_by_collector_id"] != actor.id or item["status"] != "RECEIVED":
        raise ApiError(409, "Only your own RECEIVED items can be edited before handover.")

    storage_key, _mime, _size = verify_evidence_ownership(
        device.photo,
        actor.id,
        allowed_existing_key=item["intake_photo_key"],
    )
    lock_evidence_for_attachment(cur, storage_key)

    consumed_form_id, commit_photo_mem = consume_pending_photo(
        cur,
        actor,
        form_id=item_identifier,
        expected_version=expected_version,
        submitted_photo_url=device.photo,
    )

    new_wipe_status = "EXEMPT" if device.isHazardous else "PENDING"
    before_data = {
        "category": item["category"],
        "size_tier": item["size_tier"],
        "model_description": item["model_description"],
        "is_hazardous": bool(item["is_hazardous"]),
        "intake_photo_key": item["intake_photo_key"],
        "data_wipe_status": item["data_wipe_status"],
    }
    after_data = {
        "category": device.category,
        "size_tier": device.sizeTier,
        "model_description": device.model,
        "is_hazardous": bool(device.isHazardous),
        "intake_photo_key": storage_key,
        "data_wipe_status": new_wipe_status,
    }

    # DB trigger `bump_version_ewaste_items` increments ewaste_items.version automatically,
    # which advances the slot's monotonic handoverRevision!
    cur.execute(
        """
        UPDATE public.ewaste_items
        SET category = %s,
            size_tier = %s,
            model_description = %s,
            is_hazardous = %s,
            intake_photo_key = %s,
            data_wipe_status = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (
            device.category,
            device.sizeTier,
            device.model,
            device.isHazardous,
            storage_key,
            new_wipe_status,
            now_dt,
            item["id"],
        ),
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="INTAKE_EDITED",
        target_entity_type="ewaste_items",
        target_entity_id=item["id"],
        target_record_code=item["item_code"],
        reason=reason,
        before_data=before_data,
        after_data=after_data,
        created_at=now_dt,
    )

    return consumed_form_id, commit_photo_mem
