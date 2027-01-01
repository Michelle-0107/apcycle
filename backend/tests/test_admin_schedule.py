"""Exercise Collector and Admin HTTP routes on one isolated SQL v2 roster."""
from datetime import timedelta

import pytest

from app.core.audit import log_audit
from app.core.config import get_settings
from app.core.errors import ApiError
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import auth_cookies_for, future_monday_myt, set_test_clock, temporary_auth_user
from tests.test_admin_identifiers import disposable_db


@pytest.fixture
def roster(disposable_db, isolated_api):
    client, cur = isolated_api
    client.headers["Origin"] = get_settings().cors_origin_list[0]
    monday = future_monday_myt(cur, weeks_ahead=3)
    now = set_test_clock(cur, monday - timedelta(days=4))
    _, slots = ensure_weekly_roster_and_slots(cur, monday.date(), created_at=now)
    slot = slots[0]
    code = slot["slot_code"]

    def staff(name, role="COLLECTOR"):
        return temporary_auth_user(cur, role=role, full_name=name, email=f"{name}@example.org")

    def post(actor, path, expected=204, **fields):
        client.cookies.update(auth_cookies_for(actor.id))
        response = client.post("/api/v3/" + path, json={"id": code, **fields})
        assert response.status_code == expected, response.text

    def view(actor):
        client.cookies.update(auth_cookies_for(actor.id))
        response = client.get("/api/v3/shared/dashboard")
        assert response.status_code == 200, response.text
        return next(s for s in response.json()["slots"] if s["id"] == code)

    with staff("manager", "ADMIN") as admin, staff("original") as owner, staff("cover") as backup:
        post(owner, "collector/claim")
        yield cur, slot, admin, owner, backup, post, view


@pytest.mark.parametrize("action,decision,status", [
    ("REJECT", "REJECTED", "CLAIMED"),
    ("ASSIGN", "APPROVED_REASSIGNED", "CLAIMED"),
    ("RELEASE", "APPROVED_RELEASED", "UNCLAIMED"),
])
def test_drop_decision(roster, action, decision, status):
    cur, slot, admin, owner, backup, post, view = roster
    post(owner, "collector/drop", reason="Exam clash")
    pending = view(admin)
    assert pending["status"] == "PENDING_DROP" and pending["dropReason"] == "Exam clash"
    assert pending["collectorId"] == owner.account_code
    assert "dropReason" not in view(backup)
    post(owner, "admin/schedule", 403, action="RELEASE")
    post(admin, "admin/schedule", 422, action="REJECT", reason=" ")
    post(admin, "admin/schedule", 409, action="ASSIGN", collectorId=owner.account_code)
    assert view(admin)["status"] == "PENDING_DROP"
    fields = {"ASSIGN": {"collectorId": backup.account_code}, "REJECT": {"reason": "No cover"},
              "RELEASE": {}}[action]
    post(admin, "admin/schedule", action=action, **fields)
    post(admin, "admin/schedule", 409, action=action, **fields)
    result = cur.execute("SELECT * FROM slot_drop_requests WHERE booth_slot_id=%s", (slot["id"],)).fetchone()
    assert result["status"] == decision and result["reviewed_by_admin_id"] == admin.id
    assert result["reassigned_collector_id"] == (backup.id if action == "ASSIGN" else None)
    assert result["decision_reason"] == fields.get("reason")
    assignee = {"REJECT": owner, "ASSIGN": backup, "RELEASE": None}[action]
    for actor in (admin, owner, backup):
        result = view(actor)
        assert result["status"] == status and not result.get("dropReason")
        assert result.get("collectorId") == (None if not assignee else
            assignee.account_code if actor == admin else str(assignee.id))
    assert cur.execute("""SELECT count(*) AS n FROM audit_logs WHERE target_record_code=%s
                          AND event_type IN ('DROP_APPROVED','DROP_REJECTED') AND actor_account_id=%s""",
                       (slot["slot_code"], admin.id)).fetchone()["n"] == 1


@pytest.mark.parametrize("minutes", [14, 15])
@pytest.mark.parametrize("first", ["shared", "admin"])
def test_emergency_backup_open(roster, minutes, first):
    cur, slot, admin, owner, backup, post, view = roster
    set_test_clock(cur, slot["starts_at"] + timedelta(minutes=minutes))
    if first == "admin":
        # A rejected manual action must still commit the automatic no-show exactly once.
        post(admin, "admin/schedule", 409, action="RELEASE")
    assert view(admin)["status"] == "TEMPORARILY_CLOSED"
    assert view(admin)["missed"] and view(owner)["missed"]
    post(admin, "admin/schedule", 409, action="ASSIGN", collectorId=owner.account_code)
    post(admin, "admin/schedule", 204 if minutes < 15 else 409, action="ASSIGN",
         collectorId=backup.account_code)
    if minutes < 15:
        assert view(admin)["emergencyReady"] and view(backup)["emergencyReady"]
        assert not view(admin)["missed"] and not view(backup).get("missed")
        post(owner, "collector/open", 409)
        post(backup, "collector/open")
        assert view(admin)["status"] == "OPEN"
    else:
        post(backup, "collector/open", 409)
        assert view(admin)["status"] == "TEMPORARILY_CLOSED"
    penalties = cur.execute("""SELECT staff_account_id FROM staff_ops_ledger_entries
                               WHERE booth_slot_id=%s AND entry_type='NO_SHOW_PENALTY'""",
                            (slot["id"],)).fetchall()
    assert penalties == [{"staff_account_id": owner.id}]


def test_shared_log_code_width(disposable_db):
    with disposable_db.transaction(force_rollback=True), disposable_db.cursor() as cur:
        def record():
            return log_audit(cur, actor_account_id=None, actor_role="SYSTEM",
                             event_type="TEST", target_entity_type="SYSTEM_SETTINGS")

        cur.execute("ALTER SEQUENCE public.seq_audit_log_code RESTART WITH 19999")
        assert record() == "LOG-19999"
        assert record() == "LOG-20000"
        cur.execute("ALTER SEQUENCE public.seq_audit_log_code RESTART WITH 99999999")
        assert record() == "LOG-99999999"
        with pytest.raises(ApiError) as failure:
            record()
        assert failure.value.status_code == 409


@pytest.fixture
def deliveries(disposable_db, monkeypatch):
    """Use the real queue, but drain it against the rollback fixture instead of a worker."""
    from types import SimpleNamespace
    from unittest.mock import Mock
    from app import main
    from app.services.admin import team
    from app.services.admin.pending_r2 import PendingCleanup

    store = Mock()
    store.delete_object.return_value = {"ResponseMetadata": {"HTTPStatusCode": 204}}
    provider = SimpleNamespace(invite=Mock(), closure=Mock(),
                               delete_pending=PendingCleanup(lambda: store, "fixture"))
    effects = SimpleNamespace(provider=provider, store=store, topics=[])
    monkeypatch.setattr("app.core.events.publish_invalidation", effects.topics.append)

    def mount(app, **kwargs):
        effects.queue = team.mount_admin(app, provider=provider)
        return effects.queue

    monkeypatch.setattr(main, "mount_admin", mount)
    monkeypatch.setattr(team, "serve_outbox", lambda *args, **kwargs: None)
    return effects


@pytest.mark.parametrize("failure", [None, "mail_disabled", "wrong_owner"])
def test_emergency_closure(deliveries, roster, failure):
    from uuid import uuid4
    from app.services.admin.postgres_outbox import _dispatch
    from tests.conftest import create_priority_booking

    cur, slot, admin, owner, backup, post, view = roster
    sid = slot["id"]
    other = cur.execute("""SELECT id FROM booth_slots WHERE weekly_roster_id=%s AND id<>%s
                           ORDER BY starts_at LIMIT 1""", (slot["weekly_roster_id"], sid)).fetchone()["id"]
    # Keep the other slot staffed so the independent Sunday lock does not close it.
    cur.execute("UPDATE booth_slots SET status='CLAIMED',collector_id=%s WHERE id=%s", (backup.id, other))
    set_test_clock(cur, slot["starts_at"] - timedelta(hours=1))
    assert view(admin)["status"] == "CLAIMED"
    with temporary_auth_user(cur, role="CAMPUS_USER", full_name="Campus",
                             email="campus@mail.apu.edu.my") as campus:
        booking = create_priority_booking(cur, campus_user_id=campus.id, booth_slot_id=sid)
    with temporary_auth_user(cur, role="CAMPUS_USER", full_name="Other",
                             email="other@mail.apu.edu.my") as neighbour:
        unaffected = create_priority_booking(cur, campus_user_id=neighbour.id, booth_slot_id=other)
    states = ["WAITING", "CALLED", "SKIPPED", "SERVING", "COMPLETED", "LEFT", "EVICTED", "NO_SHOW"]
    tickets = {}
    for pos, state in enumerate(states, 1):
        tickets[state] = cur.execute("""INSERT INTO queue_tickets
            (booth_slot_id,ticket_code,queue_type,entry_source,status,queue_position,skip_lock_accumulated_ms)
            VALUES (%s,%s,'NORMAL_GUEST','DIRECT_WALK_IN',%s,%s,120) RETURNING id""",
            (sid, f"Q{pos:03}", state, pos)).fetchone()["id"]
    key = f"evidence/{backup.id if failure == 'wrong_owner' else owner.id}/{uuid4().hex}.png"
    cur.execute("""INSERT INTO pending_photos(collector_id,queue_ticket_id,storage_key,mime_type,file_size_bytes,expires_at)
                   VALUES (%s,%s,%s,'image/png',100,public.app_now()+interval '24 hours')""", (owner.id, tickets["SERVING"], key))
    queue = deliveries.queue
    queue.allow_mail = failure != "mail_disabled"
    deliveries.topics.clear()
    post(admin, "admin/schedule", 422, action="CLOSE", reason=" ")
    post(admin, "admin/schedule", {None: 204, "mail_disabled": 502, "wrong_owner": 409}[failure],
         action="CLOSE", reason="Venue unavailable")
    if not failure:
        post(admin, "admin/schedule", 409, action="CLOSE", reason="Duplicate request")
    assert deliveries.topics == ([] if failure else ["dashboard", "guest"])
    assert view(admin)["status"] == ("CLAIMED" if failure else "TEMPORARILY_CLOSED")
    row = cur.execute("SELECT * FROM priority_bookings WHERE id=%s", (booking["id"],)).fetchone()
    assert row["status"] == ("CONFIRMED" if failure else "CANCELLED")
    assert row["cancellation_type"] == (None if failure else "BOOTH_CLOSURE")
    assert cur.execute("SELECT status FROM priority_bookings WHERE id=%s",
                       (unaffected["id"],)).fetchone()["status"] == "CONFIRMED"
    assert not cur.execute("SELECT 1 FROM user_strikes WHERE campus_user_id=%s", (campus.id,)).fetchone()
    assert not cur.execute("SELECT 1 FROM staff_ops_ledger_entries WHERE booth_slot_id=%s", (sid,)).fetchone()
    for state, uid in tickets.items():
        ticket = cur.execute("SELECT * FROM queue_tickets WHERE id=%s", (uid,)).fetchone()
        removed = not failure and state in states[:4]
        assert ticket["status"] == ("LEFT" if removed else state)
        assert ticket["version"] == (2 if removed else 1)
        assert ticket["skip_lock_accumulated_ms"] == (0 if removed else 120)
    assert bool(cur.execute("SELECT 1 FROM pending_photos WHERE storage_key=%s", (key,)).fetchone()) == bool(failure)
    notices = cur.execute("""SELECT ref_id FROM notifications WHERE recipient_account_id=%s
                             AND notification_type='URGENT_BOOTH_CLOSURE'""", (campus.id,)).fetchall()
    assert notices == ([] if failure else [{"ref_id": booking["booking_code"]}])
    logs = cur.execute("""SELECT reason FROM audit_logs WHERE target_record_code=%s
                          AND event_type='BOOTH_EMERGENCY_CLOSED'""", (slot["slot_code"],)).fetchall()
    assert logs == ([] if failure else [{"reason": "Venue unavailable"}])
    assert len(queue.jobs) == (0 if failure else 2)
    if not failure:
        for job in queue.jobs.values():
            assert _dispatch(cur, job, deliveries.provider) is None
        deliveries.provider.closure.assert_called_once_with(
            f"closure:{booking['id']}", campus.email, booking["booking_code"], slot["slot_code"], slot["starts_at"])
        deliveries.store.delete_object.assert_called_once_with(Bucket="fixture", Key=key)
