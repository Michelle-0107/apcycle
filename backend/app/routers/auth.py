from fastapi import APIRouter, BackgroundTasks, Request, Response, status

from app.core.auth import (
    clear_session_cookie,
    create_session_token,
    is_deactivated_admin,
    set_session_cookie,
    verify_session_token,
)
from app.core.config import get_settings
from app.db.pool import db_readonly, db_tx
from app.core.errors import ApiError
from app.core.events import publish_invalidation
from app.services.admin.activation import activate
from app.services.admin.host import check_write_request
from app.services.admin.mail import InvitationLinks
from app.services.admin.postgres_commands import CommandStore
from app.schemas.auth import (
    AccountOut,
    ActivateStaffRequest,
    ChallengeOut,
    EmailOnlyRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    VerifyEmailRequest,
)
from app.services.shared.auth_service import (
    activate_staff_account,
    build_account_out,
    dispatch_email_if_present,
    login_with_email,
    register_campus_user,
    request_password_recovery,
    resend_verification,
    reset_password,
    verify_campus_email,
)
from app.services.shared.deadlines import run_deadlines_tx

router = APIRouter(prefix="/api/v3/auth", tags=["auth"])


@router.get("/session", response_model=AccountOut | None)
def get_auth_session(
    request: Request,
    response: Response,
) -> AccountOut | None:
    token = request.cookies.get(get_settings().SESSION_COOKIE_NAME)
    if not token:
        return None
    account_id = verify_session_token(token)
    if account_id is None:
        clear_session_cookie(response)
        return None
    run_deadlines_tx()
    with db_readonly() as cur:
        account_out = build_account_out(cur, account_id)
    if (account_out is None or account_out.status in ("INVITED", "BANNED")
            or is_deactivated_admin(account_out.role, account_out.status)):
        clear_session_cookie(response)
        return None
    return account_out


@router.post("/login", response_model=AccountOut)
def post_auth_login(body: LoginRequest, response: Response) -> AccountOut:
    run_deadlines_tx()
    with db_readonly() as cur:
        account_id, account_out = login_with_email(
            cur,
            identity=body.identity,
            password=body.password,
        )
    token = create_session_token(account_id, remember=body.remember)
    set_session_cookie(response, token, remember=body.remember)
    return account_out


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def post_auth_logout() -> Response:
    resp = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_session_cookie(resp)
    return resp


@router.post("/register", response_model=ChallengeOut)
def post_auth_register(body: RegisterRequest) -> ChallengeOut:
    with db_tx() as cur:
        challenge, email_job = register_campus_user(
            cur,
            name=body.name,
            email=body.email,
            password=body.password,
        )
    dispatch_email_if_present(email_job)
    return challenge


@router.post("/resendVerification", response_model=ChallengeOut)
def post_auth_resend_verification(body: EmailOnlyRequest) -> ChallengeOut:
    with db_tx() as cur:
        challenge, email_job = resend_verification(cur, email=body.email)
    dispatch_email_if_present(email_job)
    return challenge


@router.post("/verifyEmail", response_model=AccountOut)
def post_auth_verify_email(body: VerifyEmailRequest, response: Response) -> AccountOut:
    with db_tx() as cur:
        account_id, account_out = verify_campus_email(
            cur,
            email=body.email,
            token=body.token,
        )
    token = create_session_token(account_id, remember=False)
    set_session_cookie(response, token, remember=False)
    return account_out


@router.post("/activate", response_model=AccountOut)
def post_auth_activate(body: ActivateStaffRequest, request: Request, response: Response) -> AccountOut:
    if "." in body.token:
        settings = get_settings()
        check_write_request(request, settings.cors_origin_list)
        email = body.email.strip().lower()
        job = InvitationLinks(settings).resolve(body.token.strip(), email)
        auth = request.app.state.admin_identity
        if auth is None:
            raise ApiError(502, "Staff identity service unavailable.")
        store = CommandStore(db_tx=db_tx, publish=publish_invalidation)

        def finish(tx):
            uid, _ = activate(tx, email, job, body.password, auth)
            account = build_account_out(tx.db, uid)
            if account is None or account.status != "ACTIVE":
                raise ApiError(409, "Staff activation could not be confirmed.")
            return uid, account

        account_id, account_out = store.run(finish, None)
    else:
        with db_tx() as cur:
            account_id, account_out = activate_staff_account(
                cur, email=body.email, token=body.token, password=body.password,
            )
        publish_invalidation("dashboard")
    response.headers["Cache-Control"] = "private, no-store"
    token = create_session_token(account_id, remember=False)
    set_session_cookie(response, token, remember=False)
    return account_out


@router.post("/recover", response_model=ChallengeOut)
def post_auth_recover(body: EmailOnlyRequest, background: BackgroundTasks) -> ChallengeOut:
    with db_tx() as cur:
        challenge, email_job = request_password_recovery(cur, email=body.email)
    # Do not expose account existence through provider latency or delivery errors.
    background.add_task(dispatch_email_if_present, email_job)
    return challenge


@router.post("/resetPassword", status_code=status.HTTP_204_NO_CONTENT)
def post_auth_reset_password(body: ResetPasswordRequest) -> Response:
    with db_tx() as cur:
        reset_password(
            cur,
            email=body.email,
            token=body.token,
            password=body.password,
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
