"""Process-local, post-commit deliveries. Providers must deduplicate by job_key."""
from time import monotonic
from threading import Lock
from app.services.admin.invitations import current_invitation
import logging
from collections import Counter
from datetime import datetime
from threading import Event
from typing import Protocol
from uuid import UUID

import psycopg
from psycopg.rows import dict_row


class Delivery(Protocol):
    """All methods require bounded I/O timeouts. Return only on durable acceptance."""
    def invite(self, job_key: str, account: UUID, email: str, expires: datetime) -> None:
        """Auth owns the link, invalidates the previous link and sends the invitation."""
        ...

    def closure(self, job_key: str, email: str, booking: str, slot: str, starts: datetime) -> None:
        """Send the urgent booking cancellation message."""
        ...

    def delete_pending(self, job_key: str, storage_key: str, ticket: UUID) -> None:
        """Delete only immutable pending objects owned by this ticket. Missing is success."""
        ...


class PhotoBusy(Exception):
    pass


class InvalidJob(Exception):
    pass


def _check(condition):
    if not condition:
        raise InvalidJob()


def _uuid(value):
    try:
        ident = UUID(value)
    except (ValueError, TypeError, AttributeError):
        raise InvalidJob() from None
    _check(str(ident) == value)
    return ident


def _fields(payload, *names):
    _check(set(payload) == set(names))
    for value in payload.values():
        _check(isinstance(value, str) and value.strip() and "\x00" not in value)


def _date(value):
    try:
        result = datetime.fromisoformat(value)
    except ValueError:
        raise InvalidJob() from None
    _check(result.utcoffset() is not None)
    return result


def _invite(db, key, payload, provider):
    _fields(payload, "template", "account_id", "expires_at")
    _check(key.startswith("invite:"))
    _uuid(key[7:])
    account = _uuid(payload["account_id"])
    expires = _date(payload["expires_at"])
    # Resend locks the account before replacing the job. Never wait in the reverse order.
    row = db.execute("""
        SELECT a.role, a.email, a.status, p.invite_expires_at, p.activated_at,
               u.email_confirmed_at, lower(u.email) AS auth_email, app_now() AS instant
        FROM public.accounts a JOIN public.staff_profiles p ON p.account_id=a.id
        JOIN auth.users u ON u.id=a.id
        WHERE a.id=%s
        FOR SHARE OF a,p NOWAIT
    """, (account,)).fetchone()
    if (not row or row["status"] != "INVITED" or row["activated_at"] is not None
            or row["email_confirmed_at"] is not None or row["invite_expires_at"] != expires
            or not current_invitation(db, account, key, row)):
        return "STALE_INVITE"
    if expires <= row["instant"]:
        return "EXPIRED_INVITE"
    _check(row["email"] == row["auth_email"])
    provider.invite(key, account, row["email"], expires)


def _closure(db, key, payload, provider):
    _fields(payload, "template", "recipient", "booking_code", "slot_code", "starts_at")
    _check(key.startswith("closure:"))
    booking = _uuid(key[8:])
    row = db.execute("""
        SELECT b.status, b.cancellation_type, b.booking_code, s.slot_code, s.starts_at, a.email
        FROM public.priority_bookings b JOIN public.booth_slots s ON s.id=b.booth_slot_id
        JOIN public.accounts a ON a.id=b.campus_user_id WHERE b.id=%s
        FOR SHARE OF b,a,s NOWAIT
    """, (booking,)).fetchone()
    if not row or row["status"] != "CANCELLED" or row["cancellation_type"] != "BOOTH_CLOSURE":
        return "STALE_CLOSURE"
    _check(row["email"] == payload["recipient"] and row["booking_code"] == payload["booking_code"]
           and row["slot_code"] == payload["slot_code"] and row["starts_at"] == _date(payload["starts_at"]))
    provider.closure(key, row["email"], row["booking_code"], row["slot_code"], row["starts_at"])


def _lock_photo_key(db, storage_key):
    row = db.execute("SELECT pg_try_advisory_xact_lock(hashtextextended(%s,0)) AS acquired",
                     ("photo:"+storage_key,)).fetchone()
    if not row["acquired"]:
        raise PhotoBusy()


def can_attach_photo(conn, storage_key):
    """For shared writers: call in the same READ COMMITTED transaction as the new reference.
    Never attach an object scheduled for cleanup. Use a fresh key instead.
    """
    if conn.autocommit:
        raise ValueError("Photo writes require a transaction")
    with conn.cursor(row_factory=dict_row) as db:
        if db.execute("SHOW transaction_isolation").fetchone()["transaction_isolation"] != "read committed":
            raise ValueError("Photo writes require READ COMMITTED")
        try:
            _lock_photo_key(db, storage_key)
        except PhotoBusy:
            return False
        # Promotion requires a live pending row. New uploads must use unique R2 keys.
        return bool(db.execute("SELECT 1 FROM public.pending_photos WHERE storage_key=%s",
                               (storage_key,)).fetchone())


def _cleanup(db, key, payload, provider):
    _fields(payload, "storage_key", "queue_ticket_id")
    parts = key.split(":")
    _check(len(parts)==3 and parts[0]=="pending-photo" and parts[2].isascii()
           and parts[2].isdecimal() and not parts[2].startswith("0"))
    _uuid(parts[1])
    ticket = _uuid(payload["queue_ticket_id"])
    storage = payload["storage_key"]
    _lock_photo_key(db, storage)
    # A shared writer may have promoted the object since the cleanup was enqueued.
    referenced = db.execute("""
        SELECT EXISTS(SELECT FROM public.pending_photos WHERE storage_key=%(key)s)
            OR EXISTS(SELECT FROM public.ewaste_items WHERE intake_photo_key=%(key)s)
            OR EXISTS(SELECT FROM public.non_ewaste_rejections WHERE photo_key=%(key)s)
            OR EXISTS(SELECT FROM public.recycling_batches
                      WHERE handover_photo_key=%(key)s
                         OR item_snapshots @> jsonb_build_array(
                              jsonb_build_object('intake_photo_key',%(key)s::text))) AS in_use
    """, {"key":storage}).fetchone()["in_use"]
    if referenced:
        return "PHOTO_REFERENCED"
    row = db.execute("SELECT status FROM public.queue_tickets WHERE id=%s FOR SHARE NOWAIT",
                     (ticket,)).fetchone()
    _check(row and row["status"] == "LEFT")
    provider.delete_pending(key, storage, ticket)


def _dispatch(db, job, provider):
    payload, key = job["payload"], job["job_key"]
    if job["kind"] == "cleanup_pending_photo":
        return _cleanup(db, key, payload, provider)
    if job["kind"] == "mail":
        if payload.get("template") == "STAFF_INVITE":
            return _invite(db, key, payload, provider)
        if payload.get("template") == "URGENT_BOOTH_CLOSURE":
            return _closure(db, key, payload, provider)
    raise InvalidJob()


class DeliveryQueue:
    """One per process and database. Publish only after the outer transaction commits."""
    def __init__(self, *, allow_cleanup=True, allow_mail=True, accepts_photo=None):
        self.allow_mail = allow_mail
        self.accepts_photo = accepts_photo
        self.allow_cleanup = allow_cleanup
        self.jobs = {}
        self.lock = Lock()

    def publish(self, staged):
        with self.lock:
            for key, (kind, payload) in staged.items():
                self.jobs.setdefault(key, dict(job_key=key, kind=kind, payload=payload,
                    attempts=0, due=monotonic(), busy=False, done=False, delivered=False,
                    stop_reason=None, last_error=None))

    def one(self, connect, provider):
        with self.lock:
            now = monotonic()
            for key in list(self.jobs):
                job = self.jobs[key]
                if job["done"] and now - job["due"] > 300:
                    del self.jobs[key]
            job = next((j for j in self.jobs.values()
                        if not j["done"] and not j["busy"] and j["due"] <= now), None)
            if job is None:
                return None
            job["busy"] = True
        try:
            failure = reason = None
            try:
                with connect() as conn, conn.transaction(), conn.cursor(row_factory=dict_row) as db:
                    reason = _dispatch(db, job, provider)
            except InvalidJob:
                reason = failure = "INVALID_JOB"
            except (psycopg.errors.LockNotAvailable, PhotoBusy):
                job["due"] = monotonic() + 1
                return "deferred"
            except psycopg.Error:
                raise
            except Exception:
                failure = "DELIVERY_FAILED"
                if job["attempts"] >= 4:
                    reason = "RETRY_EXHAUSTED"
            job["attempts"] += 1
            job.update(stop_reason=reason, last_error=failure, due=monotonic())
            if failure and not reason:
                job["due"] += 5 * 2**(job["attempts"]-1)
                return "retry"
            job.update(done=True, delivered=not reason)
            if reason:
                return "failed" if failure else "skipped"
            return "delivered"
        finally:
            with self.lock:
                job["busy"] = False


def run_outbox(connect, provider: Delivery, *, limit=50, delivery=None):
    """One scheduler tick. Use real time for retries, application time for invite expiry."""
    if provider is None or type(limit) is not int or not 1 <= limit <= 500:
        raise ValueError("Delivery provider and limit from 1 to 500 required")
    queue = delivery or connect.delivery
    counts = Counter()
    for index in range(limit):
        result = queue.one(connect, provider)
        if result is None:
            break
        counts[result] += 1
    return dict(counts)


def serve_outbox(connect, provider: Delivery, stop: Event, *, idle_seconds=1.0, delivery=None):
    """Run on a thread inside the API process. Finish the current job on shutdown."""
    if idle_seconds <= 0:
        raise ValueError("Positive polling interval required")
    while not stop.is_set():
        try:
            counts = run_outbox(connect, provider, limit=1, delivery=delivery)
        except psycopg.Error:
            logging.getLogger(__name__).warning("Outbox storage unavailable. Retrying.")
            counts = {}
        if not counts:
            stop.wait(idle_seconds)
