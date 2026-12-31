"""Admin handover routing. The caller holds the store transaction for the whole selection."""
from app.schemas.admin import Reassign
from collections import defaultdict
from uuid import uuid4


from app.services.admin.errors import ApiError
from app.services.admin.moderation import notify
from app.services.admin.storage import UnitOfWork

UNSETTLED = {"INSPECTING", "UNDER_REPAIR"}
TRANSFERABLE = UNSETTLED | {"AWAITING_BATCH"}


def check(condition, message="Selection changed. Refresh the workload."):
    if not condition:
        raise ApiError(409, message)


def resolve(repo, value, code_field):
    """Accept an existing internal key or its public code. Never match by display name."""
    row = repo.get(value)
    if row is not None:
        return value, row
    matches = repo.matching(**{code_field: value})
    if not matches:
        raise ApiError(400, "Unknown record.")
    check(len(matches) == 1)
    return matches[0]


def pending_index(tx):
    pending = {key: h for key, h in tx.handovers.matching(status="AWAITING")}
    index = defaultdict(list)
    for _, link in tx.handover_items.matching():
        if link["handover_id"] in pending:
            index[link["ewaste_item_id"]].append(link["handover_id"])
    return index


def validate_stage(item):
    check(item["status"] in TRANSFERABLE and item.get("batch_id") is None)
    settled = item["status"] == "AWAITING_BATCH"
    check(item.get("sla_evaluated") is settled)
    if settled:
        check(item.get("sla_met") is not None and item.get("sla_evaluated_at") is not None
              and item.get("disposed_by_tech_id") is not None)


def awaiting(tx, key, h, index):
    check(h["status"] == "AWAITING" and not h.get("confirmed_at") and not h.get("cancelled_at"))
    links = tx.handover_items.matching(handover_id=key)
    check(links)
    transfer = h.get("origin", "COLLECTOR") == "ADMIN_REASSIGN"
    if transfer:
        check(h.get("source_tech_id") and not h.get("collector_id") and not h.get("booth_slot_id"))
    else:
        check(h.get("origin", "COLLECTOR") == "COLLECTOR" and h.get("collector_id") and h.get("booth_slot_id"))
    rows = {}
    for _, link in links:
        item_id = link["ewaste_item_id"]
        item = tx.inventory.get(item_id)
        check(item and index.get(item_id) == [key] and not link.get("checked_by_tech"))
        if transfer:
            validate_stage(item)
            check(item.get("owner_tech_id") is None)
            if item["status"] in UNSETTLED:
                check(item.get("sla_due_at") is None)
        else:
            check(item["status"] == "HANDOVER_SUBMITTED"
                  and item.get("collected_by_collector_id") == h["collector_id"]
                  and item.get("booth_slot_id") == h["booth_slot_id"]
                  and item.get("owner_tech_id") == h["assigned_tech_id"]
                  and item.get("handover_id", key) == key
                  and not item.get("sla_due_at") and not item.get("sla_evaluated")
                  and item.get("batch_id") is None)
        rows[item_id] = item
    if not transfer:
        for item_id, item in tx.inventory.matching(status="HANDOVER_SUBMITTED",
                                                   collected_by_collector_id=h["collector_id"],
                                                   booth_slot_id=h["booth_slot_id"]):
            if item.get("handover_id") == key or not index.get(item_id):
                check(item_id in rows)
    return rows


def new_handover(tx, actor, source, target, reason):
    code = tx.allocate_handover_code()
    uid = str(uuid4())
    h = dict(id=uid, handover_code=code, origin="ADMIN_REASSIGN", status="AWAITING",
             source_tech_id=source, assigned_tech_id=target, reassigned_by_admin_id=actor,
             reassignment_reason=reason, collector_id=None, booth_slot_id=None,
             placement_confirmed_at=None, submitted_at=tx.instant, confirmed_at=None,
             cancelled_at=None, version=1)
    tx.handovers.save(uid, h)
    return uid, h


def reassign(tx: UnitOfWork, actor: str, body: Reassign):
    target, tech = resolve(tx.accounts, body.techId, "account_code")
    check(tech["role"] == "TECHNICIAN" and tech["status"] == "ACTIVE" and tech.get("account_code"),
          "Select an active technician.")
    index = pending_index(tx)
    groups = defaultdict(dict)
    redirects = {}
    seen = set()
    for raw in body.ids:
        if body.targetType == "HANDOVER":
            key, h = resolve(tx.handovers, raw, "handover_code")
            check(h.get("status") == "AWAITING" and key not in seen)
            prior = tx.accounts.get(h.get("assigned_tech_id"))
            check(prior and prior.get("account_code") and prior["role"] == "TECHNICIAN")
            check(target not in (h["assigned_tech_id"], h.get("source_tech_id")))
            redirects[key] = h, awaiting(tx, key, h, index)
        else:
            key, item = resolve(tx.inventory, raw, "item_code")
            check(key not in seen and not index.get(key))
            validate_stage(item)
            source = item.get("owner_tech_id")
            check(source and source != target)
            owner = tx.accounts.get(source)
            check(owner and owner["role"] == "TECHNICIAN" and owner.get("account_code"))
            groups[source][key] = item
        seen.add(key)

    def record(key, kind, code, h, source):
        tx.record(dict(event_type="ITEM_REASSIGNED", actor_account_id=actor, actor_role="ADMIN",
                       target_entity_type=kind, target_entity_id=key,
                       target_record_code=code, reason=body.reason,
                       before_data={"assignedTechAccountCode": tx.accounts.get(source)["account_code"]},
                       after_data={"assignedTechAccountCode": tech["account_code"],
                                   "handover_code": h["handover_code"]}))

    def alert(h):
        notify(tx, target, "HANDOVER_AWAITING", "Handover reassigned",
               "Review handover " + h["handover_code"], ref_id=h["handover_code"])

    for key, (h, rows) in redirects.items():
        previous = h["assigned_tech_id"]
        h.update(assigned_tech_id=target, reassigned_by_admin_id=actor,
                 reassignment_reason=body.reason, version=h["version"] + 1)
        tx.handovers.save(key, h)
        if h.get("origin", "COLLECTOR") == "COLLECTOR":
            for item_id, item in rows.items():
                item.update(owner_tech_id=target, updated_at=tx.instant, version=item["version"]+1)
                tx.inventory.save(item_id, item)
        record(key, "HANDOVER", h["handover_code"], h, previous)
        alert(h)

    for source, rows in groups.items():
        key, h = new_handover(tx, actor, source, target, body.reason)
        for item_id, item in rows.items():
            link_id = str(uuid4())
            tx.handover_items.save(link_id, dict(id=link_id, handover_id=key,
                                   ewaste_item_id=item_id, checked_by_tech=False, checked_at=None))
            item.update(owner_tech_id=None, updated_at=tx.instant, version=item["version"]+1)
            if item["status"] in UNSETTLED:
                item["sla_due_at"] = None
            tx.inventory.save(item_id, item)
            record(item_id, "EWASTE_ITEM", item["item_code"], h, source)
        alert(h)


def project_review(tx, key, viewer):
    """Review DTO for the Admin dashboard or the assigned technician."""
    h = tx.handovers.get(key)
    user = tx.accounts.get(viewer)
    if not (h and user and user["status"] == "ACTIVE" and
            (user["role"] == "ADMIN" or
             (user["role"] == "TECHNICIAN" and h["assigned_tech_id"] == viewer))):
        raise ApiError(403, "Review not authorized.")
    rows = awaiting(tx, key, h, pending_index(tx))
    tech_code = tx.accounts.get(h["assigned_tech_id"])["account_code"]
    dto = dict(id=h["handover_code"], origin=h.get("origin","COLLECTOR"), status=h["status"],
               assignedTechId=tech_code, assignedTechAccountCode=tech_code,
               submittedAt=h["submitted_at"].isoformat(), confirmedAt=None,
               items=[i["item_code"] for i in rows.values()], itemCount=len(rows))
    if dto["origin"] == "ADMIN_REASSIGN":
        source = tx.accounts.get(h["source_tech_id"])
        dto.update(collectorId=None, slotId=None, sourceAccountCode=source["account_code"],
                   sourceDisplayName=source["full_name"], reassignmentReason=h["reassignment_reason"])
    else:
        collector = tx.accounts.get(h["collector_id"])["account_code"]
        dto.update(collectorId=collector, collectorAccountCode=collector,
                   slotId=tx.roster.get(h["booth_slot_id"])["slot_code"])
    return dto


def workload(tx, technician):
    """Count awaiting transfers once, including collector items with a provisional owner."""
    index = pending_index(tx)
    result = set()
    for key, item in tx.inventory.matching():
        if index.get(key):
            check(len(index[key]) == 1)
            if tx.handovers.get(index[key][0])["assigned_tech_id"] == technician:
                result.add(key)
        elif item.get("owner_tech_id") == technician and item["status"] in TRANSFERABLE:
            result.add(key)
    return result


def require_work_item(tx, actor, code, *, packing=False):
    """Reusable precondition for the Technician adapter, checked inside its write transaction."""
    tech = tx.accounts.get(actor)
    if not tech or tech["role"] != "TECHNICIAN" or tech["status"] != "ACTIVE":
        raise ApiError(403, "Active technician required.")
    key, item = resolve(tx.inventory, code, "item_code")
    check(item.get("owner_tech_id") == actor and not pending_index(tx).get(key))
    validate_stage(item)
    check((item["status"] == "AWAITING_BATCH") == packing)
    return item
