"""Admin contract checks and opt-in integration checks on an empty local SQL v2 clone."""
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import UUID, uuid4

import psycopg
import pytest
from psycopg.rows import dict_row

from app.schemas.admin import Profile
from app.services.admin.commands import update_profile
from app.services.admin.dashboard import Dashboard
from app.services.admin.postgres_commands import CommandTransaction
from app.services.admin.errors import ApiError
from app.services.admin.notifications import mark_read
from app.services.admin.postgres_reassignment import TransferScope
from app.services.admin.storage import MemoryData


UUID_PATTERN = re.compile(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", re.I)


def assert_public_dashboard(body):
    """Only these exact paths may carry UUIDs. A strike can also refer to a booking."""
    allowed = {
        "notifications.id", "tickets.id", "items.ticketId", "rejections.ticketId",
        "accounts.strikes.id", "accounts.strikes.ref", "opsLedger.id",
    }
    tickets = {t["id"] for t in body["tickets"]}

    def visit(value, path):
        if isinstance(value, list):
            for child in value:
                visit(child, path)
        elif isinstance(value, dict):
            for key, child in value.items():
                assert not UUID_PATTERN.search(key), path
                visit(child, f"{path}.{key}" if path else key)
        elif isinstance(value, str) and UUID_PATTERN.search(value):
            assert path in allowed and str(UUID(value)) == value, path
            if path in {"accounts.strikes.ref", "items.ticketId", "rejections.ticketId"}:
                assert value in tickets, path

    visit(body, "")
    for field in ("tickets", "notifications", "opsLedger"):
        for row in body[field]:
            assert str(UUID(row["id"])) == row["id"]
    for account in body["accounts"]:
        for strike in account.get("strikes") or []:
            assert str(UUID(strike["id"])) == strike["id"]


def test_uuid_projection_and_notification_scope():
    tx = MemoryData()
    tx.instant = datetime.now(timezone.utc)
    admin, user, slot, ticket, strike, ledger, notice, other = [str(uuid4()) for _ in range(8)]
    for i, (key, role) in enumerate([(admin, "ADMIN"), (user, "CAMPUS_USER")]):
        tx.accounts.save(key, dict(role=role, status="ACTIVE", account_code=f"ACC-2026-{i+1:06d}",
                                   full_name="Fixture", email=f"test{i}@example.org", created_at=tx.instant))
    tx.weeks.save("week", dict(week_start_date=tx.instant.date()))
    tx.roster.save(slot, dict(slot_code="SLT-0001", weekly_roster_id="week",
                              status="UNCLAIMED", starts_at=tx.instant))
    tx.tickets.save(ticket, dict(booth_slot_id=slot, ticket_code="Q001", queue_type="NORMAL_REGISTERED",
                                 campus_user_id=user, status="COMPLETED"))
    tx.strikes.save(strike, dict(campus_user_id=user, queue_ticket_id=ticket,
                                 issued_at=tx.instant, reason="NORMAL_QUEUE_NO_SHOW"))
    tx.ledger.save(ledger, dict(staff_account_id=admin, amount=1, entry_type="SHIFT_REWARD",
                               debit_account="SYSTEM_OPS_POOL", credit_account="STAFF_OPS_POINTS",
                               created_at=tx.instant))
    tx.rejections.save(str(uuid4()), dict(rejection_code="REJ-0001", queue_ticket_id=ticket,
                       collector_id=admin, rejected_at=tx.instant, rejection_reason="OTHER", notes="", photo_key=""))
    tx.inventory.save(str(uuid4()), dict(item_code="APC-000001", queue_ticket_id=ticket, category="LAPTOP",
                      size_tier="SMALL", status="RECEIVED", is_hazardous=False, data_wipe_status="PENDING"))
    for key, recipient in ((notice, admin), (other, user)):
        tx.notifications.save(key, dict(recipient_account_id=recipient, notification_type="SLA_RISK",
                              is_read=False, title="Test", message="Test", created_at=tx.instant))
    body = Dashboard(tx, None).build(admin)
    assert_public_dashboard(body)
    assert body["notifications"][0]["id"] == notice
    assert body["opsLedger"][0]["id"] == ledger
    assert body["tickets"][0]["id"] == body["items"][0]["ticketId"] == body["rejections"][0]["ticketId"] == ticket
    frozen = dict(list(tx.inventory.matching())[0][1], tracks=[], materials=None)
    assert Dashboard(tx, None).item("snapshot", frozen, frozen=True)["ticketId"] == ""
    row = body["accounts"][1]["strikes"][0]
    assert (row["id"], row["ref"]) == (strike, ticket)
    for invalid in (other, "notice-" + "a"*32, "invalid", str(uuid4())):
        mark_read(tx, admin, invalid)
    assert not any(n["is_read"] for _, n in tx.notifications.matching())
    mark_read(tx, admin, notice.upper())
    assert tx.notifications.get(notice)["is_read"] and not tx.notifications.get(other)["is_read"]


@pytest.mark.parametrize("n", [999999, 1000000])
def test_handover_capacity(n):
    scope = SimpleNamespace(db=Mock())
    scope.db.execute.return_value.fetchone.return_value = {"n": n}
    if n == 999999:
        assert TransferScope.allocate_handover_code(scope) == "HND-999999"
    else:
        with pytest.raises(ApiError) as exc:
            TransferScope.allocate_handover_code(scope)
        assert exc.value.status == 409


@pytest.fixture
def disposable_db():
    # Explicit opt-in only. Never reset counters on an existing or hosted database.
    name = os.getenv("APCYCLE_DISPOSABLE_DB", "")
    if not re.fullmatch(r"admin_test_[0-9a-f]{32}", name):
        pytest.skip("Requires a fresh local SQL v2 clone named admin_test_<uuid hex>")
    from app.db.pool import get_pool
    with get_pool().connection() as conn:
        if conn.info.hostaddr != "127.0.0.1" or conn.info.dbname != name:
            pytest.fail("Disposable database mismatch")
        yield conn


def test_uuid_read_and_persisted_codes(client, disposable_db):
    from tests.conftest import temporary_auth_user, auth_cookies_for
    from app.core.config import get_settings

    conn = disposable_db
    with conn.cursor() as cur, temporary_auth_user(
        cur, role="ADMIN", full_name="Fixture", email="admin@example.org"
    ) as actor:
        ids = [cur.execute("""INSERT INTO notifications (recipient_account_id,notification_type,title,message)
                    VALUES (%s,'SLA_RISK','Fixture','Test') RETURNING id""", (actor.id,)).fetchone()["id"]
               for _ in range(2)]
        cur.execute("ALTER SEQUENCE public.seq_audit_log_code RESTART WITH 9999")
        conn.commit()
        client.cookies.update(auth_cookies_for(actor.id))
        client.headers["Origin"] = get_settings().cors_origin_list[0]
        body = client.get("/api/v3/shared/dashboard").json()
        assert_public_dashboard(body)
        assert {n["id"] for n in body["notifications"]} == set(map(str, ids))
        assert client.post("/api/v3/shared/read", headers={"Origin": "https://other.invalid"}).status_code == 403
        for key in ("notice-" + "a"*32, "bad-id", str(ids[0])):
            assert client.post("/api/v3/shared/read", json={"id": key}).status_code == 204
        assert [r["id"] for r in cur.execute("SELECT id FROM notifications WHERE is_read")] == ids[:1]
        for old, new in [("Fixture", "First"), ("First", "Second")]:
            assert client.post("/api/v3/admin/updateProfile", json={
                "id": actor.account_code, "expectedName": old, "name": new}).status_code == 204
        logs = cur.execute("""SELECT log_code,target_record_code FROM audit_logs
                              WHERE target_entity_id=%s ORDER BY created_at, length(log_code)""", (actor.id,))
        assert [(r["log_code"], r["target_record_code"]) for r in logs] == [
            ("LOG-9999", actor.account_code), ("LOG-10000", actor.account_code)]
        reward = dict(id="", version=0, name="Coffee", category="CAFETERIA_VOUCHER",
                      cost=12, stock=3, validityDays=30, isActive=True)
        assert client.post("/api/v3/admin/saveReward", json={"reward": reward}).status_code == 204
        code = cur.execute("SELECT reward_code FROM reward_catalog_items").fetchone()["reward_code"]
        assert client.post("/api/v3/admin/deleteReward", json={"id": code, "expectedVersion": 1}).status_code == 204
        assert cur.execute("""SELECT count(*) AS n FROM audit_logs a JOIN reward_catalog_items r
                              ON a.target_entity_id=r.id AND a.target_record_code=r.reward_code
                              WHERE r.reward_code=%s""", (code,)).fetchone()["n"] == 2
        settings = dict(body["settings"], first=20)
        assert client.post("/api/v3/admin/settings", json={"settings": settings}).status_code == 204
        assert cur.execute("""SELECT target_record_code FROM audit_logs
                              WHERE event_type='SETTINGS_UPDATED'""").fetchone()["target_record_code"] is None

        cur.execute("ALTER SEQUENCE public.seq_handover_code RESTART WITH 999999")
        scope = SimpleNamespace(db=cur)
        assert TransferScope.allocate_handover_code(scope) == "HND-999999"
        with pytest.raises(ApiError) as exc:
            TransferScope.allocate_handover_code(scope)
        assert exc.value.status == 409
        conn.rollback()
        # ALTER SEQUENCE RESTART and both writes stay inside a disposable transaction.
        with conn.transaction(force_rollback=True):
            cur.execute("ALTER SEQUENCE public.seq_audit_log_code RESTART WITH 99999999")
            tx = CommandTransaction(cur)
            update_profile(tx, str(actor.id), Profile(id=actor.account_code, expectedName="Second", name="Last"))
            with pytest.raises(ApiError) as exc, conn.transaction():
                update_profile(tx, str(actor.id), Profile(id=actor.account_code, expectedName="Last", name="Overflow"))
            assert exc.value.status == 409
            result = cur.execute("""SELECT full_name FROM accounts JOIN audit_logs ON accounts.id=target_entity_id
                                    WHERE log_code='LOG-99999999'""").fetchone()
            assert result["full_name"] == "Last"


def test_proposed_defaults(disposable_db):
    proposal = Path(__file__).resolve().parents[2] / "docs/sql/proposals/sequence_defaults.sql"
    from app.core.config import get_settings
    with psycopg.connect(get_settings().DATABASE_URL, dbname=disposable_db.info.dbname + "_proposal",
                         host="127.0.0.1", hostaddr="127.0.0.1", port=disposable_db.info.port,
                         row_factory=dict_row, autocommit=True) as conn, conn.cursor() as cur:
        sql = proposal.read_text(encoding="utf-8")
        cur.execute("""INSERT INTO audit_logs(log_code,actor_role,event_type,target_entity_type)
                       VALUES ('LOG-10000','SYSTEM','TEST','SYSTEM_SETTINGS')""")
        cur.execute(sql)
        for expected_code in ("LOG-10001", "LOG-10002"):
            cur.execute(sql)
            log = cur.execute("""INSERT INTO audit_logs(actor_role,event_type,target_entity_type)
                                  VALUES ('SYSTEM','TEST','SYSTEM_SETTINGS') RETURNING log_code""").fetchone()
            assert log["log_code"] == expected_code
        originals = (proposal.parents[1] / "apcycle_supabase_schema.sql").read_text(encoding="utf-8")
        expected = dict(re.findall(r"LPAD\(nextval\('public\.(seq_\w+_code)'\)::TEXT, (\d+),", originals))
        assert len(expected) == 14
        defaults = cur.execute("""SELECT column_default FROM information_schema.columns
            WHERE table_schema='public' AND column_name LIKE '%_code'
            AND column_default LIKE '%nextval%'""").fetchall()
        assert len(defaults) == 14
        for row in defaults:
            expr = row["column_default"]
            assert "lpad" not in expr.lower()
            seq = re.search(r"seq_\w+_code", expr)[0]
            digits = int(expected.pop(seq))
            for n in (1, 10**digits):
                cur.execute("SELECT setval(%s::regclass,%s,false)", (seq, n))
                value = cur.execute("SELECT " + expr + " AS code").fetchone()["code"]
                assert value.split("-")[-1] == str(n).zfill(digits)
