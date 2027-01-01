"""Shared Auth failure paths. All provider responses are local test doubles."""
import re
from unittest.mock import Mock
from uuid import uuid4

import httpx
import pytest
from psycopg.types.json import Jsonb

from app.core.config import get_settings
from app.services.shared import auth_service
from tests.conftest import auth_cookies_for, temporary_auth_user


@pytest.fixture(autouse=True)
def isolate_deadline_mail(monkeypatch):
    # Login and clock changes can also trigger unrelated closure notifications.
    monkeypatch.setattr("app.routers.clock.send_email", lambda **kwargs: True)
    monkeypatch.setattr("app.services.shared.deadlines.send_email", lambda **kwargs: True)


@pytest.mark.parametrize("upstream,expected", [
    (400, 403), (429, 502), (503, 502), (401, 502), ("timeout", 502),
])
def test_login_error_mapping(isolated_api, monkeypatch, upstream, expected):
    client, cur = isolated_api
    monkeypatch.setattr(get_settings(), "SUPABASE_ANON_KEY", "fixture")
    response = Mock()
    if upstream == "timeout":
        response.side_effect = httpx.ReadTimeout("fixture")
    else:
        response.return_value = httpx.Response(upstream, text="private upstream detail")
    monkeypatch.setattr(httpx, "post", response)
    with temporary_auth_user(cur, role="ADMIN", full_name="Fixture", email=f"{uuid4()}@example.org") as admin:
        result = client.post("/api/v3/auth/login", json={"identity": admin.email, "password": "Fixture123!"})
        assert result.status_code == expected
        assert get_settings().SESSION_COOKIE_NAME not in result.cookies
        assert "private upstream detail" not in result.text
        assert ("rate limited" in result.json()["message"]) == (upstream == 429)
        response.assert_called_once()


@pytest.mark.parametrize("role", ["ADMIN", "COLLECTOR", "TECHNICIAN"])
def test_deactivated_sessions(isolated_api, monkeypatch, role):
    client, cur = isolated_api
    monkeypatch.setattr(auth_service, "supabase_verify_password", lambda *_: True)
    with temporary_auth_user(cur, role=role, status="DEACTIVATED", full_name="Former",
                             email=f"{uuid4()}@example.org") as staff:
        login = client.post("/api/v3/auth/login", json={"identity": staff.email, "password": "Fixture123!"})
        cookie = get_settings().SESSION_COOKIE_NAME
        client.cookies.update(auth_cookies_for(staff.id))
        dashboard = client.get("/api/v3/shared/dashboard")
        session = client.get("/api/v3/auth/session")
        assert session.status_code == 200
        if role == "ADMIN":
            assert login.status_code == 403 and cookie not in login.cookies
            assert dashboard.status_code == 403 and session.json() is None
            assert "Max-Age=0" in session.headers["set-cookie"]
        else:
            assert login.status_code == 200 and session.json()["status"] == "DEACTIVATED"
            assert dashboard.status_code == 200 and dashboard.json()["settings"] is None


def test_verification_delivery_failure_and_retry(isolated_api, monkeypatch):
    client, cur = isolated_api
    address = f"{uuid4()}@mail.apu.edu.my"

    def provision(**kwargs):
        cur.execute("""INSERT INTO auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
                       VALUES (%s,%s,%s,%s)""", (uuid4(), address, Jsonb({
                           "signup_type": kwargs["signup_type"], "full_name": kwargs["full_name"]
                       }), Jsonb(kwargs["app_metadata"])))

    send = Mock(side_effect=[False, False, True])
    monkeypatch.setattr(auth_service, "supabase_admin_create_user", provision)
    monkeypatch.setattr(auth_service, "send_email", send)
    register = client.post("/api/v3/auth/register", json={
        "name": "Demo User", "email": address, "password": "Fixture123!"})
    assert register.status_code == 502 and "Resend Verification Email" in register.text
    resend = "/api/v3/auth/resendVerification"
    assert client.post(resend, json={"email": address}).status_code == 502
    assert client.post(resend, json={"email": address}).json() == {"email": address}
    code = re.search(r"<strong>([A-Z0-9]{8})</strong>", send.call_args.kwargs["html_body"])[1]
    assert client.post("/api/v3/auth/verifyEmail", json={"email": address, "token": code}).status_code == 200


@pytest.mark.parametrize("failure", [403, 503, "timeout"])
def test_recovery_delivery_keeps_uniform_response(isolated_api, monkeypatch, caplog, failure):
    client, cur = isolated_api
    monkeypatch.setattr(get_settings(), "RESEND_API_KEY", "fixture")
    monkeypatch.setattr(get_settings(), "EMAIL_FROM", "test@example.org")
    post = Mock()
    if failure == "timeout":
        post.side_effect = httpx.ReadTimeout("private upstream detail")
    else:
        post.return_value = httpx.Response(failure, text="private upstream detail")
    monkeypatch.setattr(httpx, "post", post)
    with temporary_auth_user(cur, role="ADMIN", full_name="Demo", email=f"{uuid4()}@example.org") as actor:
        for address in (f"{uuid4()}@example.org", actor.email):
            result = client.post("/api/v3/auth/recover", json={"email": address})
            assert result.status_code == 200 and result.json() == {"email": address}
            if address != actor.email:
                post.assert_not_called()
        assert post.call_count == (1 if failure == 403 else 2)
        assert len({c.kwargs["headers"]["Idempotency-Key"] for c in post.call_args_list}) == 1
        assert len({c.kwargs["json"]["html"] for c in post.call_args_list}) == 1
        assert "Password recovery email delivery failed" in caplog.text
        assert "private upstream detail" not in caplog.text and actor.email not in caplog.text


def test_recovery_retry_succeeds_without_duplicate_challenge(isolated_api, monkeypatch, caplog):
    client, cur = isolated_api
    monkeypatch.setattr(get_settings(), "RESEND_API_KEY", "fixture")
    monkeypatch.setattr(get_settings(), "EMAIL_FROM", "test@example.org")
    post = Mock(side_effect=[httpx.Response(503), httpx.Response(200, json={"id": str(uuid4())})])
    monkeypatch.setattr(httpx, "post", post)
    with temporary_auth_user(cur, role="ADMIN", full_name="Demo", email=f"{uuid4()}@example.org") as actor:
        result = client.post("/api/v3/auth/recover", json={"email": actor.email})
        assert result.json() == {"email": actor.email}
        assert post.call_count == 2 and post.call_args_list[0] == post.call_args_list[1]
        assert "Password recovery email delivery failed" not in caplog.text


def test_active_campus_demo_clock_preserved(isolated_api, monkeypatch):
    client, cur = isolated_api
    settings = get_settings()
    with temporary_auth_user(cur, role="CAMPUS_USER", full_name="Demo",
                             email=f"{uuid4()}@mail.apu.edu.my") as campus:
        client.cookies.update(auth_cookies_for(campus.id))
        monkeypatch.setattr(settings, "ENABLE_VIRTUAL_CLOCK", True)
        before = client.get("/api/v3/clock/status").json()
        response = client.post("/api/v3/clock/shift", json={"deltaMs": 60000})
        assert response.status_code == 200
        assert response.json()["offsetMs"] == before["offsetMs"] + 60000
        monkeypatch.setattr(settings, "ENABLE_VIRTUAL_CLOCK", False)
        assert client.get("/api/v3/clock/status").status_code == 404
