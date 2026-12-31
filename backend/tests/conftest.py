from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.auth import SessionActor, create_session_token
from app.core.config import get_settings
from app.db.pool import close_pool, get_pool, init_pool
from app.main import create_app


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
) -> Iterator[SessionActor]:
    """Insert a temporary auth.users + public.accounts + subtype row inside a rollback transaction."""
    uid = uuid4()
    cur.execute(
        """
        INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
        VALUES (%s, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', %s, '', now(), '{}'::jsonb, '{}'::jsonb, now(), now())
        """,
        (uid, email.lower()),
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
            VALUES (%s, public.app_now(), %s, %s)
            """,
            (uid, stake, ops),
        )
    elif role == "TECHNICIAN":
        ops = 0.0 if ops_points_balance is None else ops_points_balance
        cur.execute(
            """
            INSERT INTO public.staff_profiles (account_id, activated_at, ops_points_balance)
            VALUES (%s, public.app_now(), %s)
            """,
            (uid, ops),
        )
    elif role == "ADMIN":
        cur.execute(
            """
            INSERT INTO public.staff_profiles (account_id, activated_at)
            VALUES (%s, public.app_now())
            """,
            (uid,),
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


def auth_cookies_for(account_id: Any, *, remember: bool = False) -> dict[str, str]:
    settings = get_settings()
    return {settings.SESSION_COOKIE_NAME: create_session_token(account_id, remember=remember)}
