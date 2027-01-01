"""Development-only Admin bridge while shared role routing is being integrated."""
from typing import Literal

from fastapi import APIRouter, Depends, Response
from fastapi.responses import StreamingResponse

from app.services.admin.commands import AdminService
from app.services.admin.errors import ApiError
from app.services.admin.host import shared_admin_actor
from app.services.admin.notifications import READ_PATH, READ_BODY, read_target
from app.services.admin.postgres_commands import CommandStore


def preview_router(settings, images):
    from app.core.auth import get_optional_actor, require_active_admin
    from app.core.events import event_broker, publish_invalidation
    from app.db.pool import db_tx
    if settings.APP_ENV != "development":
        raise ValueError("Admin preview is development-only")
    router = APIRouter()
    actor = shared_admin_actor(require_active_admin, settings.cors_origin_list, development=True)
    store = CommandStore(db_tx=db_tx, publish=publish_invalidation)
    service = AdminService(store, None, images, None)

    @router.get("/api/v3/auth/session")
    def session(response: Response, account=Depends(get_optional_actor)):
        response.headers["Cache-Control"] = "private, no-store"
        if account is None:
            return None
        if account.role != "ADMIN" or account.status != "ACTIVE":
            raise ApiError(403, "Active admin required")
        def load(tx):
            row = tx.db.execute("""
                SELECT a.account_code,a.full_name,a.email,a.created_at,
                       u.email_confirmed_at IS NOT NULL AS verified
                FROM public.accounts a JOIN auth.users u ON a.id=u.id
                WHERE a.id=%s AND a.status='ACTIVE' AND a.role='ADMIN'
            """,(account.id,)).fetchone()
            if not row:
                raise ApiError(403, "Active admin required")
            return dict(id=row["account_code"], accountCode=row["account_code"],
                        name=row["full_name"],email=row["email"],createdAt=row["created_at"],
                        verified=row["verified"],role="ADMIN",status="ACTIVE",strikes=[],
                        strikeCount=None,strikesPaused=False,strikesExpireAt=None,
                        opsPointsBalance=0,depositStakePts=None,ecoPoints=0,rewardPoints=0)
        return store.read(load,None)

    @router.get("/api/v3/shared/dashboard")
    def dashboard(response: Response, uid=Depends(actor)):
        response.headers["Cache-Control"] = "private, no-store"
        return service.dashboard(uid)

    @router.post(READ_PATH, status_code=204, openapi_extra=READ_BODY)
    def read(uid=Depends(actor), target=Depends(read_target)):
        return service.read_notifications(uid,target)

    @router.get("/api/v3/events")
    async def events(topic: Literal["dashboard"], uid=Depends(actor)):
        return StreamingResponse(event_broker.subscribe(topic),media_type="text/event-stream",
                                 headers={"Cache-Control":"private, no-store","X-Accel-Buffering":"no"})

    return router
