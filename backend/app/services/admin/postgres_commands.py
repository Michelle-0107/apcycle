"""E02 PostgreSQL adapter for profile, rewards, notifications, reports, settings, reassignment, batch confirmation scheduling, accounts, invites and Dashboard."""
from contextlib import contextmanager
import logging
from uuid import UUID
from functools import cached_property
from app.services.admin.postgres_settings import RecyclerDirectory, lock_settings, persist_settings

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from app.core.audit import next_log_code
from app.services.admin.errors import ApiError
from app.services.admin.passkeys import AttemptDenied
from app.services.admin.notifications import LIVE_EVENTS
from app.services.admin.storage import audit_snapshot


class Lookup:
    def __init__(self, db):
        self.db = db
        self.seen = {}

    def get(self, key):
        try:
            ident = UUID(key)
        except (ValueError, AttributeError):
            return None
        row = self.db.execute(self.by_id, (ident,)).fetchone()
        if row:
            self.seen[key] = row
        return row

    def matching(self, **filters):
        value = filters[self.code]
        row = self.db.execute(self.by_code, (value,)).fetchone()
        if not row:
            return []
        key = str(row["id"])
        self.seen[key] = row
        return [(key, row)]

    def exists(self, **filters):
        return bool(self.matching(**filters))


class Accounts(Lookup):
    code = "account_code"
    fields = "SELECT id, account_code, full_name, role, status FROM public.accounts "
    # First account read authorizes the actor. Keep it active until commit.
    by_id = fields + "WHERE id=%s FOR SHARE"
    by_code = fields + "WHERE account_code=%s"

    def save(self, key, row):
        old = self.seen[key]
        result = self.db.execute("""
            UPDATE public.accounts SET full_name=%s, updated_at=%s
            WHERE id=%s AND full_name=%s AND status=%s
        """, (row["full_name"], row["updated_at"], key, old["full_name"], old["status"]))
        if result.rowcount != 1:
            raise ApiError(409, "Account changed.")


class Rewards(Lookup):
    code = "reward_code"
    by_id = "SELECT * FROM public.reward_catalog_items WHERE id=%s"
    by_code = "SELECT * FROM public.reward_catalog_items WHERE reward_code=%s"

    def save(self, key, row):
        if key not in self.seen:
            self.db.execute("""
                INSERT INTO public.reward_catalog_items
                    (id,reward_code,name,category,points_cost,stock_quantity,valid_days,
                     is_active,created_by_admin_id,version,created_at,updated_at)
                VALUES (%(id)s,%(reward_code)s,%(name)s,%(category)s,%(points_cost)s,
                        %(stock_quantity)s,%(valid_days)s,%(is_active)s,%(created_by_admin_id)s,
                        %(version)s,%(created_at)s,%(updated_at)s)
            """, row)
            return
        result = self.db.execute("""
            UPDATE public.reward_catalog_items
            SET name=%(name)s,category=%(category)s,points_cost=%(points_cost)s,
                stock_quantity=%(stock_quantity)s,valid_days=%(valid_days)s,
                is_active=%(is_active)s,version=%(version)s,updated_at=%(updated_at)s
            WHERE id=%(id)s AND version=%(expected)s
        """, {**row, "expected":self.seen[key]["version"]})
        if result.rowcount != 1:
            raise ApiError(409, "Catalog entry changed.")


class CommandTransaction:

    def __init__(self, db, delivery=None):
        self.invalidated = False
        self.guest_invalidated = False
        self.jobs = {}
        self.delivery = delivery
        self.db = db
        self.instant = db.execute("SELECT public.app_now() AS instant").fetchone()["instant"]
        self.accounts = Accounts(db)
        self.rewards = Rewards(db)

    @cached_property
    def settings(self):
        return lock_settings(self.db)

    @cached_property
    def recyclers(self):
        return RecyclerDirectory(self.db)

    def update_settings(self, changes):
        persist_settings(self.db, self.settings, changes)

    def lock_attempts(self, actor):
        from app.services.admin.postgres_accounts import Attempts
        self.attempts = Attempts(self, actor)

    def invitation_scope(self):
        from app.services.admin.postgres_invitations import InvitationScope
        return InvitationScope(self, self.reservation)

    def account_scope(self, body):
        from app.services.admin.postgres_accounts import AccountScope
        return AccountScope(self, body)

    def schedule_scope(self, body):
        from app.services.admin.postgres_schedule import ScheduleScope
        if not hasattr(self, "_schedule"):
            self._schedule = ScheduleScope(self, body.id, getattr(body, "collectorId", None))
        return self._schedule

    def confirmation_scope(self, batch_id):
        from app.services.admin.postgres_confirmation import BatchScope
        return BatchScope(self, batch_id)

    def reassignment_scope(self, body):
        from app.services.admin.postgres_reassignment import TransferScope
        return TransferScope(self, body)

    def mark_notifications_read(self, actor, target):
        # The unread predicate is rechecked after a competing UPDATE commits.
        self.db.execute("""
            UPDATE public.notifications SET is_read=true, read_at=%(instant)s
            WHERE recipient_account_id=%(actor)s AND NOT is_read
              AND notification_type <> ALL(%(live)s::text[])
              AND (%(target)s::uuid IS NULL OR id = %(target)s::uuid)
        """, dict(instant=self.instant, actor=actor, live=sorted(LIVE_EVENTS), target=target))
        if self.db.rowcount:
            self.invalidate()

    def allocate_reward_code(self):
        n = self.db.execute("SELECT nextval('public.seq_reward_code') AS n").fetchone()["n"]
        if n > 999999:
            raise ApiError(409, "Reward code range exhausted.")
        return f"RWD-{n:04d}"

    def record(self, event):
        self.db.execute("""
            INSERT INTO public.audit_logs
                (log_code,actor_account_id,actor_role,event_type,target_entity_type,target_entity_id,
                 target_record_code,before_data,after_data,reason,created_at)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        """, (next_log_code(self.db, ApiError), event["actor_account_id"],event["actor_role"],event["event_type"],
              event["target_entity_type"],event["target_entity_id"],event["target_record_code"],
              Jsonb(audit_snapshot(event["before_data"])),
              Jsonb(audit_snapshot(event["after_data"])),event.get("reason"),self.instant))
        self.invalidate()
        if event["event_type"] in {"BOOTH_EMERGENCY_CLOSED", "BOOTH_AUTO_CLOSED"}:
            self.guest_invalidated = True

    def enqueue(self, key, kind, payload):
        if (self.delivery is None or (kind == "mail" and not self.delivery.allow_mail)
                or (kind == "cleanup_pending_photo" and not self.delivery.allow_cleanup)):
            raise ApiError(502, "Delivery service unavailable.")
        if (kind == "cleanup_pending_photo" and self.delivery.accepts_photo is not None
                and not self.delivery.accepts_photo(payload["storage_key"], payload["queue_ticket_id"])):
            raise ApiError(409, "Pending photo does not match this ticket.")
        if self.jobs.setdefault(key, (kind, payload)) != (kind, payload):
            raise ApiError(409, "Delivery job changed. Refresh and retry.")

    def invalidate(self):
        self.invalidated = True
        # PostgreSQL delivers NOTIFY only on commit. The optional DashboardFeed listens after startup.
        self.db.execute("SELECT pg_notify('apcycle_dashboard', 'invalidate')")


class ReadAccounts(Lookup):
    # REPEATABLE READ binds the authorization check and history to the same snapshot.
    by_id = "SELECT id, role, status FROM public.accounts WHERE id=%s"


class ReadTransaction:
    def __init__(self, db):
        self.db = db
        self.accounts = ReadAccounts(db)

    def dashboard_scope(self, actor):
        from app.services.admin.postgres_dashboard import DashboardSnapshot
        return DashboardSnapshot(self.db, actor)

    def report_history(self):
        self.db.execute("""
            SELECT export_code, period_type, date_start, date_end,
                   requester_name_snapshot, metrics_snapshot, created_at
            FROM public.report_exports
            ORDER BY created_at DESC, substring(export_code FROM 5)::bigint DESC, export_code DESC
        """)
        return self.db.fetchall()


class CommandStore:
    def __init__(self, connect=None, staff_auth=None, *, db_tx=None, delivery=None, publish=None):
        if (connect is None) == (db_tx is None) or not callable(connect if db_tx is None else db_tx):
            raise ValueError("Supply exactly one connection or transaction factory")
        self.publish = publish
        self.delivery = delivery or getattr(connect, "delivery", None)
        self.staff_auth = staff_auth
        self.connect = connect
        self.db_tx = db_tx

    @contextmanager
    def transaction(self):
        """One owner for the outer transaction. Nested decisions still use savepoints."""
        if self.db_tx is not None:
            with self.db_tx() as resource:
                conn = getattr(resource, "connection", resource)
                if conn.info.transaction_status != psycopg.pq.TransactionStatus.INTRANS:
                    raise RuntimeError("db_tx must yield a connection in a fresh transaction")
                yield conn
        else:
            with self.connect() as conn:
                if conn.info.transaction_status != psycopg.pq.TransactionStatus.IDLE:
                    raise RuntimeError("Connection factory must yield an idle connection")
                with conn.transaction():
                    yield conn

    def run_invite(self, operation, clock, actor):
        if self.staff_auth is None or self.delivery is None or not self.delivery.allow_mail:
            raise ApiError(502, "Staff invitations require configured identity and email services.")
        from app.services.admin.postgres_invitations import Reservation
        reservation = Reservation(self.transaction, self.staff_auth)

        def create(tx):
            tx.reservation = reservation
            return operation(tx)

        try:
            return self.run_account(create, clock, actor)
        except Exception:
            reservation.recover()
            raise

    def run_account(self, operation, clock, actor):
        from app.services.admin.commands import require_admin

        def prepare(tx):
            require_admin(tx, actor)
            tx.lock_attempts(actor)

        return self.run(operation, clock, prepare=prepare if actor is not None else None)

    def run_export(self, operation, clock):
        from app.services.admin.postgres_reports import ExportTransaction
        # All source tables and the requester must be from one consistent snapshot.
        # A concurrent account change can invalidate FOR SHARE. Retry the whole
        # transaction only when PostgreSQL has explicitly aborted it.
        for attempt in range(3):
            try:
                with self.transaction() as conn, conn.cursor(row_factory=dict_row) as db:
                    db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
                    return operation(ExportTransaction(db, Accounts(db)))
            except (psycopg.errors.SerializationFailure, psycopg.errors.DeadlockDetected) as exc:
                if attempt == 2:
                    raise ApiError(502, "Could not obtain a consistent export snapshot.") from exc

    def read(self, operation, clock):
        with self.transaction() as conn, conn.cursor(row_factory=dict_row) as db:
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            return operation(ReadTransaction(db))

    def run(self, operation, clock, *, prepare=None):
        try:
            with self.transaction() as conn, conn.cursor(row_factory=dict_row) as db:
                tx = CommandTransaction(db, self.delivery)
                error = None
                if prepare is None:
                    result = operation(tx)
                else:
                    prepare(tx)
                    prepared = tx.jobs.copy()
                    prepared_events = tx.invalidated, tx.guest_invalidated
                    try:
                        with conn.transaction():
                            result = operation(tx)
                    except AttemptDenied as rejected:
                        tx.attempts.write(rejected.actor, rejected.state)
                        error = rejected
                    except ApiError as rejected:
                        error = rejected
                    if error:
                        tx.jobs = prepared
                        tx.invalidated, tx.guest_invalidated = prepared_events
            # The outer context has committed, including any successful clock tick.
            if tx.jobs:
                self.delivery.publish(tx.jobs)
            if tx.invalidated and self.publish is not None:
                # The DB has committed. A broker failure must not trigger a write retry.
                topics = ("dashboard", "guest") if tx.guest_invalidated else ("dashboard",)
                for topic in topics:
                    try:
                        self.publish(topic)
                    except Exception:
                        logging.getLogger(__name__).warning("%s invalidation failed after commit", topic)
            if error:
                raise error
            return result
        except (psycopg.errors.DeadlockDetected, psycopg.errors.SerializationFailure,
                psycopg.errors.LockNotAvailable) as exc:
            raise ApiError(409, "Concurrent update. Refresh and retry.") from exc


def postgres_app(connect, sessions, *, origins, images=None, verify_passkey=None, staff_auth=None,
                 listen_connect=None, delivery=None):
    from app.main import command_app
    if not sessions or not origins:
        raise ValueError("SessionProvider and trusted origins required")
    store = CommandStore(connect, staff_auth=staff_auth, delivery=delivery)
    app, _ = command_app(store, None, sessions,
                         origins=origins, cors=True, images=images, verify_passkey=verify_passkey)
    if listen_connect is not None:
        from app.services.admin.postgres_events import dashboard_events
        app.include_router(dashboard_events(store, listen_connect))
    return app



def postgres_app_from_env(sessions, env=None, *, images=None, verify_passkey=None, staff_auth=None,
                 listen_connect=None, delivery=None):
    """Explicit opt-in only. The host loads environment variables and supplies Auth."""
    import os
    from urllib.parse import urlsplit

    env = os.environ if env is None else env
    url = env.get("DATABASE_URL", "").strip()
    origins = tuple(s.strip() for s in env.get("CORS_ORIGINS","").split(",") if s.strip())
    try:
        parsed = urlsplit(url)
        valid = (parsed.scheme in {"postgres","postgresql"} and parsed.hostname
                 and parsed.path.strip("/") and not parsed.fragment)
    except ValueError:
        valid = False
    if not valid:
        raise ValueError("Invalid or missing DATABASE_URL")
    if not origins:
        raise ValueError("Missing CORS_ORIGINS")

    def connect():
        return psycopg.connect(url, connect_timeout=5, prepare_threshold=None)

    return postgres_app(connect, sessions, origins=origins, images=images,
                        verify_passkey=verify_passkey, staff_auth=staff_auth, listen_connect=listen_connect, delivery=delivery)
