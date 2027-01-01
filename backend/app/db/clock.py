from datetime import date, datetime, time, timedelta, timezone
from typing import Any

# Malaysia Time (Asia/Kuala_Lumpur) is fixed UTC+8 with no DST.
MYT = timezone(timedelta(hours=8))
QUEUE_COOLDOWN_SECONDS = 300
QUEUE_COOLDOWN_MS = 300_000
SKIP_LOCK_MS = 60_000
CHECKIN_CODE_ROTATION_SECONDS = 45
PENDING_PHOTO_TTL_HOURS = 24


def app_now(cur: Any) -> datetime:
    """Return authoritative MYT-aware timestamp via public.app_now() (Virtual Clock aware)."""
    cur.execute("SELECT public.app_now() AS now")
    row = cur.fetchone()
    dt: datetime = row["now"] if isinstance(row, dict) else row[0]
    return dt.astimezone(MYT)


def to_myt(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).astimezone(MYT)
    return dt.astimezone(MYT)


def to_iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    myt_dt = to_myt(dt)
    # Keep millisecond precision when non-zero; clean seconds otherwise — matches httpApi.ts instant()
    if myt_dt.microsecond:
        return myt_dt.isoformat(timespec="milliseconds")
    return myt_dt.isoformat(timespec="seconds")


def myt_week_start(dt: datetime) -> date:
    """Monday date of the MYT week containing dt."""
    d = to_myt(dt).date()
    return d - timedelta(days=d.weekday())


def myt_empty_slot_snapshot_at(week_start: date) -> datetime:
    """Saturday 23:59 MYT immediately before week_start (Monday)."""
    sat = week_start - timedelta(days=2)
    return datetime.combine(sat, time(23, 59, 0), tzinfo=MYT)


def myt_roster_lock_at(week_start: date) -> datetime:
    """Sunday 00:00 MYT immediately before week_start (Monday)."""
    sun = week_start - timedelta(days=1)
    return datetime.combine(sun, time(0, 0, 0), tzinfo=MYT)


def myt_weekly_eval_at(week_start: date) -> datetime:
    """Sunday 23:59 MYT at the end of week_start's week."""
    sun = week_start + timedelta(days=6)
    return datetime.combine(sun, time(23, 59, 0), tzinfo=MYT)


def myt_booking_cutoff_at(slot_starts_at: datetime) -> datetime:
    """Strict 23:59 MYT the calendar night before the booked slot."""
    prev_day = to_myt(slot_starts_at).date() - timedelta(days=1)
    return datetime.combine(prev_day, time(23, 59, 0), tzinfo=MYT)


def before_booking_cutoff(now_dt: datetime, slot_starts_at: datetime) -> bool:
    return to_myt(now_dt) < myt_booking_cutoff_at(slot_starts_at)


def claim_limit(deposit_stake_pts: int | None) -> int:
    """Dynamic weekly slot claim cap: min(3, floor(deposit_stake_pts / 25))."""
    if deposit_stake_pts is None or deposit_stake_pts < 25:
        return 0
    return min(3, deposit_stake_pts // 25)
