from typing import Any
from uuid import UUID

from app.core.audit import create_notification, log_audit
from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.db.clock import app_now, to_iso
from app.db.pool import fetch_by_id_or_code, parse_uuid
from app.schemas.common import HandoverOut
from app.services.collector.photos import clear_pending_photos_for_tickets


def compute_slot_handover_revision(cur: Any, booth_slot_id: UUID) -> int:
    """Compute strictly monotonic shift handoverRevision under an active booth_slots row lock.

    Sums `ewaste_items.version` and `handovers.version` for `booth_slot_id`, so every
    `accept`, `edit`, `handover`, and `cancelHandover` strictly advances the revision
    without adding extra columns to `booth_slots`.
    """
    cur.execute(
        """
        SELECT
          COALESCE((SELECT SUM(version) FROM public.ewaste_items WHERE booth_slot_id = %s), 0) +
          COALESCE((SELECT SUM(version) FROM public.handovers WHERE booth_slot_id = %s), 0)
          AS rev
        """,
        (booth_slot_id, booth_slot_id),
    )
    return int(cur.fetchone()["rev"])


def _select_least_loaded_technician(cur: Any) -> dict[str, Any]:
    """Select the ACTIVE Technician with lowest active lab + awaiting handover workload.

    Counts each distinct item ONCE (both owned open bench/batch items and items in any
    AWAITING handover assigned to that Technician).
    Tie-breaker:
      1. Oldest MAX(confirmed_at) on COLLECTOR-origin CONFIRMED handovers (NULLS FIRST)
      2. Lowest account UUID text ASC
    """
    cur.execute(
        """
        WITH tech_loads AS (
          SELECT
            a.id,
            a.account_code,
            a.full_name,
            (
              SELECT COUNT(DISTINCT ei.id)
              FROM public.ewaste_items ei
              WHERE (
                ei.owner_tech_id = a.id
                AND ei.status IN ('INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH')
              ) OR EXISTS (
                SELECT 1
                FROM public.handover_items hi
                JOIN public.handovers h ON h.id = hi.handover_id
                WHERE hi.ewaste_item_id = ei.id
                  AND h.assigned_tech_id = a.id
                  AND h.status = 'AWAITING'
              )
            ) AS active_load,
            (
              SELECT MAX(h.confirmed_at)
              FROM public.handovers h
              WHERE h.assigned_tech_id = a.id
                AND h.origin = 'COLLECTOR'
                AND h.status = 'CONFIRMED'
            ) AS last_collector_confirmed_at
          FROM public.accounts a
          WHERE a.role = 'TECHNICIAN'
            AND a.status = 'ACTIVE'
        )
        SELECT id, account_code, full_name, active_load, last_collector_confirmed_at
        FROM tech_loads
        ORDER BY
          active_load ASC,
          last_collector_confirmed_at ASC NULLS FIRST,
          id::text ASC
        LIMIT 1
        """
    )
    tech = cur.fetchone()
    if tech is None:
        raise ApiError(409, "No active technician.")
    return tech


def submit_handover(
    cur: Any,
    actor: SessionActor,
    *,
    slot_identifier: str,
    item_identifiers: list[str],
    placement_confirmed: bool,
    expected_revision: int,
) -> HandoverOut:
    """POST /api/v3/collector/handover — Submit exact shift RECEIVED items in 2 boxes to least-loaded Tech."""
    if placement_confirmed is not True:
        raise ApiError(422, "Confirm physical placement.")
    if not item_identifiers:
        raise ApiError(422, "Select at least one received item to hand over.")

    now_dt = app_now(cur)

    # 1. Lock the shift booth_slot to serialize concurrent intake/edits/handovers
    slot = fetch_by_id_or_code(cur, "booth_slots", slot_identifier, for_update=True)
    if slot is None:
        raise ApiError(400, "Record not found.")
    if slot["collector_id"] != actor.id:
        raise ApiError(409, "The shift inventory changed. Review all received items.")

    # 2. Verify monotonic handoverRevision
    current_revision = compute_slot_handover_revision(cur, slot["id"])
    if current_revision != expected_revision:
        raise ApiError(409, "The shift inventory changed. Review all received items.")

    # 3. Lock all RECEIVED items for this shift owned by this Collector
    cur.execute(
        """
        SELECT id, item_code, queue_ticket_id, owner_tech_id, batch_id
        FROM public.ewaste_items
        WHERE booth_slot_id = %s
          AND collected_by_collector_id = %s
          AND status = 'RECEIVED'
        ORDER BY collected_at ASC, item_code ASC
        FOR UPDATE
        """,
        (slot["id"], actor.id),
    )
    ready_items = cur.fetchall()
    if not ready_items:
        raise ApiError(409, "The shift inventory changed. Review all received items.")

    # Verify exact 1-to-1 item set match (accepting APC-XXXXXX codes or UUIDs; reject duplicates/subsets/extras)
    by_code = {row["item_code"]: row["id"] for row in ready_items}
    by_uuid = {row["id"]: row["id"] for row in ready_items}
    submitted_uuids: list[UUID] = []
    seen_uuids: set[UUID] = set()

    for raw_ident in item_identifiers:
        matched_uid = by_code.get(raw_ident)
        if matched_uid is None:
            parsed = parse_uuid(raw_ident)
            if parsed is not None:
                matched_uid = by_uuid.get(parsed)
        if matched_uid is None or matched_uid in seen_uuids:
            raise ApiError(409, "The shift inventory changed. Review all received items.")
        seen_uuids.add(matched_uid)
        submitted_uuids.append(matched_uid)

    if len(seen_uuids) != len(ready_items):
        raise ApiError(409, "The shift inventory changed. Review all received items.")

    if any(row["owner_tech_id"] is not None or row["batch_id"] is not None for row in ready_items):
        raise ApiError(409, "The shift inventory changed. Review all received items.")

    # Verify none of these items already sit in an active AWAITING handover
    ready_ids = [row["id"] for row in ready_items]
    cur.execute(
        """
        SELECT 1
        FROM public.handover_items hi
        JOIN public.handovers h ON h.id = hi.handover_id
        WHERE hi.ewaste_item_id = ANY(%s)
          AND h.status = 'AWAITING'
        LIMIT 1
        """,
        (ready_ids,),
    )
    if cur.fetchone():
        raise ApiError(409, "The shift inventory changed. Review all received items.")

    # 4. Select least-loaded ACTIVE Technician with exact tie-breaker
    chosen_tech = _select_least_loaded_technician(cur)
    tech_id: UUID = chosen_tech["id"]

    # 5. Create COLLECTOR handover + handover_items + transition items RECEIVED -> HANDOVER_SUBMITTED
    cur.execute(
        """
        INSERT INTO public.handovers (
          origin,
          booth_slot_id,
          collector_id,
          source_tech_id,
          reassigned_by_admin_id,
          reassignment_reason,
          assigned_tech_id,
          status,
          placement_confirmed_at,
          submitted_at
        )
        VALUES ('COLLECTOR', %s, %s, NULL, NULL, NULL, %s, 'AWAITING', %s, %s)
        RETURNING id, handover_code, submitted_at
        """,
        (slot["id"], actor.id, tech_id, now_dt, now_dt),
    )
    handover = cur.fetchone()
    handover_id: UUID = handover["id"]
    handover_code: str = handover["handover_code"]

    for item_uid in ready_ids:
        cur.execute(
            """
            INSERT INTO public.handover_items (handover_id, ewaste_item_id, checked_by_tech, checked_at)
            VALUES (%s, %s, false, NULL)
            """,
            (handover_id, item_uid),
        )

    # DB trigger `bump_version_ewaste_items` increments each item's version too
    cur.execute(
        """
        UPDATE public.ewaste_items
        SET status = 'HANDOVER_SUBMITTED',
            owner_tech_id = NULL,
            updated_at = %s
        WHERE id = ANY(%s)
        """,
        (now_dt, ready_ids),
    )

    # Clear any abandoned edit pending photos attached to handed-over items' tickets
    ticket_ids = list({row["queue_ticket_id"] for row in ready_items if row["queue_ticket_id"] is not None})
    clear_pending_photos_for_tickets(cur, actor.id, ticket_ids, now_dt)

    item_codes = [row["item_code"] for row in ready_items]
    create_notification(
        cur,
        recipient_account_id=tech_id,
        notification_type="HANDOVER_AWAITING",
        category="OPERATIONS",
        title="Handover awaiting receipt",
        message=f"Handover awaiting receipt · {handover_code}",
        target_url=f"/technician/handovers/{handover_code}",
        ref_id=handover_code,
        created_at=now_dt,
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="HANDOVER_SUBMITTED",
        target_entity_type="handovers",
        target_entity_id=handover_id,
        target_record_code=handover_code,
        after_data={
            "slot_code": slot["slot_code"],
            "assigned_tech_id": str(tech_id),
            "assigned_tech_code": chosen_tech["account_code"],
            "item_codes": item_codes,
        },
        created_at=now_dt,
    )

    return HandoverOut(
        id=handover_code,
        origin="COLLECTOR",
        slotId=slot["slot_code"],
        collectorId=str(actor.id),
        assignedTechId=str(tech_id),
        status="AWAITING",
        submittedAt=to_iso(handover["submitted_at"]) or "",
        confirmedAt=None,
        items=item_codes,
        itemCount=len(item_codes),
        collectorAccountCode=actor.account_code,
        assignedTechAccountCode=chosen_tech["account_code"],
    )


def cancel_handover(
    cur: Any,
    actor: SessionActor,
    handover_identifier: str,
) -> None:
    """POST /api/v3/collector/cancelHandover — Cancel own COLLECTOR AWAITING handover before Tech receipt."""
    now_dt = app_now(cur)

    # Row-level lock on handovers for mutual exclusion with tech.receive and admin.reassign
    handover = fetch_by_id_or_code(cur, "handovers", handover_identifier, for_update=True)
    if handover is None:
        raise ApiError(400, "Record not found.")

    # Strict 403 guard against cancelling ADMIN_REASSIGN transfer handovers or other Collectors' handovers
    if handover["origin"] == "ADMIN_REASSIGN":
        raise ApiError(403, "Only Collector handovers can be cancelled.")
    if handover["collector_id"] != actor.id:
        raise ApiError(403, "Only the submitting Collector can cancel this handover.")

    # Lock owning booth_slot so revision & concurrent handovers stay serialized
    if handover["booth_slot_id"] is not None:
        cur.execute(
            "SELECT id FROM public.booth_slots WHERE id = %s FOR UPDATE",
            (handover["booth_slot_id"],),
        )

    if handover["status"] != "AWAITING" or handover["booth_slot_id"] is None:
        raise ApiError(409, "Only awaiting handovers can be cancelled before receipt.")

    cur.execute(
        """
        SELECT ei.id, ei.item_code, ei.status::text AS status
        FROM public.handover_items hi
        JOIN public.ewaste_items ei ON ei.id = hi.ewaste_item_id
        WHERE hi.handover_id = %s
        ORDER BY ei.item_code ASC
        FOR UPDATE OF ei
        """,
        (handover["id"],),
    )
    linked_items = cur.fetchall()
    if not linked_items or any(row["status"] != "HANDOVER_SUBMITTED" for row in linked_items):
        raise ApiError(409, "Handover items are no longer awaiting receipt.")

    # Transition handover -> CANCELLED (trigger bumps handovers.version -> bumps handoverRevision)
    cur.execute(
        """
        UPDATE public.handovers
        SET status = 'CANCELLED',
            cancelled_at = %s
        WHERE id = %s
        """,
        (now_dt, handover["id"]),
    )

    # Revert linked items -> RECEIVED (trigger bumps ewaste_items.version -> bumps handoverRevision)
    item_ids = [row["id"] for row in linked_items]
    cur.execute(
        """
        UPDATE public.ewaste_items
        SET status = 'RECEIVED',
            owner_tech_id = NULL,
            updated_at = %s
        WHERE id = ANY(%s)
        """,
        (now_dt, item_ids),
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="COLLECTOR",
        event_type="HANDOVER_CANCELLED",
        target_entity_type="handovers",
        target_entity_id=handover["id"],
        target_record_code=handover["handover_code"],
        before_data={"status": "AWAITING"},
        after_data={
            "status": "CANCELLED",
            "reverted_items": [row["item_code"] for row in linked_items],
        },
        created_at=now_dt,
    )
