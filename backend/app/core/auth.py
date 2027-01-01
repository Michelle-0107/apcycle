import base64
from dataclasses import dataclass
from decimal import Decimal
import hashlib
import hmac
import json
import time
from typing import Any
from uuid import UUID

from fastapi import Depends, Request, Response

from app.core.config import get_settings
from app.core.errors import ApiError
from app.db.pool import db_readonly, parse_uuid

SESSION_TTL_DEFAULT_SECONDS = 60 * 60 * 24  # 24 hours
SESSION_TTL_REMEMBER_SECONDS = 60 * 60 * 24 * 30  # 30 days
GUEST_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days


@dataclass(frozen=True)
class SessionActor:
    id: UUID
    account_code: str
    role: str
    full_name: str
    email: str
    status: str
    deposit_stake_pts: int | None = None
    ops_points_balance: Decimal | None = None


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    pad = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + pad)


def _signing_key() -> bytes:
    secret = get_settings().SESSION_SECRET.strip()
    if not secret:
        raise RuntimeError("SESSION_SECRET is not configured in backend/.env")
    return secret.encode("utf-8")


def _sign_token(kind: str, subject_id: UUID | str, ttl_seconds: int) -> str:
    now_ts = int(time.time())
    payload = {
        "k": kind,
        "sub": str(subject_id),
        "iat": now_ts,
        "exp": now_ts + ttl_seconds,
    }
    encoded = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(_signing_key(), f"v1.{encoded}".encode("ascii"), hashlib.sha256).digest()
    return f"v1.{encoded}.{_b64url_encode(sig)}"


def _verify_token(token: str | None, expected_kind: str) -> UUID | None:
    if not token or not isinstance(token, str):
        return None
    parts = token.split(".")
    if len(parts) != 3 or parts[0] != "v1":
        return None
    encoded, sig_b64 = parts[1], parts[2]
    try:
        expected_sig = hmac.new(_signing_key(), f"v1.{encoded}".encode("ascii"), hashlib.sha256).digest()
        provided_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            return None
        payload = json.loads(_b64url_decode(encoded).decode("utf-8"))
        if payload.get("k") != expected_kind:
            return None
        exp = payload.get("exp")
        if not isinstance(exp, int) or exp <= int(time.time()):
            return None
        return parse_uuid(payload.get("sub"))
    except Exception:
        return None


def create_session_token(account_id: UUID | str, *, remember: bool = False) -> str:
    ttl = SESSION_TTL_REMEMBER_SECONDS if remember else SESSION_TTL_DEFAULT_SECONDS
    return _sign_token("session", account_id, ttl)


def verify_session_token(token: str | None) -> UUID | None:
    return _verify_token(token, "session")


def create_guest_token(guest_session_id: UUID | str) -> str:
    return _sign_token("guest", guest_session_id, GUEST_COOKIE_TTL_SECONDS)


def verify_guest_token(token: str | None) -> UUID | None:
    return _verify_token(token, "guest")


def set_session_cookie(response: Response, token: str, *, remember: bool = False) -> None:
    settings = get_settings()
    max_age = SESSION_TTL_REMEMBER_SECONDS if remember else SESSION_TTL_DEFAULT_SECONDS
    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=token,
        max_age=max_age,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        domain=settings.cookie_domain_or_none,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.SESSION_COOKIE_NAME,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        domain=settings.cookie_domain_or_none,
        path="/",
    )


def set_guest_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.GUEST_COOKIE_NAME,
        value=token,
        max_age=GUEST_COOKIE_TTL_SECONDS,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        domain=settings.cookie_domain_or_none,
        path="/",
    )


def load_actor_by_id(cur: Any, account_id: UUID) -> SessionActor | None:
    cur.execute(
        """
        SELECT
          a.id,
          a.account_code,
          a.role::text AS role,
          a.full_name,
          a.email,
          a.status::text AS status,
          sp.deposit_stake_pts,
          sp.ops_points_balance
        FROM public.accounts a
        LEFT JOIN public.staff_profiles sp ON sp.account_id = a.id
        WHERE a.id = %s
        """,
        (account_id,),
    )
    row = cur.fetchone()
    if not row:
        return None
    return SessionActor(
        id=row["id"],
        account_code=row["account_code"],
        role=row["role"],
        full_name=row["full_name"],
        email=row["email"],
        status=row["status"],
        deposit_stake_pts=row["deposit_stake_pts"],
        ops_points_balance=row["ops_points_balance"],
    )


def is_deactivated_admin(role: str, status: str) -> bool:
    # Deactivated operational staff retain access to their own payouts.
    return role == "ADMIN" and status == "DEACTIVATED"


def get_optional_actor(request: Request) -> SessionActor | None:
    settings = get_settings()
    token = request.cookies.get(settings.SESSION_COOKIE_NAME)
    account_id = verify_session_token(token)
    if account_id is None:
        return None
    with db_readonly() as cur:
        actor = load_actor_by_id(cur, account_id)
    if actor is None or actor.status == "INVITED" or is_deactivated_admin(actor.role, actor.status):
        return None
    if actor.status == "BANNED":
        raise ApiError(403, "This account has been permanently banned.", code="ACCOUNT_BANNED")
    return actor


def require_authenticated(actor: SessionActor | None = Depends(get_optional_actor)) -> SessionActor:
    if actor is None:
        raise ApiError(403, "Sign in to continue.")
    return actor


def require_active_actor(actor: SessionActor = Depends(require_authenticated)) -> SessionActor:
    if actor.status != "ACTIVE":
        raise ApiError(403, "Active account required.")
    return actor


def _role_guard(expected_role: str):
    def _dep(actor: SessionActor = Depends(require_authenticated)) -> SessionActor:
        if actor.role != expected_role or actor.status != "ACTIVE":
            raise ApiError(403, f"Active {expected_role.lower().replace('_', ' ')} access required.")
        return actor

    return _dep


require_active_collector = _role_guard("COLLECTOR")
require_active_technician = _role_guard("TECHNICIAN")
require_active_admin = _role_guard("ADMIN")
require_active_campus_user = _role_guard("CAMPUS_USER")


def require_payout_staff(actor: SessionActor = Depends(require_authenticated)) -> SessionActor:
    if actor.role not in ("COLLECTOR", "TECHNICIAN") or actor.status not in ("ACTIVE", "DEACTIVATED"):
        raise ApiError(403, "Collector or Technician account required for cash payouts.")
    return actor


def require_evidence_uploader(actor: SessionActor = Depends(require_authenticated)) -> SessionActor:
    if actor.role not in ("COLLECTOR", "TECHNICIAN") or actor.status != "ACTIVE":
        raise ApiError(403, "Active Collector or Technician access required to upload evidence.")
    return actor
