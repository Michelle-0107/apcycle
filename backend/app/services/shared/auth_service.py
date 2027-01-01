from datetime import datetime, timedelta
import hashlib
import hmac
import logging
import re
import secrets
from typing import Any
from uuid import UUID

import httpx

from app.core.audit import log_audit
from app.core.auth import is_deactivated_admin
from app.core.config import get_settings
from app.core.email import send_email
from app.core.errors import ApiError
from app.db.clock import app_now, to_iso, to_myt
from app.schemas.auth import AccountOut, ChallengeOut, StrikeOut

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_CAMPUS_EMAIL_RE = re.compile(r"^[^@\s]+@(mail\.)?apu\.edu\.my$", re.IGNORECASE)
_TOKEN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def generate_challenge_token() -> str:
    """Generate a high-entropy 8-character uppercase verification/invite/reset code."""
    return "".join(secrets.choice(_TOKEN_ALPHABET) for _ in range(8))


def _supabase_headers(*, service_role: bool = False) -> dict[str, str]:
    settings = get_settings()
    key = settings.SUPABASE_SERVICE_ROLE_KEY.strip() if service_role else settings.SUPABASE_ANON_KEY.strip()
    if not settings.SUPABASE_URL.strip() or not key:
        raise ApiError(502, "Supabase Auth is not configured on the server.")
    return {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }


def _supabase_auth_url(path: str) -> str:
    base = get_settings().SUPABASE_URL.strip().rstrip("/")
    return f"{base}/auth/v1{path}"


def supabase_verify_password(email: str, password: str) -> bool:
    """Verify credentials against Supabase Auth GoTrue password grant."""
    try:
        resp = httpx.post(
            _supabase_auth_url("/token?grant_type=password"),
            headers=_supabase_headers(service_role=False),
            json={"email": email, "password": password},
            timeout=10.0,
        )
        if resp.status_code == 200:
            return True
        if resp.status_code in (400, 422):
            return False
        if resp.status_code == 429:
            raise ApiError(502, "Sign-in is temporarily rate limited. Please try again later.")
        raise ApiError(502, "Authentication service temporarily unavailable.")
    except httpx.HTTPError:
        raise ApiError(502, "Authentication service temporarily unavailable.")


def supabase_admin_create_user(
    *,
    email: str,
    password: str,
    full_name: str,
    signup_type: str,
    app_metadata: dict[str, Any],
    email_confirm: bool = False,
) -> UUID:
    """Create a Supabase Auth user via the Admin GoTrue endpoint."""
    try:
        resp = httpx.post(
            _supabase_auth_url("/admin/users"),
            headers=_supabase_headers(service_role=True),
            json={
                "email": email,
                "password": password,
                "email_confirm": email_confirm,
                "user_metadata": {"signup_type": signup_type, "full_name": full_name},
                "app_metadata": app_metadata,
            },
            timeout=10.0,
        )
    except httpx.HTTPError:
        raise ApiError(502, "Authentication service temporarily unavailable.")

    if resp.status_code == 422 or "already" in resp.text.lower():
        raise ApiError(409, "Account already exists.")
    if resp.status_code >= 400:
        raise ApiError(502, f"Unable to create authentication account ({resp.status_code}).")
    data = resp.json()
    return UUID(str(data["id"]))


def supabase_admin_update_user(
    user_id: UUID,
    *,
    password: str | None = None,
    email_confirm: bool | None = None,
    app_metadata: dict[str, Any] | None = None,
) -> None:
    """Update password, confirmation state, or app_metadata via Supabase Auth Admin API."""
    payload: dict[str, Any] = {}
    if password is not None:
        payload["password"] = password
    if email_confirm is not None:
        payload["email_confirm"] = email_confirm
    if app_metadata is not None:
        payload["app_metadata"] = app_metadata
    if not payload:
        return
    try:
        resp = httpx.put(
            _supabase_auth_url(f"/admin/users/{user_id}"),
            headers=_supabase_headers(service_role=True),
            json=payload,
            timeout=10.0,
        )
    except httpx.HTTPError:
        raise ApiError(502, "Authentication service temporarily unavailable.")
    if resp.status_code >= 400:
        raise ApiError(502, f"Unable to update authentication credentials ({resp.status_code}).")


def supabase_admin_delete_user(user_id: UUID) -> None:
    """Delete a Supabase Auth user via Admin API (used for cleanup/tests)."""
    try:
        httpx.delete(
            _supabase_auth_url(f"/admin/users/{user_id}"),
            headers=_supabase_headers(service_role=True),
            timeout=10.0,
        )
    except httpx.HTTPError:
        pass


def build_account_out(cur: Any, account_id: UUID) -> AccountOut | None:
    """Load and project an AccountOut DTO strictly matching frontend httpApi.ts validAccount()."""
    cur.execute(
        """
        SELECT
          a.id,
          a.account_code,
          a.role::text AS role,
          a.full_name,
          a.email,
          a.status::text AS status,
          a.created_at,
          u.email_confirmed_at,
          cp.strike_count,
          cp.strikes_expire_at,
          cp.eco_points_total,
          cp.reward_points_balance,
          sp.deposit_stake_pts,
          sp.ops_points_balance
        FROM public.accounts a
        LEFT JOIN auth.users u ON u.id = a.id
        LEFT JOIN public.campus_user_profiles cp ON cp.account_id = a.id
        LEFT JOIN public.staff_profiles sp ON sp.account_id = a.id
        WHERE a.id = %s
        """,
        (account_id,),
    )
    row = cur.fetchone()
    if row is None:
        return None
    return project_account_row(cur, row)


def project_account_row(cur: Any, row: dict[str, Any]) -> AccountOut:
    """Project a joined accounts/profile row into AccountOut."""
    role: str = row["role"]
    status: str = row["status"]
    verified = row.get("email_confirmed_at") is not None or status in ("ACTIVE", "SUSPENDED", "DEACTIVATED")

    if role == "CAMPUS_USER":
        cur.execute(
            """
            SELECT
              us.id,
              us.reason::text AS reason,
              us.issued_at,
              us.expired_at,
              pb.booking_code,
              qt.ticket_code
            FROM public.user_strikes us
            LEFT JOIN public.priority_bookings pb ON pb.id = us.priority_booking_id
            LEFT JOIN public.queue_tickets qt ON qt.id = us.queue_ticket_id
            WHERE us.campus_user_id = %s
            ORDER BY us.issued_at ASC, us.id ASC
            """,
            (row["id"],),
        )
        strikes = [
            StrikeOut(
                id=str(s["id"]),
                at=to_iso(s["issued_at"]) or "",
                reason=s["reason"],
                ref=s["booking_code"] or s["ticket_code"],
                active=s["expired_at"] is None,
            )
            for s in cur.fetchall()
        ]
        strike_count = int(row["strike_count"] or 0)
        return AccountOut(
            id=str(row["id"]),
            accountCode=row["account_code"],
            name=row["full_name"],
            email=row["email"],
            role="CAMPUS_USER",
            status=status,  # type: ignore[arg-type]
            createdAt=to_iso(row["created_at"]) or "",
            verified=verified,
            strikeCount=strike_count,
            strikes=strikes,
            strikesExpireAt=to_iso(row["strikes_expire_at"]),
            strikesPaused=(status == "SUSPENDED" and strike_count in (3, 4)),
            depositStakePts=None,
            opsPointsBalance=0.0,
            ecoPoints=int(row["eco_points_total"] or 0),
            rewardPoints=int(row["reward_points_balance"] or 0),
        )

    restricted = status == "DEACTIVATED"
    ops_val: float | None = None
    if role in ("COLLECTOR", "TECHNICIAN"):
        ops_val = float(row["ops_points_balance"] or 0)

    stake_val: int | None = None
    if role == "COLLECTOR" and not restricted and row["deposit_stake_pts"] is not None:
        stake_val = int(row["deposit_stake_pts"])

    return AccountOut(
        id=row["account_code"] if role == "ADMIN" else str(row["id"]),
        accountCode=row["account_code"],
        name=row["full_name"],
        email=row["email"],
        role=role,  # type: ignore[arg-type]
        status=status,  # type: ignore[arg-type]
        createdAt=to_iso(row["created_at"]) or "",
        verified=verified,
        strikeCount=None,
        strikes=[],
        strikesExpireAt=None,
        strikesPaused=False,
        depositStakePts=stake_val,
        opsPointsBalance=ops_val,
        ecoPoints=0,
        rewardPoints=0,
    )


def register_campus_user(
    cur: Any,
    *,
    name: str,
    email: str,
    password: str,
) -> tuple[ChallengeOut, dict[str, Any]]:
    """POST /api/v3/auth/register — Official APU email self-registration with 24h verification code."""
    clean_name = name.strip()
    clean_email = email.strip().lower()
    if not clean_name or not _CAMPUS_EMAIL_RE.match(clean_email) or len(password) < 8:
        raise ApiError(
            422,
            "Use your full name, an official APU email (@mail.apu.edu.my or @apu.edu.my), and at least 8 password characters.",
        )

    cur.execute("SELECT 1 FROM public.accounts WHERE email = %s", (clean_email,))
    if cur.fetchone():
        raise ApiError(409, "Account already exists.")
    cur.execute("SELECT 1 FROM auth.users WHERE lower(email) = %s", (clean_email,))
    if cur.fetchone():
        raise ApiError(409, "Account already exists.")

    now_dt = app_now(cur)
    token = generate_challenge_token()
    expires_at = now_dt + timedelta(hours=24)

    supabase_admin_create_user(
        email=clean_email,
        password=password,
        full_name=clean_name,
        signup_type="CAMPUS_USER",
        email_confirm=False,
        app_metadata={
            "verify_token_hash": _hash_token(token),
            "verify_expires_at": to_iso(expires_at),
        },
    )

    email_job = {
        "to_email": clean_email,
        "subject": "APCycle Email Verification Code",
        "html_body": (
            f"<p>Hi {clean_name},</p>"
            f"<p>Your APCycle verification code is <strong>{token}</strong>. "
            "It expires in 24 hours.</p>"
        ),
        "purpose": "SIGNUP_VERIFICATION",
    }
    return ChallengeOut(email=clean_email), email_job


def resend_verification(cur: Any, *, email: str) -> tuple[ChallengeOut, dict[str, Any]]:
    """POST /api/v3/auth/resendVerification — Issue a fresh 24h verification code."""
    clean_email = email.strip().lower()
    if not _EMAIL_RE.match(clean_email):
        raise ApiError(422, "Enter a valid email address.")

    cur.execute(
        """
        SELECT id, raw_user_meta_data, raw_app_meta_data
        FROM auth.users
        WHERE lower(email) = %s
          AND email_confirmed_at IS NULL
        """,
        (clean_email,),
    )
    user = cur.fetchone()
    if user is None:
        raise ApiError(409, "No pending verification found for this email.")

    meta = dict(user.get("raw_user_meta_data") or {})
    if meta.get("signup_type") != "CAMPUS_USER":
        raise ApiError(409, "No pending Campus User registration found for this email.")

    now_dt = app_now(cur)
    token = generate_challenge_token()
    expires_at = now_dt + timedelta(hours=24)

    app_meta = dict(user.get("raw_app_meta_data") or {})
    app_meta["verify_token_hash"] = _hash_token(token)
    app_meta["verify_expires_at"] = to_iso(expires_at)

    cur.execute(
        "UPDATE auth.users SET raw_app_meta_data = %s::jsonb WHERE id = %s",
        (_json_dumps(app_meta), user["id"]),
    )

    full_name = str(meta.get("full_name") or clean_email.split("@")[0])
    email_job = {
        "to_email": clean_email,
        "subject": "APCycle Email Verification Code (Resent)",
        "html_body": (
            f"<p>Hi {full_name},</p>"
            f"<p>Your new APCycle verification code is <strong>{token}</strong>. "
            "Previous codes are now invalid. This code expires in 24 hours.</p>"
        ),
        "purpose": "SIGNUP_VERIFICATION",
    }
    return ChallengeOut(email=clean_email), email_job


def verify_campus_email(cur: Any, *, email: str, token: str) -> tuple[UUID, AccountOut]:
    """POST /api/v3/auth/verifyEmail — Verify 24h token, trigger account provisioning, return AccountOut."""
    clean_email = email.strip().lower()
    clean_token = token.strip()
    if not _EMAIL_RE.match(clean_email) or not clean_token:
        raise ApiError(422, "Provide your email and verification code.")

    cur.execute(
        """
        SELECT id, email_confirmed_at, raw_user_meta_data, raw_app_meta_data
        FROM auth.users
        WHERE lower(email) = %s
        FOR UPDATE
        """,
        (clean_email,),
    )
    user = cur.fetchone()
    if user is None or user["email_confirmed_at"] is not None:
        raise ApiError(409, "Account is already verified or does not exist.")

    app_meta = dict(user.get("raw_app_meta_data") or {})
    expected_hash = app_meta.get("verify_token_hash")
    expires_raw = app_meta.get("verify_expires_at")
    now_dt = app_now(cur)

    if not expected_hash or not expires_raw:
        raise ApiError(403, "Invalid or expired code.")
    try:
        expires_at = to_myt(datetime.fromisoformat(str(expires_raw)))
    except ValueError:
        raise ApiError(403, "Invalid or expired code.")

    if expires_at <= now_dt or not hmac.compare_digest(str(expected_hash), _hash_token(clean_token)):
        raise ApiError(403, "Invalid or expired code.")

    app_meta.pop("verify_token_hash", None)
    app_meta.pop("verify_expires_at", None)

    # Confirm email -> triggers `on_auth_user_verified` (`handle_campus_user_email_verified`)!
    cur.execute(
        """
        UPDATE auth.users
        SET email_confirmed_at = %s,
            raw_app_meta_data = %s::jsonb,
            updated_at = now()
        WHERE id = %s
        """,
        (now_dt, _json_dumps(app_meta), user["id"]),
    )

    account_out = build_account_out(cur, user["id"])
    if account_out is None:
        raise ApiError(502, "Failed to provision verified Campus User account.")

    log_audit(
        cur,
        actor_account_id=user["id"],
        actor_role="CAMPUS_USER",
        event_type="ACCOUNT_VERIFIED",
        target_entity_type="accounts",
        target_entity_id=user["id"],
        target_record_code=account_out.accountCode,
        created_at=now_dt,
    )
    return user["id"], account_out


def activate_staff_account(
    cur: Any,
    *,
    email: str,
    token: str,
    password: str,
) -> tuple[UUID, AccountOut]:
    """POST /api/v3/auth/activate — Activate INVITED staff account via 24h invite token + new password."""
    clean_email = email.strip().lower()
    clean_token = token.strip()
    if not _EMAIL_RE.match(clean_email) or not clean_token:
        raise ApiError(422, "Provide your email and invitation code.")
    if len(password) < 8:
        raise ApiError(422, "Use at least eight characters.")

    cur.execute(
        """
        SELECT a.id, a.account_code, a.role::text AS role, a.status::text AS status,
               sp.invite_expires_at,
               u.raw_app_meta_data
        FROM public.accounts a
        JOIN public.staff_profiles sp ON sp.account_id = a.id
        JOIN auth.users u ON u.id = a.id
        WHERE a.email = %s
        FOR UPDATE OF a, sp
        """,
        (clean_email,),
    )
    row = cur.fetchone()
    if row is None or row["role"] == "CAMPUS_USER" or row["status"] != "INVITED":
        raise ApiError(409, "No pending staff invitation found for this email.")

    # Once a signed Admin invitation has been issued, older codes cannot activate it.
    if cur.execute("""SELECT 1 FROM public.audit_logs WHERE target_entity_id=%s
                      AND event_type IN ('ACCOUNT_INVITED','ACCOUNT_RESEND_INVITE')
                      AND after_data ? 'invite_binding' LIMIT 1""", (row["id"],)).fetchone():
        raise ApiError(403, "Invalid or expired code.")
    app_meta = dict(row.get("raw_app_meta_data") or {})
    expected_hash = app_meta.get("invite_token_hash")
    now_dt = app_now(cur)

    expires_at: datetime | None = row["invite_expires_at"]
    if expires_at is None and app_meta.get("invite_expires_at"):
        try:
            expires_at = datetime.fromisoformat(str(app_meta["invite_expires_at"]))
        except ValueError:
            expires_at = None

    if (
        not expected_hash
        or expires_at is None
        or to_myt(expires_at) <= now_dt
        or not hmac.compare_digest(str(expected_hash), _hash_token(clean_token))
    ):
        raise ApiError(403, "Invalid or expired code.")

    app_meta.pop("invite_token_hash", None)
    app_meta.pop("invite_expires_at", None)

    # Set password in Supabase Auth before flipping DB status to ACTIVE
    supabase_admin_update_user(
        row["id"],
        password=password,
        email_confirm=True,
        app_metadata=app_meta,
    )

    cur.execute(
        """
        UPDATE auth.users
        SET email_confirmed_at = COALESCE(email_confirmed_at, %s),
            raw_app_meta_data = %s::jsonb
        WHERE id = %s
        """,
        (now_dt, _json_dumps(app_meta), row["id"]),
    )
    cur.execute(
        """
        UPDATE public.accounts
        SET status = 'ACTIVE',
            updated_at = %s
        WHERE id = %s
        """,
        (now_dt, row["id"]),
    )
    cur.execute(
        """
        UPDATE public.staff_profiles
        SET activated_at = %s,
            updated_at = %s
        WHERE account_id = %s
        """,
        (now_dt, now_dt, row["id"]),
    )

    log_audit(
        cur,
        actor_account_id=row["id"],
        actor_role=row["role"],
        event_type="ACCOUNT_ACTIVATED",
        target_entity_type="accounts",
        target_entity_id=row["id"],
        target_record_code=row["account_code"],
        before_data={"status": "INVITED"},
        after_data={"status": "ACTIVE"},
        created_at=now_dt,
    )

    account_out = build_account_out(cur, row["id"])
    if account_out is None:
        raise ApiError(502, "Failed to load activated account.")
    return row["id"], account_out


def login_with_email(
    cur: Any,
    *,
    identity: str,
    password: str,
) -> tuple[UUID, AccountOut]:
    """POST /api/v3/auth/login — Strict registered email + password sign-in only."""
    clean_email = identity.strip().lower()
    # Strictly reject ACC-YYYY-XXXXXX, TP/SF IDs, UUIDs, and invalid email strings
    if not _EMAIL_RE.match(clean_email):
        raise ApiError(403, "Invalid credentials.")

    cur.execute(
        """
        SELECT a.id, a.role::text AS role, a.status::text AS status, u.email_confirmed_at
        FROM public.accounts a
        JOIN auth.users u ON u.id = a.id
        WHERE a.email = %s
        """,
        (clean_email,),
    )
    row = cur.fetchone()
    if row is None or row["status"] == "INVITED" or is_deactivated_admin(row["role"], row["status"]):
        raise ApiError(403, "Invalid credentials.")

    if row["role"] == "CAMPUS_USER" and row["email_confirmed_at"] is None:
        raise ApiError(403, "Verify your email address before signing in.")

    if not supabase_verify_password(clean_email, password):
        raise ApiError(403, "Invalid credentials.")

    if row["status"] == "BANNED":
        raise ApiError(403, "Account permanently banned.", code="ACCOUNT_BANNED")

    if row["status"] not in ("ACTIVE", "SUSPENDED", "DEACTIVATED"):
        raise ApiError(403, "Account unavailable.")

    account_out = build_account_out(cur, row["id"])
    if account_out is None or is_deactivated_admin(account_out.role, account_out.status):
        raise ApiError(403, "Invalid credentials.")
    return row["id"], account_out


def request_password_recovery(cur: Any, *, email: str) -> tuple[ChallengeOut, dict[str, Any] | None]:
    """POST /api/v3/auth/recover — Send 15-min password reset code without leaking account existence."""
    clean_email = email.strip().lower()
    if not _EMAIL_RE.match(clean_email):
        raise ApiError(422, "Enter a valid email address.")

    cur.execute(
        """
        SELECT a.id, a.full_name, a.status::text AS status, u.email_confirmed_at, u.raw_app_meta_data
        FROM public.accounts a
        JOIN auth.users u ON u.id = a.id
        WHERE a.email = %s
        """,
        (clean_email,),
    )
    row = cur.fetchone()
    if (
        row is None
        or row["status"] not in ("ACTIVE", "SUSPENDED", "DEACTIVATED")
        or row["email_confirmed_at"] is None
    ):
        # Always return 200 { email } so account existence is never leaked
        return ChallengeOut(email=clean_email), None

    now_dt = app_now(cur)
    token = generate_challenge_token()
    expires_at = now_dt + timedelta(minutes=15)

    app_meta = dict(row.get("raw_app_meta_data") or {})
    app_meta["reset_token_hash"] = _hash_token(token)
    app_meta["reset_expires_at"] = to_iso(expires_at)
    cur.execute(
        "UPDATE auth.users SET raw_app_meta_data = %s::jsonb WHERE id = %s",
        (_json_dumps(app_meta), row["id"]),
    )

    email_job = {
        "to_email": clean_email,
        "subject": "APCycle Password Reset Code",
        "html_body": (
            f"<p>Hi {row['full_name']},</p>"
            f"<p>Your APCycle password reset code is <strong>{token}</strong>. "
            "It expires in 15 minutes.</p>"
        ),
        "purpose": "PASSWORD_RESET",
    }
    return ChallengeOut(email=clean_email), email_job


def reset_password(cur: Any, *, email: str, token: str, password: str) -> None:
    """POST /api/v3/auth/resetPassword — Verify 15-min reset code and set new password."""
    clean_email = email.strip().lower()
    clean_token = token.strip()
    if not _EMAIL_RE.match(clean_email) or not clean_token:
        raise ApiError(422, "Provide your email and reset code.")
    if len(password) < 8:
        raise ApiError(422, "Use at least eight characters.")

    cur.execute(
        """
        SELECT a.id, a.account_code, a.role::text AS role, a.status::text AS status,
               u.email_confirmed_at, u.raw_app_meta_data
        FROM public.accounts a
        JOIN auth.users u ON u.id = a.id
        WHERE a.email = %s
        FOR UPDATE OF a
        """,
        (clean_email,),
    )
    row = cur.fetchone()
    if (
        row is None
        or row["status"] not in ("ACTIVE", "SUSPENDED", "DEACTIVATED")
        or row["email_confirmed_at"] is None
    ):
        raise ApiError(403, "Invalid or expired code.")

    app_meta = dict(row.get("raw_app_meta_data") or {})
    expected_hash = app_meta.get("reset_token_hash")
    expires_raw = app_meta.get("reset_expires_at")
    now_dt = app_now(cur)

    if not expected_hash or not expires_raw:
        raise ApiError(403, "Invalid or expired code.")
    try:
        expires_at = to_myt(datetime.fromisoformat(str(expires_raw)))
    except ValueError:
        raise ApiError(403, "Invalid or expired code.")

    if expires_at <= now_dt or not hmac.compare_digest(str(expected_hash), _hash_token(clean_token)):
        raise ApiError(403, "Invalid or expired code.")

    app_meta.pop("reset_token_hash", None)
    app_meta.pop("reset_expires_at", None)

    supabase_admin_update_user(row["id"], password=password, app_metadata=app_meta)
    cur.execute(
        "UPDATE auth.users SET raw_app_meta_data = %s::jsonb WHERE id = %s",
        (_json_dumps(app_meta), row["id"]),
    )

    log_audit(
        cur,
        actor_account_id=row["id"],
        actor_role=row["role"],
        event_type="PASSWORD_RESET",
        target_entity_type="accounts",
        target_entity_id=row["id"],
        target_record_code=row["account_code"],
        created_at=now_dt,
    )


def dispatch_email_if_present(job: dict[str, Any] | None) -> None:
    if job is None or send_email(**job):
        return
    if job["purpose"] == "PASSWORD_RESET":
        logging.getLogger(__name__).error("Password recovery email delivery failed.")
        return
    raise ApiError(
        502,
        "Verification email delivery could not be confirmed. "
        "Open /?view=verify-email and select Resend Verification Email.",
    )


def _json_dumps(obj: dict[str, Any]) -> str:
    import json
    return json.dumps(obj, separators=(",", ":"))
