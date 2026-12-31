from decimal import Decimal, InvalidOperation
import math
from typing import Any

from pydantic import Field, StrictStr, field_validator

from app.core.audit import create_notification, log_audit
from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.db.clock import app_now, to_iso
from app.schemas.common import PayoutOut, StrictModel


class StaffPayoutRequest(StrictModel):
    amount: int | float
    idempotencyKey: StrictStr = Field(..., min_length=1, max_length=128)

    @field_validator("amount", mode="before")
    @classmethod
    def _reject_bool_or_non_number(cls, value: Any) -> Any:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("Enter a valid numeric payout amount.")
        if not math.isfinite(float(value)):
            raise ValueError("Payout amount must be a finite number.")
        return value

    @field_validator("idempotencyKey")
    @classmethod
    def _non_blank_key(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("idempotencyKey is required.")
        return trimmed


def _parse_two_dp_positive(amount: int | float) -> Decimal:
    try:
        dec = Decimal(str(amount))
    except (InvalidOperation, ValueError):
        raise ApiError(422, "Enter a valid payout amount.")
    if not dec.is_finite() or dec <= 0:
        raise ApiError(422, "Enter an amount greater than zero.")
    quantized = dec.quantize(Decimal("0.01"))
    if dec != quantized:
        raise ApiError(422, "Enter an amount with up to two decimal places.")
    return quantized


def execute_staff_payout(
    cur: Any,
    actor: SessionActor,
    *,
    amount: int | float,
    idempotency_key: str,
) -> PayoutOut:
    """POST /api/v3/staff/payout — Idempotent 1 pt = RM 1.00 cash payout from STAFF_OPS_POINTS.

    Permits both ACTIVE and DEACTIVATED Collectors and Technicians.
    Never draws from COLLECTOR_DEPOSIT_STAKE (unspendable virtual stake).
    """
    if actor.role not in ("COLLECTOR", "TECHNICIAN") or actor.status not in ("ACTIVE", "DEACTIVATED"):
        raise ApiError(403, "Collector or Technician account required for cash payouts.")

    amount_2dp = _parse_two_dp_positive(amount)
    clean_key = idempotency_key.strip()
    if not clean_key:
        raise ApiError(422, "idempotencyKey is required.")

    now_dt = app_now(cur)

    # Lock staff_profiles row FIRST to serialize concurrent withdrawals & idempotency retries
    cur.execute(
        """
        SELECT account_id, ops_points_balance
        FROM public.staff_profiles
        WHERE account_id = %s
        FOR UPDATE
        """,
        (actor.id,),
    )
    staff = cur.fetchone()
    if staff is None:
        raise ApiError(403, "Staff payout profile not found.")

    # Idempotency check BEFORE checking remaining balance (per docs/api-contract.md)
    cur.execute(
        """
        SELECT id, payout_code, staff_account_id, points_redeemed, status::text AS status, paid_at
        FROM public.staff_payouts
        WHERE idempotency_key = %s
        """,
        (clean_key,),
    )
    existing = cur.fetchone()
    if existing is not None:
        if existing["staff_account_id"] != actor.id:
            raise ApiError(409, "Idempotency key conflict.")
        existing_amt = Decimal(existing["points_redeemed"]).quantize(Decimal("0.01"))
        if existing_amt != amount_2dp:
            raise ApiError(409, "Idempotency key already used with a different payout amount.")
        return PayoutOut(
            id=existing["payout_code"],
            userId=str(existing["staff_account_id"]),
            amount=float(existing_amt),
            status="PAID",
            at=to_iso(existing["paid_at"]) or "",
        )

    current_balance = Decimal(staff["ops_points_balance"] or 0).quantize(Decimal("0.01"))
    if amount_2dp > current_balance:
        raise ApiError(
            422,
            "Enter an amount with up to two decimal places within your earned balance.",
        )

    new_balance = (current_balance - amount_2dp).quantize(Decimal("0.01"))
    cur.execute(
        """
        UPDATE public.staff_profiles
        SET ops_points_balance = %s,
            updated_at = %s
        WHERE account_id = %s
        """,
        (new_balance, now_dt, actor.id),
    )

    cur.execute(
        """
        INSERT INTO public.staff_payouts (
          idempotency_key,
          staff_account_id,
          points_redeemed,
          status,
          paid_at
        )
        VALUES (%s, %s, %s, 'PAID', %s)
        RETURNING id, payout_code, paid_at
        """,
        (clean_key, actor.id, amount_2dp, now_dt),
    )
    payout = cur.fetchone()
    payout_id = payout["id"]
    payout_code: str = payout["payout_code"]

    cur.execute(
        """
        INSERT INTO public.staff_ops_ledger_entries (
          staff_account_id,
          debit_account,
          credit_account,
          entry_type,
          amount,
          payout_id,
          note,
          created_at
        )
        VALUES (%s, 'STAFF_OPS_POINTS', 'PAYOUT_DISBURSED', 'CASH_PAYOUT', %s, %s, 'CASH_PAYOUT', %s)
        """,
        (actor.id, amount_2dp, payout_id, now_dt),
    )

    log_audit(
        cur,
        actor_account_id=actor.id,
        actor_role=actor.role,  # type: ignore[arg-type]
        event_type="OPS_POINTS_REDEEMED",
        target_entity_type="staff_payouts",
        target_entity_id=payout_id,
        target_record_code=payout_code,
        before_data={"ops_points_balance": float(current_balance)},
        after_data={
            "ops_points_balance": float(new_balance),
            "points_redeemed": float(amount_2dp),
        },
        created_at=now_dt,
    )

    role_prefix = "collector" if actor.role == "COLLECTOR" else "technician"
    amt_str = f"{amount_2dp:.2f}".rstrip("0").rstrip(".")
    create_notification(
        cur,
        recipient_account_id=actor.id,
        notification_type="OPS_POINTS_SETTLED",
        category="OPERATIONS",
        title=f"-{amt_str} Ops Points",
        message=f"-{amt_str} Ops Points · {payout_code}",
        target_url=f"/{role_prefix}/payouts/{payout_code}",
        ref_id=payout_code,
        created_at=now_dt,
    )

    return PayoutOut(
        id=payout_code,
        userId=str(actor.id),
        amount=float(amount_2dp),
        status="PAID",
        at=to_iso(payout["paid_at"]) or "",
    )
