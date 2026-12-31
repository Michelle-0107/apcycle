"""C06: verify a frozen recycling submission before committing the final transition."""
from app.schemas.admin import ConfirmBatch
from datetime import datetime, UTC
from decimal import Decimal, InvalidOperation
from hashlib import sha256
from io import BytesIO
import json
import re
from uuid import UUID

from PIL import Image

from app.services.admin.errors import ApiError
from app.services.admin.moderation import notify
from app.services.admin.reassignment import pending_index, resolve
from app.services.admin.storage import ImageStore, UnitOfWork

MATERIALS = ("metals_kg", "plastics_kg", "pcb_kg", "batteries_kg", "other_kg")
CATEGORIES = {"LAPTOP", "PHONE_TABLET", "BATTERY_POWERBANK", "CHARGER_CABLE",
              "AUDIO_ACCESSORY", "PERIPHERAL", "MONITOR", "DESKTOP", "EWASTE_METAL"}


def require(condition):
    if not condition:
        raise ApiError(409, "Batch review is stale or incomplete. Refresh and review again.")


def units(value, *, total=False):
    # Never round away inconsistent incoming weights.
    require(type(value) in (str, Decimal, int, float))
    amount = Decimal(str(value))
    require(amount.is_finite() and 0 <= amount < (100000000 if total else 1000000))
    require(amount == amount.quantize(Decimal("0.01")))
    return int(amount * 100)


def json_value(value):
    if isinstance(value, datetime):
        require(value.utcoffset() is not None)
        return value.astimezone(UTC).isoformat()
    if isinstance(value, (Decimal, UUID)):
        return str(value)
    raise TypeError("Unsupported snapshot data")


def canonical(value):
    return json.dumps(value, default=json_value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def snapshot(tx, key, item):
    """Complete item row, material row and repair tracks ordered by id."""
    tracks = sorted(tx.repair_tracks.matching(ewaste_item_id=key))
    return json.loads(canonical({**item, "materials": tx.materials.get(key),
                                 "tracks": [row for _, row in tracks]}))


def comparable_snapshot(row):
    """Compare SQL JSONB and Python serializations without changing the sealed payload."""
    def normalized(values, weights=()):
        require(isinstance(values, dict))
        result = values.copy()
        for field, value in values.items():
            if value is None:
                continue
            if field in weights:
                if isinstance(value, str):
                    require(re.fullmatch(r"[0-9]+(?:[.][0-9]{1,2})?", value))
                result[field] = units(value)
            elif field.endswith("_at"):
                require(isinstance(value, str) and re.fullmatch(
                    r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
                    r"(?:[.][0-9]{1,6})?(?:Z|[+-][0-9]{2}:[0-9]{2})", value))
                result[field] = json_value(datetime.fromisoformat(value))
        return result

    result = normalized(row, ("initial_weight_kg", "actual_weight_kg"))
    result["materials"] = normalized(row["materials"], MATERIALS)
    require(isinstance(row["tracks"], list))
    result["tracks"] = [normalized(track) for track in row["tracks"]]
    return canonical(result)


def proof_digest(images, key):
    require(images is not None and isinstance(key, str) and key.strip())
    data = images.read(key)
    require(isinstance(data, bytes) and 0 < len(data) < 500000)
    formats = ("JPEG", "PNG", "WEBP")
    with Image.open(BytesIO(data), formats=formats) as img:
        require(min(img.size) > 0 and 1280 <= max(img.size) <= 1600)
        img.verify()
    with Image.open(BytesIO(data), formats=formats) as img:
        img.load()
    return sha256(data).hexdigest()


def valid_time(value):
    return isinstance(value, datetime) and value.utcoffset() is not None


def validate_item(item, materials, tech):
    require(item["status"] == "AWAITING_BATCH" and item["owner_tech_id"] == tech
            and item["sla_evaluated"] is True and type(item["sla_met"]) is bool
            and valid_time(item["sla_evaluated_at"]) and not item.get("recycled_at")
            and item["disposed_by_tech_id"] and valid_time(item["disposed_at"])
            and item["disposition"] in ("DIRECT_RECYCLE", "BER_RECYCLE"))
    require(item["category"] in CATEGORIES and item["size_tier"] in ("SMALL","MEDIUM","LARGE")
            and type(item["is_hazardous"]) is bool)
    if item["is_hazardous"]:
        require(item["disposition"] == "DIRECT_RECYCLE" and item["data_wipe_status"] == "EXEMPT")
    else:
        require(item["data_wipe_status"] in ("NO_STORAGE", "DATA_WIPED", "STORAGE_REMOVED"))
    return material_units(item, materials)


def material_units(item, materials):
    """Shared by C06 confirmation and D06 frozen history validation."""
    weight = units(item["actual_weight_kg"])
    require(units(item["initial_weight_kg"]) > 0 and weight > 0)
    parts = [units(materials[k]) for k in MATERIALS]
    require(sum(parts) == weight)
    note = materials.get("other_note")
    if parts[-1]:
        require(isinstance(note, str) and note.strip() and len(note) <= 120)
    else:
        require(note is None)
    return parts


def verify(tx, key, batch, images):
    require(batch["status"] == "PENDING_ADMIN" and batch.get("confirmed_at") is None
            and batch.get("confirmed_by_admin_id") is None and valid_time(batch["submitted_at"])
            and valid_time(batch["irreversibility_confirmed_at"]))
    code = batch["batch_code"]
    require(re.fullmatch(r"RB-[0-9]{3,}", code))
    receipts = tx.receipts.matching(batch_id=key)
    require(len(receipts) == 1)
    rid, receipt = receipts[0]
    require(receipt["receipt_code"] == "RCP-" + code
            and receipt["status_stamp"] == "PENDING_ADMIN" and receipt.get("confirmed_at") is None
            and receipt["generated_at"] == batch["submitted_at"])
    recycler_code = receipt["recycler_code_snapshot"]
    require(re.fullmatch(r"REC-[0-9]{3,}", recycler_code)
            and isinstance(receipt["recycler_name_snapshot"], str) and receipt["recycler_name_snapshot"].strip())
    # Name and activation status may change after submission. The FK must still agree.
    recycler = tx.recyclers.get(recycler_code)
    require(recycler and recycler["id"] == batch["recycler_id"]
            and recycler["recycler_code"] == recycler_code)
    frozen = batch["item_snapshots"]
    require(isinstance(frozen, list) and frozen and type(receipt["item_count_snapshot"]) is int
            and receipt["item_count_snapshot"] == len(frozen))
    frozen = [dict(row) for row in frozen]
    marker = frozen[0].pop("submission_sha256", "")
    require(marker == "" or isinstance(marker, str))
    snapshots = {row["item_code"]:row for row in frozen}
    rows = tx.inventory.matching(batch_id=key)
    require(len(rows) == len(snapshots) == len(frozen)
            and {row["item_code"] for _, row in rows} == set(snapshots))
    for other_key, other in tx.batches.matching():
        if other_key != key:
            require(not any(row["item_code"] in snapshots for row in other.get("item_snapshots", [])))
    pending = pending_index(tx)
    totals = [0] * 5
    for item_id, item in rows:
        require(not pending.get(item_id) and re.fullmatch(r"APC-[0-9]{6,}", item["item_code"]))
        current = snapshot(tx, item_id, item)
        require(comparable_snapshot(current) == comparable_snapshot(snapshots[item["item_code"]]))
        parts = validate_item(item, current["materials"], batch["tech_id"])
        require(item["disposed_at"] <= batch["submitted_at"])
        totals = [x + y for x, y in zip(totals, parts)]
    require(totals == [units(receipt["total_"+k], total=True) for k in MATERIALS])
    require(sum(totals) == units(receipt["total_weight_kg"], total=True))
    digest = proof_digest(images, batch["handover_photo_key"])
    evidence = dict(batch, item_snapshots=frozen)
    evidence.pop("version", None)  # Independently checked via expectedVersion.
    revision = sha256(canonical([evidence, receipt, digest]).encode()).hexdigest()
    if "submission_sha256" in batch["item_snapshots"][0]:
        require(marker == revision)
    return revision, rows, rid, receipt


def verified(tx, key, batch, images):
    try:
        return verify(tx, key, batch, images)
    except (KeyError, ValueError, TypeError, InvalidOperation, OSError, SyntaxError,
            OverflowError, Image.DecompressionBombError) as exc:
        raise ApiError(409, "Invalid or unavailable batch evidence.") from exc


def seal_submission(tx: UnitOfWork, key: str, images: ImageStore):
    """Offline submission boundary. Only the producer records the original evidence."""
    batch = tx.batches.get(key)
    digest = verified(tx, key, batch, images)[0]
    frozen = [dict(r) for r in batch["item_snapshots"]]
    require("submission_sha256" not in frozen[0])
    frozen[0]["submission_sha256"] = digest
    return frozen


def review_fields(tx: UnitOfWork, key: str, images: ImageStore):
    """For the authorized Admin dashboard. Frontend echoes the integer version unchanged."""
    batch = tx.batches.get(key)
    if not batch:
        raise ApiError(400, "Unknown batch.")
    _, _, _, receipt = verified(tx, key, batch, images)
    return dict(id=batch["batch_code"], version=batch["version"],
                items=[row["item_code"] for row in batch["item_snapshots"]],
                recyclerSnapshot=dict(id=receipt["recycler_code_snapshot"],
                                      name=receipt["recycler_name_snapshot"]))


def confirm_batch(tx: UnitOfWork, actor: str, body: ConfirmBatch, images: ImageStore | None,
                  *, require_submission_seal=False):
    key, batch = resolve(tx.batches, body.id, "batch_code")
    require(body.reviewConfirmed and batch.get("tech_id") and actor != batch["tech_id"])
    require(body.expectedVersion == batch["version"] < 2147483647 and batch["status"] == "PENDING_ADMIN")
    require(valid_time(batch["submitted_at"]) and batch["submitted_at"] <= tx.instant)
    if require_submission_seal:
        snapshots = batch.get("item_snapshots")
        if not (isinstance(snapshots, list) and snapshots and isinstance(snapshots[0], dict)
                and "submission_sha256" in snapshots[0]):
            raise ApiError(409, "Missing submission seal. Request a verified submission.")
    _, rows, rid, receipt = verified(tx, key, batch, images)
    require(len(body.reviewedIds) == len(rows)
            and set(body.reviewedIds) == {row["item_code"] for _, row in rows})
    for item_id, item in rows:
        require(item["version"] < 2147483647)
        item.update(status="RECYCLED", recycled_at=tx.instant, updated_at=tx.instant,
                    version=item["version"]+1)
        tx.inventory.save(item_id, item)
        if item.get("donor_account_id"):
            notify(tx, item["donor_account_id"], "ITEM_RECYCLED", "Item recycled",
                   "Recycled · " + item["item_code"], ref_id=item["item_code"])
    batch.update(status="CONFIRMED", confirmed_at=tx.instant, confirmed_by_admin_id=actor,
                 version=batch["version"]+1)
    tx.batches.save(key, batch)
    receipt.update(status_stamp="CONFIRMED", confirmed_at=tx.instant)
    tx.receipts.save(rid, receipt)
    tx.record(dict(event_type="BATCH_CONFIRMED", actor_account_id=actor, actor_role="ADMIN",
                   target_entity_type="RECYCLING_BATCH", target_entity_id=key,
                   target_record_code=batch["batch_code"],
                   before_data=dict(status="PENDING_ADMIN",version=batch["version"]-1),
                   after_data=dict(status="CONFIRMED",version=batch["version"],
                                   batch_code=batch["batch_code"], receipt_code=receipt["receipt_code"],
                                   item_count_snapshot=len(rows))))
    notify(tx, batch["tech_id"], "BATCH_CONFIRMED", "Batch confirmed", batch["batch_code"], ref_id=batch["batch_code"])
