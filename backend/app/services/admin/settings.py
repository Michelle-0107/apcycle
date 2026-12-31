"""Versioned Admin settings and authorized recycler directory."""
from app.schemas.admin import Settings, MAX_INT
from uuid import uuid4

from app.services.admin.errors import ApiError
from app.services.admin.storage import UnitOfWork

SCALARS = {
    "first": "collector_first_shift_pts",
    "extra": "collector_extra_shift_pts",
    "stakeLoss": "collector_no_show_stake_penalty",
    "miss": "collector_weekly_miss_penalty",
    "collectorGraceDays": "collector_grace_days",
    "normalHours": "tech_normal_sla_hours",
    "hazardHours": "tech_hazardous_sla_hours",
}
TECH = ("tech_repaired_reuse_pts", "tech_direct_reuse_pts", "tech_recycle_pts")
ECO = {"directReuse": "user_direct_reuse_pts_per_kg",
       "repairedToReuse": "user_repaired_reuse_pts_per_kg",
       "recycled": "user_recycle_pts_per_kg"}


def project_settings(tx: UnitOfWork) -> dict:
    """For authorized staff projections only. Never expose database UUIDs."""
    s = tx.settings
    return {
        "version": s["version"],
        **{k: s[col] for k, col in SCALARS.items()},
        "tech": [s[col] for col in TECH],
        "eco": {k: s[col] for k, col in ECO.items()},
        "recyclers": [
            dict(id=code, name=row["name"], contact=row["registration_contact_info"],
                 isActive=row["is_active"])
            for code, row in sorted(tx.recyclers.matching())
        ],
    }


def recycler_for_submission(tx: UnitOfWork, code: str, name: str) -> dict:
    """Validate at batch submission only. Historical reads use the frozen receipt."""
    row = tx.recyclers.get(code)
    if not row or not row["is_active"] or row["name"] != name:
        raise ApiError(409, "Recycler changed. Refresh the directory.")
    return {"id": code, "name": row["name"]}


def recycler_for_history(tx: UnitOfWork, batch_id: str) -> dict:
    """Resolve an existing batch from its receipt, never the editable directory."""
    if not tx.batches.get(batch_id):
        raise ApiError(400, "Unknown batch.")
    matches = tx.receipts.matching(batch_id=batch_id)
    if len(matches) != 1:
        raise ApiError(502, "Missing or ambiguous receipt.")
    _, receipt = matches[0]
    return {"id": receipt["recycler_code_snapshot"], "name": receipt["recycler_name_snapshot"]}


def audit_values(dto):
    return {**{k: dto[k] for k in SCALARS}, "version": dto["version"], **dto["eco"],
            **dict(zip(("techRepaired", "techDirect", "techRecycle"), dto["tech"])),
            "activeRecyclerCount": sum(r["isActive"] for r in dto["recyclers"])}


def settings_conflict():
    return ApiError(409, "Settings changed. Review the latest version.",
                    code="SETTINGS_VERSION_CONFLICT")


def save_settings(tx: UnitOfWork, actor: str, value: Settings):
    if value.version != tx.settings["version"]:
        raise settings_conflict()
    if value.version == MAX_INT:
        raise ApiError(422, "Settings version exceeds database capacity.")
    before = project_settings(tx)
    previous = {r["id"]: r for r in before["recyclers"]}
    if previous.keys() - {r.id for r in value.recyclers}:
        raise ApiError(422, "Keep existing recycler codes. Deactivate instead of removing.")

    changed = []
    for r in value.recyclers:
        if previous.get(r.id) == r.model_dump():
            continue
        old = tx.recyclers.get(r.id) or {}
        disabled_at = None if r.isActive else old.get("deactivated_at") or tx.instant
        tx.recyclers.save(r.id, dict(id=old.get("id") or str(uuid4()), recycler_code=r.id,
                          name=r.name, registration_contact_info=r.contact, is_active=r.isActive,
                          deactivated_at=disabled_at, created_at=old.get("created_at", tx.instant),
                          updated_at=tx.instant))
        changed.append(r.id)

    changes = {col: getattr(value, k) for k, col in SCALARS.items()}
    changes.update(zip(TECH, value.tech))
    changes.update({col: getattr(value.eco, k) for k, col in ECO.items()})
    changes.update(version=value.version + 1, updated_by_admin_id=actor, updated_at=tx.instant)
    tx.update_settings(changes)
    after = audit_values(project_settings(tx))
    after["changedRecyclerCodes"] = ",".join(sorted(changed))
    tx.record(dict(actor_account_id=actor, actor_role="ADMIN", event_type="SETTINGS_UPDATED",
                   target_entity_type="SYSTEM_SETTINGS", target_entity_id=tx.settings["id"],
                   target_record_code=None,
                   before_data=audit_values(before), after_data=after))
