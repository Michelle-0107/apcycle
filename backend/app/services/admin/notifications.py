"""Recipient-scoped reads of durable notifications."""
from hashlib import sha256
from uuid import UUID, uuid4
import json
import re

from fastapi import Request

from app.services.admin.errors import ApiError
from app.services.admin.storage import UnitOfWork

READ_PATH = "/api/v3/shared/read"
LIVE_EVENTS = frozenset({"QUEUE_CALLED", "QUEUE_SKIPPED", "QUEUE_EVICTED", "CALLED", "SKIPPED", "EVICTED"})
READ_BODY = {"requestBody": {"required": False, "content": {"application/json": {"schema": {
    "type": "object", "additionalProperties": False, "properties": {
        "id": {"type": "string", "pattern": r"\S"}
    }
}}}}}


SCHEDULE = {"BOOKING_CONFIRMED", "BOOKING_RESCHEDULED", "BOOKING_CANCELLED",
            "URGENT_BOOTH_CLOSURE", "DROP_REQUESTED", "DROP_DECISION",
            "SLOT_ASSIGNED", "BOOTH_CLOSED_ALERT"}
ACCOUNTS = {"STRIKE_ISSUED", "ACCOUNT_SUSPENDED", "ACCOUNT_UNSUSPENDED",
            "STAKE_RESET", "STAFF_INVITE_PENDING", "STAKE_LOCKED"}
# Events emitted by Admin commands have fixed recipient roles.
DESTINATIONS = {
    "BOOKING_CANCELLED": "/campus/bookings", "URGENT_BOOTH_CLOSURE": "/campus/bookings",
    "ACCOUNT_UNSUSPENDED": "/campus/status", "STAKE_RESET": "/collector/payouts",
    "SLOT_ASSIGNED": "/collector/schedule", "DROP_DECISION": "/collector/schedule",
    "BOOTH_CLOSED_ALERT": "/admin/schedule", "HANDOVER_AWAITING": "/technician/handovers",
    "HANDOVER_CONFIRMED": "/collector/handovers", "ITEM_RECYCLED": "/campus/items",
    "BATCH_CONFIRMED": "/technician/batches",
}


def category_for(kind):
    if kind in SCHEDULE:
        return "SCHEDULE_COMPLIANCE"
    if kind in ACCOUNTS:
        return "ACCOUNTS_REWARDS"
    return "OPERATIONS"


def public_ref(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}", value):
        return None
    try:
        UUID(value)
    except ValueError:
        return value
    return None


def notify(tx, key, kind, title, message, *, ref_id=None):
    uid = str(uuid4())
    ref = public_ref(ref_id)
    path = DESTINATIONS.get(kind)
    tx.notifications.save(uid, dict(id=uid, recipient_account_id=key, notification_type=kind,
                                    category=category_for(kind), ref_id=ref,
                                    target_url=f"{path}/{ref}" if path and ref else None,
                                    title=title, message=message, is_read=False, read_at=None,
                                    created_at=tx.instant))


def admin_metadata(row):
    kind = row["notification_type"]
    ref = public_ref(row.get("ref_id"))
    url = row.get("target_url") or ""
    # Old rows have only a URL. Never infer a record from message text.
    match = re.fullmatch(r"/admin/(?:schedule|batches|accounts|items)/([^/]+)", url)
    if match:
        segment = public_ref(match[1])
        if not segment or (ref and segment != ref):
            url = url.rsplit("/", 1)[0]
        ref = ref or segment
    if ref and not url:
        if kind in {"DROP_REQUESTED", "BOOTH_CLOSED_ALERT", "SLOT_ASSIGNED", "DROP_DECISION"}:
            url = "/admin/schedule"
        elif kind in ACCOUNTS:
            url = "/admin/accounts"
        elif kind in {"BATCH_PENDING_ADMIN", "BATCH_CONFIRMED"}:
            url = "/admin/batches"
        elif kind == "SLA_RISK":
            url = "/admin/items"
    result = dict(category=row.get("category") or category_for(kind), targetUrl=url)
    if ref:
        result["refId"] = ref
    return result


def opaque(kind, key):
    return kind + "-" + sha256(f"{kind}/{key}".encode()).hexdigest()[:32]


def unique_fields(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate JSON field")
    return result


async def read_target(request: Request) -> str | None:
    # FastAPI's optional body would collapse JSON null and an absent body.
    raw = await request.body()
    if request.query_params:
        raise ApiError(422, "Use the JSON body for notification IDs.")
    if not raw:
        return None
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
        raise ApiError(422, "JSON required.")
    try:
        data = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_fields)
    except (ValueError, RecursionError) as exc:
        raise ApiError(422, "Invalid notification request.") from exc
    if data == {}:
        return None
    if not isinstance(data, dict) or set(data) != {"id"} or not isinstance(data["id"], str) or not data["id"].strip():
        raise ApiError(422, "Invalid notification ID.")
    return data["id"]


def mark_read(tx: UnitOfWork, actor: str, target: str | None):
    account = tx.accounts.get(actor)
    if not account or account["status"] != "ACTIVE":
        raise ApiError(403, "Active account required.")
    # Unknown IDs are no-ops. Never turn an invalid identifier into "read all".
    if target is not None and not re.fullmatch(r"notice-[0-9a-f]{32}", target):
        return
    tx.mark_notifications_read(actor, target)
