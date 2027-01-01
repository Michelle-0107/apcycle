from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timedelta
import math
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.auth import SessionActor, create_session_token
from app.core.config import get_settings
from app.db.clock import MYT, to_myt
from app.db.pool import bind_test_connection, close_pool, get_pool, init_pool
from app.main import create_app
from app.services.collector import intake as collector_intake
from app.services.collector import photos as collector_photos
from app.services.collector.photos import reset_photo_store


@pytest.fixture(scope="session", autouse=True)
def db_pool_lifecycle() -> Iterator[None]:
    init_pool()
    try:
        yield
    finally:
        close_pool()


@pytest.fixture()
def rollback_cursor() -> Iterator[Any]:
    """Yield a real Supabase dict_row cursor wrapped in a transaction that ALWAYS rolls back."""
    pool = get_pool()
    with pool.connection() as conn:
        try:
            with conn.cursor() as cur:
                yield cur
        finally:
            conn.rollback()


@pytest.fixture()
def client() -> Iterator[TestClient]:
    app = create_app()
    with TestClient(app) as tc:
        yield tc


@pytest.fixture()
def isolated_api(monkeypatch: pytest.MonkeyPatch) -> Iterator[tuple[TestClient, Any]]:
    """Yield (TestClient, cur) bound to ONE real Supabase connection that ALWAYS rolls back.

    All route db_tx() calls run inside PostgreSQL SAVEPOINTs on this connection,
    so deadline commits stay visible across 409 errors while ZERO rows ever persist
    to live Supabase after the test exits.
    """
    # Keep PostgreSQL advisory lock behavior while letting offline test helpers use synthetic
    # R2 keys (registered via r2.register_uploaded_object) without uploading junk to live R2.
    def _test_lock_evidence(cur: Any, key: str) -> None:
        cur.execute("SELECT pg_try_advisory_xact_lock(hashtextextended(%s, 0)) AS locked", ("photo:" + key,))

    monkeypatch.setattr(collector_intake, "lock_evidence_for_attachment", _test_lock_evidence)
    monkeypatch.setattr(collector_photos, "lock_evidence_for_attachment", _test_lock_evidence)

    pool = get_pool()
    app = create_app()
    reset_photo_store()
    with pool.connection() as conn:
        try:
            with bind_test_connection(conn):
                with conn.cursor() as cur:
                    # Force outer transaction into INTRANS immediately so EVERY route db_tx()
                    # uses a nested SAVEPOINT and NEVER issues a top-level COMMIT!
                    cur.execute("SELECT 1")
                    with TestClient(app) as tc:
                        yield tc, cur
        finally:
            conn.rollback()
            reset_photo_store()


def set_test_clock(cur: Any, target_dt: datetime) -> datetime:
    """Shift virtual_clock_state inside the current test transaction so public.app_now() >= target_dt."""
    target_myt = to_myt(target_dt)
    cur.execute("SELECT now() AS wall_now")
    wall_now: datetime = cur.fetchone()["wall_now"].astimezone(MYT)
    delta_ms = math.ceil((target_myt - wall_now).total_seconds() * 1000)
    if delta_ms < 0:
        raise ValueError(
            f"target_dt ({target_myt.isoformat()}) must be >= real wall clock ({wall_now.isoformat()})"
        )
    cur.execute(
        """
        UPDATE public.virtual_clock_state
        SET offset_ms = %s,
            is_virtual = true
        WHERE singleton_guard = true
        """,
        (delta_ms,),
    )
    return target_myt


def future_monday_myt(cur: Any, weeks_ahead: int = 8) -> datetime:
    """Return a future Monday 00:00 MYT guaranteed ahead of real server time."""
    cur.execute("SELECT now() AS wall_now")
    wall_myt = cur.fetchone()["wall_now"].astimezone(MYT)
    this_monday = (wall_myt - timedelta(days=wall_myt.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    return this_monday + timedelta(days=7 * weeks_ahead)


@contextmanager
def temporary_auth_user(
    cur: Any,
    *,
    role: str,
    full_name: str,
    email: str,
    status: str = "ACTIVE",
    deposit_stake_pts: int | None = None,
    ops_points_balance: float | None = None,
    activated_at: datetime | None = None,
    email_verified: bool = True,
) -> Iterator[SessionActor]:
    """Insert a temporary auth.users + public.accounts + subtype row inside a rollback transaction."""
    uid = uuid4()
    cur.execute(
        """
        INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
        VALUES (%s, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', %s, '', %s, '{}'::jsonb, '{}'::jsonb, now(), now())
        """,
        (uid, email.lower(), datetime.now(MYT) if email_verified else None),
    )
    cur.execute(
        """
        INSERT INTO public.accounts (id, role, full_name, email, status)
        VALUES (%s, %s, %s, %s, %s)
        RETURNING account_code
        """,
        (uid, role, full_name, email.lower(), status),
    )
    account_code = cur.fetchone()["account_code"]

    if role == "CAMPUS_USER":
        cur.execute("INSERT INTO public.campus_user_profiles (account_id) VALUES (%s)", (uid,))
    elif role == "COLLECTOR":
        stake = 75 if deposit_stake_pts is None else deposit_stake_pts
        ops = 0.0 if ops_points_balance is None else ops_points_balance
        cur.execute(
            """
            INSERT INTO public.staff_profiles (account_id, activated_at, deposit_stake_pts, ops_points_balance)
            VALUES (%s, COALESCE(%s, public.app_now()), %s, %s)
            """,
            (uid, activated_at, stake, ops),
        )
    elif role == "TECHNICIAN":
        ops = 0.0 if ops_points_balance is None else ops_points_balance
        cur.execute(
            """
            INSERT INTO public.staff_profiles (account_id, activated_at, ops_points_balance)
            VALUES (%s, COALESCE(%s, public.app_now()), %s)
            """,
            (uid, activated_at, ops),
        )
    elif role == "ADMIN":
        cur.execute(
            """
            INSERT INTO public.staff_profiles (account_id, activated_at)
            VALUES (%s, COALESCE(%s, public.app_now()))
            """,
            (uid, activated_at),
        )

    yield SessionActor(
        id=uid,
        account_code=account_code,
        role=role,
        full_name=full_name,
        email=email.lower(),
        status=status,
        deposit_stake_pts=deposit_stake_pts,
        ops_points_balance=ops_points_balance,  # type: ignore[arg-type]
    )


def create_priority_booking(
    cur: Any,
    *,
    campus_user_id: UUID,
    booth_slot_id: UUID,
    priority_ticket_code: str = "B001",
    booked_at: datetime | None = None,
) -> dict[str, Any]:
    """Insert a CONFIRMED priority_booking + 1 PENDING declared item for tests."""
    cur.execute(
        """
        INSERT INTO public.priority_bookings (
          campus_user_id,
          booth_slot_id,
          priority_ticket_code,
          status,
          ownership_transfer_accepted_at,
          booked_at
        )
        VALUES (%s, %s, %s, 'CONFIRMED', COALESCE(%s, public.app_now()), COALESCE(%s, public.app_now()))
        RETURNING id, booking_code, priority_ticket_code, status
        """,
        (campus_user_id, booth_slot_id, priority_ticket_code, booked_at, booked_at),
    )
    booking = cur.fetchone()
    cur.execute(
        """
        INSERT INTO public.declared_booking_items (
          priority_booking_id,
          category,
          size_tier,
          model_description
        )
        VALUES (%s, 'LAPTOP', 'MEDIUM', 'Dell Latitude 5420')
        RETURNING id, declared_code
        """,
        (booking["id"],),
    )
    booking["declared"] = cur.fetchone()
    return booking


def auth_cookies_for(account_id: Any, *, remember: bool = False) -> dict[str, str]:
    settings = get_settings()
    return {settings.SESSION_COOKIE_NAME: create_session_token(account_id, remember=remember)}
