"""Roster decisions and closure effects. All persisted timestamps use the transaction clock."""
from datetime import datetime, time, timedelta
from uuid import uuid4

from app.services.admin.errors import ApiError
from app.services.admin.moderation import MYT, leave_queue, notify
from app.services.admin.storage import UnitOfWork

LATE = timedelta(minutes=15)
EARLY = timedelta(minutes=30)


def lock_time(week):
    return datetime.combine(week["week_start_date"], time.min, MYT) - timedelta(days=1)


def pending_drop(tx, key, slot):
    requests = tx.drops.matching(booth_slot_id=key, status="PENDING")
    if len(requests) != 1 or requests[0][1]["requester_collector_id"] != slot["collector_id"]:
        raise ApiError(409, "Drop request changed. Refresh the schedule.")
    return requests[0]


def audit(tx, actor, key, event, old, new, reason=None):
    tx.record(dict(actor_account_id=actor, actor_role="ADMIN" if actor else "SYSTEM",
                   target_entity_type="BOOTH_SLOT", target_entity_id=key,
                   target_record_code=new["slot_code"], event_type=event,
                   before_data=old, after_data=new, reason=reason))


def close_slot(tx, key, slot, reason):
    slot.update(status="TEMPORARILY_CLOSED", closed_reason=reason, active_checkin_code=None,
                checkin_code_expires_at=None, updated_at=tx.instant)
    tx.emergency_ready.discard(key)
    tx.roster.save(key, slot)
    for bid, booking in tx.bookings.matching(booth_slot_id=key, status="CONFIRMED"):
        user = booking["campus_user_id"]
        account = tx.accounts.get(user)
        if not account or not account.get("email"):
            raise ApiError(409, "Missing booking recipient.")
        tx.bookings.save(bid, {**booking, "status":"CANCELLED", "cancelled_at":tx.instant,
                               "cancellation_type":"BOOTH_CLOSURE", "updated_at":tx.instant})
        notify(tx, user, "URGENT_BOOTH_CLOSURE", "Urgent booth closure",
               f"Booking {booking['booking_code']} cancelled. No strike.", ref_id=booking["booking_code"])
        tx.enqueue(f"closure:{bid}", "mail", dict(template="URGENT_BOOTH_CLOSURE",
                   recipient=account["email"], booking_code=booking["booking_code"],
                   slot_code=slot["slot_code"], starts_at=slot["starts_at"].isoformat()))
    leave_queue(tx, booth_slot_id=key)


def advance_week(tx: UnitOfWork, week_id: str):
    """Idempotent offline tick. A shared scheduler must also call this without HTTP traffic."""
    week = tx.weeks.get(week_id)
    if not week:
        raise ApiError(409, "Missing weekly roster.")
    lock = lock_time(week)
    if tx.instant < lock - timedelta(minutes=1):
        return
    slots = tx.roster.matching(weekly_roster_id=week_id)
    if week.get("empty_slots_at_lock") is None:
        week["empty_slots_at_lock"] = sum(not s.get("collector_id") for _, s in slots)
        tx.weeks.save(week_id, week)
    if tx.instant < lock:
        return
    if week.get("locked_at") is None:
        week["locked_at"] = lock
        tx.weeks.save(week_id, week)
    for key, slot in sorted(slots, key=lambda pair: pair[1]["starts_at"]):
        if slot["status"] == "UNCLAIMED":
            old = slot.copy()
            close_slot(tx, key, slot, "Unstaffed at roster lock")
            audit(tx, None, key, "BOOTH_AUTO_CLOSED", old, slot, slot["closed_reason"])
        if slot["status"] == "PENDING_DROP":
            old = slot.copy()
            rid, drop = pending_drop(tx, key, slot)
            drop.update(status="EXPIRED", reviewed_at=lock, reviewed_by_admin_id=None,
                        decision_reason="Roster lock")
            tx.drops.save(rid, drop)
            slot.update(status="CLAIMED", updated_at=tx.instant)
            tx.roster.save(key, slot)
            notify(tx, slot["collector_id"], "DROP_DECISION", "Request expired", slot["slot_code"], ref_id=slot["slot_code"])
            audit(tx, None, key, "DROP_REJECTED", old, slot, "Roster lock")
        if slot["status"] not in ("CLAIMED", "CONFIRMED"):
            continue
        ready = slot["status"] == "CONFIRMED" or key in tx.emergency_ready
        deadline = slot["starts_at"] + (LATE if ready else -EARLY)
        if tx.instant < deadline:
            continue
        collector = slot["collector_id"]
        profile = tx.staff.get(collector)
        if not profile or profile.get("deposit_stake_pts") is None:
            raise ApiError(409, "Missing collector stake.")
        old = slot.copy()
        close_slot(tx, key, slot, "NO_SHOW")
        penalty = min(profile["deposit_stake_pts"], tx.settings["collector_no_show_stake_penalty"])
        profile["deposit_stake_pts"] -= penalty
        profile["updated_at"] = tx.instant
        tx.staff.save(collector, profile)
        uid = str(uuid4())
        tx.ledger.save(uid, dict(id=uid, transaction_group_id=str(uuid4()), staff_account_id=collector,
                       booth_slot_id=key, entry_type="NO_SHOW_PENALTY", amount=penalty,
                       debit_account="COLLECTOR_DEPOSIT_STAKE", credit_account="SYSTEM_OPS_POOL",
                       created_at=deadline))
        audit(tx, None, key, "NO_SHOW", old, slot, "Opening deadline missed")
        audit(tx, None, key, "BOOTH_AUTO_CLOSED", old, slot, "NO_SHOW")
        for admin, _ in tx.accounts.matching(role="ADMIN", status="ACTIVE"):
            notify(tx, admin, "BOOTH_CLOSED_ALERT", "Booth auto-closed", slot["slot_code"], ref_id=slot["slot_code"])


def check_backup(tx, key, slot, collector):
    account = tx.accounts.get(collector)
    if not account:
        raise ApiError(400, "Unknown collector.")
    if (account["role"] != "COLLECTOR" or account["status"] != "ACTIVE"
            or slot.get("collector_id") == collector):
        raise ApiError(409, "Choose a different active collector.")
    if tx.ledger.exists(booth_slot_id=key, staff_account_id=collector, entry_type="NO_SHOW_PENALTY"):
        raise ApiError(409, "This collector already missed the shift.")
    stake = (tx.staff.get(collector) or {}).get("deposit_stake_pts")
    count = 0
    for _, other in tx.roster.matching(collector_id=collector):
        if other["status"] == "TEMPORARILY_CLOSED":
            continue
        if other["starts_at"] < slot["ends_at"] and slot["starts_at"] < other["ends_at"]:
            raise ApiError(409, "Overlapping shift.")
        if other["weekly_roster_id"] == slot["weekly_roster_id"]:
            count += 1
    if type(stake) is not int or count >= min(3, stake // 25):
        raise ApiError(409, "Weekly stake limit reached.")


def decide(tx: UnitOfWork, actor: str, body):
    key = body.id
    slot = tx.roster.get(key)
    week = tx.weeks.get(slot["weekly_roster_id"])
    locked = tx.instant >= lock_time(week)
    old = slot.copy()
    previous = slot.get("collector_id")
    action = body.action
    reason = getattr(body, "reason", None)
    backup = getattr(body, "collectorId", None)
    if locked:
        if action not in ("ASSIGN", "CLOSE") or slot["status"] not in (
                "CLAIMED", "CONFIRMED", "TEMPORARILY_CLOSED"):
            raise ApiError(409, "Invalid locked roster action.")
    elif slot["status"] != "PENDING_DROP" or action == "CLOSE":
        raise ApiError(409, "Pending drop required.")
    if action == "ASSIGN":
        if tx.instant >= slot["starts_at"] + LATE:
            raise ApiError(409, "Reassignment window closed.")
        check_backup(tx, key, slot, backup)
    if not locked:
        rid, drop = pending_drop(tx, key, slot)
        decision = {"RELEASE":"APPROVED_RELEASED", "REJECT":"REJECTED",
                    "ASSIGN":"APPROVED_REASSIGNED"}[action]
        drop.update(status=decision, reviewed_at=tx.instant, reviewed_by_admin_id=actor,
                    reassigned_collector_id=backup, decision_reason=reason)
        tx.drops.save(rid, drop)
    if action == "CLOSE":
        if slot["status"] == "TEMPORARILY_CLOSED":
            if slot.get("closed_reason") == "NO_SHOW" and tx.ledger.exists(
                    booth_slot_id=key, staff_account_id=previous, entry_type="NO_SHOW_PENALTY"):
                return
            raise ApiError(409, "Slot already closed.")
        close_slot(tx, key, slot, reason)
        event = "BOOTH_EMERGENCY_CLOSED"
    else:
        if action == "ASSIGN":
            slot.update(collector_id=backup, status="CLAIMED", closed_reason=None,
                        confirmed_opening_at=None, active_checkin_code=None, checkin_code_expires_at=None)
            if locked and tx.instant >= slot["starts_at"] - EARLY:
                tx.emergency_ready.add(key)
            event = "SLOT_REASSIGNED"
            if not locked:
                audit(tx, actor, key, "DROP_APPROVED", old, slot, reason)
            notify(tx, backup, "SLOT_ASSIGNED", "Slot assigned", slot["slot_code"], ref_id=slot["slot_code"])
        elif action == "RELEASE":
            slot.update(status="UNCLAIMED", collector_id=None)
            event = "DROP_APPROVED"
        else:
            slot["status"] = "CLAIMED"
            event = "DROP_REJECTED"
        slot["updated_at"] = tx.instant
        tx.roster.save(key, slot)
    audit(tx, actor, key, event, old, slot, reason)
    if previous:
        notify(tx, previous, "DROP_DECISION", event.replace("_", " "), slot["slot_code"], ref_id=slot["slot_code"])
