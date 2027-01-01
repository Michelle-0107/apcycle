"""Optional handoff for the team's public auth.activate endpoint."""
from hashlib import sha256

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr

from app.services.admin.errors import ApiError
from app.services.admin.host import check_write_request
from app.services.admin.invitations import current_invitation
from app.services.admin.postgres_invitations import complete_staff_activation
from app.services.admin.staff_auth import IdentityUnavailable, PasswordRejected


class Activation(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    email: str = Field(min_length=3, max_length=255)
    token: SecretStr = Field(min_length=1, max_length=256)
    password: SecretStr = Field(min_length=8, max_length=1024)


def activate(tx, email, job, password, auth):
    # Only lock public rows. The separate Supabase Auth request must update auth.users.
    row = tx.db.execute("""
        SELECT a.id,a.email,a.status,a.role,p.activated_at,p.invite_expires_at,
               lower(u.email) AS auth_email,u.email_confirmed_at,
               u.raw_user_meta_data->>'signup_type' AS signup_type,
               u.raw_app_meta_data->>'apcycle_staff_activation' AS marker
        FROM public.accounts a JOIN public.staff_profiles p ON p.account_id=a.id
        JOIN auth.users u ON u.id=a.id WHERE a.email=%s
        FOR UPDATE OF a,p NOWAIT
    """,(email,)).fetchone()
    marker = sha256(job.encode()).hexdigest()
    if (not row or row["status"]!="INVITED" or row["activated_at"] is not None
            or row["role"] not in ("ADMIN","COLLECTOR","TECHNICIAN")
            or row["signup_type"]!="STAFF" or row["auth_email"]!=email
            or not current_invitation(tx.db,row["id"],job,row)
            or tx.instant >= row["invite_expires_at"]):
        raise ApiError(403,"Invalid or expired invitation.")
    if row["email_confirmed_at"] is None:
        try:
            auth.activate(row["id"],password,marker)
        except PasswordRejected:
            raise ApiError(422,"Choose a different password that meets the password policy.") from None
        except IdentityUnavailable:
            raise ApiError(502,"Staff identity service unavailable.") from None
    elif row["marker"] != marker:
        raise ApiError(403,"Invalid or expired invitation.")
    # A lost acknowledgement may leave Auth confirmed while public state rolls back.
    # Only this same invitation may finish it, without changing the password again.
    account = complete_staff_activation(tx, account_id=row["id"], verified_email=email,
                                        job_key=job, marker=marker)
    return row["id"], account


def activation_router(store, links, auth, origins, issue_cookie):
    router = APIRouter()

    @router.post("/api/v3/auth/activate")
    def activate_staff(body: Activation, request: Request, response: Response):
        check_write_request(request,origins)
        email = body.email.strip().lower()
        job = links.resolve(body.token.get_secret_value(),email)
        uid, account = store.run(lambda tx: activate(tx,email,job,
            body.password.get_secret_value(),auth),None)
        response.headers["Cache-Control"]="private, no-store"
        issue_cookie(response,uid)
        return account

    return router
