"""Coordinate a new staff identity with the Admin database transaction."""
import logging
from psycopg.rows import tuple_row
from app.services.admin.invitations import current_invitation
from typing import Protocol
from uuid import UUID, uuid4

from psycopg.errors import UniqueViolation
from app.services.admin.errors import ApiError
from app.services.admin.postgres_accounts import InvitationQueue
from app.services.admin.postgres_schedule import Penalties, Updates


class EmailInUse(Exception):
    """Auth refused creation because the identity already exists."""


class StaffAuth(Protocol):
    def reserve(self, email: str, request_id: UUID) -> UUID:
        """Create only a new unconfirmed identity, tagged in app_metadata. Never send mail."""
        ...

    def cancel(self, request_id: UUID, *, user_id: UUID) -> None:
        """Idempotently cancel only this request's unlinked identity, including late completions."""
        ...


def recover_invitation(connect, auth: StaffAuth, request_id: UUID):
    """Serialize compensation with the original reservation, including ambiguous commits."""
    with connect() as conn, conn.transaction(), conn.cursor(row_factory=tuple_row) as db:
        if not db.execute("SELECT pg_try_advisory_xact_lock(hashtextextended(%s, 0))",
                          (str(request_id),)).fetchone()[0]:
            return False
        candidates = db.execute("""
            SELECT u.id FROM auth.users u WHERE raw_app_meta_data->>'apcycle_invite_request'=%s
            AND NOT EXISTS (SELECT FROM public.accounts a WHERE a.id=u.id) LIMIT 2
        """, (str(request_id),)).fetchall()
        if len(candidates) != 1:
            return False
        auth.cancel(request_id, user_id=candidates[0][0])
        return True


def retry_pending_invitations(connect, auth: StaffAuth, limit=50):
    """Retry tagged, unlinked Auth reservations only. Ignore app/virtual time."""
    if type(limit) is not int or not 1 <= limit <= 500:
        raise ValueError("Invalid recovery limit")
    with connect() as conn, conn.cursor(row_factory=tuple_row) as db:
        rows = db.execute("""
            SELECT raw_app_meta_data->>'apcycle_invite_request' FROM auth.users u
            WHERE raw_app_meta_data ? 'apcycle_invite_request'
              AND created_at < clock_timestamp() - interval '5 minutes'
              AND NOT EXISTS (SELECT FROM public.accounts a WHERE a.id=u.id)
            ORDER BY created_at, id LIMIT %s
        """, (limit,)).fetchall()
    recovered = failed = 0
    for (request_id,) in rows:
        try:
            recovered += int(recover_invitation(connect, auth, UUID(request_id)))
        except Exception:
            failed += 1
            logging.getLogger(__name__).warning("Staff invitation compensation pending")
    return recovered, failed


class Reservation:
    def __init__(self, connect, auth: StaffAuth | None):
        self.connect = connect
        self.auth = auth
        self.request_id = None

    def create(self, db, email):
        if self.auth is None:
            raise ApiError(502, "Staff identity service unavailable.")
        self.request_id = uuid4()
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))",
                   (str(self.request_id),))
        try:
            uid = UUID(str(self.auth.reserve(email, self.request_id)))
        except EmailInUse:
            raise ApiError(409, "Email already in use.") from None
        except Exception:
            raise ApiError(502, "Staff identity service unavailable.") from None
        identity = db.execute("""
            SELECT id FROM auth.users WHERE id=%s AND lower(email)=%s AND email_confirmed_at IS NULL
            AND raw_app_meta_data->>'apcycle_invite_request'=%s
            AND (raw_user_meta_data->>'signup_type') IS DISTINCT FROM 'CAMPUS_USER'
            FOR SHARE
        """, (uid, email, str(self.request_id))).fetchone()
        if not identity:
            raise ApiError(502, "Staff identity verification failed.")
        return str(uid)

    def recover(self):
        if self.request_id is not None:
            try:
                recover_invitation(self.connect, self.auth, self.request_id)
            except Exception:
                # The reconciler can find the Auth reservation by its server-side tag.
                logging.getLogger(__name__).warning("Staff invitation recovery pending: %s", self.request_id)


class InvitationScope(InvitationQueue):
    def __init__(self, tx, reservation):
        self.db = tx.db
        self.instant = tx.instant
        self.record = tx.record
        self.enqueue = tx.enqueue
        self.attempts = getattr(tx, "attempts", None)
        self.reservation = reservation
        self.ledger = Penalties(tx.db)

    def email_taken(self, email):
        # Serialize normalized duplicate submissions before contacting Auth.
        self.db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", ("invite:"+email,))
        return self.db.execute("""
            SELECT 1 FROM public.accounts WHERE email=%s
            UNION ALL SELECT 1 FROM auth.users WHERE lower(email)=%s LIMIT 1
        """, (email, email)).fetchone() is not None

    def create_invited_account(self, actor, body):
        key = self.reservation.create(self.db, body.email)
        try:
            account = self.db.execute("""
                INSERT INTO public.accounts(id,role,email,full_name,status,created_at,updated_at)
                VALUES (%s,%s,%s,%s,'INVITED',%s,%s) RETURNING role,email,account_code
            """, (key, body.role, body.email, body.name, self.instant, self.instant)).fetchone()
        except UniqueViolation as exc:
            if exc.diag.constraint_name in ("accounts_email_key", "accounts_pkey"):
                raise ApiError(409, "Identity already in use.") from None
            raise
        profile = self.db.execute("""
            INSERT INTO public.staff_profiles(account_id,invited_by_admin_id,deposit_stake_pts,
                                              ops_points_balance,updated_at)
            VALUES (%s,%s,%s,%s,%s) RETURNING deposit_stake_pts
        """, (key, actor, 75 if body.role == "COLLECTOR" else None,
              None if body.role == "ADMIN" else 0, self.instant)).fetchone()
        self.staff = Updates(self.db, {key: profile}, "staff_profiles",
                             "invite_sent_at invite_expires_at updated_at", "account_id")
        return key, account, profile


def complete_staff_activation(tx, *, account_id: UUID, verified_email: str, job_key: str, marker=None):
    """Internal handoff from trusted Auth, never an HTTP token verifier.

    Auth must validate the single-use link and supply its original job_key and
    authenticated identity. All state changes below belong to the caller's transaction.
    """
    db = tx.db
    row = db.execute("""
        SELECT a.account_code,a.role,a.status,a.email,a.full_name,a.created_at,
               p.invite_expires_at,p.activated_at,p.deposit_stake_pts,p.ops_points_balance,
               lower(u.email) AS auth_email,u.email_confirmed_at,
               u.raw_app_meta_data->>'apcycle_staff_activation' AS activation_marker
        FROM public.accounts a
        JOIN public.staff_profiles p ON p.account_id=a.id
        JOIN auth.users u ON u.id=a.id
        WHERE a.id=%s
        FOR UPDATE OF a,p NOWAIT
    """, (account_id,)).fetchone()
    if (not row or row["status"] != "INVITED" or row["activated_at"] is not None
            or row["email_confirmed_at"] is None
            or (marker is not None and row["activation_marker"] != marker)
            or not (verified_email.strip().lower() == row["email"] == row["auth_email"])
            or not current_invitation(db, account_id, job_key, row)
            or tx.instant >= row["invite_expires_at"]):
        raise ApiError(403, "Invalid or expired invitation.")

    db.execute("UPDATE public.accounts SET status='ACTIVE',updated_at=%s WHERE id=%s",
               (tx.instant, account_id))
    db.execute("""UPDATE public.staff_profiles SET activated_at=%s,updated_at=%s
                  WHERE account_id=%s""", (tx.instant, tx.instant, account_id))
    tx.record(dict(actor_account_id=str(account_id), actor_role=row["role"],
                   event_type="ACCOUNT_ACTIVATED", target_entity_type="ACCOUNT",
                   target_entity_id=str(account_id),
                   target_record_code=row["account_code"], before_data={"status":"INVITED"},
                   after_data={"status":"ACTIVE","role":row["role"]}))
    return dict(id=row["account_code"], accountCode=row["account_code"], role=row["role"],
                status="ACTIVE", name=row["full_name"], email=row["email"], createdAt=row["created_at"],
                verified=True, strikeCount=None, strikes=[], strikesPaused=False, strikesExpireAt=None,
                depositStakePts=row["deposit_stake_pts"], opsPointsBalance=float(row["ops_points_balance"] or 0),
                ecoPoints=0, rewardPoints=0)
