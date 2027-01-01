from datetime import timedelta
from typing import Any

from app.core.audit import create_notification, log_audit
from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.db.clock import app_now, to_iso
from app.db.pool import fetch_by_id_or_code, parse_uuid
from app.schemas.campus import DigitalVoucherOut
from app.services.campus.profile import lock_active_campus_user


def _voucher_row_to_out(row: dict[str, Any]) -> DigitalVoucherOut:
    return DigitalVoucherOut(
        id=row["voucher_code"],
        code=row["voucher_code"],
        rewardId=row["reward_code"],
        userId=str(row["campus_user_id"]),
        name=row["reward_name_snapshot"],
        category=row["reward_category_snapshot"],
        cost=int(row["points_spent_snapshot"]),
        status=row["status"],
        redeemedAt=to_iso(row["redeemed_at"]) or "",
        expiresAt=to_iso(row["expires_at"]) or "",
    )


def redeem_reward(
    cur: Any,
    actor: SessionActor,
    *,
    reward_identifier: str,
    expected_version: int,
    expected_cost: int,
    idempotency_key: str,
) -> DigitalVoucherOut:
    """POST /api/v3/campus/redeem — Atomically redeem digital voucher using Reward Points only.

    - Serializes via SELECT ... FOR UPDATE on campus_user_profiles + reward_catalog_items.
    - Checks idempotency_key BEFORE reward version/stock/balance (matching docs/api-contract.md).
    - Deducts reward_points_balance ONLY (eco_points_total is NEVER deducted).
    - Records user_point_transactions (REWARD_REDEEMED), audit_logs, and VOUCHER_ISSUED notification.
    """
    clean_key = idempotency_key.strip()
    if not clean_key:
        raise ApiError(422, "An idempotency key is required.")

    now_dt = app_now(cur)

    # 1. Lock Campus User profile FIRST to serialize concurrent redemptions & idempotency retries
    user = lock_active_campus_user(cur, actor.id)

    # 2. Idempotency check BEFORE checking reward version, stock, or current balance
    cur.execute(
        """
        SELECT
          vr.id,
          vr.voucher_code,
          vr.campus_user_id,
          vr.reward_item_id,
          vr.reward_name_snapshot,
          vr.reward_category_snapshot::text AS reward_category_snapshot,
          vr.points_spent_snapshot,
          vr.status::text AS status,
          vr.redeemed_at,
          vr.expires_at,
          rci.reward_code,
          (
            SELECT al.after_data->>'expected_version'
            FROM public.audit_logs al
            WHERE al.event_type = 'REWARD_POINTS_REDEEMED'
              AND al.target_entity_id = vr.id
            ORDER BY al.created_at DESC
            LIMIT 1
          ) AS recorded_expected_version
        FROM public.voucher_redemptions vr
        JOIN public.reward_catalog_items rci ON rci.id = vr.reward_item_id
        WHERE vr.idempotency_key = %s
        """,
        (clean_key,),
    )
    existing = cur.fetchone()
    if existing is not None:
        if existing["campus_user_id"] != actor.id:
            raise ApiError(409, "This operation key was used for a different request.")

        req_uid = parse_uuid(reward_identifier)
        reward_matches = (
            existing["reward_item_id"] == req_uid
            if req_uid is not None
            else existing["reward_code"] == reward_identifier.strip()
        )
        cost_matches = int(existing["points_spent_snapshot"]) == expected_cost
        rec_ver = existing["recorded_expected_version"]
        version_matches = rec_ver is None or int(rec_ver) == expected_version

        if not (reward_matches and cost_matches and version_matches):
            raise ApiError(409, "This operation key was used for a different request.")
        return _voucher_row_to_out(existing)

    # 3. Lock reward catalog row and validate version, price, active state, stock & balance
    reward = fetch_by_id_or_code(cur, "reward_catalog_items", reward_identifier, for_update=True)
    if reward is None:
        raise ApiError(400, "Record not found.")

    current_version = int(reward["version"])
    points_cost = int(reward["points_cost"])
    if current_version != expected_version or points_cost != expected_cost:
        raise ApiError(409, "Reward changed. Review the current price.")

    stock_qty = int(reward["stock_quantity"])
    current_reward_balance = int(user["reward_points_balance"])
    if not reward["is_active"] or stock_qty <= 0 or current_reward_balance < points_cost:
        raise ApiError(409, "Insufficient reward points or stock.")

    # 4. Atomic deduction (reward_points_balance ONLY; eco_points_total untouched) & stock decrement
    new_reward_balance = current_reward_balance - points_cost
    new_stock = stock_qty - 1
    new_version = current_version + 1

    cur.execute(
        """
        UPDATE public.campus_user_profiles
        SET reward_points_balance = %s,
            updated_at = %s
        WHERE account_id = %s
        """,
        (new_reward_balance, now_dt, actor.id),
    )
    cur.execute(
        """
        UPDATE public.reward_catalog_items
        SET stock_quantity = %s,
            version = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (new_stock, new_version, now_dt, reward["id"]),
    )

    expires_at = now_dt + timedelta(days=int(reward["valid_days"]))
    cur.execute(
        """
        INSERT INTO public.voucher_redemptions (
          idempotency_key,
          campus_user_id,
          reward_item_id,
          reward_name_snapshot,
          reward_category_snapshot,
          points_spent_snapshot,
          status,
          redeemed_at,
          expires_at
        )
        VALUES (%s, %s, %s, %s, %s, %s, 'ACTIVE', %s, %s)
        RETURNING
          id,
          voucher_code,
          campus_user_id,
          reward_item_id,
          reward_name_snapshot,
          reward_category_snapshot::text AS reward_category_snapshot,
          points_spent_snapshot,
          status::text AS status,
          redeemed_at,
          expires_at
        """,
        (
            clean_key,
            actor.id,
            reward["id"],
            reward["name"],
            reward["category"],
            points_cost,
            now_dt,
            expires_at,
        ),
    )
    voucher = cur.fetchone()
    voucher_code: str = voucher["voucher_code"]

    # 5. Record canonical user_point_transactions row (powers Points History in shared/dashboard)
    cur.execute(
        """
        INSERT INTO public.user_point_transactions (
          campus_user_id,
          transaction_type,
          eco_points_delta,
          reward_points_delta,
          voucher_redemption_id,
          created_at
        )
        VALUES (%s, 'REWARD_REDEEMED', 0, %s, %s, %s)
        """,
        (actor.id, -points_cost, voucher["id"], now_dt),
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role="CAMPUS_USER",
        event_type="REWARD_POINTS_REDEEMED",
        target_entity_type="voucher_redemptions",
        target_entity_id=voucher["id"],
        target_record_code=voucher_code,
        reason=reward["name"],
        before_data={
            "reward_points_balance": current_reward_balance,
            "stock_quantity": stock_qty,
            "reward_version": current_version,
        },
        after_data={
            "reward_points_balance": new_reward_balance,
            "stock_quantity": new_stock,
            "reward_version": new_version,
            "reward_code": reward["reward_code"],
            "expected_version": expected_version,
            "cost": points_cost,
            "delta": -points_cost,
            "beneficiary": str(actor.id),
        },
        created_at=now_dt,
    )
    create_notification(
        cur,
        recipient_account_id=actor.id,
        notification_type="VOUCHER_ISSUED",
        category="ACCOUNTS_REWARDS",
        title="Voucher issued",
        message=f"Voucher issued · {voucher_code} · {reward['name']}",
        target_url=f"/campus/rewards/{voucher_code}",
        ref_id=voucher_code,
        created_at=now_dt,
    )

    voucher["reward_code"] = reward["reward_code"]
    return _voucher_row_to_out(voucher)
