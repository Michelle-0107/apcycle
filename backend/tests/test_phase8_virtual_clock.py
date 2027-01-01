from datetime import datetime, timedelta
from uuid import uuid4

from app.core.config import get_settings
from app.db.clock import MYT, to_iso
from app.services.shared import clock_service
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
    future_monday_myt,
    temporary_auth_user,
)


def test_virtual_clock_endpoints_guards_forward_only_and_jumps(isolated_api, monkeypatch):
    client, cur = isolated_api
    # Isolate from any active virtual clock offset left in the shared dev DB (rolls back automatically)
    cur.execute(
        """
        UPDATE public.virtual_clock_state
        SET offset_ms = 0, is_virtual = false, updated_by_admin_id = NULL
        WHERE singleton_guard = true
        """
    )

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Clock", email=f"cclk.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="COLLECTOR", full_name="Deact Clock", email=f"dclk.{uuid4().hex[:6]}@gmail.com", status="DEACTIVATED") as deact,
    ):
        # Signed out -> 403; deactivated -> 403
        assert client.get("/api/v3/clock/status").status_code == 403
        assert client.get("/api/v3/clock/status", cookies=auth_cookies_for(deact.id)).status_code == 403

        # When ENABLE_VIRTUAL_CLOCK is disabled -> 404
        monkeypatch.setattr(clock_service, "get_settings", lambda: type("S", (), {"ENABLE_VIRTUAL_CLOCK": False})())
        assert client.get("/api/v3/clock/status", cookies=auth_cookies_for(col.id)).status_code == 404

        # Re-enable
        monkeypatch.setattr(clock_service, "get_settings", get_settings)

        # Initial status -> allowRewind=False, canReseed=False
        r0 = client.get("/api/v3/clock/status", cookies=auth_cookies_for(col.id))
        assert r0.status_code == 200
        s0 = r0.json()
        assert s0["allowRewind"] is False
        assert s0["canReseed"] is False
        assert s0["isVirtual"] is False
        assert s0["offsetMs"] == 0

        # Reset at offset 0 succeeds cleanly
        assert client.post("/api/v3/clock/reset", cookies=auth_cookies_for(col.id)).status_code == 200

        # Non-positive / invalid shifts -> 422
        for bad_delta in (0, -1000, True, "60000"):
            assert (
                client.post(
                    "/api/v3/clock/shift",
                    json={"deltaMs": bad_delta},
                    cookies=auth_cookies_for(col.id),
                ).status_code
                == 422
            )

        # Shift forward by +60s -> isVirtual=True, offsetMs >= 60_000
        r1 = client.post(
            "/api/v3/clock/shift",
            json={"deltaMs": 60_000},
            cookies=auth_cookies_for(col.id),
        )
        assert r1.status_code == 200
        s1 = r1.json()
        assert s1["isVirtual"] is True
        assert s1["offsetMs"] >= 60_000

        # Reset while virtual clock is ahead -> rejected with 422!
        assert client.post("/api/v3/clock/reset", cookies=auth_cookies_for(col.id)).status_code == 422

        # Set to a past instant -> rejected with 422!
        past_iso = to_iso(datetime.fromisoformat(s1["now"]) - timedelta(minutes=5))
        assert (
            client.post(
                "/api/v3/clock/set",
                json={"now": past_iso},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 422
        )

        # Set to a future instant (+2 hours) -> succeeds!
        future_dt = datetime.fromisoformat(s1["now"]).astimezone(MYT) + timedelta(hours=2)
        r2 = client.post(
            "/api/v3/clock/set",
            json={"now": to_iso(future_dt)},
            cookies=auth_cookies_for(col.id),
        )
        assert r2.status_code == 200
        assert datetime.fromisoformat(r2.json()["now"]) >= future_dt

        # Jump SUN_LOCK -> lands on upcoming Sunday 00:00 MYT strictly > current time
        r_sun = client.post(
            "/api/v3/clock/jump",
            json={"target": "SUN_LOCK"},
            cookies=auth_cookies_for(col.id),
        )
        assert r_sun.status_code == 200
        sun_dt = datetime.fromisoformat(r_sun.json()["now"]).astimezone(MYT)
        assert sun_dt.weekday() == 6 and sun_dt.hour == 0 and sun_dt.minute == 0

        # Seed a future CONFIRMED slot and jump SHIFT_OPEN -> lands right at slot start!
        fut_mon = future_monday_myt(cur, weeks_ahead=56)
        _, slots = ensure_weekly_roster_and_slots(cur, fut_mon.date())
        cur.execute(
            """
            UPDATE public.booth_slots
            SET collector_id = %s,
                status = 'CONFIRMED',
                confirmed_opening_at = public.app_now(),
                completed_at = NULL,
                paused_at = NULL,
                closed_reason = NULL
            WHERE id = %s
            """,
            (col.id, slots[0]["id"]),
        )
        r_open = client.post(
            "/api/v3/clock/jump",
            json={"target": "SHIFT_OPEN"},
            cookies=auth_cookies_for(col.id),
        )
        assert r_open.status_code == 200
        open_dt = datetime.fromisoformat(r_open.json()["now"]).astimezone(MYT)
        assert open_dt > sun_dt
        assert open_dt.hour in (9, 15) and open_dt.minute == 0


def test_sun_lock_jump_auto_creates_and_locks_missing_weekly_slots(isolated_api):
    """Regression test for teammate Bug #3:
    Jumping to Sunday 00:00 MYT via SUN_LOCK must create missing current/next week rosters
    BEFORE lock evaluation so unclaimed slots immediately transition to TEMPORARILY_CLOSED.
    """
    client, cur = isolated_api
    # Jump far ahead to a week that has NOT been pre-created in weekly_rosters yet
    target_mon = future_monday_myt(cur, weeks_ahead=60)
    sat_before = target_mon - timedelta(days=1, minutes=5)  # Sat 23:55 MYT before Sun 00:00 lock

    with temporary_auth_user(
        cur,
        role="CAMPUS_USER",
        full_name="Sun Lock Watcher",
        email=f"sunlock.{uuid4().hex[:6]}@mail.apu.edu.my",
    ) as stu:
        # Move clock to Sat 23:55 MYT via /clock/set, then ensure target_mon has no roster yet
        r_set = client.post(
            "/api/v3/clock/set",
            json={"now": to_iso(sat_before)},
            cookies=auth_cookies_for(stu.id),
        )
        assert r_set.status_code == 200

        # Delete target_mon roster if /clock/set just created it as cur_week + 7 days so we test
        # jumping directly onto Sunday 00:00 MYT when the roster does not exist yet!
        cur.execute("DELETE FROM public.booth_slots WHERE weekly_roster_id IN (SELECT id FROM public.weekly_rosters WHERE week_start_date = %s)", (target_mon.date(),))
        cur.execute("DELETE FROM public.weekly_rosters WHERE week_start_date = %s", (target_mon.date(),))

        r_jump = client.post(
            "/api/v3/clock/jump",
            json={"target": "SUN_LOCK"},
            cookies=auth_cookies_for(stu.id),
        )
        assert r_jump.status_code == 200
        sun_dt = datetime.fromisoformat(r_jump.json()["now"]).astimezone(MYT)
        assert sun_dt.weekday() == 6 and sun_dt.hour == 0 and sun_dt.minute == 0
        assert (sun_dt + timedelta(days=1)).date() == target_mon.date()

        # Verify roster & all 6 slots were created AND immediately locked to TEMPORARILY_CLOSED!
        cur.execute(
            "SELECT id, empty_slots_at_lock, locked_at FROM public.weekly_rosters WHERE week_start_date = %s",
            (target_mon.date(),),
        )
        roster = cur.fetchone()
        assert roster is not None
        assert roster["empty_slots_at_lock"] == 6
        assert roster["locked_at"] is not None

        cur.execute(
            "SELECT status::text AS status FROM public.booth_slots WHERE weekly_roster_id = %s",
            (roster["id"],),
        )
        statuses = [row["status"] for row in cur.fetchall()]
        assert len(statuses) == 6
        assert all(s == "TEMPORARILY_CLOSED" for s in statuses)

        # And GET /api/v3/shared/dashboard reflects those 6 slots as TEMPORARILY_CLOSED (never UNCLAIMED!)
        d_stu = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(stu.id))
        assert d_stu.status_code == 200
        target_week_iso = to_iso(target_mon)
        dash_week_slots = [s for s in d_stu.json()["slots"] if s["week"] == target_week_iso]
        assert len(dash_week_slots) == 6
        assert all(s["status"] == "TEMPORARILY_CLOSED" for s in dash_week_slots)


def test_ensure_weekly_roster_and_slots_burns_zero_sequence_numbers_on_existing_weeks(isolated_api):
    """Repeated ensure_weekly_roster_and_slots / dashboard calls must not burn seq_booth_slot_code."""
    client, cur = isolated_api
    target_mon = future_monday_myt(cur, weeks_ahead=64)
    set_time = target_mon + timedelta(hours=10)

    with temporary_auth_user(
        cur,
        role="CAMPUS_USER",
        full_name="Seq Check Student",
        email=f"seqchk.{uuid4().hex[:6]}@mail.apu.edu.my",
    ) as stu:
        # First call advances clock & ensures cur_week + next_week slots exist
        assert (
            client.post(
                "/api/v3/clock/set",
                json={"now": to_iso(set_time)},
                cookies=auth_cookies_for(stu.id),
            ).status_code
            == 200
        )

        cur.execute("SELECT last_value FROM public.seq_booth_slot_code")
        seq_before = cur.fetchone()["last_value"]

        # Repeated calls on already-existing weeks must burn ZERO sequence numbers!
        ensure_weekly_roster_and_slots(cur, target_mon.date())
        ensure_weekly_roster_and_slots(cur, (target_mon + timedelta(days=7)).date())
        assert client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(stu.id)).status_code == 200
        assert client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(stu.id)).status_code == 200

        cur.execute("SELECT last_value FROM public.seq_booth_slot_code")
        seq_after = cur.fetchone()["last_value"]
        assert seq_after == seq_before
