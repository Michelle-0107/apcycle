from datetime import datetime, time, timedelta
import math
from typing import Any, Literal

from pydantic import StrictStr, field_validator

from app.core.auth import SessionActor
from app.core.config import get_settings
from app.core.errors import ApiError
from app.db.clock import MYT, myt_week_start, to_iso, to_myt
from app.schemas.common import OutputModel, StrictModel
from app.services.shared.deadlines import WEEKLY_SLOT_OFFSETS_HOURS, process_myt_deadlines


class ClockStatusOut(OutputModel):
    now: str
    isVirtual: bool
    offsetMs: int
    allowRewind: Literal[False] = False
    canReseed: Literal[False] = False


class ClockSetRequest(StrictModel):
    now: StrictStr

    @field_validator("now")
    @classmethod
    def _non_blank_now(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Choose a future time.")
        return trimmed


class ClockShiftRequest(StrictModel):
    deltaMs: int | float

    @field_validator("deltaMs", mode="before")
    @classmethod
    def _valid_delta(cls, value: Any) -> Any:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("Time must advance.")
        fval = float(value)
        if not math.isfinite(fval) or fval <= 0:
            raise ValueError("Time must advance.")
        return value


class ClockJumpRequest(StrictModel):
    target: Literal["SHIFT_OPEN", "SUN_LOCK"]


def ensure_virtual_clock_enabled() -> None:
    """Enforce server-side staging flag independently of frontend VITE_ENABLE_VIRTUAL_CLOCK."""
    if not get_settings().ENABLE_VIRTUAL_CLOCK:
        raise ApiError(404, "Virtual Clock is unavailable on this server.")


def _parse_iso_instant(raw: str) -> datetime:
    text = raw.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        raise ApiError(422, "Choose a valid ISO-8601 date and time with timezone offset.")
    if dt.tzinfo is None:
        raise ApiError(422, "Timestamp must include a timezone offset.")
    return dt.astimezone(MYT)


def _read_clock_row(cur: Any, *, for_update: bool = False) -> tuple[datetime, int, bool]:
    lock_sql = " FOR UPDATE" if for_update else ""
    cur.execute(
        f"""
        SELECT now() AS wall_now, offset_ms, is_virtual
        FROM public.virtual_clock_state
        WHERE singleton_guard = true
        {lock_sql}
        """
    )
    row = cur.fetchone()
    if row is None:
        raise RuntimeError("Singleton virtual_clock_state row is missing")
    wall_myt = to_myt(row["wall_now"])
    return wall_myt, int(row["offset_ms"]), bool(row["is_virtual"])


def _to_status_out(wall_myt: datetime, offset_ms: int, is_virtual: bool) -> ClockStatusOut:
    virtual_now = wall_myt + timedelta(milliseconds=offset_ms)
    return ClockStatusOut(
        now=to_iso(virtual_now) or "",
        isVirtual=is_virtual,
        offsetMs=offset_ms if is_virtual else 0,
        allowRewind=False,
        canReseed=False,
    )


def _staff_updater_id(actor: SessionActor):
    """virtual_clock_state.updated_by_admin_id FKs to staff_profiles(account_id)."""
    return actor.id if actor.role in ("ADMIN", "COLLECTOR", "TECHNICIAN") else None


def get_clock_status(cur: Any) -> ClockStatusOut:
    """GET /api/v3/clock/status"""
    wall_myt, offset_ms, is_virtual = _read_clock_row(cur, for_update=False)
    return _to_status_out(wall_myt, offset_ms, is_virtual)


def set_virtual_clock(
    cur: Any,
    actor: SessionActor,
    *,
    target_iso: str,
) -> tuple[ClockStatusOut, list[dict[str, Any]]]:
    """POST /api/v3/clock/set — Advance virtual clock forward to an explicit future instant."""
    target_myt = _parse_iso_instant(target_iso)
    wall_myt, cur_offset_ms, _is_virtual = _read_clock_row(cur, for_update=True)
    current_virtual = wall_myt + timedelta(milliseconds=cur_offset_ms)

    if target_myt < current_virtual:
        raise ApiError(422, "Choose a future time.")

    new_offset_ms = max(cur_offset_ms, math.ceil((target_myt - wall_myt).total_seconds() * 1000))
    cur.execute(
        """
        UPDATE public.virtual_clock_state
        SET offset_ms = %s,
            is_virtual = true,
            updated_by_admin_id = %s
        WHERE singleton_guard = true
        """,
        (new_offset_ms, _staff_updater_id(actor)),
    )
    email_jobs = process_myt_deadlines(cur)
    return _to_status_out(wall_myt, new_offset_ms, True), email_jobs


def shift_virtual_clock(
    cur: Any,
    actor: SessionActor,
    *,
    delta_ms: int | float,
) -> tuple[ClockStatusOut, list[dict[str, Any]]]:
    """POST /api/v3/clock/shift — Advance virtual clock strictly forward by positive deltaMs."""
    step_ms = math.ceil(float(delta_ms))
    if step_ms <= 0:
        raise ApiError(422, "Time must advance.")

    wall_myt, cur_offset_ms, _is_virtual = _read_clock_row(cur, for_update=True)
    new_offset_ms = cur_offset_ms + step_ms
    cur.execute(
        """
        UPDATE public.virtual_clock_state
        SET offset_ms = %s,
            is_virtual = true,
            updated_by_admin_id = %s
        WHERE singleton_guard = true
        """,
        (new_offset_ms, _staff_updater_id(actor)),
    )
    email_jobs = process_myt_deadlines(cur)
    return _to_status_out(wall_myt, new_offset_ms, True), email_jobs


def jump_virtual_clock(
    cur: Any,
    actor: SessionActor,
    *,
    target: Literal["SHIFT_OPEN", "SUN_LOCK"],
) -> tuple[ClockStatusOut, list[dict[str, Any]]]:
    """POST /api/v3/clock/jump — Jump strictly forward to next SHIFT_OPEN or Sunday 00:00 MYT SUN_LOCK."""
    wall_myt, cur_offset_ms, _is_virtual = _read_clock_row(cur, for_update=True)
    current_virtual = wall_myt + timedelta(milliseconds=cur_offset_ms)

    if target == "SUN_LOCK":
        this_mon = myt_week_start(current_virtual)
        upcoming_sun = datetime.combine(this_mon + timedelta(days=6), time(0, 0, 0), tzinfo=MYT)
        target_myt = upcoming_sun if current_virtual < upcoming_sun else (upcoming_sun + timedelta(days=7))
    else:
        # SHIFT_OPEN: earliest future CLAIMED/CONFIRMED/OPEN slot start strictly > current_virtual
        cur.execute(
            """
            SELECT starts_at
            FROM public.booth_slots
            WHERE status IN ('CLAIMED', 'CONFIRMED', 'OPEN')
              AND starts_at > %s
            ORDER BY starts_at ASC
            LIMIT 1
            """,
            (current_virtual,),
        )
        row = cur.fetchone()
        if row is not None:
            target_myt = to_myt(row["starts_at"])
        else:
            # Fallback to next standard Mon/Wed/Fri 09:00 or 15:00 MYT slot strictly > current_virtual
            this_mon_dt = datetime.combine(myt_week_start(current_virtual), time(0, 0, 0), tzinfo=MYT)
            target_myt = this_mon_dt + timedelta(days=7, hours=9)
            found = False
            for w in range(3):
                for off_h in WEEKLY_SLOT_OFFSETS_HOURS:
                    cand = this_mon_dt + timedelta(days=7 * w, hours=off_h)
                    if cand > current_virtual:
                        target_myt = cand
                        found = True
                        break
                if found:
                    break

    # Guarantee strictly forward jump (> current_virtual, matching httpApi.ts clockRequest check)
    new_offset_ms = max(cur_offset_ms + 1, math.ceil((target_myt - wall_myt).total_seconds() * 1000))
    cur.execute(
        """
        UPDATE public.virtual_clock_state
        SET offset_ms = %s,
            is_virtual = true,
            updated_by_admin_id = %s
        WHERE singleton_guard = true
        """,
        (new_offset_ms, _staff_updater_id(actor)),
    )
    email_jobs = process_myt_deadlines(cur)
    return _to_status_out(wall_myt, new_offset_ms, True), email_jobs


def reset_virtual_clock(cur: Any, actor: SessionActor) -> ClockStatusOut:
    """POST /api/v3/clock/reset — Allowed ONLY when virtual clock is not ahead of real wall time."""
    wall_myt, cur_offset_ms, _is_virtual = _read_clock_row(cur, for_update=True)
    if cur_offset_ms > 0:
        raise ApiError(422, "Cannot safely return to real time.")

    cur.execute(
        """
        UPDATE public.virtual_clock_state
        SET offset_ms = 0,
            is_virtual = false,
            updated_by_admin_id = %s
        WHERE singleton_guard = true
        """,
        (_staff_updater_id(actor),),
    )
    return _to_status_out(wall_myt, 0, False)
