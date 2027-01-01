from datetime import date, datetime, time, timedelta
from decimal import Decimal
import secrets
from typing import Any
from uuid import UUID, uuid4

from app.core.audit import create_notification, log_audit, notify_active_admins
from app.core.email import send_email
from app.db.clock import (
    CHECKIN_CODE_ROTATION_SECONDS,
    MYT,
    app_now,
    myt_empty_slot_snapshot_at,
    myt_roster_lock_at,
    myt_week_start,
    myt_weekly_eval_at,
    to_myt,
)
from app.db.pool import db_tx
from app.services.collector.photos import purge_expired_pending_photos
from app.services.shared.strikes import (
    expire_all_due_strikes,
    issue_strike,
    release_active_visits_and_bookings,
)

# Standard 6 weekly booth slots in MYT: Mon/Wed/Fri 09:00-11:00 and 15:00-17:00
WEEKLY_SLOT_OFFSETS_HOURS: tuple[int, ...] = (9, 15, 57, 63, 105, 111)
_CODE_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
WEEKLY_COLLECTOR_REWARD_CAP = 70
MAX_DEPOSIT_STAKE_PTS = 75


def generate_checkin_code() -> str:
    """Generate a random 4-character uppercase alphanumeric check-in code."""
    return "".join(secrets.choice(_CODE_ALPHABET) for _ in range(4))


def rotate_checkin_code_if_expired(cur: Any, slot: dict[str, Any], now_dt: datetime) -> tuple[str | None, datetime | None]:
    """Ensure an OPEN slot inside its 2-hour check-in window has a fresh 45s check-in code."""
    now_myt = to_myt(now_dt)
    ends_at = to_myt(slot["ends_at"])
    starts_at = to_myt(slot["starts_at"])
    if slot["status"] != "OPEN" or now_myt < starts_at or now_myt >= ends_at:
        return slot.get("active_checkin_code"), slot.get("checkin_code_expires_at")

    code = slot.get("active_checkin_code")
    expires_at = slot.get("checkin_code_expires_at")
    if code and expires_at is not None and to_myt(expires_at) > now_myt:
        return code, to_myt(expires_at)

    new_code = generate_checkin_code()
    new_expires = min(ends_at, now_myt + timedelta(seconds=CHECKIN_CODE_ROTATION_SECONDS))
    cur.execute(
        """
        UPDATE public.booth_slots
        SET active_checkin_code = %s,
            checkin_code_expires_at = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (new_code, new_expires, now_myt, slot["id"]),
    )
    slot["active_checkin_code"] = new_code
    slot["checkin_code_expires_at"] = new_expires
    return new_code, new_expires


def ensure_weekly_roster_and_slots(
    cur: Any,
    week_start: date,
    *,
    created_at: datetime | None = None,
) -> tuple[UUID, list[dict[str, Any]]]:
    """Idempotently create a Monday weekly_roster and its 6 standard MYT booth_slots.

    Checks existing rows before inserting so repeated calls never evaluate
    `nextval('public.seq_booth_slot_code')` on ON CONFLICT conflicts.
    """
    if week_start.weekday() != 0:
        raise ValueError("week_start must be a Monday (ISO weekday 1)")

    ts = to_myt(created_at) if created_at is not None else app_now(cur)
    cur.execute(
        "SELECT id FROM public.weekly_rosters WHERE week_start_date = %s",
        (week_start,),
    )
    roster_row = cur.fetchone()
    if roster_row is None:
        cur.execute(
            """
            INSERT INTO public.weekly_rosters (week_start_date, created_at)
            VALUES (%s, %s)
            ON CONFLICT (week_start_date) DO NOTHING
            """,
            (week_start, ts),
        )
        cur.execute(
            "SELECT id FROM public.weekly_rosters WHERE week_start_date = %s",
            (week_start,),
        )
        roster_row = cur.fetchone()
    roster_id: UUID = roster_row["id"]

    cur.execute(
        "SELECT * FROM public.booth_slots WHERE weekly_roster_id = %s ORDER BY starts_at ASC",
        (roster_id,),
    )
    existing_slots = cur.fetchall()
    existing_starts = {to_myt(s["starts_at"]) for s in existing_slots}

    monday_midnight = datetime.combine(week_start, time(0, 0, 0), tzinfo=MYT)
    inserted_any = False
    for offset_h in WEEKLY_SLOT_OFFSETS_HOURS:
        starts_at = monday_midnight + timedelta(hours=offset_h)
        if starts_at in existing_starts:
            continue
        ends_at = starts_at + timedelta(hours=2)
        cur.execute(
            """
            INSERT INTO public.booth_slots (weekly_roster_id, starts_at, ends_at, status, created_at, updated_at)
            VALUES (%s, %s, %s, 'UNCLAIMED', %s, %s)
            ON CONFLICT (starts_at) DO NOTHING
            """,
            (roster_id, starts_at, ends_at, ts, ts),
        )
        inserted_any = True

    if not inserted_any:
        return roster_id, existing_slots

    cur.execute(
        "SELECT * FROM public.booth_slots WHERE weekly_roster_id = %s ORDER BY starts_at ASC",
        (roster_id,),
    )
    return roster_id, cur.fetchall()


def is_emergency_backup_slot(cur: Any, slot: dict[str, Any]) -> bool:
    """Return True iff a CLAIMED slot was emergency-assigned by Admin at >= T-30 min."""
    if slot["status"] != "CLAIMED" or slot["collector_id"] is None:
        return False

    t_minus_30 = to_myt(slot["starts_at"]) - timedelta(minutes=30)

    # Check approved emergency reassignment via slot_drop_requests
    cur.execute(
        """
        SELECT 1
        FROM public.slot_drop_requests
        WHERE booth_slot_id = %s
          AND status = 'APPROVED_REASSIGNED'
          AND reassigned_collector_id = %s
          AND reviewed_at >= %s
        LIMIT 1
        """,
        (slot["id"], slot["collector_id"], t_minus_30),
    )
    if cur.fetchone():
        return True

    # Check latest assignment audit event (SLOT_REASSIGNED vs SLOT_CLAIMED)
    cur.execute(
        """
        SELECT event_type, created_at, after_data
        FROM public.audit_logs
        WHERE (target_entity_id = %s OR target_record_code = %s)
          AND event_type IN ('SLOT_REASSIGNED', 'SLOT_CLAIMED')
        ORDER BY created_at DESC, id DESC
        LIMIT 1
        """,
        (slot["id"], slot["slot_code"]),
    )
    latest = cur.fetchone()
    if not latest or latest["event_type"] != "SLOT_REASSIGNED":
        return False
    if to_myt(latest["created_at"]) < t_minus_30:
        return False
    after = latest.get("after_data")
    if isinstance(after, dict) and after.get("collector_id"):
        return str(after["collector_id"]) == str(slot["collector_id"])
    return True


def _cancel_bookings_for_booth_closure(
    cur: Any,
    slot: dict[str, Any],
    venue_name: str,
    closed_at: datetime,
    email_jobs: list[dict[str, Any]],
) -> int:
    """Cancel all CONFIRMED bookings on a closed slot with 0 strikes + urgent notif/email."""
    cur.execute(
        """
        SELECT pb.id, pb.booking_code, pb.campus_user_id, a.email, a.full_name
        FROM public.priority_bookings pb
        JOIN public.accounts a ON a.id = pb.campus_user_id
        WHERE pb.booth_slot_id = %s
          AND pb.status = 'CONFIRMED'
        FOR UPDATE OF pb
        """,
        (slot["id"],),
    )
    bookings = cur.fetchall()
    for booking in bookings:
        cur.execute(
            """
            UPDATE public.priority_bookings
            SET status = 'CANCELLED',
                cancelled_at = %s,
                cancellation_type = 'BOOTH_CLOSURE',
                updated_at = %s
            WHERE id = %s
            """,
            (closed_at, closed_at, booking["id"]),
        )
        code = booking["booking_code"]
        msg = (
            f"Urgent Booth Closure · {venue_name} · {code} "
            "cancelled due to a roster change. No strike."
        )
        create_notification(
            cur,
            recipient_account_id=booking["campus_user_id"],
            notification_type="URGENT_BOOTH_CLOSURE",
            category="SCHEDULE_COMPLIANCE",
            title="Urgent Booth Closure",
            message=msg,
            target_url=f"/campus/bookings/{code}",
            ref_id=code,
            created_at=closed_at,
        )
        slot_start_str = to_myt(slot["starts_at"]).strftime("%Y-%m-%d %H:%M MYT")
        email_jobs.append(
            {
                "to_email": booking["email"],
                "subject": f"Urgent Booth Closure: Booking {code} Cancelled (No Strike)",
                "html_body": (
                    f"<p>Hi {booking['full_name']},</p>"
                    f"<p>Your priority booking <strong>{code}</strong> for "
                    f"<strong>{venue_name}</strong> ({slot_start_str}) has been cancelled "
                    "due to an urgent booth closure. No disciplinary strike has been issued.</p>"
                ),
                "purpose": "URGENT_BOOTH_CLOSURE",
            }
        )
    return len(bookings)


def _fetch_system_settings(cur: Any) -> dict[str, Any]:
    cur.execute(
        """
        SELECT
          collector_first_shift_pts,
          collector_extra_shift_pts,
          collector_no_show_stake_penalty,
          collector_weekly_miss_penalty,
          collector_grace_days,
          booth_venue_name
        FROM public.system_settings
        WHERE singleton_guard = true
        """
    )
    row = cur.fetchone()
    if not row:
        raise RuntimeError("Singleton public.system_settings row is missing")
    return row


def complete_shift_and_settle_reward(
    cur: Any,
    slot: dict[str, Any],
    *,
    completed_at: datetime,
    settings: dict[str, Any] | None = None,
) -> int:
    """Transition an OPEN/PAUSED slot with 0 active tickets to COMPLETED and settle shift reward.

    Enforces:
    - Weekly cap of 70 combined points (STAKE_TOP_UP + SHIFT_REWARD) per Collector per MYT week
    - Max 3 paid shifts per week (1st = collector_first_shift_pts, 2nd-3rd = collector_extra_shift_pts)
    - Automatic Virtual Deposit Stake refill to 75 first (`STAKE_TOP_UP`), excess to `STAFF_OPS_POINTS`
      (`SHIFT_REWARD`), sharing one `transaction_group_id` when split
    - Un-checked-in CONFIRMED Priority bookings on this slot marked NO_SHOW + 1 strike each

    Returns total earned points settled (0 if already settled or capped).
    """
    settings = settings or _fetch_system_settings(cur)
    ts = to_myt(completed_at)
    collector_id: UUID = slot["collector_id"]

    cur.execute(
        """
        UPDATE public.booth_slots
        SET status = 'COMPLETED',
            completed_at = %s,
            paused_at = NULL,
            active_checkin_code = NULL,
            checkin_code_expires_at = NULL,
            updated_at = %s
        WHERE id = %s
        """,
        (ts, ts, slot["id"]),
    )
    slot["status"] = "COMPLETED"
    slot["completed_at"] = ts
    slot["paused_at"] = None

    # Idempotency check: never pay shift reward twice for the same (collector, slot)
    cur.execute(
        """
        SELECT 1
        FROM public.staff_ops_ledger_entries
        WHERE staff_account_id = %s
          AND booth_slot_id = %s
          AND entry_type IN ('STAKE_TOP_UP', 'SHIFT_REWARD')
        LIMIT 1
        """,
        (collector_id, slot["id"]),
    )
    already_paid = cur.fetchone() is not None

    earned = 0
    if not already_paid:
        cur.execute(
            """
            SELECT account_id, deposit_stake_pts, ops_points_balance
            FROM public.staff_profiles
            WHERE account_id = %s
            FOR UPDATE
            """,
            (collector_id,),
        )
        staff = cur.fetchone()
        if staff is not None:
            # Count other COMPLETED shifts by this collector in the same MYT week
            cur.execute(
                """
                SELECT COUNT(*) AS cnt
                FROM public.booth_slots
                WHERE weekly_roster_id = %s
                  AND collector_id = %s
                  AND status = 'COMPLETED'
                  AND id <> %s
                """,
                (slot["weekly_roster_id"], collector_id, slot["id"]),
            )
            prior_completed = int(cur.fetchone()["cnt"])

            # Sum combined STAKE_TOP_UP + SHIFT_REWARD already awarded this MYT week
            cur.execute(
                """
                SELECT COALESCE(SUM(le.amount), 0) AS total_awarded
                FROM public.staff_ops_ledger_entries le
                JOIN public.booth_slots bs ON bs.id = le.booth_slot_id
                WHERE le.staff_account_id = %s
                  AND bs.weekly_roster_id = %s
                  AND le.entry_type IN ('STAKE_TOP_UP', 'SHIFT_REWARD')
                """,
                (collector_id, slot["weekly_roster_id"]),
            )
            prior_awarded = int(Decimal(cur.fetchone()["total_awarded"]))

            remaining_cap = max(0, WEEKLY_COLLECTOR_REWARD_CAP - prior_awarded)
            if prior_completed >= 3:
                base_reward = 0
            elif prior_completed >= 1:
                base_reward = int(settings["collector_extra_shift_pts"])
            else:
                base_reward = int(settings["collector_first_shift_pts"])
            earned = min(remaining_cap, base_reward)

            if earned > 0:
                current_stake = int(staff["deposit_stake_pts"] or 0)
                current_ops = Decimal(staff["ops_points_balance"] or 0)
                top_up = min(MAX_DEPOSIT_STAKE_PTS - current_stake, earned)
                spendable = earned - top_up
                group_id = uuid4()

                cur.execute(
                    """
                    UPDATE public.staff_profiles
                    SET deposit_stake_pts = %s,
                        ops_points_balance = %s,
                        updated_at = %s
                    WHERE account_id = %s
                    """,
                    (current_stake + top_up, current_ops + Decimal(spendable), ts, collector_id),
                )

                if top_up > 0:
                    cur.execute(
                        """
                        INSERT INTO public.staff_ops_ledger_entries (
                          transaction_group_id,
                          staff_account_id,
                          debit_account,
                          credit_account,
                          entry_type,
                          amount,
                          booth_slot_id,
                          note,
                          created_at
                        )
                        VALUES (%s, %s, 'SYSTEM_OPS_POOL', 'COLLECTOR_DEPOSIT_STAKE', 'STAKE_TOP_UP', %s, %s, 'STAKE_TOP_UP', %s)
                        """,
                        (group_id, collector_id, Decimal(top_up), slot["id"], ts),
                    )
                if spendable > 0:
                    cur.execute(
                        """
                        INSERT INTO public.staff_ops_ledger_entries (
                          transaction_group_id,
                          staff_account_id,
                          debit_account,
                          credit_account,
                          entry_type,
                          amount,
                          booth_slot_id,
                          note,
                          created_at
                        )
                        VALUES (%s, %s, 'SYSTEM_OPS_POOL', 'STAFF_OPS_POINTS', 'SHIFT_REWARD', %s, %s, 'SHIFT_REWARD', %s)
                        """,
                        (group_id, collector_id, Decimal(spendable), slot["id"], ts),
                    )
                    log_audit(
                        cur,
                        actor_account_id=None,
                        actor_role="SYSTEM",
                        event_type="OPS_POINTS_AWARDED",
                        target_entity_type="booth_slots",
                        target_entity_id=slot["id"],
                        target_record_code=slot["slot_code"],
                        after_data={
                            "collector_id": str(collector_id),
                            "stake_top_up": top_up,
                            "shift_reward": spendable,
                        },
                        created_at=ts,
                    )
                    create_notification(
                        cur,
                        recipient_account_id=collector_id,
                        notification_type="OPS_POINTS_SETTLED",
                        category="OPERATIONS",
                        title=f"+{spendable} Ops Points",
                        message=f"+{spendable} Ops Points · {slot['slot_code']}",
                        target_url=f"/collector/payouts/{slot['slot_code']}",
                        ref_id=slot["slot_code"],
                        created_at=ts,
                    )

    # Mark any un-checked-in CONFIRMED Priority bookings on this slot as NO_SHOW + strike
    cur.execute(
        """
        SELECT id, booking_code, campus_user_id
        FROM public.priority_bookings
        WHERE booth_slot_id = %s
          AND status = 'CONFIRMED'
        FOR UPDATE
        """,
        (slot["id"],),
    )
    missed_bookings = cur.fetchall()
    for booking in missed_bookings:
        cur.execute(
            """
            UPDATE public.priority_bookings
            SET status = 'NO_SHOW',
                updated_at = %s
            WHERE id = %s
            """,
            (ts, booking["id"]),
        )
        issue_strike(
            cur,
            booking["campus_user_id"],
            "BOOKING_NO_SHOW",
            ts,
            priority_booking_id=booking["id"],
            ref_code=booking["booking_code"],
        )

    return earned


def process_myt_deadlines(cur: Any, now_dt: datetime | None = None) -> list[dict[str, Any]]:
    """Process all elapsed MYT schedule, booth, voucher, and strike deadlines in order.

    Must run inside an active transaction BEFORE schedule/booth mutations.
    Returns post-commit email jobs (`URGENT_BOOTH_CLOSURE`) for the caller to dispatch.
    """
    now_myt = to_myt(now_dt) if now_dt is not None else app_now(cur)
    settings = _fetch_system_settings(cur)
    venue_name = settings["booth_venue_name"]
    email_jobs: list[dict[str, Any]] = []

    # 1. Global lightweight housekeeping (vouchers, due strikes, expired pending photos, moderated donors)
    cur.execute(
        """
        UPDATE public.voucher_redemptions
        SET status = 'EXPIRED'
        WHERE status = 'ACTIVE'
          AND expires_at <= %s
        """,
        (now_myt,),
    )
    expire_all_due_strikes(cur, now_myt)
    purge_expired_pending_photos(cur, now_myt)

    # Release any CONFIRMED bookings or active tickets held by non-ACTIVE Campus Users
    cur.execute(
        """
        SELECT DISTINCT a.id
        FROM public.accounts a
        WHERE a.role = 'CAMPUS_USER'
          AND a.status <> 'ACTIVE'
          AND (
            EXISTS (
              SELECT 1 FROM public.priority_bookings pb
              WHERE pb.campus_user_id = a.id AND pb.status = 'CONFIRMED'
            )
            OR EXISTS (
              SELECT 1 FROM public.queue_tickets qt
              WHERE qt.campus_user_id = a.id AND qt.status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
            )
          )
        """
    )
    for row in cur.fetchall():
        release_active_visits_and_bookings(cur, row["id"], now_myt, cancellation_type="ACCOUNT_MODERATION")

    # Ensure current and next MYT week rosters + 6 standard slots exist BEFORE lock evaluation
    cur_week = myt_week_start(now_myt)
    ensure_weekly_roster_and_slots(cur, cur_week, created_at=now_myt)
    ensure_weekly_roster_and_slots(cur, cur_week + timedelta(days=7), created_at=now_myt)

    # 2. Process weekly rosters strictly in chronological MYT order
    cur.execute(
        """
        SELECT id, week_start_date, empty_slots_at_lock, locked_at, attendance_evaluated_at
        FROM public.weekly_rosters
        WHERE attendance_evaluated_at IS NULL
           OR EXISTS (
             SELECT 1 FROM public.booth_slots bs
             WHERE bs.weekly_roster_id = weekly_rosters.id
               AND bs.status NOT IN ('COMPLETED', 'TEMPORARILY_CLOSED')
           )
        ORDER BY week_start_date ASC
        FOR UPDATE OF weekly_rosters
        """
    )
    rosters = cur.fetchall()

    for roster in rosters:
        w: date = roster["week_start_date"]
        snapshot_at = myt_empty_slot_snapshot_at(w)
        lock_at = myt_roster_lock_at(w)
        eval_at = myt_weekly_eval_at(w)

        cur.execute(
            """
            SELECT *
            FROM public.booth_slots
            WHERE weekly_roster_id = %s
            ORDER BY starts_at ASC
            FOR UPDATE
            """,
            (roster["id"],),
        )
        roster_slots = cur.fetchall()

        # Step A: Saturday 23:59 MYT empty-slot snapshot
        if now_myt >= snapshot_at and roster["empty_slots_at_lock"] is None:
            empty_count = min(6, sum(1 for s in roster_slots if s["collector_id"] is None))
            cur.execute(
                """
                UPDATE public.weekly_rosters
                SET empty_slots_at_lock = %s
                WHERE id = %s
                """,
                (empty_count, roster["id"]),
            )
            roster["empty_slots_at_lock"] = empty_count

        # Step B: Sunday 00:00 MYT roster lock
        if now_myt >= lock_at:
            if roster["locked_at"] is None:
                cur.execute(
                    "UPDATE public.weekly_rosters SET locked_at = %s WHERE id = %s",
                    (lock_at, roster["id"]),
                )
                roster["locked_at"] = lock_at

            for slot in roster_slots:
                if slot["status"] == "UNCLAIMED":
                    cur.execute(
                        """
                        UPDATE public.booth_slots
                        SET status = 'TEMPORARILY_CLOSED',
                            closed_reason = 'Unclaimed at roster lock',
                            paused_at = NULL,
                            completed_at = NULL,
                            active_checkin_code = NULL,
                            checkin_code_expires_at = NULL,
                            updated_at = %s
                        WHERE id = %s
                        """,
                        (lock_at, slot["id"]),
                    )
                    slot["status"] = "TEMPORARILY_CLOSED"
                    _cancel_bookings_for_booth_closure(cur, slot, venue_name, lock_at, email_jobs)

                elif slot["status"] == "PENDING_DROP":
                    cur.execute(
                        """
                        UPDATE public.slot_drop_requests
                        SET status = 'EXPIRED',
                            reviewed_by_admin_id = NULL,
                            reviewed_at = %s
                        WHERE booth_slot_id = %s
                          AND status = 'PENDING'
                        """,
                        (lock_at, slot["id"]),
                    )
                    cur.execute(
                        """
                        UPDATE public.booth_slots
                        SET status = 'CLAIMED',
                            updated_at = %s
                        WHERE id = %s
                        """,
                        (lock_at, slot["id"]),
                    )
                    slot["status"] = "CLAIMED"
                    log_audit(
                        cur,
                        actor_account_id=None,
                        actor_role="SYSTEM",
                        event_type="DROP_REJECTED",
                        target_entity_type="booth_slots",
                        target_entity_id=slot["id"],
                        target_record_code=slot["slot_code"],
                        reason="Roster lock",
                        created_at=lock_at,
                    )
                    create_notification(
                        cur,
                        recipient_account_id=slot["collector_id"],
                        notification_type="DROP_DECISION",
                        category="SCHEDULE_COMPLIANCE",
                        title="Drop request declined at roster lock",
                        message=f"Drop request declined at roster lock · {slot['slot_code']}",
                        target_url=f"/collector/schedule/{slot['slot_code']}",
                        ref_id=slot["slot_code"],
                        created_at=lock_at,
                    )

            # Step C: Per-slot T-30 / T+15 no-show auto-close & T+2h auto-completion
            for slot in roster_slots:
                collector_id = slot["collector_id"]
                if collector_id is None:
                    continue

                if slot["status"] in ("CLAIMED", "CONFIRMED"):
                    emergency = slot["status"] == "CLAIMED" and is_emergency_backup_slot(cur, slot)
                    offset = timedelta(minutes=15) if (slot["status"] == "CONFIRMED" or emergency) else timedelta(minutes=-30)
                    deadline = to_myt(slot["starts_at"]) + offset

                    if now_myt >= deadline:
                        cur.execute(
                            """
                            SELECT 1
                            FROM public.staff_ops_ledger_entries
                            WHERE staff_account_id = %s
                              AND booth_slot_id = %s
                              AND entry_type = 'NO_SHOW_PENALTY'
                            LIMIT 1
                            """,
                            (collector_id, slot["id"]),
                        )
                        already_penalized = cur.fetchone() is not None

                        cur.execute(
                            """
                            UPDATE public.booth_slots
                            SET status = 'TEMPORARILY_CLOSED',
                                closed_reason = 'Collector no-show',
                                paused_at = NULL,
                                completed_at = NULL,
                                active_checkin_code = NULL,
                                checkin_code_expires_at = NULL,
                                updated_at = %s
                            WHERE id = %s
                            """,
                            (deadline, slot["id"]),
                        )
                        slot["status"] = "TEMPORARILY_CLOSED"
                        _cancel_bookings_for_booth_closure(cur, slot, venue_name, deadline, email_jobs)

                        if not already_penalized:
                            cur.execute(
                                """
                                SELECT sp.deposit_stake_pts, a.account_code
                                FROM public.staff_profiles sp
                                JOIN public.accounts a ON a.id = sp.account_id
                                WHERE sp.account_id = %s
                                FOR UPDATE OF sp
                                """,
                                (collector_id,),
                            )
                            staff = cur.fetchone()
                            if staff is not None:
                                current_stake = int(staff["deposit_stake_pts"] or 0)
                                penalty = min(current_stake, int(settings["collector_no_show_stake_penalty"]))
                                new_stake = current_stake - penalty

                                cur.execute(
                                    """
                                    UPDATE public.staff_profiles
                                    SET deposit_stake_pts = %s,
                                        updated_at = %s
                                    WHERE account_id = %s
                                    """,
                                    (new_stake, deadline, collector_id),
                                )
                                cur.execute(
                                    """
                                    INSERT INTO public.staff_ops_ledger_entries (
                                      staff_account_id,
                                      debit_account,
                                      credit_account,
                                      entry_type,
                                      amount,
                                      booth_slot_id,
                                      note,
                                      created_at
                                    )
                                    VALUES (%s, 'COLLECTOR_DEPOSIT_STAKE', 'SYSTEM_OPS_POOL', 'NO_SHOW_PENALTY', %s, %s, 'NO_SHOW_PENALTY', %s)
                                    """,
                                    (collector_id, Decimal(penalty), slot["id"], deadline),
                                )
                                log_audit(
                                    cur,
                                    actor_account_id=None,
                                    actor_role="SYSTEM",
                                    event_type="NO_SHOW",
                                    target_entity_type="booth_slots",
                                    target_entity_id=slot["id"],
                                    target_record_code=slot["slot_code"],
                                    reason=f"Collector {staff['account_code']} missed opening deadline",
                                    before_data={"deposit_stake_pts": current_stake},
                                    after_data={
                                        "deposit_stake_pts": new_stake,
                                        "penalty": penalty,
                                        "collector_id": str(collector_id),
                                    },
                                    created_at=deadline,
                                )
                                log_audit(
                                    cur,
                                    actor_account_id=None,
                                    actor_role="SYSTEM",
                                    event_type="BOOTH_AUTO_CLOSED",
                                    target_entity_type="booth_slots",
                                    target_entity_id=slot["id"],
                                    target_record_code=slot["slot_code"],
                                    created_at=deadline,
                                )
                                notify_active_admins(
                                    cur,
                                    notification_type="BOOTH_CLOSED_ALERT",
                                    category="SCHEDULE_COMPLIANCE",
                                    title="Booth auto-closed",
                                    message=f"Booth auto-closed · {slot['slot_code']}",
                                    target_url=f"/admin/schedule/{slot['slot_code']}",
                                    ref_id=slot["slot_code"],
                                    created_at=deadline,
                                )

                elif slot["status"] in ("OPEN", "PAUSED"):
                    ends_at = to_myt(slot["ends_at"])
                    if now_myt >= ends_at:
                        cur.execute(
                            """
                            SELECT COUNT(*) AS cnt
                            FROM public.queue_tickets
                            WHERE booth_slot_id = %s
                              AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING')
                            """,
                            (slot["id"],),
                        )
                        if int(cur.fetchone()["cnt"]) == 0:
                            complete_shift_and_settle_reward(
                                cur,
                                slot,
                                completed_at=ends_at,
                                settings=settings,
                            )

        # Step D: Sunday 23:59 MYT weekly empty-slot attendance penalty evaluation
        if now_myt >= eval_at and roster["attendance_evaluated_at"] is None:
            empty_slots = int(roster["empty_slots_at_lock"] or 0)
            cur.execute(
                """
                UPDATE public.weekly_rosters
                SET attendance_evaluated_at = %s
                WHERE id = %s
                """,
                (eval_at, roster["id"]),
            )
            roster["attendance_evaluated_at"] = eval_at

            if empty_slots > 0:
                grace_days = int(settings["collector_grace_days"])
                miss_penalty = Decimal(int(settings["collector_weekly_miss_penalty"]))
                prev_4w_start = w - timedelta(days=28)

                cur.execute(
                    """
                    SELECT a.id, a.account_code, a.created_at,
                           sp.activated_at, sp.ops_points_balance
                    FROM public.accounts a
                    JOIN public.staff_profiles sp ON sp.account_id = a.id
                    WHERE a.role = 'COLLECTOR'
                      AND a.status = 'ACTIVE'
                    ORDER BY a.id ASC
                    FOR UPDATE OF sp
                    """
                )
                collectors = cur.fetchall()
                for col in collectors:
                    col_id: UUID = col["id"]
                    active_since = to_myt(col["activated_at"] or col["created_at"])
                    if (eval_at - active_since) < timedelta(days=grace_days):
                        continue

                    # Exempt if Collector worked >= 1 COMPLETED shift in week w
                    cur.execute(
                        """
                        SELECT COUNT(*) AS cnt
                        FROM public.booth_slots
                        WHERE weekly_roster_id = %s
                          AND collector_id = %s
                          AND status = 'COMPLETED'
                        """,
                        (roster["id"], col_id),
                    )
                    if int(cur.fetchone()["cnt"]) > 0:
                        continue

                    # Exempt if Collector already received a NO_SHOW_PENALTY in week w
                    cur.execute(
                        """
                        SELECT 1
                        FROM public.staff_ops_ledger_entries le
                        JOIN public.booth_slots bs ON bs.id = le.booth_slot_id
                        WHERE le.staff_account_id = %s
                          AND bs.weekly_roster_id = %s
                          AND le.entry_type = 'NO_SHOW_PENALTY'
                        LIMIT 1
                        """,
                        (col_id, roster["id"]),
                    )
                    if cur.fetchone():
                        continue

                    # Exempt if Collector completed >= 3 shifts in the preceding 4 weeks
                    cur.execute(
                        """
                        SELECT COUNT(*) AS cnt
                        FROM public.booth_slots bs
                        JOIN public.weekly_rosters wr ON wr.id = bs.weekly_roster_id
                        WHERE bs.collector_id = %s
                          AND bs.status = 'COMPLETED'
                          AND wr.week_start_date >= %s
                          AND wr.week_start_date < %s
                        """,
                        (col_id, prev_4w_start, w),
                    )
                    if int(cur.fetchone()["cnt"]) >= 3:
                        continue

                    bal = Decimal(col["ops_points_balance"] or 0)
                    charged = min(miss_penalty, bal)
                    new_bal = bal - charged

                    cur.execute(
                        """
                        UPDATE public.staff_profiles
                        SET ops_points_balance = %s,
                            updated_at = %s
                        WHERE account_id = %s
                        """,
                        (new_bal, eval_at, col_id),
                    )
                    cur.execute(
                        """
                        INSERT INTO public.staff_ops_ledger_entries (
                          staff_account_id,
                          debit_account,
                          credit_account,
                          entry_type,
                          amount,
                          weekly_roster_id,
                          note,
                          created_at
                        )
                        VALUES (%s, 'STAFF_OPS_POINTS', 'SYSTEM_OPS_POOL', 'WEEKLY_MISS_PENALTY', %s, %s, 'WEEKLY_MISS_PENALTY', %s)
                        """,
                        (col_id, charged, roster["id"], eval_at),
                    )
                    log_audit(
                        cur,
                        actor_account_id=None,
                        actor_role="SYSTEM",
                        event_type="WEEKLY_MISS",
                        target_entity_type="weekly_rosters",
                        target_entity_id=roster["id"],
                        target_record_code=w.isoformat(),
                        before_data={"ops_points_balance": float(bal)},
                        after_data={
                            "collector_id": str(col_id),
                            "collector_code": col["account_code"],
                            "charged": float(charged),
                            "ops_points_balance": float(new_bal),
                        },
                        created_at=eval_at,
                    )

    return email_jobs


def run_deadlines_tx() -> list[dict[str, Any]]:
    """Run process_myt_deadlines in its own transaction and dispatch post-commit emails."""
    with db_tx() as cur:
        email_jobs = process_myt_deadlines(cur)
    for job in email_jobs:
        send_email(**job)
    return email_jobs
