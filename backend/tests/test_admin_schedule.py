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
