from typing import Protocol, Any
from datetime import datetime
from dataclasses import dataclass, field
from copy import deepcopy
from threading import RLock, Lock
from uuid import uuid4
from app.services.admin.passkeys import AttemptDenied
from decimal import Decimal


def initial_settings():
    return dict(id=str(uuid4()), version=1, user_direct_reuse_pts_per_kg=30,
                user_repaired_reuse_pts_per_kg=26, user_recycle_pts_per_kg=15,
                tech_repaired_reuse_pts=10, tech_direct_reuse_pts=5, tech_recycle_pts=3,
                tech_normal_sla_hours=120, tech_hazardous_sla_hours=72,
                collector_first_shift_pts=30, collector_extra_shift_pts=20,
                collector_no_show_stake_penalty=25, collector_weekly_miss_penalty=10,
                collector_grace_days=28, co2_kg_per_kg=Decimal("1.39"),
                booth_venue_name="Atrium Booth A · Level 3 Atrium")


def audit_snapshot(value):
    # Only explicitly reviewed fields can enter JSONB.
    allowed = {"full_name", "is_active", "version", "stock_quantity", "name",
               "points_cost", "category", "valid_days", "status", "role", "invite_sent_at", "invite_binding",
               "deposit_stake_pts", "strike_count", "strikes_expire_at",
               "first", "extra", "stakeLoss", "miss", "normalHours", "hazardHours",
               "collectorGraceDays", "techRepaired", "techDirect", "techRecycle",
               "directReuse", "repairedToReuse", "recycled", "activeRecyclerCount",
               "changedRecyclerCodes", "collector_id", "drop_status", "slot_code",
               "handover_code", "item_code", "assignedTechAccountCode", "sourceAccountCode",
               "batch_code", "item_count_snapshot", "receipt_code"}
    return {k: v for k, v in value.items()
            if k in allowed and type(v) in (str, int, bool, type(None))}

type Row = dict[str, Any]


class Repository(Protocol):
    def get(self, key: str) -> Row | None: ...
    def save(self, key: str, value: Row) -> None: ...
    def exists(self, *, exclude: str | None = None, **filters) -> bool: ...
    def matching(self, **filters) -> list[tuple[str, Row]]: ...
    def remove(self, key: str) -> None: ...


class Clock(Protocol):
    def now(self) -> datetime: ...


class Mailer(Protocol):
    def send(self, recipient: str, template: str) -> None: ...


class ImageStore(Protocol):
    def read(self, key: str) -> bytes: ...


class UnitOfWork(Protocol):
    audit: list[Row]
    strikes: Repository
    declarations: Repository
    rejections: Repository
    payouts: Repository
    points: Repository
    vouchers: Repository
    instant: datetime
    weeks: Repository
    drops: Repository
    emergency_ready: set[str]
    settings: Row
    recyclers: Repository
    receipts: Repository
    materials: Repository
    repair_tracks: Repository
    campus: Repository
    bookings: Repository
    tickets: Repository
    pending_photos: Repository
    notifications: Repository
    ledger: Repository
    staff: Repository
    handovers: Repository
    handover_items: Repository
    handover_sequence: int
    batches: Repository
    rewards: Repository
    reward_sequence: int
    accounts: Repository
    roster: Repository
    inventory: Repository
    reports: Repository
    def mark_notifications_read(self, actor: str, target: str | None) -> None: ...
    def dashboard_scope(self, actor): ...
    def invitation_scope(self): ...
    def queue_invitation(self, key, message_id, expiry): ...
    def account_scope(self, body): ...
    def schedule_scope(self, body): ...
    def confirmation_scope(self, batch_id: str): ...
    def reassignment_scope(self, body): ...
    def allocate_handover_code(self) -> str: ...
    def update_settings(self, changes: Row) -> None: ...
    def allocate_report_code(self) -> str: ...
    def report_history(self) -> list[Row]: ...
    def allocate_reward_code(self) -> str: ...
    def record(self, event: Row) -> None: ...
    def enqueue(self, key: str, kind: str, payload: Row) -> None: ...


@dataclass
class MemoryRepo:
    rows: dict[str, Row] = field(default_factory=dict)

    def get(self, key: str):
        return deepcopy(self.rows.get(key))

    def save(self, key: str, value: Row):
        self.rows[key] = deepcopy(value)

    def matching(self, **filters):
        return [(key, deepcopy(row)) for key, row in self.rows.items()
                if all(row.get(k) == v for k, v in filters.items())]

    def remove(self, key: str):
        del self.rows[key]

    def exists(self, *, exclude=None, **filters):
        return any(
            key != exclude and all(
                row.get(field) in value if isinstance(value, tuple) else row.get(field) == value
                for field, value in filters.items()
            )
            for key, row in self.rows.items()
        )


@dataclass
class MemoryData:
    strikes: MemoryRepo = field(default_factory=MemoryRepo)
    declarations: MemoryRepo = field(default_factory=MemoryRepo)
    rejections: MemoryRepo = field(default_factory=MemoryRepo)
    payouts: MemoryRepo = field(default_factory=MemoryRepo)
    points: MemoryRepo = field(default_factory=MemoryRepo)
    weeks: MemoryRepo = field(default_factory=MemoryRepo)
    drops: MemoryRepo = field(default_factory=MemoryRepo)
    emergency_ready: set[str] = field(default_factory=set)
    settings: Row = field(default_factory=initial_settings)
    recyclers: MemoryRepo = field(default_factory=MemoryRepo)
    receipts: MemoryRepo = field(default_factory=MemoryRepo)
    campus: MemoryRepo = field(default_factory=MemoryRepo)
    bookings: MemoryRepo = field(default_factory=MemoryRepo)
    tickets: MemoryRepo = field(default_factory=MemoryRepo)
    pending_photos: MemoryRepo = field(default_factory=MemoryRepo)
    notifications: MemoryRepo = field(default_factory=MemoryRepo)
    ledger: MemoryRepo = field(default_factory=MemoryRepo)
    handovers: MemoryRepo = field(default_factory=MemoryRepo)
    handover_items: MemoryRepo = field(default_factory=MemoryRepo)
    handover_sequence: int = 0
    repair_tracks: MemoryRepo = field(default_factory=MemoryRepo)
    materials: MemoryRepo = field(default_factory=MemoryRepo)
    batches: MemoryRepo = field(default_factory=MemoryRepo)
    attempts: dict[str, tuple[int, datetime | None]] = field(default_factory=dict)
    staff: MemoryRepo = field(default_factory=MemoryRepo)
    account_sequence: int = 0
    invitations: dict[str, Row] = field(default_factory=dict, repr=False)
    instant: datetime = field(init=False, repr=False)
    rewards: MemoryRepo = field(default_factory=MemoryRepo)
    reward_sequence: int = 0
    vouchers: MemoryRepo = field(default_factory=MemoryRepo)
    dashboard_events: list[datetime] = field(default_factory=list)
    accounts: MemoryRepo = field(default_factory=MemoryRepo)
    roster: MemoryRepo = field(default_factory=MemoryRepo)
    inventory: MemoryRepo = field(default_factory=MemoryRepo)
    reports: MemoryRepo = field(default_factory=MemoryRepo)
    audit: list[Row] = field(default_factory=list)
    pending: dict[str, Row] = field(default_factory=dict, repr=False)
    delivered: set[str] = field(default_factory=set)

    def enqueue(self, key, kind, payload):
        if key not in self.delivered:
            self.pending.setdefault(key, dict(kind=kind, payload=deepcopy(payload)))

    def mark_notifications_read(self, actor, target):
        from app.services.admin.notifications import LIVE_EVENTS
        for key, row in self.notifications.matching(recipient_account_id=actor, is_read=False):
            if row["notification_type"] in LIVE_EVENTS:
                continue
            if target is None or target == str(key):
                self.notifications.save(key, {**row, "is_read": True, "read_at": self.instant})

    def dashboard_scope(self, actor):
        return self

    def invitation_scope(self):
        return self

    def email_taken(self, email):
        return any(a.get("email", "").strip().lower() == email for a in self.accounts.rows.values())

    def create_invited_account(self, actor, body):
        from app.services.admin.invitations import MYT
        rows = self.accounts.rows.values()
        key = str(uuid4())
        year = self.instant.astimezone(MYT).year
        existing = {a.get("account_code") for a in rows}
        while True:
            self.account_sequence += 1
            code = f"ACC-{year}-{self.account_sequence:06d}"
            if code not in existing:
                break
        account = dict(id=key, account_code=code, role=body.role, email=body.email,
                       full_name=body.name, status="INVITED", created_at=self.instant, updated_at=self.instant)
        self.accounts.save(key, account)
        profile = dict(account_id=key, invited_by_admin_id=actor, activated_at=None,
                       deposit_stake_pts=75 if body.role == "COLLECTOR" else None,
                       ops_points_balance=None if body.role == "ADMIN" else 0)
        return key, account, profile

    def queue_invitation(self, key, message_id, expiry):
        from hashlib import sha256
        from secrets import token_urlsafe
        if old := self.invitations.get(key):
            self.pending.pop(old["message_id"], None)
        token = token_urlsafe(32)
        account = self.accounts.get(key)
        self.invitations[key] = dict(digest=sha256(token.encode()).digest(), message_id=message_id,
                                     email=account["email"], role=account["role"], expires=expiry)
        self.enqueue(message_id, "mail", dict(template="STAFF_INVITE", recipient=self.accounts.get(key)["email"],
                                             token=token, expires_at=expiry.isoformat()))

    def account_scope(self, body):
        return self

    def schedule_scope(self, body):
        return self

    def confirmation_scope(self, batch_id):
        return self

    def reassignment_scope(self, body):
        return self

    def allocate_handover_code(self):
        while True:
            self.handover_sequence += 1
            code = f"HND-{self.handover_sequence:03d}"
            if not self.handovers.exists(handover_code=code) and self.handovers.get(code) is None:
                return code

    def update_settings(self, changes):
        self.settings.update(changes)

    def allocate_report_code(self):
        last = max((int(row["export_code"][4:]) for _,row in self.reports.matching()), default=0)
        return f"RPT-{last+1:04}"

    def report_history(self):
        rows = [row for _, row in self.reports.matching()]
        return sorted(rows, key=lambda r: (r["created_at"], int(r["export_code"][4:])), reverse=True)

    def allocate_reward_code(self):
        from app.services.admin.errors import ApiError
        used = {row.get("reward_code", key) for key, row in self.rewards.matching()}
        last = max((int(code[4:]) for code in used if code.startswith("RWD-") and code[4:].isdigit()), default=0)
        self.reward_sequence = max(last, self.reward_sequence) + 1
        if self.reward_sequence > 999999:
            raise ApiError(409, "Reward code range exhausted.")
        return f"RWD-{self.reward_sequence:04d}"

    def record(self, event: Row):
        entry = {k: event[k] for k in ("actor_account_id", "actor_role", "event_type",
                                        "target_entity_type", "target_entity_id", "target_record_code")}
        entry["reason"] = event.get("reason")
        for key in ("before_data", "after_data"):
            entry[key] = audit_snapshot(event.get(key) or {})
        self.audit.append({**entry, "created_at": self.instant})


class MemoryStore:
    def __init__(self, deliver=None):
        self.data = MemoryData()
        self.lock = RLock()
        self.delivery_lock = Lock()
        self.deliver = deliver
        self._clock: Clock | None = None

    def read(self, operation, clock: Clock):
        # Read a consistent snapshot without committing or retrying the outbox.
        with self.lock:
            snapshot = deepcopy(self.data)
            snapshot.instant = clock.now()
            if snapshot.instant.utcoffset() is None:
                raise ValueError("Clock must include timezone")
        return operation(snapshot)

    def run_invite(self, operation, clock, actor):
        return self.run(operation, clock)

    def run_account(self, operation, clock, actor):
        return self.run(operation, clock)

    def run_export(self, operation, clock):
        return self.run(operation, clock)

    def run(self, operation, clock: Clock, *, prepare=None):
        committed = False
        try:
            with self.lock:
                instant = clock.now()
                if instant.utcoffset() is None:
                    raise ValueError("Clock must include timezone")
                if prepare is not None:
                    self._commit(prepare, clock, instant)
                    committed = True
                result = self._commit(operation, clock, instant)
                committed = True
                return result
        finally:
            if committed:
                self.flush()

    def _commit(self, operation, clock, instant):
        with self.lock:
            draft = deepcopy(self.data)
            draft.instant = instant
            try:
                result = operation(draft)
            except AttemptDenied as denied:
                self.data.attempts[denied.actor] = denied.state
                raise
            previous = self.data.audit
            if any((draft.batches.get(k) or {}).get("item_snapshots") != v.get("item_snapshots")
                   for k,v in self.data.batches.matching()):
                raise ValueError("Submitted batch revisions are immutable")
            if draft.audit[:len(previous)] != previous:
                raise ValueError("Audit is append-only")
            if any(draft.reports.get(k) != v for k, v in self.data.reports.rows.items()):
                raise ValueError("Report exports are immutable")
            if any(draft.ledger.get(k) != v for k, v in self.data.ledger.rows.items()):
                raise ValueError("Ledger is append-only")
            for voucher in draft.vouchers.rows.values():
                if voucher["reward_item_id"] not in draft.rewards.rows:
                    raise ValueError("23503: voucher reward reference")
            if len(draft.audit) > len(previous) or draft.notifications != self.data.notifications:
                draft.dashboard_events.append(draft.instant)
                draft.enqueue(str(uuid4()), "invalidate", {"topic": "dashboard"})
            self.data = draft
            self._clock = clock
        return result

    def flush(self):
        """Retry after commit. Receivers must deduplicate on the stable key."""
        if not self.deliver:
            return
        with self.delivery_lock:
            with self.lock:
                messages = deepcopy(self.data.pending)
            for key, message in messages.items():
                with self.lock:
                    if key not in self.data.pending:
                        continue
                    expiry = message["payload"].get("expires_at")
                    # A retry can run long after the last successful transaction.
                    if expiry and self._clock is None:
                        continue
                    if expiry and self._clock.now() >= datetime.fromisoformat(expiry):
                        self.data.pending.pop(key, None)
                        continue
                try:
                    self.deliver(key, message["kind"], message["payload"])
                except Exception:
                    continue  # Still pending for the next flush, never roll back committed data.
                with self.lock:
                    self.data.delivered.add(key)
                    self.data.pending.pop(key, None)


@dataclass
class FakeServices:
    instant: datetime
    outbox: list[tuple[str, str]] = field(default_factory=list)
    images: dict[str, bytes] = field(default_factory=dict)

    def now(self):
        return self.instant

    def send(self, recipient: str, template: str):
        self.outbox.append((recipient, template))

    def read(self, key: str):
        return self.images[key]
