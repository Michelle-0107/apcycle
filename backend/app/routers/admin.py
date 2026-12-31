from fastapi import APIRouter, Body, Depends, Response
from app.services.admin.errors import ErrorBody
from app.services.admin.commands import AdminService
from app.schemas.admin import (Profile, DeleteReward, SaveReward, CreateReportExport,
                               ReportExportRecord, SettingsRequest, Reassign, ConfirmBatch,
                               Assign, Decision, Release, Challenge, Resend, Deactivate,
                               Reactivate, Ban, Unsuspend, ResetStake, Invite)


def build_admin_router(service: AdminService, session_actor):
    router = APIRouter(prefix="/api/v3/admin")
    errors = {status: {"model": ErrorBody} for status in (400, 403, 409, 422, 502)}

    @router.post("/updateProfile", status_code=204, responses=errors)
    def profile(body: Profile, actor: str = Depends(session_actor)):
        return service.profile(body, actor)

    @router.post("/saveReward", status_code=204,
              responses={s: errors[s] for s in (400, 403, 409, 422)})
    def save_catalog_reward(body: SaveReward, actor: str = Depends(session_actor)):
        return service.save_catalog_reward(body, actor)

    @router.post("/deleteReward", status_code=204, responses=errors)
    def deactivate_reward(body: DeleteReward, actor: str = Depends(session_actor)):
        return service.deactivate_reward(body, actor)

    @router.post("/createReportExport", response_model=ReportExportRecord,
              responses={s: errors[s] for s in (403, 409, 422, 502)})
    def create_report(body: CreateReportExport, actor: str = Depends(session_actor)):
        return service.create_report(body, actor)

    @router.get("/listReportExports", response_model=list[ReportExportRecord],
             responses={403: errors[403]})
    def report_history(response: Response, actor: str = Depends(session_actor)):
        response.headers["Cache-Control"] = "private, no-store"
        return service.report_history(actor)

    @router.post("/settings", status_code=204,
              responses={s: errors[s] for s in (403, 409, 422)})
    def settings(body: SettingsRequest, actor: str = Depends(session_actor)):
        return service.settings(body, actor)

    @router.post("/reassign", status_code=204,
              responses={s: errors[s] for s in (400, 403, 409, 422)})
    def admin_reassign(body: Reassign, actor: str = Depends(session_actor)):
        return service.admin_reassign(body, actor)

    @router.post("/confirm", status_code=204,
              responses={s: errors[s] for s in (400, 403, 409, 422)})
    def admin_confirm(body: ConfirmBatch, actor: str = Depends(session_actor)):
        return service.admin_confirm(body, actor)

    @router.post("/schedule", status_code=204,
              responses={s: errors[s] for s in (400, 403, 409, 422)})
    def schedule(body: Assign | Decision | Release = Body(discriminator="action"),
                 actor: str = Depends(session_actor)):
        return service.schedule(body, actor)

    @router.post("/account", response_model=Challenge,
              responses={**errors, 204: {"description": "Account status updated"}})
    def account_action(body: Resend | Deactivate | Reactivate | Ban | Unsuspend | ResetStake
                       = Body(discriminator="action"),
                       actor: str = Depends(session_actor)):
        result = service.account_action(body, actor)
        return result if result is not None else Response(status_code=204)

    @router.post("/invite", response_model=Challenge, responses=errors)
    def invite_staff(body: Invite, actor: str = Depends(session_actor)):
        return service.invite_staff(body, actor)

    return router


def build_postgres_admin_router(*, resolve_account, origins, connect=None, db_tx=None,
                                images=None, staff_auth=None, delivery=None,
                                verify_passkey=None, publish=None, development=False,
                                require_submission_seal=False):
    """Team entry point. The host owns middleware, exception handlers and shared routes."""
    from app.services.admin.host import shared_admin_actor
    from app.services.admin.postgres_commands import CommandStore

    actor = shared_admin_actor(resolve_account, origins, development=development)
    store = CommandStore(connect, staff_auth=staff_auth, db_tx=db_tx, delivery=delivery, publish=publish)
    return build_admin_router(AdminService(store, None, images, verify_passkey,
                                          require_submission_seal=require_submission_seal), actor)
