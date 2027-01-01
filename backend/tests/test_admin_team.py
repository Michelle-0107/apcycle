"""End-to-end Admin integrations with real local SQL and isolated external providers."""
from queue import Queue
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb

from app.core.config import get_settings
from app.db.pool import db_tx
from app.main import create_app
from app.services.admin import staff_auth
from app.services.admin.mail import ResendDelivery
from app.services.shared import auth_service
from tests.conftest import temporary_auth_user
from tests.test_admin_identifiers import disposable_db


def test_admin_invite_through_shared_auth(disposable_db, monkeypatch):
    settings = get_settings()
    for key, value in dict(EMAIL_FROM="test@example.org", RESEND_API_KEY="fixture",
                           SUPABASE_SERVICE_ROLE_KEY="fixture").items():
        monkeypatch.setattr(settings, key, value)

    email = f"staff-{uuid4().hex}@example.org"
    inbox = Queue()
    credentials = {"issuer@example.org": "LocalFixture123!"}

    class Identity:
        def __init__(self, config):
            assert config is settings

        def reserve(self, address, request_id):
            assert address == email
            uid = uuid4()
            with db_tx() as cur:
                cur.execute("""INSERT INTO auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
                               VALUES (%s,%s,%s,%s)""",
                            (uid, address, Jsonb({"signup_type": "STAFF"}),
                             Jsonb({"apcycle_invite_request": str(request_id)})))
            return uid

        def activate(self, uid, password, marker):
            assert email not in credentials
            with db_tx() as cur:
                cur.execute("""UPDATE auth.users SET email_confirmed_at=now(),
                               raw_app_meta_data=raw_app_meta_data || %s WHERE id=%s""",
                            (Jsonb({"apcycle_staff_activation": marker}), uid))
            credentials[email] = password

    def deliver(self, job, address, subject, html, text):
        assert address == email and job.startswith("invite:")
        inbox.put(parse_qs(urlsplit(text.splitlines()[0].split()[-1]).query)["token"][0])

    def received_token():
        token = inbox.get(timeout=6)
        # The fake sender enqueues before the worker releases its FOR SHARE locks.
        # Wait for that transaction before issuing NOWAIT resend or activation.
        with db_tx() as cur:
            cur.execute("SET LOCAL lock_timeout = '5s'")
            cur.execute("SELECT id FROM accounts WHERE email=%s FOR UPDATE", (email,))
            assert cur.fetchone()
        return token

    monkeypatch.setattr(staff_auth, "SupabaseStaffAuth", Identity)
    monkeypatch.setattr(ResendDelivery, "_send", deliver)
    monkeypatch.setattr(auth_service, "supabase_verify_password",
                        lambda address, password: credentials.get(address) == password)
    with TestClient(create_app(), headers={"Origin": settings.FRONTEND_URL}) as client:
        assert client.app.openapi()["paths"]["/api/v3/auth/activate"]["post"]["operationId"].startswith("post_auth_activate")
        with db_tx() as cur, temporary_auth_user(cur, role="ADMIN", full_name="Issuer",
                                                email="issuer@example.org") as admin:
            pass
        login = "/api/v3/auth/login"
        result = client.post(login, json=dict(identity=admin.email, password=credentials[admin.email]))
        assert result.status_code == 200 and result.json()["id"] == admin.account_code
        assert client.get("/api/v3/auth/session").json()["id"] == admin.account_code
        assert client.get("/api/v3/clock/status").status_code == 200
        result = client.post("/api/v3/admin/invite", json=dict(email=email, name="Agent", role="COLLECTOR"))
        assert result.status_code == 200 and result.json()["email"] == email
        original = received_token()
        accounts = client.get("/api/v3/shared/dashboard").json()["accounts"]
        code = next(a["id"] for a in accounts if a["email"] == email)
        result = client.post("/api/v3/admin/account", json=dict(action="RESEND_INVITE", id=code))
        assert result.status_code == 200
        latest = received_token()
        assert original != latest
        assert client.post("/api/v3/auth/logout").status_code == 204
        password = "FixtureAccount123!"
        def redeem(token):
            return client.post("/api/v3/auth/activate", json=dict(email=email, password=password, token=token))
        assert redeem(original).status_code == 403
        assert redeem("INV12345").status_code == 403
        result = redeem(latest)
        assert result.status_code == 200 and result.json()["accountCode"] == code
        assert client.get("/api/v3/auth/session").json()["role"] == "COLLECTOR"
        assert redeem(latest).status_code == 403
        client.post("/api/v3/auth/logout")
        assert client.post(login, json=dict(identity=email, password=password)).status_code == 200
        assert client.post("/api/v3/admin/invite", json=dict(email=email, name="Test", role="ADMIN")).status_code == 403
        with db_tx() as cur:
            cur.execute("SELECT event_type FROM audit_logs WHERE target_record_code=%s", (code,))
            assert {r["event_type"] for r in cur} >= {
                "ACCOUNT_INVITED", "ACCOUNT_RESEND_INVITE", "ACCOUNT_ACTIVATED", "INITIAL_STAKE"}


def test_r2_ownership_and_cleanup_race(disposable_db, monkeypatch):
    from unittest.mock import Mock
    from app.services.admin.pending_r2 import PendingCleanup
    from app.services.admin.postgres_outbox import _cleanup, PhotoBusy
    from app.core import r2
    from app.core.errors import ApiError

    store = Mock()
    store.delete_object.return_value = {"ResponseMetadata": {"HTTPStatusCode": 204}}
    cleaner = PendingCleanup(lambda: store, "fixture")
    from types import SimpleNamespace
    provider = SimpleNamespace(delete_pending=cleaner)
    with db_tx() as cur, temporary_auth_user(cur, role="COLLECTOR", full_name="Fixture",
                                            email="owner@example.org") as owner:
        collector = owner.id
    key = f"evidence/{collector}/{uuid4().hex}.png"
    assert cleaner.accepts(key, uuid4(), collector)
    assert not cleaner.accepts(key, uuid4(), uuid4())
    assert not cleaner.accepts("evidence/../bad.png", uuid4(), collector)
    monkeypatch.setattr(r2, "_get_r2_client", lambda: store)
    for name in ("R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_ENDPOINT"):
        monkeypatch.setattr(get_settings(), name, "fixture")
    with db_tx() as cur:
        cur.execute("""INSERT INTO weekly_rosters(week_start_date) VALUES ('2035-01-01')
                       ON CONFLICT (week_start_date) DO UPDATE SET week_start_date=excluded.week_start_date RETURNING id""")
        week = cur.fetchone()["id"]
        cur.execute("""INSERT INTO booth_slots(weekly_roster_id, starts_at, ends_at)
                       VALUES (%s, '2035-01-01 09:00+08','2035-01-01 11:00+08') RETURNING id""", (week,))
        slot = cur.fetchone()["id"]
        cur.execute("""INSERT INTO queue_tickets(booth_slot_id,ticket_code,queue_type,entry_source,status,queue_position)
                       VALUES (%s,'Q001','NORMAL_GUEST','DIRECT_WALK_IN','LEFT',1) RETURNING id""", (slot,))
        ticket = cur.fetchone()["id"]
    job = f"pending-photo:{uuid4()}:1"
    payload = {"storage_key":key, "queue_ticket_id":str(ticket)}
    with db_tx() as writer, db_tx() as worker:
        r2.lock_evidence_for_attachment(writer, key)
        with pytest.raises(PhotoBusy):
            _cleanup(worker, job, payload, provider)
    with db_tx() as worker:
        worker.execute("""INSERT INTO pending_photos(collector_id,queue_ticket_id,storage_key,mime_type,file_size_bytes)
                          VALUES (%s,%s,%s,'image/png',100)""", (collector, ticket, key))
        assert _cleanup(worker, job, payload, provider) == "PHOTO_REFERENCED"
        worker.execute("DELETE FROM pending_photos WHERE storage_key=%s", (key,))
    store.delete_object.assert_not_called()
    with db_tx() as worker:
        _cleanup(worker, job, payload, provider)
    store.delete_object.assert_called_once_with(Bucket="fixture", Key=key)
    from botocore.exceptions import ClientError
    store.head_object.side_effect = ClientError({"ResponseMetadata":{"HTTPStatusCode":404}}, "HeadObject")
    with db_tx() as writer, pytest.raises(ApiError) as exc:
        r2.lock_evidence_for_attachment(writer, key)
    assert exc.value.status_code == 409
