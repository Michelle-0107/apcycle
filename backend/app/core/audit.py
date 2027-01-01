from datetime import datetime
from typing import Any, Literal
from uuid import UUID
from psycopg.types.json import Jsonb

from app.core.errors import ApiError

NotificationCategory = Literal["OPERATIONS", "SCHEDULE_COMPLIANCE", "ACCOUNTS_REWARDS"]
AuditActorRole = Literal["CAMPUS_USER", "COLLECTOR", "TECHNICIAN", "ADMIN", "SYSTEM"]

_FORBIDDEN_NOTIFICATION_TYPES = frozenset({"CALLED", "SKIPPED", "EVICTED"})
_VALID_CATEGORIES = frozenset({"OPERATIONS", "SCHEDULE_COMPLIANCE", "ACCOUNTS_REWARDS"})


def next_log_code(cur: Any, error=ApiError) -> str:
    """Avoid SQL v2 LPAD truncation while keeping the shared sequence and VARCHAR(12)."""
    n = cur.execute("SELECT nextval('public.seq_audit_log_code') AS n").fetchone()["n"]
    if n > 99999999:
        raise error(409, "Audit log code range exhausted.")
    return f"LOG-{n:04d}"


def log_audit(
    cur: Any,
    *,
    actor_account_id: UUID | None,
    actor_role: AuditActorRole,
    event_type: str,
    target_entity_type: str,
    target_entity_id: UUID | None = None,
    target_record_code: str | None = None,
    reason: str | None = None,
    before_data: dict[str, Any] | None = None,
    after_data: dict[str, Any] | None = None,
    created_at: datetime | None = None,
) -> str:
    """Append an immutable audit log entry (LOG-xxxx) using authoritative app_now()."""
    if actor_role == "SYSTEM":
        actor_account_id = None
    elif actor_account_id is None:
        raise ValueError("Non-SYSTEM audit log requires actor_account_id")

    cur.execute(
        """
        INSERT INTO public.audit_logs (
          log_code,
          actor_account_id,
          actor_role,
          event_type,
          target_entity_type,
          target_entity_id,
          target_record_code,
          reason,
          before_data,
          after_data,
          created_at
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, COALESCE(%s, public.app_now()))
        RETURNING log_code
        """,
        (
            next_log_code(cur),
            actor_account_id,
            actor_role,
            event_type.strip(),
            target_entity_type.strip(),
            target_entity_id,
            target_record_code,
            reason.strip() if isinstance(reason, str) and reason.strip() else None,
            Jsonb(before_data) if before_data is not None else None,
            Jsonb(after_data) if after_data is not None else None,
            created_at,
        ),
    )
    row = cur.fetchone()
    return row["log_code"]


def create_notification(
    cur: Any,
    *,
    recipient_account_id: UUID,
    notification_type: str,
    category: NotificationCategory,
    title: str,
    message: str,
    target_url: str | None = None,
    ref_id: str | None = None,
    created_at: datetime | None = None,
) -> UUID:
    """Insert a persistent bell-icon notification (strictly excludes live queue events)."""
    ntype = notification_type.strip().upper()
    if ntype in _FORBIDDEN_NOTIFICATION_TYPES:
        raise ValueError(f"Live queue event {ntype} must never be stored in notifications")
    if category not in _VALID_CATEGORIES:
        raise ValueError(f"Invalid notification category: {category}")

    cur.execute(
        """
        INSERT INTO public.notifications (
          recipient_account_id,
          notification_type,
          category,
          title,
          message,
          target_url,
          ref_id,
          created_at
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, COALESCE(%s, public.app_now()))
        RETURNING id
        """,
        (
            recipient_account_id,
            ntype,
            category,
            title.strip(),
            message.strip(),
            target_url,
            ref_id,
            created_at,
        ),
    )
    return cur.fetchone()["id"]


def notify_active_admins(
    cur: Any,
    *,
    notification_type: str,
    category: NotificationCategory,
    title: str,
    message: str,
    target_url: str | None = None,
    ref_id: str | None = None,
    created_at: datetime | None = None,
) -> int:
    """Fan out a persistent bell notification to all ACTIVE Admin accounts."""
    cur.execute("SELECT id FROM public.accounts WHERE role = 'ADMIN' AND status = 'ACTIVE'")
    admins = cur.fetchall()
    for admin in admins:
        create_notification(
            cur,
            recipient_account_id=admin["id"],
            notification_type=notification_type,
            category=category,
            title=title,
            message=message,
            target_url=target_url,
            ref_id=ref_id,
            created_at=created_at,
        )
    return len(admins)
