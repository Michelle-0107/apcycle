import calendar
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from app.core.audit import create_notification, log_audit
from app.db.clock import to_myt

StrikeReason = Literal["BOOKING_NO_SHOW", "NORMAL_QUEUE_NO_SHOW", "LATE_CANCELLATION"]
CancellationType = Literal[
    "FREE_USER_CANCEL",
    "LATE_USER_CANCEL",
    "BOOTH_CLOSURE",
    "ACCOUNT_MODERATION",
]


def six_months_after_myt(dt: datetime) -> datetime:
    """Compute exact 6 calendar months after dt in MYT (UTC+8), clamping month-end days."""
    myt_dt = to_myt(dt)
    month_idx = myt_dt.month - 1 + 6
    year = myt_dt.year + month_idx // 12
    month = month_idx % 12 + 1
    day = min(myt_dt.day, calendar.monthrange(year, month)[1])
    return myt_dt.replace(year=year, month=month, day=day)


def is_eligible_donor(cur: Any, account_id: UUID) -> bool:
    """Return True iff account_id is a verified, ACTIVE CAMPUS_USER."""
    cur.execute(
        """
        SELECT 1
        FROM public.accounts a
        JOIN auth.users u ON u.id = a.id
        WHERE a.id = %s
          AND a.role = 'CAMPUS_USER'
          AND a.status = 'ACTIVE'
          AND u.email_confirmed_at IS NOT NULL
        """,
        (account_id,),
    )
    return cur.fetchone() is not None


def release_active_visits_and_bookings(
    cur: Any,
    campus_user_id: UUID,
    now_dt: datetime,
    *,
    cancellation_type: CancellationType = "ACCOUNT_MODERATION",
) -> None:
    """Cancel CONFIRMED bookings and end active queue tickets for campus_user_id with 0 extra strikes."""
    now_myt = to_myt(now_dt)

    # 1. Cancel all CONFIRMED priority bookings (0 extra strikes)
    cur.execute(
        """
        UPDATE public.priority_bookings
        SET status = 'CANCELLED',
            cancelled_at = %s,
            cancellation_type = %s,
            updated_at = %s
        WHERE campus_user_id = %s
          AND status = 'CONFIRMED'
        RETURNING id, booking_code
        """,
        (now_myt, cancellation_type, now_myt, campus_user_id),
    )
    cancelled_bookings = cur.fetchall()
    for booking in cancelled_bookings:
        code = booking["booking_code"]
        create_notification(
            cur,
            recipient_account_id=campus_user_id,
            notification_type="BOOKING_CANCELLED",
            category="SCHEDULE_COMPLIANCE",
            title="Booking cancelled",
            message=f"Booking cancelled · {code}",
            target_url=f"/campus/bookings/{code}",
            ref_id=code,
            created_at=now_myt,
        )

    # 2. End all active queue tickets (WAITING / CALLED / SKIPPED / SERVING -> LEFT)
    cur.execute(
        """
        UPDATE public.queue_tickets
        SET status = 'LEFT',
            skip_lock_resumed_at = NULL,
            updated_at = %s
        WHERE campus_user_id = %s
          AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
        RETURNING id
        """,
        (now_myt, campus_user_id),
    )
    ended_tickets = cur.fetchall()
    if ended_tickets:
        ticket_ids = [row["id"] for row in ended_tickets]
        cur.execute(
            "DELETE FROM public.pending_photos WHERE queue_ticket_id = ANY(%s)",
            (ticket_ids,),
        )


def expire_strikes_for_user(cur: Any, campus_user_id: UUID, now_dt: datetime) -> bool:
    """Expire rolling 6-month strikes for an ACTIVE Campus User if due. Returns True if expired."""
    now_myt = to_myt(now_dt)
    cur.execute(
        """
        SELECT a.status::text AS status, cp.strike_count, cp.strikes_expire_at
        FROM public.accounts a
        JOIN public.campus_user_profiles cp ON cp.account_id = a.id
        WHERE a.id = %s AND a.role = 'CAMPUS_USER'
        FOR UPDATE OF a, cp
        """,
        (campus_user_id,),
    )
    row = cur.fetchone()
    if not row:
        return False
    if row["status"] != "ACTIVE" or row["strike_count"] <= 0 or row["strikes_expire_at"] is None:
        return False
    if to_myt(row["strikes_expire_at"]) > now_myt:
        return False

    cur.execute(
        """
        UPDATE public.user_strikes
        SET expired_at = %s
        WHERE campus_user_id = %s AND expired_at IS NULL
        """,
        (now_myt, campus_user_id),
    )
    cur.execute(
        """
        UPDATE public.campus_user_profiles
        SET strike_count = 0,
            strikes_expire_at = NULL,
            updated_at = %s
        WHERE account_id = %s
        """,
        (now_myt, campus_user_id),
    )
    return True


def expire_all_due_strikes(cur: Any, now_dt: datetime) -> int:
    """Expire all due rolling 6-month strike cycles for ACTIVE Campus Users."""
    now_myt = to_myt(now_dt)
    cur.execute(
        """
        SELECT cp.account_id
        FROM public.campus_user_profiles cp
        JOIN public.accounts a ON a.id = cp.account_id
        WHERE a.role = 'CAMPUS_USER'
          AND a.status = 'ACTIVE'
          AND cp.strike_count > 0
          AND cp.strikes_expire_at IS NOT NULL
          AND cp.strikes_expire_at <= %s
        FOR UPDATE OF a, cp
        """,
        (now_myt,),
    )
    due = cur.fetchall()
    for row in due:
        uid = row["account_id"]
        cur.execute(
            """
            UPDATE public.user_strikes
            SET expired_at = %s
            WHERE campus_user_id = %s AND expired_at IS NULL
            """,
            (now_myt, uid),
        )
        cur.execute(
            """
            UPDATE public.campus_user_profiles
            SET strike_count = 0,
                strikes_expire_at = NULL,
                updated_at = %s
            WHERE account_id = %s
            """,
            (now_myt, uid),
        )
    return len(due)


def issue_strike(
    cur: Any,
    campus_user_id: UUID,
    reason: StrikeReason,
    now_dt: datetime,
    *,
    priority_booking_id: UUID | None = None,
    queue_ticket_id: UUID | None = None,
    ref_code: str | None = None,
) -> int | None:
    """Issue a disciplinary strike to an ACTIVE Campus User and apply 1-5 escalation rules.

    Returns the new strike count, or None if the user is not an ACTIVE CAMPUS_USER or
    the source booking/ticket was already struck.
    """
    if priority_booking_id is None and queue_ticket_id is None:
        raise ValueError("Strike requires priority_booking_id or queue_ticket_id")

    now_myt = to_myt(now_dt)

    # Lock account + profile atomically
    cur.execute(
        """
        SELECT a.id, a.account_code, a.role::text AS role, a.status::text AS status,
               cp.strike_count, cp.strikes_expire_at
        FROM public.accounts a
        JOIN public.campus_user_profiles cp ON cp.account_id = a.id
        WHERE a.id = %s
        FOR UPDATE OF a, cp
        """,
        (campus_user_id,),
    )
    row = cur.fetchone()
    if not row or row["role"] != "CAMPUS_USER" or row["status"] != "ACTIVE":
        return None

    # Idempotency guard against duplicate strike for the same booking or ticket
    if priority_booking_id is not None:
        cur.execute(
            "SELECT 1 FROM public.user_strikes WHERE priority_booking_id = %s",
            (priority_booking_id,),
        )
        if cur.fetchone():
            return None
    if queue_ticket_id is not None:
        cur.execute(
            "SELECT 1 FROM public.user_strikes WHERE queue_ticket_id = %s",
            (queue_ticket_id,),
        )
        if cur.fetchone():
            return None

    # Expire old rolling cycle first if elapsed
    current_count = int(row["strike_count"])
    if current_count > 0 and row["strikes_expire_at"] is not None and to_myt(row["strikes_expire_at"]) <= now_myt:
        cur.execute(
            """
            UPDATE public.user_strikes
            SET expired_at = %s
            WHERE campus_user_id = %s AND expired_at IS NULL
            """,
            (now_myt, campus_user_id),
        )
        current_count = 0

    # Insert durable strike record
    cur.execute(
        """
        INSERT INTO public.user_strikes (
          campus_user_id,
          reason,
          priority_booking_id,
          queue_ticket_id,
          issued_at
        )
        VALUES (%s, %s, %s, %s, %s)
        """,
        (campus_user_id, reason, priority_booking_id, queue_ticket_id, now_myt),
    )

    new_count = min(5, current_count + 1)
    if new_count < 3:
        new_status = "ACTIVE"
        new_expire_at: datetime | None = six_months_after_myt(now_myt)
    elif new_count < 5:
        new_status = "SUSPENDED"
        new_expire_at = None
    else:
        new_status = "BANNED"
        new_expire_at = None

    if new_status == "BANNED":
        cur.execute(
            """
            UPDATE public.campus_user_profiles
            SET strike_count = %s,
                strikes_expire_at = NULL,
                banned_at = %s,
                ban_reason = %s,
                banned_by_admin_id = NULL,
                updated_at = %s
            WHERE account_id = %s
            """,
            (
                new_count,
                now_myt,
                "Automatic permanent ban upon reaching 5 strikes.",
                now_myt,
                campus_user_id,
            ),
        )
    else:
        cur.execute(
            """
            UPDATE public.campus_user_profiles
            SET strike_count = %s,
                strikes_expire_at = %s,
                updated_at = %s
            WHERE account_id = %s
            """,
            (new_count, new_expire_at, now_myt, campus_user_id),
        )

    if new_status != "ACTIVE":
        cur.execute(
            """
            UPDATE public.accounts
            SET status = %s,
                updated_at = %s
            WHERE id = %s
            """,
            (new_status, now_myt, campus_user_id),
        )
        release_active_visits_and_bookings(
            cur,
            campus_user_id,
            now_myt,
            cancellation_type="ACCOUNT_MODERATION",
        )

    target_code = ref_code or row["account_code"]
    log_audit(
        cur,
        actor_account_id=None,
        actor_role="SYSTEM",
        event_type=reason,
        target_entity_type="accounts",
        target_entity_id=campus_user_id,
        target_record_code=target_code,
        reason=f"Strike {new_count}/5 ({reason})",
        before_data={"strike_count": current_count, "status": row["status"]},
        after_data={"strike_count": new_count, "status": new_status},
        created_at=now_myt,
    )
    create_notification(
        cur,
        recipient_account_id=campus_user_id,
        notification_type="STRIKE_ISSUED",
        category="ACCOUNTS_REWARDS",
        title="Strike Issued",
        message=f"Strike Issued · {reason} · {target_code}",
        target_url=f"/campus/status/{target_code}",
        ref_id=target_code,
        created_at=now_myt,
    )

    if new_status == "SUSPENDED":
        create_notification(
            cur,
            recipient_account_id=campus_user_id,
            notification_type="ACCOUNT_SUSPENDED",
            category="ACCOUNTS_REWARDS",
            title="Account Suspended",
            message=f"Account Suspended · {target_code}",
            target_url=f"/campus/status/{target_code}",
            ref_id=target_code,
            created_at=now_myt,
        )
        log_audit(
            cur,
            actor_account_id=None,
            actor_role="SYSTEM",
            event_type="ACCOUNT_SUSPENDED",
            target_entity_type="accounts",
            target_entity_id=campus_user_id,
            target_record_code=row["account_code"],
            reason=reason,
            created_at=now_myt,
        )
    elif new_status == "BANNED":
        log_audit(
            cur,
            actor_account_id=None,
            actor_role="SYSTEM",
            event_type="ACCOUNT_BANNED",
            target_entity_type="accounts",
            target_entity_id=campus_user_id,
            target_record_code=row["account_code"],
            reason=reason,
            created_at=now_myt,
        )

    return new_count
