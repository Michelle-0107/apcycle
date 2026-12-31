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
        fut_mon = future_monday_myt(cur, weeks_ahead=4)
        _, slots = ensure_weekly_roster_and_slots(cur, fut_mon.date())
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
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
