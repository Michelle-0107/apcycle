from typing import Any
from uuid import UUID

from app.core.audit import log_audit
from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.db.clock import app_now


def lock_active_campus_user(cur: Any, account_id: UUID) -> dict[str, Any]:
    """Row-lock accounts + campus_user_profiles and re-verify ACTIVE verified Campus User.

    Guards against mid-request status transitions triggered by run_deadlines_tx()
    (e.g., Strike 3-4 SUSPENDED or Strike 5 BANNED) and serializes concurrent
    writes for the same Campus User.
    """
    cur.execute(
        """
        SELECT
          a.id,
          a.account_code,
          a.role::text AS role,
          a.full_name,
          a.email,
          a.status::text AS status,
          u.email_confirmed_at,
          cp.strike_count,
          cp.strikes_expire_at,
          cp.eco_points_total,
          cp.reward_points_balance,
          cp.walkin_cooldown_until
        FROM public.accounts a
        JOIN public.campus_user_profiles cp ON cp.account_id = a.id
        JOIN auth.users u ON u.id = a.id
        WHERE a.id = %s
        FOR UPDATE OF a, cp
        """,
        (account_id,),
    )
    row = cur.fetchone()
    if row is None or row["role"] != "CAMPUS_USER":
        raise ApiError(403, "Active campus user access required.")
    if row["status"] == "BANNED":
        raise ApiError(403, "This account has been permanently banned.", code="ACCOUNT_BANNED")
    if row["status"] != "ACTIVE" or row["email_confirmed_at"] is None:
        raise ApiError(403, "Active verified campus user access required.")
    return row


def update_profile(cur: Any, actor: SessionActor, *, name: str) -> None:
    """POST /api/v3/campus/updateProfile — Update full name for an ACTIVE Campus User."""
    clean_name = name.strip()
    if not clean_name:
        raise ApiError(422, "Enter your full name.")

    now_dt = app_now(cur)
    user = lock_active_campus_user(cur, actor.id)
    old_name: str = user["full_name"]

    cur.execute(
        """
        UPDATE public.accounts
        SET full_name = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (clean_name, now_dt, actor.id),
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="CAMPUS_USER",
        event_type="PROFILE_UPDATED",
        target_entity_type="accounts",
        target_entity_id=actor.id,
        target_record_code=user["account_code"],
        before_data={"full_name": old_name},
        after_data={"full_name": clean_name},
        created_at=now_dt,
    )
