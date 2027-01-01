"""Offline checks for the team Admin mount and dashboard projection."""
from decimal import Decimal
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.core.config import get_settings
from app.main import create_app
from app.schemas.admin import Recycler
from app.services.admin.dashboard import Dashboard
from app.services.admin.postgres_dashboard import Rows


@pytest.mark.parametrize("environment", ["development", "production"])
def test_admin_route_ownership(monkeypatch, environment):
    monkeypatch.setattr(get_settings(), "APP_ENV", environment)
    monkeypatch.setattr(get_settings(), "FRONTEND_URL", "https://frontend.example.org")
    monkeypatch.setattr(get_settings(), "CORS_ORIGINS", "https://frontend.example.org")
    paths = create_app().openapi()["paths"]
    assert len([p for p in paths if p.startswith("/api/v3/admin/")]) == 11
    for path in ("auth/session", "auth/login", "shared/dashboard", "shared/read", "events"):
        assert "/api/v3/" + path in paths


@pytest.mark.parametrize("code", ["REC-001", "REC-999", "REC-1000"])
def test_recycler_code(code):
    fields = dict(name="Fixture", contact="Office", isActive=True)
    assert Recycler(id=code, **fields).id == code
    with pytest.raises(ValidationError):
        Recycler(id="REC-99", **fields)


def test_dashboard_adds_ops_before_converting_to_float():
    tx = SimpleNamespace(**{name: Rows({}) for name in (
        "accounts", "roster", "tickets", "bookings", "inventory", "handover_items",
        "batches", "repair_tracks", "materials", "points",
    )})
    tx.ledger = Rows({
        str(i): dict(ewaste_item_id="item", entry_type="TECH_DISPOSITION_REWARD", amount=Decimal(amount))
        for i, amount in enumerate(["0.10", "0.20"])
    })
    item = dict(item_code="APC-000001", category="LAPTOP", size_tier="SMALL",
                status="RECYCLED", is_hazardous=False, data_wipe_status="DATA_WIPED")
    assert Dashboard(tx, None).item("item", item)["settledOpsPoints"] == 0.3
