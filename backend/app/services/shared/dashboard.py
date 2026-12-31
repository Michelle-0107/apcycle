from datetime import datetime, time, timedelta
from decimal import Decimal
import json
from typing import Any
from uuid import UUID

from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.core.r2 import storage_key_to_url
from app.db.clock import MYT, SKIP_LOCK_MS, app_now, myt_week_start, to_iso, to_myt
from app.db.pool import parse_uuid
from app.services.collector.handover import compute_slot_handover_revision
from app.services.collector.intake import _ticket_has_cap_override
from app.services.shared.auth_service import build_account_out, project_account_row
from app.services.shared.deadlines import (
    ensure_weekly_roster_and_slots,
    is_emergency_backup_slot,
    rotate_checkin_code_if_expired,
)

_CATEGORIES: tuple[str, ...] = (
    "LAPTOP",
    "PHONE_TABLET",
    "BATTERY_POWERBANK",
    "CHARGER_CABLE",
    "AUDIO_ACCESSORY",
    "PERIPHERAL",
    "MONITOR",
    "DESKTOP",
    "EWASTE_METAL",
)
_CAMPUS_ALLOWED_NOTIF_TYPES = frozenset(
    {
        "BOOKING_CONFIRMED",
        "BOOKING_RESCHEDULED",
        "BOOKING_CANCELLED",
        "STRIKE_ISSUED",
        "ACCOUNT_SUSPENDED",
        "ACCOUNT_UNSUSPENDED",
        "URGENT_BOOTH_CLOSURE",
        "ITEM_RECEIVED",
        "ITEM_RECYCLED",
        "POINTS_AWARDED",
        "VOUCHER_ISSUED",
        "LEGACY",
    }
)
_STAKE_LEDGER_TYPES = frozenset(
    {"INITIAL_STAKE", "STAKE_TOP_UP", "STAKE_ADMIN_RESET", "NO_SHOW_PENALTY"}
)


def _units(val: float | Decimal | int | None) -> int:
    if val is None:
        return 0
    return int((Decimal(str(val)) * 100).quantize(Decimal("1")))


def _empty_impact() -> dict[str, Any]:
    return {"count": 0, "kg": 0.0}


def aggregate_environmental_report(
    items: list[dict[str, Any]],
    *,
    co2_factor_x100: int = 139,
) -> dict[str, Any]:
    """Compute EnvironmentalReport matching frontend/src/lib/reporting.ts aggregateReport()."""
    reused_u = 0
    reused_cnt = 0
    direct_reuse_u = 0
    direct_reuse_cnt = 0
    repaired_u = 0
    repaired_cnt = 0
    recycled_u = 0
    recycled_cnt = 0
    hazardous_cnt = 0

    cat_u = {c: 0 for c in _CATEGORIES}
    cat_cnt = {c: 0 for c in _CATEGORIES}
    size_u = {"SMALL": 0, "MEDIUM": 0, "LARGE": 0}
    size_cnt = {"SMALL": 0, "MEDIUM": 0, "LARGE": 0}
    mat_u = {"metalsKg": 0, "plasticsKg": 0, "pcbKg": 0, "batteriesKg": 0, "otherKg": 0}

    for item in items:
        status = item.get("status")
        if status not in ("REUSED", "RECYCLED"):
            continue
        if not item.get("disposedAt") or not item.get("actualWeightKg"):
            continue
        w_u = _units(item["actualWeightKg"])
        if w_u <= 0:
            continue

        cat = item["category"]
        sz = item["sizeTier"]
        if cat in cat_u:
            cat_cnt[cat] += 1
            cat_u[cat] += w_u
        if sz in size_u:
            size_cnt[sz] += 1
            size_u[sz] += w_u
        if item.get("isHazardous"):
            hazardous_cnt += 1

        if status == "REUSED":
            reused_cnt += 1
            reused_u += w_u
            if item.get("outcome") == "DIRECT_REUSE":
                direct_reuse_cnt += 1
                direct_reuse_u += w_u
            else:
                repaired_cnt += 1
                repaired_u += w_u
        else:
            recycled_cnt += 1
            recycled_u += w_u
            mats = item.get("materials")
            if isinstance(mats, dict):
                for k in mat_u:
                    mat_u[k] += _units(mats.get(k, 0))

    total_u = reused_u + recycled_u
    return {
        "totalItems": reused_cnt + recycled_cnt,
        "totalKg": total_u / 100,
        "reusedKgPercent": (reused_u * 100) / total_u if total_u else 0,
        "recycledKgPercent": (recycled_u * 100) / total_u if total_u else 0,
        "REUSED": {
            "count": reused_cnt,
            "kg": reused_u / 100,
            "directReuse": {"count": direct_reuse_cnt, "kg": direct_reuse_u / 100},
            "repaired": {"count": repaired_cnt, "kg": repaired_u / 100},
        },
        "RECYCLED": {"count": recycled_cnt, "kg": recycled_u / 100},
        "categories": {c: {"count": cat_cnt[c], "kg": cat_u[c] / 100} for c in _CATEGORIES},
        "sizes": {s: {"count": size_cnt[s], "kg": size_u[s] / 100} for s in ("SMALL", "MEDIUM", "LARGE")},
        "hazardousCount": hazardous_cnt,
        "materials": {k: mat_u[k] / 100 for k in mat_u},
        "co2Kg": (total_u * co2_factor_x100) / 10000,
    }


def build_booth_status(cur: Any, now_dt: datetime | None = None) -> tuple[dict[str, Any], dict[str, Any] | None]:
    """Return (BoothStatus dict, active booth_slot row or None), rotating check-in code if due."""
    now_myt = to_myt(now_dt) if now_dt is not None else app_now(cur)
    cur.execute(
        """
        SELECT *
        FROM public.booth_slots
        WHERE status IN ('OPEN', 'PAUSED')
        ORDER BY starts_at ASC
        LIMIT 1
        """
    )
    slot = cur.fetchone()
    if slot is None:
        return (
            {
                "serverTime": to_iso(now_myt),
                "slotId": None,
                "status": "CLOSED",
                "checkInOpen": False,
                "checkInUntil": None,
                "codeExpiresAt": None,
            },
            None,
        )

    starts_at = to_myt(slot["starts_at"])
    ends_at = to_myt(slot["ends_at"])
    check_in_open = slot["status"] == "OPEN" and starts_at <= now_myt < ends_at
    code_expires_at: datetime | None = None
    if check_in_open:
        _code, code_expires_at = rotate_checkin_code_if_expired(cur, slot, now_myt)

    booth = {
        "serverTime": to_iso(now_myt),
        "slotId": slot["slot_code"],
        "status": "OPEN" if slot["status"] == "OPEN" else "PAUSED",
        "checkInOpen": check_in_open,
        "checkInUntil": to_iso(ends_at),
        "codeExpiresAt": to_iso(code_expires_at) if check_in_open else None,
    }
    return booth, slot


def _build_queue_board(cur: Any, live_slot: dict[str, Any] | None, visitor_id: UUID) -> dict[str, Any]:
    if live_slot is None:
        return {"nowCalling": None, "position": None, "upNext": []}
    cur.execute(
        """
        SELECT id, ticket_code, status::text AS status, campus_user_id
        FROM public.queue_tickets
        WHERE booth_slot_id = %s
          AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
        ORDER BY queue_position ASC, created_at ASC, id ASC
        """,
        (live_slot["id"],),
    )
    rows = cur.fetchall()
    current = next((r for r in rows if r["status"] in ("CALLED", "SERVING")), None)
    waiting = [r for r in rows if current is None or r["id"] != current["id"]]
    pos: int | None = None
    for idx, r in enumerate(waiting, start=1):
        if r["campus_user_id"] == visitor_id:
            pos = idx
            break
    return {
        "nowCalling": current["ticket_code"] if current else None,
        "position": pos,
        "upNext": [r["ticket_code"] for r in waiting],
    }


def _load_settings_dict(cur: Any, *, include_recyclers: bool) -> tuple[dict[str, Any], int]:
    cur.execute(
        """
        SELECT *
        FROM public.system_settings
        WHERE singleton_guard = true
        """
    )
    s = cur.fetchone()
    if s is None:
        raise RuntimeError("Singleton system_settings row missing")

    recyclers: list[dict[str, Any]] = []
    if include_recyclers:
        cur.execute(
            """
            SELECT recycler_code, name, registration_contact_info, is_active
            FROM public.authorized_recyclers
            ORDER BY recycler_code ASC
            """
        )
        recyclers = [
            {
                "id": r["recycler_code"],
                "name": r["name"],
                "contact": r["registration_contact_info"],
                "isActive": bool(r["is_active"]),
            }
            for r in cur.fetchall()
        ]

    co2_x100 = _units(s["co2_kg_per_kg"])
    settings_dict = {
        "version": int(s["version"]),
        "first": int(s["collector_first_shift_pts"]),
        "extra": int(s["collector_extra_shift_pts"]),
        "stakeLoss": int(s["collector_no_show_stake_penalty"]),
        "miss": int(s["collector_weekly_miss_penalty"]),
        "normalHours": int(s["tech_normal_sla_hours"]),
        "hazardHours": int(s["tech_hazardous_sla_hours"]),
        "tech": [
            int(s["tech_repaired_reuse_pts"]),
            int(s["tech_direct_reuse_pts"]),
            int(s["tech_recycle_pts"]),
        ],
        "eco": {
            "directReuse": int(s["user_direct_reuse_pts_per_kg"]),
            "repairedToReuse": int(s["user_repaired_reuse_pts_per_kg"]),
            "recycled": int(s["user_recycle_pts_per_kg"]),
        },
        "collectorGraceDays": int(s["collector_grace_days"]),
        "recyclers": recyclers,
    }
    return settings_dict, co2_x100


def _load_ops_ledger(
    cur: Any,
    *,
    staff_account_id: UUID | None = None,
    cash_payout_only: bool = False,
) -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if staff_account_id is not None:
        clauses.append("le.staff_account_id = %s")
        params.append(staff_account_id)
    if cash_payout_only:
        clauses.append("le.entry_type = 'CASH_PAYOUT'")
    where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    cur.execute(
        f"""
        SELECT
          le.id,
          le.staff_account_id,
          le.entry_type::text AS entry_type,
          le.debit_account::text AS debit_account,
          le.credit_account::text AS credit_account,
          le.amount,
          le.note,
          le.created_at,
          bs.slot_code,
          ei.item_code,
          sp.payout_code,
          wr.week_start_date
        FROM public.staff_ops_ledger_entries le
        LEFT JOIN public.booth_slots bs ON bs.id = le.booth_slot_id
        LEFT JOIN public.ewaste_items ei ON ei.id = le.ewaste_item_id
        LEFT JOIN public.staff_payouts sp ON sp.id = le.payout_id
        LEFT JOIN public.weekly_rosters wr ON wr.id = le.weekly_roster_id
        {where_sql}
        ORDER BY le.created_at DESC, le.id DESC
        """,
        params,
    )
    out: list[dict[str, Any]] = []
    for r in cur.fetchall():
        entry_type = r["entry_type"]
        dimension = "COLLECTOR_DEPOSIT_STAKE" if entry_type in _STAKE_LEDGER_TYPES else "STAFF_OPS_POINTS"
        ref = r["slot_code"] or r["item_code"] or r["payout_code"] or (
            r["week_start_date"].isoformat() if r["week_start_date"] else None
        )
        row_dict: dict[str, Any] = {
            "id": str(r["id"]),
            "userId": str(r["staff_account_id"]),
            "type": entry_type,
            "dimension": dimension,
            "debitAccount": r["debit_account"],
            "creditAccount": r["credit_account"],
            "amount": float(r["amount"]),
            "note": r["note"] or entry_type,
            "at": to_iso(r["created_at"]) or "",
        }
        if ref is not None:
            row_dict["ref"] = ref
        out.append(row_dict)
    return out


def _load_payouts(cur: Any, *, staff_account_id: UUID | None = None) -> list[dict[str, Any]]:
    if staff_account_id is not None:
        cur.execute(
            """
            SELECT payout_code, staff_account_id, points_redeemed, status::text AS status, paid_at
            FROM public.staff_payouts
            WHERE staff_account_id = %s
            ORDER BY paid_at DESC, id DESC
            """,
            (staff_account_id,),
        )
    else:
        cur.execute(
            """
            SELECT payout_code, staff_account_id, points_redeemed, status::text AS status, paid_at
            FROM public.staff_payouts
            ORDER BY paid_at DESC, id DESC
            """
        )
    return [
        {
            "id": r["payout_code"],
            "userId": str(r["staff_account_id"]),
            "amount": float(r["points_redeemed"]),
            "status": r["status"],
            "at": to_iso(r["paid_at"]) or "",
        }
        for r in cur.fetchall()
    ]


def _load_items_for_dashboard(
    cur: Any,
    *,
    role: str,
    actor_id: UUID,
) -> list[dict[str, Any]]:
    if role == "ADMIN":
        where_sql = ""
        params: tuple[Any, ...] = ()
    elif role == "CAMPUS_USER":
        where_sql = "WHERE ei.donor_account_id = %s"
        params = (actor_id,)
    elif role == "COLLECTOR":
        where_sql = "WHERE ei.collected_by_collector_id = %s"
        params = (actor_id,)
    else:
        # TECHNICIAN: owned items + items in AWAITING handovers assigned to this Tech
        where_sql = """
            WHERE ei.owner_tech_id = %s
               OR EXISTS (
                 SELECT 1
                 FROM public.handover_items hi
                 JOIN public.handovers h ON h.id = hi.handover_id
                 WHERE hi.ewaste_item_id = ei.id
                   AND h.status = 'AWAITING'
                   AND h.assigned_tech_id = %s
               )
        """
        params = (actor_id, actor_id)

    cur.execute(
        f"""
        SELECT
          ei.*,
          donor.full_name AS donor_name,
          rb.batch_code,
          (
            SELECT h.handover_code
            FROM public.handover_items hi
            JOIN public.handovers h ON h.id = hi.handover_id
            WHERE hi.ewaste_item_id = ei.id
              AND h.origin = 'COLLECTOR'
              AND h.status <> 'CANCELLED'
            ORDER BY h.submitted_at DESC
            LIMIT 1
          ) AS collector_handover_code,
          mb.metals_kg,
          mb.plastics_kg,
          mb.pcb_kg,
          mb.batteries_kg,
          mb.other_kg,
          mb.other_note,
          upt.eco_points_delta,
          upt.reward_points_delta,
          tech_le.amount AS tech_ops_amount
        FROM public.ewaste_items ei
        LEFT JOIN public.accounts donor ON donor.id = ei.donor_account_id
        LEFT JOIN public.recycling_batches rb ON rb.id = ei.batch_id
        LEFT JOIN public.item_material_breakdowns mb ON mb.ewaste_item_id = ei.id
        LEFT JOIN public.user_point_transactions upt ON upt.ewaste_item_id = ei.id
        LEFT JOIN public.staff_ops_ledger_entries tech_le
          ON tech_le.ewaste_item_id = ei.id
         AND tech_le.entry_type = 'TECH_DISPOSITION_REWARD'
        {where_sql}
        ORDER BY ei.collected_at ASC, ei.item_code ASC
        """,
        params,
    )
    rows = cur.fetchall()
    if not rows:
        return []

    item_ids = [r["id"] for r in rows]
    cur.execute(
        """
        SELECT ewaste_item_id, track::text AS track, status::text AS status
        FROM public.item_repair_tracks
        WHERE ewaste_item_id = ANY(%s)
        ORDER BY started_at ASC
        """,
        (item_ids,),
    )
    tracks_by_item: dict[UUID, list[str]] = {}
    active_track_by_item: dict[UUID, str] = {}
    for tr in cur.fetchall():
        tracks_by_item.setdefault(tr["ewaste_item_id"], []).append(tr["track"])
        if tr["status"] == "ACTIVE":
            active_track_by_item[tr["ewaste_item_id"]] = tr["track"]

    campus = role == "CAMPUS_USER"
    items_out: list[dict[str, Any]] = []
    for r in rows:
        materials = None
        if not campus and r["metals_kg"] is not None:
            materials = {
                "metalsKg": float(r["metals_kg"]),
                "plasticsKg": float(r["plastics_kg"]),
                "pcbKg": float(r["pcb_kg"]),
                "batteriesKg": float(r["batteries_kg"]),
                "otherKg": float(r["other_kg"]),
                "otherNote": r["other_note"],
            }
        sla_outcome = None
        if not campus and r["sla_evaluated"]:
            sla_outcome = "ON_TIME" if r["sla_met"] else "OVERDUE"

        item_dict: dict[str, Any] = {
            "id": r["item_code"],
            "category": r["category"],
            "sizeTier": r["size_tier"],
            "model": r["model_description"],
            "isHazardous": bool(r["is_hazardous"]),
            "photo": storage_key_to_url(r["intake_photo_key"]),
            "donorUserId": str(r["donor_account_id"]) if r["donor_account_id"] is not None else None,
            "collectorId": None if campus else str(r["collected_by_collector_id"]),
            "ticketId": str(r["queue_ticket_id"]),
            "createdAt": to_iso(r["collected_at"]) or "",
            "status": r["status"],
            "handoverId": None if campus else r["collector_handover_code"],
            "ownerTechId": None if campus else (str(r["owner_tech_id"]) if r["owner_tech_id"] is not None else None),
            "initialWeightKg": float(r["initial_weight_kg"]) if r["initial_weight_kg"] is not None else None,
            "actualWeightKg": float(r["actual_weight_kg"]) if r["actual_weight_kg"] is not None else None,
            "slaDueAt": to_iso(r["sla_due_at"]),
            "dataWipeStatus": r["data_wipe_status"],
            "tracks": tracks_by_item.get(r["id"], []),
            "batchId": None if campus else r["batch_code"],
            "materials": materials,
            "activeRepairTrack": active_track_by_item.get(r["id"]),
            "outcome": r["disposition"],
            "slaEvaluated": bool(r["sla_evaluated"]),
            "slaOutcome": sla_outcome,
            "disposedAt": to_iso(r["disposed_at"]),
            "settledEcoPoints": int(r["eco_points_delta"] or 0),
            "settledRewardPoints": int(r["reward_points_delta"] or 0),
            "settledOpsPoints": 0.0 if campus else float(r["tech_ops_amount"] or 0),
        }
        if r["donor_name"] is not None:
            item_dict["donorName"] = r["donor_name"]
        items_out.append(item_dict)

    return items_out


def build_shared_dashboard(cur: Any, actor: SessionActor) -> dict[str, Any]:
    """GET /api/v3/shared/dashboard — Role-scoped, strictly sanitized Dashboard snapshot."""
    now_dt = app_now(cur)
    me_out = build_account_out(cur, actor.id)
    if me_out is None or me_out.status == "INVITED":
        raise ApiError(403, "Sign in to continue.")
    if me_out.status == "BANNED":
        raise ApiError(403, "This account has been permanently banned.", code="ACCOUNT_BANNED")
    me_dict = me_out.model_dump()

    # 1. DEACTIVATED Staff -> minimal payout-only view (zero settings/operational data)
    if me_out.role != "CAMPUS_USER" and me_out.status == "DEACTIVATED":
        can_hold_ops = actor.role in ("COLLECTOR", "TECHNICIAN")
        return {
            "me": me_dict,
            "accounts": [],
            "slots": [],
            "bookings": [],
            "tickets": [],
            "items": [],
            "handovers": [],
            "batches": [],
            "rewards": [],
            "vouchers": [],
            "auditLogs": [],
            "settings": None,
            "notifications": [],
            "payouts": _load_payouts(cur, staff_account_id=actor.id) if can_hold_ops else [],
            "rejections": [],
            "opsLedger": _load_ops_ledger(cur, staff_account_id=actor.id, cash_payout_only=True) if can_hold_ops else [],
            "leaderboard": [],
            "code": "",
        }

    # Ensure current and next MYT week rosters + 6 standard slots exist
    cur_week = myt_week_start(now_dt)
    ensure_weekly_roster_and_slots(cur, cur_week, created_at=now_dt)
    ensure_weekly_roster_and_slots(cur, cur_week + timedelta(days=7), created_at=now_dt)

    role = actor.role
    is_admin = role == "ADMIN"
    is_campus = role == "CAMPUS_USER"
    is_collector = role == "COLLECTOR"
    is_tech = role == "TECHNICIAN"

    booth_status, live_slot = build_booth_status(cur, now_dt)
    settings_dict, co2_x100 = _load_settings_dict(cur, include_recyclers=(is_admin or is_tech))

    # 2. Slots
    cur.execute(
        """
        SELECT
          bs.*,
          wr.week_start_date,
          wr.empty_slots_at_lock,
          a.full_name AS collector_name,
          (
            SELECT COUNT(*)
            FROM public.priority_bookings pb
            WHERE pb.booth_slot_id = bs.id
              AND pb.status <> 'CANCELLED'
          ) AS used_places,
          (
            SELECT sdr.reason
            FROM public.slot_drop_requests sdr
            WHERE sdr.booth_slot_id = bs.id
              AND sdr.status = 'PENDING'
            LIMIT 1
          ) AS pending_drop_reason,
          EXISTS (
            SELECT 1
            FROM public.staff_ops_ledger_entries le
            WHERE le.booth_slot_id = bs.id
              AND le.entry_type = 'NO_SHOW_PENALTY'
          ) AS has_no_show
        FROM public.booth_slots bs
        JOIN public.weekly_rosters wr ON wr.id = bs.weekly_roster_id
        LEFT JOIN public.accounts a ON a.id = bs.collector_id
        ORDER BY bs.starts_at ASC
        """
    )
    raw_slots = cur.fetchall()
    owned_slot_ids: set[UUID] = set()
    slots_out: list[dict[str, Any]] = []
    for s in raw_slots:
        week_iso = to_iso(datetime.combine(s["week_start_date"], time(0, 0), tzinfo=MYT)) or ""
        avail = max(0, 5 - int(s["used_places"] or 0))
        if is_campus:
            slots_out.append(
                {
                    "id": s["slot_code"],
                    "start": to_iso(s["starts_at"]) or "",
                    "week": week_iso,
                    "status": "CLAIMED" if s["status"] == "PENDING_DROP" else s["status"],
                    "availablePlaces": avail,
                }
            )
        else:
            if is_collector and s["collector_id"] == actor.id:
                owned_slot_ids.add(s["id"])
            slot_dict: dict[str, Any] = {
                "id": s["slot_code"],
                "start": to_iso(s["starts_at"]) or "",
                "week": week_iso,
                "collectorId": str(s["collector_id"]) if s["collector_id"] is not None else None,
                "status": s["status"],
                "availablePlaces": avail,
                "handoverRevision": compute_slot_handover_revision(cur, s["id"]),
            }
            if s["collector_name"]:
                slot_dict["collectorName"] = s["collector_name"]
            if s["pending_drop_reason"] and (is_admin or s["collector_id"] == actor.id):
                slot_dict["dropReason"] = s["pending_drop_reason"]
            if s["has_no_show"]:
                slot_dict["missed"] = True
            if s["empty_slots_at_lock"] is not None:
                slot_dict["emptySlotsAtLock"] = int(s["empty_slots_at_lock"])
            if s["status"] == "CLAIMED" and is_emergency_backup_slot(cur, s):
                slot_dict["emergencyReady"] = True
            slots_out.append(slot_dict)

    # 3. Bookings
    bookings_out: list[dict[str, Any]] = []
    if is_admin or is_campus or (is_collector and owned_slot_ids):
        if is_admin:
            cur.execute(
                """
                SELECT pb.*, bs.slot_code
                FROM public.priority_bookings pb
                JOIN public.booth_slots bs ON bs.id = pb.booth_slot_id
                ORDER BY pb.booked_at DESC
                """
            )
        elif is_campus:
            cur.execute(
                """
                SELECT pb.*, bs.slot_code
                FROM public.priority_bookings pb
                JOIN public.booth_slots bs ON bs.id = pb.booth_slot_id
                WHERE pb.campus_user_id = %s
                ORDER BY pb.booked_at DESC
                """,
                (actor.id,),
            )
        else:
            cur.execute(
                """
                SELECT pb.*, bs.slot_code
                FROM public.priority_bookings pb
                JOIN public.booth_slots bs ON bs.id = pb.booth_slot_id
                WHERE pb.booth_slot_id = ANY(%s)
                ORDER BY pb.booked_at DESC
                """,
                (list(owned_slot_ids),),
            )
        booking_rows = cur.fetchall()
        if booking_rows:
            b_ids = [b["id"] for b in booking_rows]
            cur.execute(
                """
                SELECT
                  d.*,
                  ei.item_code,
                  rej.rejection_code
                FROM public.declared_booking_items d
                LEFT JOIN public.ewaste_items ei ON ei.declared_item_id = d.id
                LEFT JOIN public.non_ewaste_rejections rej ON rej.declared_item_id = d.id
                WHERE d.priority_booking_id = ANY(%s)
                ORDER BY d.created_at ASC, d.declared_code ASC
                """,
                (b_ids,),
            )
            decs_by_booking: dict[UUID, list[dict[str, Any]]] = {}
            for d in cur.fetchall():
                dec_dict: dict[str, Any] = {
                    "id": d["declared_code"],
                    "status": d["status"],
                    "category": d["category"],
                    "sizeTier": d["size_tier"],
                    "model": d["model_description"],
                }
                if d["item_code"] is not None:
                    dec_dict["itemId"] = d["item_code"]
                if d["rejection_code"] is not None:
                    dec_dict["rejectionId"] = d["rejection_code"]
                decs_by_booking.setdefault(d["priority_booking_id"], []).append(dec_dict)

            for b in booking_rows:
                b_items = decs_by_booking.get(b["id"], [])
                if not b_items:
                    continue
                bookings_out.append(
                    {
                        "id": b["booking_code"],
                        "slotId": b["slot_code"],
                        "visitor": str(b["campus_user_id"]),
                        "number": b["priority_ticket_code"],
                        "status": b["status"],
                        "items": b_items,
                    }
                )

    # 4. Tickets
    tickets_out: list[dict[str, Any]] = []
    if is_admin or is_campus or (is_collector and owned_slot_ids):
        if is_admin:
            t_where, t_params = "", ()
        elif is_campus:
            t_where, t_params = "WHERE qt.campus_user_id = %s", (actor.id,)
        else:
            t_where, t_params = "WHERE qt.booth_slot_id = ANY(%s)", (list(owned_slot_ids),)

        cur.execute(
            f"""
            SELECT
              qt.*,
              bs.slot_code,
              pb.booking_code,
              a.account_code AS visitor_account_code,
              cp.walkin_cooldown_until,
              gs.cooldown_until AS guest_cooldown_until
            FROM public.queue_tickets qt
            JOIN public.booth_slots bs ON bs.id = qt.booth_slot_id
            LEFT JOIN public.priority_bookings pb ON pb.id = qt.priority_booking_id
            LEFT JOIN public.accounts a ON a.id = qt.campus_user_id
            LEFT JOIN public.campus_user_profiles cp ON cp.account_id = qt.campus_user_id
            LEFT JOIN public.guest_sessions gs ON gs.id = qt.guest_session_id
            {t_where}
            ORDER BY qt.queue_position ASC, qt.created_at ASC
            """,
            t_params,
        )
        for t in cur.fetchall():
            t_status = t["status"]
            if t_status == "CALLED":
                accum = int(t["skip_lock_accumulated_ms"] or 0)
                if t["skip_lock_resumed_at"] is not None:
                    resumed = to_myt(t["skip_lock_resumed_at"])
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

            t_dict: dict[str, Any] = {
                "id": str(t["id"]),
                "ticketCode": t["ticket_code"],
                "slotId": t["slot_code"],
                "visitor": str(t["campus_user_id"]) if t["campus_user_id"] is not None else str(t["guest_session_id"] or t["id"]),
                "number": t["ticket_code"],
                "status": t_status,
                "visitorType": t["queue_type"],
                "entrySource": t["entry_source"],
                "donorUserId": str(t["campus_user_id"]) if t["campus_user_id"] is not None else None,
                "skips": int(t["skip_count"] or 0),
                "deadline": deadline,
                "remaining": remaining,
                "override": _ticket_has_cap_override(cur, t),
            }
            if t["booking_code"] is not None:
                t_dict["bookingId"] = t["booking_code"]
            if (is_collector or is_admin) and t["queue_type"] != "NORMAL_GUEST" and t["visitor_account_code"]:
                t_dict["visitorAccountCode"] = t["visitor_account_code"]
            if t_status == "EVICTED":
                cd = t["guest_cooldown_until"] if t["queue_type"] == "NORMAL_GUEST" else t["walkin_cooldown_until"]
                if cd is not None and to_myt(cd) > now_dt:
                    t_dict["cooldownUntil"] = to_iso(cd)
            tickets_out.append(t_dict)

    # 5. Items
    items_out = _load_items_for_dashboard(cur, role=role, actor_id=actor.id)
    owned_item_codes = {i["id"] for i in items_out}

    # 6. Handovers
    handovers_out: list[dict[str, Any]] = []
    if not is_campus:
        if is_admin:
            h_where, h_params = "", ()
        elif is_collector:
            h_where, h_params = "WHERE h.origin = 'COLLECTOR' AND h.collector_id = %s", (actor.id,)
        else:
            h_where, h_params = "WHERE h.assigned_tech_id = %s AND h.status <> 'CANCELLED'", (actor.id,)

        cur.execute(
            f"""
            SELECT
              h.*,
              bs.slot_code,
              col_a.account_code AS collector_account_code,
              tech_a.account_code AS assigned_tech_account_code,
              src_a.account_code AS source_account_code,
              src_a.full_name AS source_display_name
            FROM public.handovers h
            LEFT JOIN public.booth_slots bs ON bs.id = h.booth_slot_id
            LEFT JOIN public.accounts col_a ON col_a.id = h.collector_id
            LEFT JOIN public.accounts tech_a ON tech_a.id = h.assigned_tech_id
            LEFT JOIN public.accounts src_a ON src_a.id = h.source_tech_id
            {h_where}
            ORDER BY h.submitted_at DESC, h.handover_code DESC
            """,
            h_params,
        )
        h_rows = cur.fetchall()
        if h_rows:
            h_ids = [h["id"] for h in h_rows]
            cur.execute(
                """
                SELECT hi.handover_id, ei.item_code
                FROM public.handover_items hi
                JOIN public.ewaste_items ei ON ei.id = hi.ewaste_item_id
                WHERE hi.handover_id = ANY(%s)
                ORDER BY ei.item_code ASC
                """,
                (h_ids,),
            )
            h_items_map: dict[UUID, list[str]] = {}
            for hi in cur.fetchall():
                h_items_map.setdefault(hi["handover_id"], []).append(hi["item_code"])

            for h in h_rows:
                all_codes = h_items_map.get(h["id"], [])
                visible_codes = (
                    [c for c in all_codes if c in owned_item_codes]
                    if (is_tech and h["status"] == "CONFIRMED")
                    else all_codes
                )
                origin = h["origin"]
                h_dict: dict[str, Any] = {
                    "id": h["handover_code"],
                    "origin": origin,
                    "slotId": None if origin == "ADMIN_REASSIGN" else h["slot_code"],
                    "collectorId": None if origin == "ADMIN_REASSIGN" else (str(h["collector_id"]) if h["collector_id"] else None),
                    "assignedTechId": str(h["assigned_tech_id"]),
                    "status": h["status"],
                    "submittedAt": to_iso(h["submitted_at"]) or "",
                    "confirmedAt": to_iso(h["confirmed_at"]),
                    "items": visible_codes,
                    "itemCount": len(all_codes),
                }
                if h["assigned_tech_account_code"]:
                    h_dict["assignedTechAccountCode"] = h["assigned_tech_account_code"]
                if origin == "COLLECTOR":
                    if h["collector_account_code"]:
                        h_dict["collectorAccountCode"] = h["collector_account_code"]
                else:
                    if h["source_account_code"]:
                        h_dict["sourceAccountCode"] = h["source_account_code"]
                    if h["source_display_name"]:
                        h_dict["sourceDisplayName"] = h["source_display_name"]
                    if h["reassignment_reason"]:
                        h_dict["reassignmentReason"] = h["reassignment_reason"]
                handovers_out.append(h_dict)

    # 7. Recycling Batches (Admin + Technician only)
    batches_out: list[dict[str, Any]] = []
    if is_admin or is_tech:
        if is_admin:
            b_where, b_params = "", ()
        else:
            b_where, b_params = "WHERE rb.tech_id = %s", (actor.id,)
        cur.execute(
            f"""
            SELECT
              rb.*,
              ar.recycler_code,
              err.receipt_code,
              err.recycler_code_snapshot,
              err.recycler_name_snapshot,
              err.total_metals_kg,
              err.total_plastics_kg,
              err.total_pcb_kg,
              err.total_batteries_kg,
              err.total_other_kg,
              err.total_weight_kg,
              err.status_stamp,
              err.generated_at
            FROM public.recycling_batches rb
            JOIN public.authorized_recyclers ar ON ar.id = rb.recycler_id
            LEFT JOIN public.electronic_recycle_receipts err ON err.batch_id = rb.id
            {b_where}
            ORDER BY rb.submitted_at DESC, rb.batch_code DESC
            """,
            b_params,
        )
        for b in cur.fetchall():
            snaps = b["item_snapshots"] if isinstance(b["item_snapshots"], list) else []
            b_item_codes = [str(s.get("id")) for s in snaps if isinstance(s, dict) and s.get("id")]
            batches_out.append(
                {
                    "id": b["batch_code"],
                    "version": int(b["version"]),
                    "techId": str(b["tech_id"]),
                    "items": b_item_codes,
                    "submittedAt": to_iso(b["submitted_at"]) or "",
                    "confirmedAt": to_iso(b["confirmed_at"]),
                    "recyclerId": b["recycler_code_snapshot"] or b["recycler_code"],
                    "recyclerSnapshot": {
                        "id": b["recycler_code_snapshot"] or b["recycler_code"],
                        "name": b["recycler_name_snapshot"] or "",
                    },
                    "itemSnapshots": snaps,
                    "materialsTotal": {
                        "metalsKg": float(b["total_metals_kg"] or 0),
                        "plasticsKg": float(b["total_plastics_kg"] or 0),
                        "pcbKg": float(b["total_pcb_kg"] or 0),
                        "batteriesKg": float(b["total_batteries_kg"] or 0),
                        "otherKg": float(b["total_other_kg"] or 0),
                        "otherNote": None,
                    },
                    "totalWeightKg": float(b["total_weight_kg"] or 0),
                    "handoverPhoto": storage_key_to_url(b["handover_photo_key"]),
                    "status": b["status"],
                    "receipt": {
                        "id": b["receipt_code"] or f"RCP-{b['batch_code']}",
                        "stamp": b["status_stamp"] or b["status"],
                        "createdAt": to_iso(b["generated_at"] or b["submitted_at"]) or "",
                    },
                }
            )

    # 8. Rewards & Vouchers
    rewards_out: list[dict[str, Any]] = []
    if is_admin or is_campus:
        cur.execute(
            """
            SELECT *
            FROM public.reward_catalog_items
            """
            + ("" if is_admin else "WHERE is_active = true ")
            + "ORDER BY reward_code ASC"
        )
        rewards_out = [
            {
                "version": int(r["version"]),
                "id": r["reward_code"],
                "name": r["name"],
                "cost": int(r["points_cost"]),
                "stock": int(r["stock_quantity"]),
                "category": r["category"],
                "validityDays": int(r["valid_days"]),
                "isActive": bool(r["is_active"]),
            }
            for r in cur.fetchall()
        ]

    vouchers_out: list[dict[str, Any]] = []
    if is_admin or is_campus:
        cur.execute(
            """
            SELECT vr.*, rci.reward_code
            FROM public.voucher_redemptions vr
            JOIN public.reward_catalog_items rci ON rci.id = vr.reward_item_id
            """
            + ("" if is_admin else "WHERE vr.campus_user_id = %s ")
            + "ORDER BY vr.redeemed_at DESC",
            () if is_admin else (actor.id,),
        )
        vouchers_out = [
            {
                "id": v["voucher_code"],
                "code": v["voucher_code"],
                "rewardId": v["reward_code"],
                "userId": str(v["campus_user_id"]),
                "name": v["reward_name_snapshot"],
                "category": v["reward_category_snapshot"],
                "cost": int(v["points_spent_snapshot"]),
                "status": v["status"],
                "redeemedAt": to_iso(v["redeemed_at"]) or "",
                "expiresAt": to_iso(v["expires_at"]) or "",
            }
            for v in cur.fetchall()
        ]

    # 9. Rejections
    rejections_out: list[dict[str, Any]] = []
    if is_admin or is_collector or is_campus:
        if is_admin:
            r_where, r_params = "", ()
        elif is_collector:
            r_where, r_params = "WHERE rej.collector_id = %s", (actor.id,)
        else:
            r_where, r_params = "WHERE rej.donor_account_id = %s", (actor.id,)
        cur.execute(
            f"""
            SELECT rej.*, qt.queue_type::text AS visitor_type, qt.entry_source::text AS entry_source
            FROM public.non_ewaste_rejections rej
            JOIN public.queue_tickets qt ON qt.id = rej.queue_ticket_id
            {r_where}
            ORDER BY rej.rejected_at DESC, rej.rejection_code DESC
            """,
            r_params,
        )
        rejections_out = [
            {
                "id": r["rejection_code"],
                "ticketId": str(r["queue_ticket_id"]),
                "collectorId": None if is_campus else str(r["collector_id"]),
                "visitorType": r["visitor_type"],
                "entrySource": r["entry_source"],
                "donorUserId": str(r["donor_account_id"]) if r["donor_account_id"] is not None else None,
                "createdAt": to_iso(r["rejected_at"]) or "",
                "reason": r["rejection_reason"],
                "notes": r["notes"],
                "photo": storage_key_to_url(r["photo_key"]),
            }
            for r in cur.fetchall()
        ]

    # 10. Notifications
    cur.execute(
        """
        SELECT id, notification_type, category::text AS category, title, message, target_url, ref_id, is_read, created_at
        FROM public.notifications
        WHERE recipient_account_id = %s
        ORDER BY created_at DESC, id DESC
        """,
        (actor.id,),
    )
    notifications_out: list[dict[str, Any]] = []
    for n in cur.fetchall():
        kind = n["notification_type"]
        if is_campus and kind not in _CAMPUS_ALLOWED_NOTIF_TYPES:
            continue
        n_dict: dict[str, Any] = {
            "id": str(n["id"]),
            "kind": kind,
            "category": n["category"],
            "title": n["title"],
            "targetUrl": n["target_url"] or "/",
            "userId": str(actor.id),
            "message": n["message"],
            "read": bool(n["is_read"]),
            "at": to_iso(n["created_at"]) or "",
        }
        if n["ref_id"] is not None:
            n_dict["refId"] = n["ref_id"]
        notifications_out.append(n_dict)

    # 11. Audit Logs
    audit_out: list[dict[str, Any]] = []
    if is_admin:
        cur.execute("SELECT * FROM public.audit_logs ORDER BY created_at DESC, id DESC LIMIT 500")
        for l in cur.fetchall():
            audit_out.append(
                {
                    "id": l["log_code"],
                    "actor": str(l["actor_account_id"]) if l["actor_account_id"] else "SYSTEM",
                    "action": l["event_type"],
                    "ref": l["target_record_code"] or (str(l["target_entity_id"]) if l["target_entity_id"] else ""),
                    "detail": l["reason"] or "",
                    "at": to_iso(l["created_at"]) or "",
                }
            )
    elif is_campus:
        cur.execute(
            """
            SELECT
              upt.id,
              upt.transaction_type::text AS transaction_type,
              upt.reward_points_delta,
              upt.created_at,
              ei.item_code,
              vr.voucher_code,
              vr.reward_name_snapshot
            FROM public.user_point_transactions upt
            LEFT JOIN public.ewaste_items ei ON ei.id = upt.ewaste_item_id
            LEFT JOIN public.voucher_redemptions vr ON vr.id = upt.voucher_redemption_id
            WHERE upt.campus_user_id = %s
            ORDER BY upt.created_at DESC, upt.id DESC
            LIMIT 200
            """,
            (actor.id,),
        )
        for tx in cur.fetchall():
            is_award = tx["transaction_type"] == "ECO_POINTS_AWARDED"
            audit_out.append(
                {
                    "id": str(tx["id"]),
                    "actor": "" if is_award else str(actor.id),
                    "action": "ECO_POINTS_AWARDED" if is_award else "REWARD_POINTS_REDEEMED",
                    "ref": (tx["item_code"] or "") if is_award else (tx["voucher_code"] or ""),
                    "detail": "" if is_award else (tx["reward_name_snapshot"] or ""),
                    "at": to_iso(tx["created_at"]) or "",
                    "delta": int(tx["reward_points_delta"]),
                    "beneficiary": str(actor.id),
                }
            )
    elif is_tech and owned_item_codes:
        cur.execute(
            """
            SELECT *
            FROM public.audit_logs
            WHERE target_record_code = ANY(%s)
            ORDER BY created_at DESC, id DESC
            LIMIT 200
            """,
            (list(owned_item_codes),),
        )
        for l in cur.fetchall():
            audit_out.append(
                {
                    "id": l["log_code"],
                    "actor": str(l["actor_account_id"]) if l["actor_account_id"] else "SYSTEM",
                    "action": l["event_type"],
                    "ref": l["target_record_code"] or "",
                    "detail": l["reason"] or "",
                    "at": to_iso(l["created_at"]) or "",
                }
            )
    elif is_collector:
        cur.execute(
            """
            SELECT *
            FROM public.audit_logs
            WHERE actor_account_id = %s
               OR (after_data IS NOT NULL AND after_data->>'collector_id' = %s)
            ORDER BY created_at DESC, id DESC
            LIMIT 200
            """,
            (actor.id, str(actor.id)),
        )
        for l in cur.fetchall():
            audit_out.append(
                {
                    "id": l["log_code"],
                    "actor": str(l["actor_account_id"]) if l["actor_account_id"] else "SYSTEM",
                    "action": l["event_type"],
                    "ref": l["target_record_code"] or "",
                    "detail": l["reason"] or "",
                    "at": to_iso(l["created_at"]) or "",
                    "beneficiary": str(actor.id),
                }
            )

    # 12. Accounts (Admin directory only)
    accounts_out: list[dict[str, Any]] = []
    if is_admin:
        cur.execute(
            """
            SELECT
              a.id, a.account_code, a.role::text AS role, a.full_name, a.email,
              a.status::text AS status, a.created_at, u.email_confirmed_at,
              cp.strike_count, cp.strikes_expire_at, cp.eco_points_total, cp.reward_points_balance,
              sp.deposit_stake_pts, sp.ops_points_balance
            FROM public.accounts a
            LEFT JOIN auth.users u ON u.id = a.id
            LEFT JOIN public.campus_user_profiles cp ON cp.account_id = a.id
            LEFT JOIN public.staff_profiles sp ON sp.account_id = a.id
            ORDER BY a.created_at ASC
            """
        )
        accounts_out = [project_account_row(cur, row).model_dump() for row in cur.fetchall()]

    # 13. Leaderboard (Campus User only)
    leaderboard_out: list[dict[str, Any]] = []
    if is_campus:
        month_start = datetime(now_dt.year, now_dt.month, 1, 0, 0, 0, tzinfo=MYT)
        cur.execute(
            """
            SELECT
              a.id,
              a.full_name,
              cp.eco_points_total,
              COALESCE((
                SELECT SUM(upt.eco_points_delta)
                FROM public.user_point_transactions upt
                WHERE upt.campus_user_id = a.id
                  AND upt.transaction_type = 'ECO_POINTS_AWARDED'
                  AND upt.created_at >= %s
              ), 0) AS monthly_pts,
              COALESCE((
                SELECT SUM(ei.actual_weight_kg)
                FROM public.ewaste_items ei
                WHERE ei.donor_account_id = a.id
                  AND ei.status = 'RECYCLED'
              ), 0) AS recycled_kg
            FROM public.accounts a
            JOIN auth.users u ON u.id = a.id
            JOIN public.campus_user_profiles cp ON cp.account_id = a.id
            WHERE a.role = 'CAMPUS_USER'
              AND a.status <> 'BANNED'
              AND u.email_confirmed_at IS NOT NULL
            ORDER BY cp.eco_points_total DESC, a.full_name ASC
            """,
            (month_start,),
        )
        leaderboard_out = [
            {
                "name": r["full_name"],
                "points": int(r["eco_points_total"] or 0),
                "monthly": int(r["monthly_pts"] or 0),
                "recycledKg": float(Decimal(str(r["recycled_kg"] or 0)).quantize(Decimal("0.01"))),
                "mine": r["id"] == actor.id,
            }
            for r in cur.fetchall()
        ]

    # 14. Ops Ledger, Payouts, Live Code, Report
    ops_ledger_out = (
        []
        if is_campus
        else _load_ops_ledger(cur, staff_account_id=None if is_admin else actor.id)
    )
    payouts_out = (
        []
        if is_campus
        else _load_payouts(cur, staff_account_id=None if is_admin else actor.id)
    )

    live_code = ""
    if (
        is_collector
        and live_slot is not None
        and live_slot["collector_id"] == actor.id
        and booth_status["checkInOpen"]
    ):
        live_code = str(live_slot.get("active_checkin_code") or "")

    dashboard: dict[str, Any] = {
        "me": me_dict,
        "serverTime": to_iso(now_dt),
        "booth": booth_status,
        "accounts": accounts_out,
        "slots": slots_out,
        "bookings": bookings_out,
        "tickets": tickets_out,
        "items": items_out,
        "handovers": handovers_out,
        "batches": batches_out,
        "rewards": rewards_out,
        "vouchers": vouchers_out,
        "auditLogs": audit_out,
        "settings": None if is_campus else settings_dict,
        "notifications": notifications_out,
        "payouts": payouts_out,
        "rejections": rejections_out,
        "opsLedger": ops_ledger_out,
        "leaderboard": leaderboard_out,
        "code": live_code,
    }

    if is_campus:
        dashboard["queueBoard"] = _build_queue_board(cur, live_slot, actor.id)
        dashboard["report"] = aggregate_environmental_report(items_out, co2_factor_x100=co2_x100)
    elif is_admin:
        dashboard["report"] = aggregate_environmental_report(items_out, co2_factor_x100=co2_x100)

    return dashboard


def parse_and_mark_notifications_read(
    cur: Any,
    actor: SessionActor,
    raw_body: bytes,
) -> None:
    """POST /api/v3/shared/read — Strictly validate optional { id? } body and mark read."""
    notification_id_str: str | None = None
    stripped = raw_body.strip()
    if stripped:
        try:
            parsed = json.loads(stripped.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ApiError(422, "Invalid notification ID.")
        if not isinstance(parsed, dict):
            raise ApiError(422, "Invalid notification ID.")
        if any(k != "id" for k in parsed.keys()):
            raise ApiError(422, "Invalid notification ID.")
        if "id" in parsed:
            val = parsed["id"]
            if not isinstance(val, str) or not val.strip():
                raise ApiError(422, "Invalid notification ID.")
            notification_id_str = val.strip()

    now_dt = app_now(cur)
    if notification_id_str is None:
        cur.execute(
            """
            UPDATE public.notifications
            SET is_read = true,
                read_at = %s
            WHERE recipient_account_id = %s
              AND is_read = false
            """,
            (now_dt, actor.id),
        )
    else:
        uid = parse_uuid(notification_id_str)
        if uid is None:
            return
        cur.execute(
            """
            UPDATE public.notifications
            SET is_read = true,
                read_at = %s
            WHERE id = %s
              AND recipient_account_id = %s
              AND is_read = false
            """,
            (now_dt, uid, actor.id),
        )
