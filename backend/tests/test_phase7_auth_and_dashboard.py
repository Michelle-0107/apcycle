from datetime import timedelta
import json
from uuid import UUID, uuid4

from app.core import r2
from app.core.audit import create_notification
from app.core.config import get_settings
from app.services.shared import auth_service
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
    create_priority_booking,
    future_monday_myt,
    set_test_clock,
    temporary_auth_user,
)


def _owned_photo(actor_id: UUID) -> str:
    key = f"evidence/{actor_id}/{uuid4().hex}.png"
    r2.register_uploaded_object(key, mime_type="image/png", size_bytes=12345, uploader_id=actor_id)
    return f"{get_settings().r2_public_base}/{key}"


def test_live_supabase_auth_gotrue_password_roundtrip():
    """Verify real live Supabase Auth GoTrue create -> verify password -> change password -> delete."""
    email = f"gotrue.smoke.{uuid4().hex[:10]}@gmail.com"
    uid = auth_service.supabase_admin_create_user(
        email=email,
        password="InitialPassword123!",
        full_name="Smoke Test",
        signup_type="AUTH_SMOKE_TEST",  # does NOT trigger Campus User provisioning in public.accounts
        email_confirm=True,
        app_metadata={"smoke": True},
    )
    try:
        assert auth_service.supabase_verify_password(email, "InitialPassword123!") is True
        assert auth_service.supabase_verify_password(email, "WrongPassword999!") is False

        auth_service.supabase_admin_update_user(uid, password="UpdatedPassword456!")
        assert auth_service.supabase_verify_password(email, "InitialPassword123!") is False
        assert auth_service.supabase_verify_password(email, "UpdatedPassword456!") is True
    finally:
        auth_service.supabase_admin_delete_user(uid)


def test_auth_full_lifecycle_register_verify_login_recover_activate_and_guards(isolated_api, monkeypatch):
    client, cur = isolated_api
    passwords: dict[str, str] = {}
    sent_emails: list[dict] = []

    def fake_send_email(**kwargs):
        sent_emails.append(kwargs)
        return True

    def fake_create_user(*, email, password, full_name, signup_type, app_metadata, email_confirm=False):
        uid = uuid4()
        cur.execute(
            """
            INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
            VALUES (%s, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', %s, '', %s, %s::jsonb, %s::jsonb, now(), now())
            """,
            (
                uid,
                email.lower(),
                None,
                json.dumps(app_metadata),
                json.dumps({"signup_type": signup_type, "full_name": full_name}),
            ),
        )
        passwords[email.lower()] = password
        return uid

    def fake_verify_password(email, password):
        return passwords.get(email.lower()) == password

    def fake_update_user(user_id, *, password=None, email_confirm=None, app_metadata=None):
        cur.execute("SELECT email FROM auth.users WHERE id = %s", (user_id,))
        row = cur.fetchone()
        if row and password is not None:
            passwords[row["email"].lower()] = password

    monkeypatch.setattr(auth_service, "send_email", fake_send_email)
    monkeypatch.setattr(auth_service, "supabase_admin_create_user", fake_create_user)
    monkeypatch.setattr(auth_service, "supabase_verify_password", fake_verify_password)
    monkeypatch.setattr(auth_service, "supabase_admin_update_user", fake_update_user)

    # 1. Signed-out session MUST return 200 null (never 403/401!)
    r_sess0 = client.get("/api/v3/auth/session")
    assert r_sess0.status_code == 200
    assert r_sess0.json() is None

    # 2. Campus User self-registration rejects non-APU email (422)
    assert (
        client.post(
            "/api/v3/auth/register",
            json={"name": "External Person", "email": "person@gmail.com", "password": "Password123!"},
        ).status_code
        == 422
    )

    # 3. Valid Campus User registration (@mail.apu.edu.my) -> 200 { email }, sends SIGNUP_VERIFICATION
    stu_email = f"student.{uuid4().hex[:8]}@mail.apu.edu.my"
    r_reg = client.post(
        "/api/v3/auth/register",
        json={"name": "Aisyah Student", "email": stu_email, "password": "Password123!"},
    )
    assert r_reg.status_code == 200
    assert r_reg.json() == {"email": stu_email}
    assert len(sent_emails) == 1 and sent_emails[-1]["purpose"] == "SIGNUP_VERIFICATION"

    # Duplicate register before verify -> 409
    assert (
        client.post(
            "/api/v3/auth/register",
            json={"name": "Aisyah Duplicate", "email": stu_email, "password": "Password123!"},
        ).status_code
        == 409
    )

    # Extract 8-char code from email HTML & test resend invalidates old code!
    import re
    old_code = re.search(r"<strong>([A-Z0-9]{8})</strong>", sent_emails[-1]["html_body"]).group(1)
    assert client.post("/api/v3/auth/resendVerification", json={"email": stu_email}).status_code == 200
    new_code = re.search(r"<strong>([A-Z0-9]{8})</strong>", sent_emails[-1]["html_body"]).group(1)
    assert old_code != new_code

    # Old code rejected (403)
    assert client.post("/api/v3/auth/verifyEmail", json={"email": stu_email, "token": old_code}).status_code == 403

    # New code verifies email -> trigger creates public.accounts (ACC-YYYY-XXXXXX) + sets session cookie!
    r_ver = client.post("/api/v3/auth/verifyEmail", json={"email": stu_email, "token": new_code})
    assert r_ver.status_code == 200
    acc = r_ver.json()
    assert acc["role"] == "CAMPUS_USER"
    assert acc["status"] == "ACTIVE"
    assert acc["verified"] is True
    assert acc["accountCode"].startswith("ACC-")
    assert acc["strikeCount"] == 0
    assert get_settings().SESSION_COOKIE_NAME in r_ver.cookies

    # Session check with cookie returns the authenticated Account
    r_sess1 = client.get("/api/v3/auth/session", cookies=r_ver.cookies)
    assert r_sess1.status_code == 200
    assert r_sess1.json()["accountCode"] == acc["accountCode"]

    # Strict email-only login: rejects ACC-YYYY-XXXXXX, TP IDs, and internal UUID with 403!
    for bad_identity in (acc["accountCode"], "TP068419", acc["id"]):
        assert (
            client.post(
                "/api/v3/auth/login",
                json={"identity": bad_identity, "password": "Password123!"},
            ).status_code
            == 403
        )

    # Logout clears cookie (204)
    assert client.post("/api/v3/auth/logout").status_code == 204

    # Login with registered email + password succeeds (200) + sets session cookie
    r_login = client.post(
        "/api/v3/auth/login",
        json={"identity": stu_email.upper(), "password": "Password123!", "remember": True},
    )
    assert r_login.status_code == 200
    assert r_login.json()["email"] == stu_email

    # Password recovery + reset
    assert client.post("/api/v3/auth/recover", json={"email": "unknown@gmail.com"}).status_code == 200  # no leak!
    assert client.post("/api/v3/auth/recover", json={"email": stu_email}).status_code == 200
    reset_code = re.search(r"<strong>([A-Z0-9]{8})</strong>", sent_emails[-1]["html_body"]).group(1)
    assert (
        client.post(
            "/api/v3/auth/resetPassword",
            json={"email": stu_email, "token": reset_code, "password": "NewPassword789!"},
        ).status_code
        == 204
    )
    assert client.post("/api/v3/auth/login", json={"identity": stu_email, "password": "Password123!"}).status_code == 403
    assert client.post("/api/v3/auth/login", json={"identity": stu_email, "password": "NewPassword789!"}).status_code == 200

    # Banned user login MUST return 403 with code ACCOUNT_BANNED
    cur.execute("UPDATE public.accounts SET status = 'BANNED' WHERE id = %s", (UUID(acc["id"]),))
    r_ban = client.post("/api/v3/auth/login", json={"identity": stu_email, "password": "NewPassword789!"})
    assert r_ban.status_code == 403
    assert r_ban.json()["code"] == "ACCOUNT_BANNED"

    # Staff 24-hour invite activation (any valid personal email allowed!)
    invite_email = f"invited.col.{uuid4().hex[:6]}@gmail.com"
    invite_token = "INV12345"
    with temporary_auth_user(
        cur,
        role="COLLECTOR",
        full_name="Invited Collector",
        email=invite_email,
        status="INVITED",
        email_verified=False,
    ) as inv_col:
        cur.execute(
            """
            UPDATE auth.users
            SET raw_app_meta_data = %s::jsonb
            WHERE id = %s
            """,
            (json.dumps({"invite_token_hash": auth_service._hash_token(invite_token)}), inv_col.id),
        )
        cur.execute(
            """
            UPDATE public.staff_profiles
            SET invite_sent_at = public.app_now(),
                invite_expires_at = public.app_now() + INTERVAL '24 hours',
                activated_at = NULL
            WHERE account_id = %s
            """,
            (inv_col.id,),
        )
        r_act = client.post(
            "/api/v3/auth/activate",
            json={"email": invite_email, "token": invite_token, "password": "StaffPassword123!"},
        )
        assert r_act.status_code == 200
        act_body = r_act.json()
        assert act_body["role"] == "COLLECTOR"
        assert act_body["status"] == "ACTIVE"
        assert act_body["depositStakePts"] == 75
        assert act_body["opsPointsBalance"] == 0.0
        assert get_settings().SESSION_COOKIE_NAME in r_act.cookies


def test_shared_dashboard_all_roles_privacy_guest_booth_and_read_validation(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=46)
    t_now = week_mon + timedelta(hours=9, minutes=5)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]

    # Public booth status before opening -> CLOSED
    b0 = client.get("/api/v3/guest/booth")
    assert b0.status_code == 200
    assert b0.json()["status"] == "CLOSED" and b0.json()["checkInOpen"] is False

    with (
        temporary_auth_user(cur, role="ADMIN", full_name="Admin Dash", email=f"ad.{uuid4().hex[:6]}@gmail.com") as admin,
        temporary_auth_user(cur, role="COLLECTOR", full_name="Collector Dash", email=f"cd.{uuid4().hex[:6]}@gmail.com", deposit_stake_pts=75, ops_points_balance=20.0) as col,
        temporary_auth_user(cur, role="COLLECTOR", full_name="Deact Collector", email=f"dc.{uuid4().hex[:6]}@gmail.com", status="DEACTIVATED", deposit_stake_pts=75, ops_points_balance=15.0) as col_deact,
        temporary_auth_user(cur, role="TECHNICIAN", full_name="Tech Dash", email=f"td.{uuid4().hex[:6]}@gmail.com", ops_points_balance=10.0) as tech,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Campus Dash", email=f"cu.{uuid4().hex[:6]}@mail.apu.edu.my") as stu,
    ):
        # Open booth & create 1 priority booking + accept 1 item so every role has rich real data!
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        bkg = create_priority_booking(cur, campus_user_id=stu.id, booth_slot_id=slot["id"], priority_ticket_code="B001")
        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204

        # Public booth status now OPEN with active checkInOpen + codeExpiresAt!
        b1 = client.get("/api/v3/guest/booth")
        assert b1.status_code == 200
        b1_json = b1.json()
        assert b1_json["status"] == "OPEN"
        assert b1_json["slotId"] == slot["slot_code"]
        assert b1_json["checkInOpen"] is True
        assert b1_json["codeExpiresAt"] is not None

        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'B001'", (slot["id"],))
        tid = str(cur.fetchone()["id"])
        assert client.post("/api/v3/collector/call", json={"id": tid}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/serve", json={"id": tid}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert (
            client.post(
                "/api/v3/collector/accept",
                json={
                    "id": tid,
                    "declaration": bkg["declared"]["declared_code"],
                    "device": {"category": "LAPTOP", "sizeTier": "MEDIUM", "model": "ASUS ZenBook", "isHazardous": False, "photo": _owned_photo(col.id)},
                    "expectedVersion": 0,
                },
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 200
        )

        # 1. Collector Dashboard
        d_col = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(col.id))
        assert d_col.status_code == 200
        col_json = d_col.json()
        assert col_json["me"]["role"] == "COLLECTOR"
        assert col_json["accounts"] == []  # No account directory leaked
        assert col_json["settings"]["recyclers"] == []  # No recyclers leaked
        assert len(col_json["code"]) == 4  # Live 4-char booth check-in code present!
        assert len(col_json["slots"]) >= 12  # Current + next week slots guaranteed!
        assert len(col_json["items"]) == 1 and col_json["items"][0]["status"] == "RECEIVED"
        assert col_json["tickets"][0]["visitorAccountCode"] == stu.account_code

        # 2. Campus User Dashboard (strict privacy projection!)
        d_stu = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(stu.id))
        assert d_stu.status_code == 200
        stu_json = d_stu.json()
        assert stu_json["me"]["role"] == "CAMPUS_USER"
        assert stu_json["serverTime"] is not None
        assert stu_json["settings"] is None
        assert stu_json["accounts"] == []
        assert stu_json["handovers"] == []
        assert stu_json["batches"] == []
        assert stu_json["code"] == ""
        assert stu_json["items"][0]["collectorId"] is None
        assert stu_json["items"][0]["ownerTechId"] is None
        assert stu_json["items"][0]["batchId"] is None
        assert stu_json["items"][0]["materials"] is None
        assert "handoverRevision" not in stu_json["slots"][0]
        assert stu_json["queueBoard"]["nowCalling"] == "B001"
        assert stu_json["report"]["totalItems"] == 0
        assert any(row["mine"] is True for row in stu_json["leaderboard"])

        # 3. Technician Dashboard
        d_tech = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(tech.id))
        assert d_tech.status_code == 200
        tech_json = d_tech.json()
        assert tech_json["me"]["role"] == "TECHNICIAN"
        assert tech_json["accounts"] == []
        assert tech_json["code"] == ""

        # 4. Admin Dashboard
        d_adm = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(admin.id))
        assert d_adm.status_code == 200
        adm_json = d_adm.json()
        assert adm_json["me"]["role"] == "ADMIN"
        assert len(adm_json["accounts"]) >= 5
        assert adm_json["report"]["totalItems"] == 0

        # 5. Deactivated Collector Dashboard -> minimal payout-only view
        d_deact = client.get("/api/v3/shared/dashboard", cookies=auth_cookies_for(col_deact.id))
        assert d_deact.status_code == 200
        deact_json = d_deact.json()
        assert deact_json["me"]["status"] == "DEACTIVATED"
        assert deact_json["me"]["depositStakePts"] is None
        assert deact_json["me"]["opsPointsBalance"] == 15.0
        assert deact_json["settings"] is None
        assert deact_json["slots"] == []
        assert deact_json["notifications"] == []

        # 6. POST /api/v3/shared/read strict validation
        n1 = create_notification(cur, recipient_account_id=stu.id, notification_type="ITEM_RECEIVED", category="OPERATIONS", title="N1", message="Msg 1")
        n2 = create_notification(cur, recipient_account_id=stu.id, notification_type="ITEM_RECEIVED", category="OPERATIONS", title="N2", message="Msg 2")

        # Deactivated user -> 403
        assert client.post("/api/v3/shared/read", json={}, cookies=auth_cookies_for(col_deact.id)).status_code == 403

        # Malformed / unexpected / blank / non-string -> 422 (and NEVER marks all read!)
        for bad_payload in (b"{bad-json", b"[]", b'{"extra":1}', b'{"id":""}', b'{"id":"   "}', b'{"id":123}'):
            r_bad = client.post(
                "/api/v3/shared/read",
                content=bad_payload,
                headers={"Content-Type": "application/json"},
                cookies=auth_cookies_for(stu.id),
            )
            assert r_bad.status_code == 422

        cur.execute("SELECT COUNT(*) AS cnt FROM public.notifications WHERE recipient_account_id = %s AND is_read = false", (stu.id,))
        assert cur.fetchone()["cnt"] >= 2  # untouched!

        # Mark single notification read
        assert client.post("/api/v3/shared/read", json={"id": str(n1)}, cookies=auth_cookies_for(stu.id)).status_code == 204
        cur.execute("SELECT is_read FROM public.notifications WHERE id = %s", (n1,))
        assert cur.fetchone()["is_read"] is True
        cur.execute("SELECT is_read FROM public.notifications WHERE id = %s", (n2,))
        assert cur.fetchone()["is_read"] is False

        # Empty body marks all remaining notifications for stu as read
        assert client.post("/api/v3/shared/read", cookies=auth_cookies_for(stu.id)).status_code == 204
        cur.execute("SELECT COUNT(*) AS cnt FROM public.notifications WHERE recipient_account_id = %s AND is_read = false", (stu.id,))
        assert cur.fetchone()["cnt"] == 0

        # 7. Public Guest Queue endpoints (ticket -> null, join -> Q001, leave -> 204)
        gt0 = client.get("/api/v3/guest/ticket")
        assert gt0.status_code == 200 and gt0.json() is None

        live_code = col_json["code"]
        gj = client.post("/api/v3/guest/join", json={"code": live_code})
        assert gj.status_code == 200
        gj_json = gj.json()
        assert gj_json["ticketCode"] == "Q001"
        assert gj_json["visitorType"] == "NORMAL_GUEST"
        assert gj_json["queueBoard"]["position"] == 1
        assert get_settings().GUEST_COOKIE_NAME in gj.cookies

        gt1 = client.get("/api/v3/guest/ticket", cookies=gj.cookies)
        assert gt1.status_code == 200 and gt1.json()["ticketCode"] == "Q001"

        gl = client.post("/api/v3/guest/leave", cookies=gj.cookies)
        assert gl.status_code == 204
        gt2 = client.get("/api/v3/guest/ticket", cookies=gj.cookies)
        assert gt2.status_code == 200 and gt2.json() is None
