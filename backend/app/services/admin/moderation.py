"""Admin moderation commands. All side effects are staged in one unit of work."""
from app.schemas.admin import Ban, Unsuspend, ResetStake
from calendar import monthrange
from datetime import datetime, timedelta, timezone
from uuid import uuid4


from app.services.admin.errors import ApiError
from app.services.admin.notifications import notify
from app.services.admin.passkeys import Verifier, require_passkey
from app.services.admin.storage import UnitOfWork

MYT = timezone(timedelta(hours=8))
LIVE = {"WAITING", "CALLED", "SKIPPED", "SERVING"}


def strike_expiry(instant: datetime) -> datetime:
    # Match seedHistory.expiry: calendar months in MYT, clamped at month end.
    local = instant.astimezone(MYT)
    carry, index = divmod(local.month - 1 + 6, 12)
    year, month = local.year + carry, index + 1
    return local.replace(year=year, month=month, day=min(local.day, monthrange(year, month)[1]))


def release_visits(tx, key):
    for booking_id, booking in tx.bookings.matching(campus_user_id=key, status="CONFIRMED"):
        # The SQL unique index only reserves priority codes on CONFIRMED rows.
        tx.bookings.save(booking_id, {**booking, "status": "CANCELLED",
                         "cancelled_at": tx.instant, "cancellation_type": "ACCOUNT_MODERATION",
                         "updated_at": tx.instant})
        notify(tx, key, "BOOKING_CANCELLED", "Booking cancelled",
               "Booking cancelled · " + booking["booking_code"], ref_id=booking["booking_code"])

    leave_queue(tx, campus_user_id=key)


def leave_queue(tx, **scope):
    for ticket_id, ticket in tx.tickets.matching(**scope):
        if ticket["status"] not in LIVE:
            continue
        tx.tickets.save(ticket_id, {**ticket, "status": "LEFT", "skip_lock_resumed_at": None,
                        "skip_lock_accumulated_ms": 0, "updated_at": tx.instant,
                        "version": ticket["version"] + 1})
        for photo_id, photo in tx.pending_photos.matching(queue_ticket_id=ticket_id):
            tx.pending_photos.remove(photo_id)
            # A storage worker must recheck that the object is still unreferenced.
            tx.enqueue(f"pending-photo:{photo_id}:{photo['version']}", "cleanup_pending_photo",
                       {"storage_key": photo["storage_key"], "queue_ticket_id": ticket_id})


def reset_stake(tx, account, key):
    if account["role"] != "COLLECTOR" or account["status"] != "ACTIVE":
        raise ApiError(409, "An active collector is required.")
    profile = tx.staff.get(key)
    stake = profile.get("deposit_stake_pts") if profile else None
    if type(stake) is not int or not 0 <= stake < 25:
        raise ApiError(409, "Collector is not eligible for a stake reset.")
    tx.staff.save(key, {**profile, "deposit_stake_pts": 75, "updated_at": tx.instant})
    uid = str(uuid4())
    tx.ledger.save(uid, dict(id=uid, transaction_group_id=str(uuid4()), staff_account_id=key,
                             debit_account="SYSTEM_OPS_POOL", credit_account="COLLECTOR_DEPOSIT_STAKE",
                             entry_type="STAKE_ADMIN_RESET", amount=75-stake, created_at=tx.instant))
    notify(tx, key, "STAKE_RESET", "Deposit stake reset", "Your deposit stake is now 75 points.", ref_id=account.get("account_code"))
    return "STAKE_RESET", {"deposit_stake_pts": stake}, {"deposit_stake_pts": 75}


def campus_action(tx, account, actor, body, verify):
    key = body.id
    profile = tx.campus.get(key)
    if (account["role"] != "CAMPUS_USER" or not profile
            or account["status"] not in {"ACTIVE", "SUSPENDED"} or profile.get("banned_at") is not None):
        raise ApiError(409, "Ineligible campus account.")
    strikes = profile["strike_count"]
    if isinstance(body, Ban):
        require_passkey(tx, actor, body.passkey.get_secret_value(), verify)
        status, event, expiry = "BANNED", "ACCOUNT_BANNED", None
        profile.update(banned_at=tx.instant, banned_by_admin_id=actor, ban_reason=body.reason)
        release_visits(tx, key)
    else:
        if account["status"] != "SUSPENDED" or strikes not in (3, 4):
            raise ApiError(409, "Only strike 3 or 4 suspensions can be lifted.")
        status, event, expiry = "ACTIVE", "ACCOUNT_UNSUSPENDED", strike_expiry(tx.instant)
        notify(tx, key, event, "Account unsuspended", "Your account is active again.", ref_id=account.get("account_code"))
    previous = profile.get("strikes_expire_at")
    tx.campus.save(key, {**profile, "strikes_expire_at": expiry, "updated_at": tx.instant})
    tx.accounts.save(key, {**account, "status": status, "updated_at": tx.instant})
    return (event, dict(status=account["status"], strike_count=strikes,
                        strikes_expire_at=previous.isoformat() if previous else None),
            dict(status=status, strike_count=strikes,
                 strikes_expire_at=expiry.isoformat() if expiry else None))


def moderate(tx: UnitOfWork, actor: str, body: Ban | Unsuspend | ResetStake, verify: Verifier | None):
    account = tx.accounts.get(body.id)
    if account is None:
        raise ApiError(400, "Unknown account.")
    if isinstance(body, ResetStake):
        event, before, after = reset_stake(tx, account, body.id)
    else:
        event, before, after = campus_action(tx, account, actor, body, verify)
    tx.record(dict(actor_account_id=actor, actor_role="ADMIN", target_entity_type="ACCOUNT",
                   target_entity_id=body.id,
                   target_record_code=account["account_code"], reason=body.reason, event_type=event,
                   before_data=before, after_data=after))
