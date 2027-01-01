from datetime import timedelta
from io import BytesIO
from uuid import UUID, uuid4

from PIL import Image

from app.core import r2
from app.core.config import get_settings
from app.services.shared.deadlines import ensure_weekly_roster_and_slots
from tests.conftest import (
    auth_cookies_for,
    create_priority_booking,
    future_monday_myt,
    set_test_clock,
    temporary_auth_user,
)


def _make_image_bytes(width: int, height: int, fmt: str = "PNG") -> bytes:
    buf = BytesIO()
    img = Image.new("RGB", (width, height), color=(34, 139, 90))
    img.save(buf, format=fmt)
    return buf.getvalue()


def _fake_owned_url(actor_id: UUID, ext: str = "png") -> str:
    key = f"evidence/{actor_id}/{uuid4().hex}.{ext}"
    r2.register_uploaded_object(key, mime_type="image/png", size_bytes=12345, uploader_id=actor_id)
    return f"{get_settings().r2_public_base}/{key}"


def test_upload_evidence_validation_roles_and_live_r2_roundtrip(isolated_api):
    client, cur = isolated_api
    with (
        temporary_auth_user(
            cur,
            role="COLLECTOR",
            full_name="Col Upload",
            email=f"cu.{uuid4().hex[:6]}@gmail.com",
        ) as col,
        temporary_auth_user(
            cur,
            role="TECHNICIAN",
            full_name="Tech Upload",
            email=f"tu.{uuid4().hex[:6]}@gmail.com",
        ) as tech,
        temporary_auth_user(
            cur,
            role="CAMPUS_USER",
            full_name="Student Blocked",
            email=f"sb.{uuid4().hex[:6]}@mail.apu.edu.my",
        ) as student,
        temporary_auth_user(
            cur,
            role="ADMIN",
            full_name="Admin Blocked",
            email=f"ab.{uuid4().hex[:6]}@gmail.com",
        ) as admin,
    ):
        valid_png = _make_image_bytes(1280, 720, "PNG")
        small_png = _make_image_bytes(800, 600, "PNG")
        large_png = _make_image_bytes(1800, 1000, "PNG")

        # Campus User & Admin blocked (403)
        for denied in (student, admin):
            res = client.post(
                "/api/v3/uploads/evidence",
                files={"file": ("photo.png", valid_png, "image/png")},
                cookies=auth_cookies_for(denied.id),
            )
            assert res.status_code == 403

        # Validation failures (422) — fail before touching R2
        for bad_bytes in (b"", b"not-an-image", small_png, large_png, b"\x00" * 500_000):
            res = client.post(
                "/api/v3/uploads/evidence",
                files={"file": ("bad.png", bad_bytes, "image/png")},
                cookies=auth_cookies_for(col.id),
            )
            assert res.status_code == 422

        # Real live Cloudflare R2 upload as Collector + immediate cleanup delete
        uploaded_keys: list[str] = []
        try:
            res = client.post(
                "/api/v3/uploads/evidence",
                files={"file": ("intake.png", valid_png, "image/png")},
                cookies=auth_cookies_for(col.id),
            )
            assert res.status_code == 200
            body = res.json()
            assert body["key"].startswith(f"evidence/{col.id}/")
            assert body["key"].endswith(".png")
            assert body["url"].startswith("https://")
            assert body["url"].endswith("/" + body["key"])
            uploaded_keys.append(body["key"])

            # Technician also permitted to upload evidence
            res_tech = client.post(
                "/api/v3/uploads/evidence",
                files={"file": ("batch.webp", _make_image_bytes(1400, 900, "WEBP"), "image/webp")},
                cookies=auth_cookies_for(tech.id),
            )
            assert res_tech.status_code == 200
            t_body = res_tech.json()
            assert t_body["key"].startswith(f"evidence/{tech.id}/")
            assert t_body["key"].endswith(".webp")
            uploaded_keys.append(t_body["key"])
        finally:
            for key in uploaded_keys:
                r2.delete_evidence_object(key)


def test_pending_photo_normal_ticket_version_continuity_and_24h_expiry(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=28)
    t_now = week_mon + timedelta(hours=9, minutes=5)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Photo A", email=f"cpa.{uuid4().hex[:6]}@gmail.com") as col_a,
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Photo B", email=f"cpb.{uuid4().hex[:6]}@gmail.com") as col_b,
    ):
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col_a.id, slot["id"]),
        )
        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col_a.id)).status_code == 204
        assert client.post("/api/v3/collector/direct", json={"visitor": "", "override": False}, cookies=auth_cookies_for(col_a.id)).status_code == 204

        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND status = 'SERVING'", (slot["id"],))
        form_id = str(cur.fetchone()["id"])

        # Another Collector cannot read this form -> 409
        assert client.get(
            "/api/v3/collector/getPendingPhoto",
            params={"formId": form_id},
            cookies=auth_cookies_for(col_b.id),
        ).status_code == 409

        # Initial GET -> version 0, url null, updatedAt null, no savedUrl key
        r0 = client.get("/api/v3/collector/getPendingPhoto", params={"formId": form_id}, cookies=auth_cookies_for(col_a.id))
        assert r0.status_code == 200
        d0 = r0.json()
        assert d0 == {"formId": form_id, "version": 0, "url": None, "updatedAt": None}
        assert "savedUrl" not in d0

        # Ownership guard: Collector A cannot submit Collector B's R2 URL -> 403
        url_b = _fake_owned_url(col_b.id)
        assert (
            client.post(
                "/api/v3/collector/uploadPendingPhoto",
                json={"formId": form_id, "photo": url_b, "expectedVersion": 0},
                cookies=auth_cookies_for(col_a.id),
            ).status_code
            == 403
        )

        # Upload v0 -> v1
        url1 = _fake_owned_url(col_a.id)
        r1 = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={"formId": form_id, "photo": url1, "expectedVersion": 0},
            cookies=auth_cookies_for(col_a.id),
        )
        assert r1.status_code == 200
        d1 = r1.json()
        assert d1["version"] == 1
        assert d1["url"] == url1
        assert d1["updatedAt"] is not None
        assert "savedUrl" not in d1

        # Verify persisted in public.pending_photos
        cur.execute("SELECT version, storage_key FROM public.pending_photos WHERE collector_id = %s", (col_a.id,))
        row = cur.fetchone()
        assert row is not None and row["version"] == 1

        # Replace v1 -> v2
        url2 = _fake_owned_url(col_a.id)
        r2 = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={"formId": form_id, "photo": url2, "expectedVersion": 1},
            cookies=auth_cookies_for(col_a.id),
        )
        assert r2.status_code == 200
        assert r2.json()["version"] == 2
        assert r2.json()["url"] == url2

        # Stale expectedVersion=1 -> 409 PHOTO_VERSION_CONFLICT
        r_stale = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={"formId": form_id, "photo": url1, "expectedVersion": 1},
            cookies=auth_cookies_for(col_a.id),
        )
        assert r_stale.status_code == 409
        assert r_stale.json()["code"] == "PHOTO_VERSION_CONFLICT"

        # Clear v2 -> v3 (deletes DB row, preserves version continuity!)
        r3 = client.post(
            "/api/v3/collector/clearPendingPhoto",
            json={"formId": form_id, "expectedVersion": 2},
            cookies=auth_cookies_for(col_a.id),
        )
        assert r3.status_code == 200
        d3 = r3.json()
        assert d3["version"] == 3
        assert d3["url"] is None
        assert d3["updatedAt"] is not None
        cur.execute("SELECT COUNT(*) AS cnt FROM public.pending_photos WHERE collector_id = %s", (col_a.id,))
        assert cur.fetchone()["cnt"] == 0

        # Re-upload v3 -> v4 (continues monotonic sequence across delete!)
        url3 = _fake_owned_url(col_a.id)
        r4 = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={"formId": form_id, "photo": url3, "expectedVersion": 3},
            cookies=auth_cookies_for(col_a.id),
        )
        assert r4.status_code == 200
        assert r4.json()["version"] == 4
        assert r4.json()["url"] == url3

        # Advance virtual clock +24h -> 24-hour TTL expires DB row and bumps version 4 -> 5!
        set_test_clock(cur, t_now + timedelta(hours=24, minutes=1))
        r5 = client.get("/api/v3/collector/getPendingPhoto", params={"formId": form_id}, cookies=auth_cookies_for(col_a.id))
        assert r5.status_code == 200
        d5 = r5.json()
        assert d5["version"] == 5
        assert d5["url"] is None
        cur.execute("SELECT COUNT(*) AS cnt FROM public.pending_photos WHERE collector_id = %s", (col_a.id,))
        assert cur.fetchone()["cnt"] == 0


def test_pending_photo_priority_declaration_isolation_and_edit_item_saved_url(isolated_api):
    client, cur = isolated_api
    week_mon = future_monday_myt(cur, weeks_ahead=30)
    t_now = week_mon + timedelta(hours=9, minutes=5)
    set_test_clock(cur, t_now)
    _, slots = ensure_weekly_roster_and_slots(cur, week_mon.date())
    slot = slots[0]

    with (
        temporary_auth_user(cur, role="COLLECTOR", full_name="Col Prio Edit", email=f"cpe.{uuid4().hex[:6]}@gmail.com") as col,
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="Prio Donor", email=f"pd.{uuid4().hex[:6]}@mail.apu.edu.my") as donor,
    ):
        cur.execute(
            "UPDATE public.booth_slots SET collector_id = %s, status = 'CONFIRMED', confirmed_opening_at = public.app_now() WHERE id = %s",
            (col.id, slot["id"]),
        )
        bkg = create_priority_booking(cur, campus_user_id=donor.id, booth_slot_id=slot["id"], priority_ticket_code="B001")
        dec1_code = bkg["declared"]["declared_code"]
        cur.execute(
            """
            INSERT INTO public.declared_booking_items (priority_booking_id, category, size_tier, model_description)
            VALUES (%s, 'PHONE_TABLET', 'SMALL', 'iPhone 12')
            RETURNING id, declared_code
            """,
            (bkg["id"],),
        )
        dec2_code = cur.fetchone()["declared_code"]

        assert client.post("/api/v3/collector/open", json={"id": slot["slot_code"]}, cookies=auth_cookies_for(col.id)).status_code == 204
        cur.execute("SELECT id FROM public.queue_tickets WHERE booth_slot_id = %s AND ticket_code = 'B001'", (slot["id"],))
        ticket_id = cur.fetchone()["id"]
        assert client.post("/api/v3/collector/call", json={"id": str(ticket_id)}, cookies=auth_cookies_for(col.id)).status_code == 204
        assert client.post("/api/v3/collector/serve", json={"id": str(ticket_id)}, cookies=auth_cookies_for(col.id)).status_code == 204

        # Upload pending photo on DEC-1 -> succeeds (v1)
        url1 = _fake_owned_url(col.id)
        r_dec1 = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={"formId": dec1_code, "photo": url1, "expectedVersion": 0},
            cookies=auth_cookies_for(col.id),
        )
        assert r_dec1.status_code == 200 and r_dec1.json()["version"] == 1

        # Reading DEC-2 MUST NEVER leak DEC-1's photo!
        r_dec2_get = client.get(
            "/api/v3/collector/getPendingPhoto",
            params={"formId": dec2_code},
            cookies=auth_cookies_for(col.id),
        )
        assert r_dec2_get.status_code == 200
        assert r_dec2_get.json()["url"] is None
        assert r_dec2_get.json()["version"] == 0

        # Trying to upload on DEC-2 while DEC-1 has active pending photo -> 409 conflict
        url2 = _fake_owned_url(col.id)
        assert (
            client.post(
                "/api/v3/collector/uploadPendingPhoto",
                json={"formId": dec2_code, "photo": url2, "expectedVersion": 0},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )

        # Clear DEC-1 -> unlocks DEC-2!
        assert (
            client.post(
                "/api/v3/collector/clearPendingPhoto",
                json={"formId": dec1_code, "expectedVersion": 1},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 200
        )
        assert (
            client.post(
                "/api/v3/collector/uploadPendingPhoto",
                json={"formId": dec2_code, "photo": url2, "expectedVersion": 0},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 200
        )
        # Clear DEC-2 so Collector slot is free for Edit Item test
        assert (
            client.post(
                "/api/v3/collector/clearPendingPhoto",
                json={"formId": dec2_code, "expectedVersion": 1},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 200
        )

        # Insert an editable RECEIVED ewaste_item for this Collector
        saved_key = f"evidence/{col.id}/{uuid4().hex}.png"
        cur.execute(
            """
            INSERT INTO public.ewaste_items (
              booth_slot_id, queue_ticket_id, donor_account_id, collected_by_collector_id,
              category, size_tier, model_description, is_hazardous, intake_photo_key,
              status, data_wipe_status
            )
            VALUES (%s, %s, %s, %s, 'LAPTOP', 'MEDIUM', 'ThinkPad X1', false, %s, 'RECEIVED', 'PENDING')
            RETURNING item_code
            """,
            (slot["id"], ticket_id, donor.id, col.id, saved_key),
        )
        item_code = cur.fetchone()["item_code"]
        expected_saved_url = r2.storage_key_to_url(saved_key)

        # Edit form with no pending photo -> includes savedUrl!
        r_edit0 = client.get("/api/v3/collector/getPendingPhoto", params={"formId": item_code}, cookies=auth_cookies_for(col.id))
        assert r_edit0.status_code == 200
        e0 = r_edit0.json()
        assert e0["url"] is None
        assert e0["savedUrl"] == expected_saved_url

        # Upload replacement pending photo -> savedUrl OMITTED while url is active!
        url_new = _fake_owned_url(col.id)
        r_edit1 = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={"formId": item_code, "photo": url_new, "expectedVersion": 0},
            cookies=auth_cookies_for(col.id),
        )
        assert r_edit1.status_code == 200
        e1 = r_edit1.json()
        assert e1["url"] == url_new
        assert "savedUrl" not in e1

        # Clear replacement pending photo -> savedUrl reappears!
        r_edit2 = client.post(
            "/api/v3/collector/clearPendingPhoto",
            json={"formId": item_code, "expectedVersion": 1},
            cookies=auth_cookies_for(col.id),
        )
        assert r_edit2.status_code == 200
        e2 = r_edit2.json()
        assert e2["url"] is None
        assert e2["savedUrl"] == expected_saved_url
        assert e2["version"] == 2

        # Regression: an orphaned pending_photos row (e.g. after server restart / cross-host switch)
        # must NOT lock the Collector out for 24h when uploading on a valid form!
        url_orphan = _fake_owned_url(col.id)
        assert (
            client.post(
                "/api/v3/collector/uploadPendingPhoto",
                json={"formId": item_code, "photo": url_orphan, "expectedVersion": 2},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 200
        )
        # Simulate process restart / switching hosts -> in-memory scope map cleared
        from app.services.collector.photos import reset_photo_store

        reset_photo_store()
        # Re-read form -> version is 0 after restart; uploading a fresh photo cleans up the orphan!
        r_after_restart = client.get(
            "/api/v3/collector/getPendingPhoto",
            params={"formId": item_code},
            cookies=auth_cookies_for(col.id),
        )
        assert r_after_restart.status_code == 200
        url_fresh = _fake_owned_url(col.id)
        r_replace = client.post(
            "/api/v3/collector/uploadPendingPhoto",
            json={
                "formId": item_code,
                "photo": url_fresh,
                "expectedVersion": r_after_restart.json()["version"],
            },
            cookies=auth_cookies_for(col.id),
        )
        assert r_replace.status_code == 200
        assert r_replace.json()["url"] == url_fresh


def test_sse_events_endpoint_authorization_rules(isolated_api):
    client, cur = isolated_api
    with (
        temporary_auth_user(cur, role="CAMPUS_USER", full_name="SSE Student", email=f"sse.{uuid4().hex[:6]}@mail.apu.edu.my") as student,
        temporary_auth_user(cur, role="COLLECTOR", full_name="SSE Collector", email=f"ssec.{uuid4().hex[:6]}@gmail.com") as col,
    ):
        # Unauthenticated dashboard -> 403
        assert client.get("/api/v3/events", params={"topic": "dashboard"}).status_code == 403

        # Invalid topic -> 422
        assert client.get("/api/v3/events", params={"topic": "unknown"}).status_code == 422

        # Student cannot subscribe to pending-photo -> 403
        assert (
            client.get(
                "/api/v3/events",
                params={"topic": "pending-photo", "formId": "DEC-001"},
                cookies=auth_cookies_for(student.id),
            ).status_code
            == 403
        )

        # Missing formId for pending-photo -> 422
        assert (
            client.get(
                "/api/v3/events",
                params={"topic": "pending-photo"},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 422
        )

        # Unauthorized formId for pending-photo -> 409
        assert (
            client.get(
                "/api/v3/events",
                params={"topic": "pending-photo", "formId": "DEC-999"},
                cookies=auth_cookies_for(col.id),
            ).status_code
            == 409
        )
