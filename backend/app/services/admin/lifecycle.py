"""Admin staff lifecycle. All guards run inside the status-change transaction."""


from app.schemas.admin import Reactivate, Deactivate
from app.services.admin.errors import ApiError
from app.services.admin.passkeys import Verifier, require_passkey
from app.services.admin.storage import UnitOfWork


def check_collector(tx: UnitOfWork, key: str):
    if tx.roster.exists(collector_id=key, status=("OPEN", "PAUSED")):
        raise ApiError(409, "Finish active shifts.")
    # All weeks, including shifts with an undecided drop request.
    if tx.roster.exists(collector_id=key, status=("CLAIMED", "PENDING_DROP", "CONFIRMED")):
        raise ApiError(409, "Resolve claimed duties.")
    if tx.inventory.exists(collected_by_collector_id=key, status="RECEIVED"):
        raise ApiError(409, "Submit received items.")
    if tx.handovers.exists(collector_id=key, origin="COLLECTOR", status="AWAITING"):
        raise ApiError(409, "Resolve awaiting handovers.")


def check_technician(tx: UnitOfWork, key: str):
    if not tx.accounts.exists(exclude=key, role="TECHNICIAN", status="ACTIVE"):
        raise ApiError(409, "Keep one active technician.")
    if tx.inventory.exists(owner_tech_id=key, status=("INSPECTING", "UNDER_REPAIR", "AWAITING_BATCH")):
        raise ApiError(409, "Reassign open items.")
    if tx.batches.exists(tech_id=key, status="PENDING_ADMIN"):
        raise ApiError(409, "Confirm pending batches.")
    if (tx.handovers.exists(assigned_tech_id=key, status="AWAITING")
            or tx.inventory.exists(owner_tech_id=key, status="HANDOVER_SUBMITTED")):
        raise ApiError(409, "Reassign awaiting handovers.")


def change_status(tx: UnitOfWork, actor: str, body: Deactivate | Reactivate,
                  verify: Verifier | None):
    key = body.id
    account = tx.accounts.get(key)
    if account is None:
        raise ApiError(400, "Unknown account.")
    role = account["role"]
    disabling = isinstance(body, Deactivate)
    expected = "ACTIVE" if disabling else "DEACTIVATED"
    if role not in {"ADMIN", "COLLECTOR", "TECHNICIAN"} or account["status"] != expected:
        raise ApiError(409, "Account is not eligible for this action.")
    profile = tx.staff.get(key)
    if profile is None:
        raise ApiError(409, "Missing staff profile.")

    if disabling:
        require_passkey(tx, actor, body.passkey.get_secret_value(), verify)
        if role == "ADMIN":
            if not tx.accounts.exists(exclude=key, role="ADMIN", status="ACTIVE"):
                raise ApiError(409, "Keep one active Admin.")
            if actor == key:
                raise ApiError(409, "Cannot deactivate your own account.")
        elif role == "COLLECTOR":
            check_collector(tx, key)
        else:
            check_technician(tx, key)

    status = "DEACTIVATED" if disabling else "ACTIVE"
    tx.accounts.save(key, {**account, "status": status, "updated_at": tx.instant})
    tx.staff.save(key, {**profile, "deactivated_at": tx.instant if disabling else None,
                        "updated_at": tx.instant})
    tx.record(dict(actor_account_id=actor, actor_role="ADMIN", target_entity_type="ACCOUNT",
                   target_entity_id=key,
                   target_record_code=account["account_code"], reason=body.reason if disabling else None,
                   event_type="ACCOUNT_DEACTIVATED" if disabling else "ACCOUNT_REACTIVATED",
                   before_data={"status": expected, "role": role},
                   after_data={"status": status, "role": role}))
