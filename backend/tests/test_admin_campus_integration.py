"""Cross-role HTTP tests with real commits in a disposable local SQL v2 database."""
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Event
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from psycopg.errors import ForeignKeyViolation

from app.core.config import get_settings
from app.db.pool import db_tx
from app.main import create_app
from app.services.admin.postgres_commands import Rewards
from app.services.campus import rewards as campus_rewards
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import auth_cookies_for, future_monday_myt, set_test_clock, temporary_auth_user
from tests.test_admin_identifiers import assert_public_dashboard, disposable_db


def actor(cur, role):
    domain = "mail.apu.edu.my" if role == "CAMPUS_USER" else "example.org"
    with temporary_auth_user(cur, role=role, full_name=role, email=f"{uuid4().hex}@{domain}") as user:
        return user


@pytest.fixture
def clients(disposable_db, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "ADMIN_PASSKEY", uuid4().hex)
    with db_tx() as cur:
        admin = actor(cur, "ADMIN")
        student = actor(cur, "CAMPUS_USER")
        cur.execute("""UPDATE campus_user_profiles SET eco_points_total=100, reward_points_balance=100
                       WHERE account_id=%s""", (student.id,))

    app = create_app()
    headers = {"Origin": settings.cors_origin_list[0]}
    with TestClient(app, headers=headers) as manager, TestClient(app, headers=headers) as campus:
        manager.cookies.update(auth_cookies_for(admin.id))
        campus.cookies.update(auth_cookies_for(student.id))
        yield manager, campus, student


def dashboard(client):
    response = client.get("/api/v3/shared/dashboard")
    assert response.status_code == 200
    return response.json()


@pytest.fixture
def catalog(clients):
    manager, campus, _ = clients
    reward = dict(id="", version=0, name=f"Coffee {uuid4().hex}", category="CAFETERIA_VOUCHER",
                  cost=12, stock=3, validityDays=30, isActive=True)
    assert manager.post("/api/v3/admin/saveReward", json={"reward": reward}).status_code == 204
    entry = next(r for r in dashboard(campus)["rewards"] if r["name"] == reward["name"])
    assert entry["version"] == 1 and entry["stock"] == 3
    return entry["id"], reward


def redemption(code):
    return dict(id=code, expectedCost=12, expectedVersion=1, idempotencyKey=uuid4().hex)


def check_balance(student, redeemed):
    with db_tx() as cur:
        profile = cur.execute("""SELECT eco_points_total, reward_points_balance FROM campus_user_profiles
                                 WHERE account_id=%s""", (student.id,)).fetchone()
        assert profile == dict(eco_points_total=100, reward_points_balance=88 if redeemed else 100)
        entries = cur.execute("""SELECT reward_points_delta FROM user_point_transactions
                                 WHERE campus_user_id=%s AND transaction_type='REWARD_REDEEMED'""",
                              (student.id,)).fetchall()
        assert entries == ([{"reward_points_delta": -12}] if redeemed else [])
        notices = cur.execute("""SELECT ref_id FROM notifications WHERE recipient_account_id=%s
                                 AND notification_type='VOUCHER_ISSUED'""", (student.id,)).fetchall()
        assert len(notices) == int(redeemed)


def test_deactivate_preserves_voucher_and_idempotency(clients, catalog):
    manager, campus, student = clients
    code, _ = catalog
    request = redemption(code)
    redeem = "/api/v3/campus/redeem"
    response = campus.post(redeem, json=request)
    assert response.status_code == 200
    voucher = response.json()
    for version, expected in [(1, 409), (2, 204)]:
        result = manager.post("/api/v3/admin/deleteReward", json=dict(id=code, expectedVersion=version))
        assert result.status_code == expected

    replay = campus.post(redeem, json=request)
    assert replay.status_code == 200 and replay.json() == voucher
    assert campus.post(redeem, json={**redemption(code), "expectedVersion": 3}).status_code == 409
    for client in (manager, campus):
        view = dashboard(client)
        if client is manager:
            assert_public_dashboard(view)
        records = [v for v in view["vouchers"] if v["rewardId"] == code]
        assert [(v["id"], v["status"]) for v in records] == [(voucher["id"], "ACTIVE")]
    check_balance(student, True)
    with db_tx() as cur:
        row = cur.execute("""SELECT version, stock_quantity, is_active FROM reward_catalog_items
                             WHERE reward_code=%s""", (code,)).fetchone()
        assert row == dict(version=3, stock_quantity=2, is_active=False)
        audit = cur.execute("""SELECT target_record_code FROM audit_logs
                               WHERE event_type='REWARD_DEACTIVATED' AND target_entity_id=(
                                   SELECT id FROM reward_catalog_items WHERE reward_code=%s)""", (code,)).fetchall()
        assert audit == [{"target_record_code": code}]
        with pytest.raises(ForeignKeyViolation) as error, cur.connection.transaction():
            cur.execute("DELETE FROM reward_catalog_items WHERE reward_code=%s", (code,))
        assert error.value.sqlstate == "23503"


@pytest.mark.parametrize("winner", ["admin", "campus"])
def test_price_change_vs_redemption(clients, catalog, monkeypatch, winner):
    """Pause one request before its SQL write or lock, then let the other commit."""
    manager, campus, student = clients
    code, reward = catalog
    update = dict(reward={**reward, "id": code, "version": 1, "cost": 15})
    requests = {
        "admin": (manager, "/api/v3/admin/saveReward", update),
        "campus": (campus, "/api/v3/campus/redeem", redemption(code)),
    }
    paused, resume = Event(), Event()
    if winner == "campus":
        loser, target, method = "admin", Rewards, "save"
    else:
        loser, target, method = "campus", campus_rewards, "fetch_by_id_or_code"
    original = getattr(target, method)

    def wait_for_commit(*args, **kwargs):
        paused.set()
        assert resume.wait(10), "Concurrent request failed to finish"
        return original(*args, **kwargs)

    monkeypatch.setattr(target, method, wait_for_commit)

    def send(role):
        client, path, body = requests[role]
        return client.post(path, json=body).status_code

    with ThreadPoolExecutor(max_workers=1) as pool:
        pending = pool.submit(send, loser)
        try:
            assert paused.wait(10), "Request did not reach the database gate"
            assert send(winner) == (200 if winner == "campus" else 204)
        finally:
            resume.set()
        assert pending.result(timeout=10) == 409

    redeemed = winner == "campus"
    check_balance(student, redeemed)
    with db_tx() as cur:
        row = cur.execute("""SELECT version, points_cost, stock_quantity,
                             (SELECT count(*) FROM voucher_redemptions WHERE reward_item_id=r.id) AS vouchers
                             FROM reward_catalog_items r WHERE reward_code=%s""", (code,)).fetchone()
        assert row == dict(version=2, points_cost=12 if redeemed else 15,
                           stock_quantity=2 if redeemed else 3, vouchers=int(redeemed))


def test_ban_releases_booking_and_live_ticket(clients):
    manager, campus, student = clients
    with db_tx() as cur:
        owner, backup = actor(cur, "COLLECTOR"), actor(cur, "COLLECTOR")
        replacement = actor(cur, "CAMPUS_USER")
        monday = future_monday_myt(cur, weeks_ahead=3)
        now = set_test_clock(cur, monday - timedelta(days=2))
        _, slots = ensure_weekly_roster_and_slots(cur, monday.date(), created_at=now)
        current, future = slots[0], slots[2]
        for slot, collector in [(current, owner), (future, backup)]:
            cur.execute("UPDATE booth_slots SET collector_id=%s, status='CLAIMED' WHERE id=%s",
                        (collector.id, slot["id"]))
        set_test_clock(cur, monday - timedelta(hours=12))

    booking = dict(slotId=future["slot_code"], ownershipConfirmed=True,
                   items=[dict(category="LAPTOP", sizeTier="MEDIUM", model="Test laptop")])
    booked = campus.post("/api/v3/campus/book", json=booking)
    assert booked.status_code == 200 and booked.json()["number"] == "B001"
    code = booked.json()["id"]
    with db_tx() as cur:
        set_test_clock(cur, monday + timedelta(hours=9, minutes=5))
        cur.execute("""UPDATE booth_slots SET status='CONFIRMED', confirmed_opening_at=public.app_now()
                       WHERE id=%s""", (current["id"],))
    with TestClient(manager.app, headers={"Origin": manager.headers["Origin"]}) as collector:
        collector.cookies.update(auth_cookies_for(owner.id))
        assert collector.post("/api/v3/collector/open", json={"id": current["slot_code"]}).status_code == 204
    with db_tx() as cur:
        checkin = cur.execute("SELECT active_checkin_code FROM booth_slots WHERE id=%s",
                              (current["id"],)).fetchone()["active_checkin_code"]
    joined = campus.post("/api/v3/campus/join", json={"code": checkin})
    assert joined.status_code == 200
    ticket = joined.json()["id"]

    def check_visit(booking_status, ticket_status):
        view = dashboard(manager)
        assert_public_dashboard(view)
        assert next(b for b in view["bookings"] if b["id"] == code)["status"] == booking_status
        assert next(t for t in view["tickets"] if t["id"] == ticket)["status"] == ticket_status

    ban = dict(id=student.account_code, action="BAN", reason="Test moderation")
    path = "/api/v3/admin/account"
    assert manager.post(path, json={**ban, "passkey": "wrong"}).status_code == 403
    check_visit("CONFIRMED", "WAITING")
    assert manager.post(path, json={**ban, "passkey": get_settings().ADMIN_PASSKEY}).status_code == 204
    check_visit("CANCELLED", "LEFT")
    blocked = campus.post("/api/v3/campus/book", json=booking)
    assert blocked.status_code == 403 and blocked.json()["code"] == "ACCOUNT_BANNED"
    with db_tx() as cur:
        row = cur.execute("SELECT cancellation_type FROM priority_bookings WHERE booking_code=%s",
                          (code,)).fetchone()
        assert row["cancellation_type"] == "ACCOUNT_MODERATION"
        assert not cur.execute("SELECT 1 FROM user_strikes WHERE campus_user_id=%s", (student.id,)).fetchone()
        notices = cur.execute("""SELECT ref_id FROM notifications WHERE recipient_account_id=%s
                                 AND notification_type='BOOKING_CANCELLED'""", (student.id,)).fetchall()
        assert notices == [{"ref_id": code}]
        audit = cur.execute("""SELECT target_record_code FROM audit_logs
                               WHERE event_type='ACCOUNT_BANNED' AND target_entity_id=%s""", (student.id,)).fetchall()
        assert audit == [{"target_record_code": student.account_code}]
    campus.cookies.clear()
    campus.cookies.update(auth_cookies_for(replacement.id))
    reused = campus.post("/api/v3/campus/book", json=booking)
    assert reused.status_code == 200 and reused.json()["number"] == "B001"
