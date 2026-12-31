"""Shared staff invitation rules. Supabase Auth owns actual activation."""
from app.schemas.admin import Challenge
from datetime import timedelta, timezone
from hashlib import sha256
from secrets import compare_digest
from uuid import uuid4

from app.services.admin.errors import ApiError
from app.services.admin.passkeys import require_passkey

MYT = timezone(timedelta(hours=8))


def binding(key, message_id, role, email, expiry):
    fields = (str(key), message_id, role, email, expiry.astimezone(timezone.utc).isoformat())
    return sha256("\0".join(fields).encode()).hexdigest()


def current_invitation(db, key, message_id, row):
    # Caller holds the account lock. Sequence order survives virtual clock rewinds.
    event = db.execute("""
        SELECT after_data->>'invite_binding' AS binding FROM public.audit_logs
        WHERE target_entity_type='ACCOUNT' AND target_entity_id=%s
          AND event_type IN ('ACCOUNT_INVITED','ACCOUNT_RESEND_INVITE')
        ORDER BY substring(log_code FROM 5)::bigint DESC LIMIT 1
    """, (key,)).fetchone()
    return bool(event and event["binding"] and row["invite_expires_at"] and
                compare_digest(event["binding"], binding(key, message_id, row["role"],
                                                       row["email"], row["invite_expires_at"])))


def issue(tx, actor, key, account, profile, event):
    previous = profile.get("invite_sent_at")
    message_id = f"invite:{uuid4()}"
    expiry = tx.instant + timedelta(hours=24)
    tx.queue_invitation(key, message_id, expiry)
    tx.staff.save(key, {**profile, "invite_sent_at":tx.instant,
                        "invite_expires_at":expiry, "updated_at":tx.instant})
    tx.record(dict(actor_account_id=actor, actor_role="ADMIN", target_entity_type="ACCOUNT",
                   target_entity_id=key,
                   target_record_code=account["account_code"], event_type=event,
                   before_data={"invite_sent_at":previous.isoformat()} if previous else {},
                   after_data={"role":account["role"], "status":"INVITED",
                               "invite_binding":binding(key,message_id,account["role"],account["email"],expiry),
                               "invite_sent_at":tx.instant.isoformat()}))
    return Challenge(email=account["email"])


def consume_invite(tx, key, token):
    """Single-use check for a trusted Auth transaction. No public activation route."""
    current = tx.invitations.get(key)
    account = tx.accounts.get(key)
    if (not current or not account or account["status"] != "INVITED"
            or current["email"] != account["email"] or current["role"] != account["role"]
            or tx.instant >= current["expires"]
            or not compare_digest(sha256(token.encode()).digest(), current["digest"])):
        raise ApiError(403, "Invalid or expired invitation.")
    tx.pending.pop(current["message_id"], None)
    del tx.invitations[key]


def invite(tx, actor, body, verify):
    if tx.email_taken(body.email):
        raise ApiError(409, "Email already in use.")
    if body.role == "ADMIN":
        require_passkey(tx, actor, body.passkey.get_secret_value() if body.passkey else None, verify)
    elif "passkey" in body.model_fields_set:
        raise ApiError(422, "Unexpected passkey.")
    key, account, profile = tx.create_invited_account(actor, body)
    if body.role == "COLLECTOR":
        entry = str(uuid4())
        tx.ledger.save(entry, dict(id=entry, transaction_group_id=str(uuid4()), staff_account_id=key,
                                   entry_type="INITIAL_STAKE", debit_account="SYSTEM_OPS_POOL",
                                   credit_account="COLLECTOR_DEPOSIT_STAKE", amount=profile["deposit_stake_pts"],
                                   created_at=tx.instant))
        tx.record(dict(actor_account_id=actor, actor_role="ADMIN", target_entity_type="ACCOUNT",
                       target_entity_id=key,
                       target_record_code=account["account_code"], event_type="INITIAL_STAKE",
                       before_data={}, after_data={"deposit_stake_pts":profile["deposit_stake_pts"]}))
    return issue(tx, actor, key, account, profile, "ACCOUNT_INVITED")


def resend(tx, actor, body):
    account = tx.accounts.get(body.id)
    if not account:
        raise ApiError(400, "Unknown account")
    if account["status"] != "INVITED" or account["role"] not in {"ADMIN","TECHNICIAN","COLLECTOR"}:
        raise ApiError(409, "Not an invited staff account.")
    profile = tx.staff.get(body.id)
    if not profile:
        raise ApiError(409, "Missing staff profile.")
    return issue(tx, actor, body.id, account, profile, "ACCOUNT_RESEND_INVITE")
