from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any
from uuid import UUID
from psycopg import sql
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.core.config import get_settings

_pool: ConnectionPool | None = None
_test_connection: Any | None = None

# Explicit table -> human-readable code column whitelist for safe ID-or-code lookups.
_ALLOWED_CODE_LOOKUPS: dict[str, str] = {
    "accounts": "account_code",
    "booth_slots": "slot_code",
    "priority_bookings": "booking_code",
    "declared_booking_items": "declared_code",
    "ewaste_items": "item_code",
    "non_ewaste_rejections": "rejection_code",
    "handovers": "handover_code",
    "authorized_recyclers": "recycler_code",
    "recycling_batches": "batch_code",
    "electronic_recycle_receipts": "receipt_code",
    "reward_catalog_items": "reward_code",
    "voucher_redemptions": "voucher_code",
    "staff_payouts": "payout_code",
    "audit_logs": "log_code",
    "report_exports": "export_code",
}


def init_pool() -> ConnectionPool:
    global _pool
    if _pool is not None:
        return _pool
    settings = get_settings()
    if not settings.DATABASE_URL:
        raise RuntimeError("DATABASE_URL is not configured in backend/.env")
    _pool = ConnectionPool(
        conninfo=settings.DATABASE_URL,
        min_size=1,
        max_size=10,
        open=True,
        kwargs={
            "row_factory": dict_row,
            # Disable server-side prepared statements so both Session & Transaction Poolers work cleanly.
            "prepare_threshold": None,
        },
    )
    return _pool


def get_pool() -> ConnectionPool:
    if _pool is None:
        return init_pool()
    return _pool


def is_pool_initialized() -> bool:
    return _pool is not None


def close_pool() -> None:
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


@contextmanager
def bind_test_connection(conn: Any) -> Iterator[None]:
    """Bind a single rolled-back psycopg connection for isolated full-stack pytest runs."""
    global _test_connection
    prev = _test_connection
    _test_connection = conn
    try:
        yield
    finally:
        _test_connection = prev


@contextmanager
def db_tx() -> Iterator[Any]:
    """Yield a dict_row cursor inside an atomic transaction (commits on exit, rolls back on error)."""
    if _test_connection is not None:
        with _test_connection.transaction():
            with _test_connection.cursor() as cur:
                yield cur
        return
    pool = get_pool()
    with pool.connection() as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                yield cur


@contextmanager
def db_readonly() -> Iterator[Any]:
    """Yield a dict_row cursor on a pooled connection without committing writes."""
    if _test_connection is not None:
        with _test_connection.cursor() as cur:
            yield cur
        return
    pool = get_pool()
    with pool.connection() as conn:
        try:
            with conn.cursor() as cur:
                yield cur
        finally:
            conn.rollback()


@contextmanager
def db_snapshot() -> Iterator[Any]:
    """One consistent read snapshot. Bound integration tests own their outer transaction."""
    with db_readonly() as cur:
        if _test_connection is None:
            cur.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        yield cur


def parse_uuid(value: str | UUID | None) -> UUID | None:
    if value is None:
        return None
    if isinstance(value, UUID):
        return value
    try:
        return UUID(str(value).strip())
    except (ValueError, AttributeError):
        return None


def fetch_by_id_or_code(
    cur: Any,
    table: str,
    identifier: str,
    *,
    for_update: bool = False,
) -> dict[str, Any] | None:
    """Safely look up a row by UUID `id` or canonical human-readable code (e.g. SLT-7832, APC-000151)."""
    if table not in _ALLOWED_CODE_LOOKUPS:
        raise ValueError(f"Unsupported lookup table: {table}")
    code_col = _ALLOWED_CODE_LOOKUPS[table]
    raw = identifier.strip()
    if not raw:
        return None

    uid = parse_uuid(raw)
    lock_clause = sql.SQL(" FOR UPDATE") if for_update else sql.SQL("")
    if uid is not None:
        query = sql.SQL("SELECT * FROM public.{t} WHERE id = %s").format(t=sql.Identifier(table)) + lock_clause
        cur.execute(query, (uid,))
    else:
        query = (
            sql.SQL("SELECT * FROM public.{t} WHERE {c} = %s").format(
                t=sql.Identifier(table),
                c=sql.Identifier(code_col),
            )
            + lock_clause
        )
        cur.execute(query, (raw,))
    return cur.fetchone()
