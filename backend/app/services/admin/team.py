"""Shared host wiring. No environment loading, route registration or I/O at import."""
from contextlib import asynccontextmanager, closing
from threading import Event, Thread

from fastapi import APIRouter
from starlette.routing import Match

from app.routers.admin import build_postgres_admin_router
from app.services.admin.errors import ApiError
from app.services.admin.host import admin_error
from app.services.admin.postgres_outbox import DeliveryQueue, serve_outbox


class EvidenceReader:
    """Read an object only from the configured bucket, never from a client URL."""
    def __init__(self, client, bucket, validate):
        self.client = client
        self.bucket = bucket
        self.validate = validate

    def read(self, key):
        if (not isinstance(key, str) or not key or not key.isprintable()
                or key != key.strip() or len(key.encode()) > 1024
                or any(p in ("", ".", "..") for p in key.split("/"))
                or any(c in key for c in ("\\", ":", "?", "#", "%"))):
            raise ApiError(409, "Invalid evidence key.")
        try:
            result = self.client().get_object(Bucket=self.bucket, Key=key, Range="bytes=0-499999")
            with closing(result["Body"]) as stream:
                data = stream.read(500000)
            if not data or len(data) >= 500000:
                raise ValueError()
            if result.get("ContentLength", len(data)) != len(data):
                raise ValueError()
            expected_range = f"bytes 0-{len(data)-1}/{len(data)}"
            if result.get("ContentRange", expected_range) != expected_range:
                raise ValueError()
            self.validate(data)
            return data
        except Exception:
            raise ApiError(502, "Evidence unavailable.") from None


def _registered(app, path, method):
    # FastAPI can keep include_router() as a nested route without a .path.
    # Probe dispatch without executing dependencies or caching an incomplete OpenAPI.
    return any(route.matches({"type": "http", "method": method, "path": path,
                              "root_path": "", "headers": [], "app": app})[0] == Match.FULL
               for route in app.routes)


def mount_admin(app, *, staff_auth=None, provider=None, verify_passkey=None, images=None,
                supabase_staff=False, resend_staff=False, delete_pending=None, admin_preview=False, r2_cleanup=False,
                require_submission_seal=False):
    """Mount once before startup. A missing adapter leaves its operations unavailable."""
    from app.core.auth import require_active_admin
    from app.core.config import get_settings
    from app.core.events import publish_invalidation
    from app.db.pool import db_tx, get_pool

    from app.services.admin.passkeys import configured_verifier
    settings = get_settings()
    if verify_passkey is None:
        verify_passkey = configured_verifier(settings.ADMIN_PASSKEY)
    from app.services.admin.pending_r2 import PendingCleanup
    if r2_cleanup:
        if delete_pending is not None or provider is not None:
            raise ValueError("Choose one cleanup provider")
        from app.core.r2 import _get_r2_client
        if not (settings.R2_ENDPOINT and settings.R2_ACCESS_KEY_ID and settings.R2_SECRET_ACCESS_KEY):
            raise ValueError("R2 cleanup requires storage credentials")
        delete_pending = PendingCleanup(_get_r2_client, settings.R2_BUCKET)
    cleanup_only = delete_pending is not None and not resend_staff
    if cleanup_only:
        from types import SimpleNamespace
        if provider is not None or not callable(delete_pending) or staff_auth is not None or supabase_staff:
            raise ValueError("Standalone cleanup cannot deliver invitations")
        provider = SimpleNamespace(delete_pending=delete_pending)
    if resend_staff:
        from app.services.admin.mail import ResendDelivery
        if provider is not None or staff_auth is not None:
            raise ValueError("Choose one staff delivery configuration")
        provider = ResendDelivery(settings,delete_pending=delete_pending)
        supabase_staff = True
    if supabase_staff:
        from app.services.admin.staff_auth import SupabaseStaffAuth
        if staff_auth is not None:
            raise ValueError("Use only one staff identity adapter")
        staff_auth = SupabaseStaffAuth(settings)

    if images is None and settings.R2_BUCKET:
        from app.core.r2 import _get_r2_client, validate_evidence_image
        images = EvidenceReader(_get_r2_client, settings.R2_BUCKET, validate_evidence_image)
    required = ("invite", "closure") if resend_staff else ("invite", "closure", "delete_pending")
    if cleanup_only:
        required = ("delete_pending",)
    if provider is not None and not all(callable(getattr(provider, name, None)) for name in required):
        raise ValueError("Incomplete delivery provider")
    if staff_auth is not None and provider is None:
        raise ValueError("Staff invitations require a delivery provider")
    queue = None
    if provider is not None:
        cleanup = provider.delete_pending
        queue = DeliveryQueue(allow_cleanup=callable(cleanup), allow_mail=not cleanup_only,
                              accepts_photo=cleanup.accepts if isinstance(cleanup, PendingCleanup) else None)

    @asynccontextmanager
    async def lifespan(_app):
        if queue is None:
            yield
            return
        stop = Event()
        worker = Thread(target=serve_outbox, name="admin-delivery", daemon=True,
                        args=(lambda: get_pool().connection(), provider, stop),
                        kwargs={"delivery": queue})
        worker.start()
        try:
            yield
        finally:
            stop.set()
            import asyncio
            await asyncio.to_thread(worker.join)

    router = APIRouter(lifespan=lifespan)
    admin = build_postgres_admin_router(
        resolve_account=require_active_admin, origins=settings.cors_origin_list,
        development=settings.APP_ENV == "development", db_tx=db_tx,
        delivery=queue, publish=publish_invalidation, images=images,
        staff_auth=staff_auth, verify_passkey=verify_passkey,
        require_submission_seal=require_submission_seal)
    if any(_registered(app, r.path, m) for r in admin.routes for m in r.methods):
        raise ValueError("Admin endpoints already registered")
    router.include_router(admin)
    app.state.admin_images = images
    app.state.admin_identity = staff_auth
    if resend_staff and not _registered(app, "/api/v3/auth/activate", "POST"):
        from app.core.auth import create_session_token, set_session_cookie
        from app.services.admin.activation import activation_router
        from app.services.admin.postgres_commands import CommandStore

        def issue_cookie(response, uid):
            set_session_cookie(response, create_session_token(uid))

        store = CommandStore(db_tx=db_tx,publish=publish_invalidation)
        router.include_router(activation_router(store,provider.links,staff_auth,
                                               settings.cors_origin_list,issue_cookie))
    if admin_preview:
        from app.services.admin.preview import preview_router
        bridge = preview_router(settings,images)
        if any(_registered(app, r.path, m) for r in bridge.routes for m in r.methods):
            raise ValueError("Shared endpoints already registered")
        router.include_router(bridge)
    app.add_exception_handler(ApiError, admin_error)
    app.include_router(router)
    return queue
