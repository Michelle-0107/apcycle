"""Adapter for the shared FastAPI host. No standalone Cookie or CORS configuration."""
from urllib.parse import urlsplit
from uuid import UUID
from fastapi import Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from app.services.admin.errors import ApiError
from app.services.admin.notifications import READ_PATH


async def admin_error(request: Request, exc: ApiError):
    return JSONResponse(exc.body.model_dump(mode="json", exclude_none=True),
                        status_code=exc.status, headers={"Cache-Control": "private, no-store"})


def validate_origins(origins, *, development=False):
    for origin in origins:
        parsed = urlsplit(origin)
        local = (development is True and parsed.scheme == "http"
                 and parsed.hostname in {"localhost", "127.0.0.1", "::1"})
        if ((parsed.scheme != "https" and not local) or not parsed.hostname
                or parsed.username is not None or parsed.port == 0 or parsed.netloc.endswith(":")
                or any(c.isspace() or c in "*\\" for c in origin)
                or origin != f"{parsed.scheme}://{parsed.netloc}"):
            raise ValueError("Use an exact HTTPS origin or a development loopback origin")


def check_write_request(request: Request, allowed):
    if request.method not in {"GET", "HEAD"}:
        origins = request.headers.getlist("origin")
        if len(origins) != 1 or origins[0] not in allowed:
            raise HTTPException(403, "Untrusted origin")
        # shared.read validates its optional body separately, including bodyless POST.
        if (request.scope["route"].path != READ_PATH and
                request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json"):
            raise HTTPException(422, "JSON required")


def shared_admin_actor(resolve_account, origins, *, development=False):
    """Use only the account ID supplied by a trusted FastAPI Auth dependency."""
    if not callable(resolve_account):
        raise ValueError("An account dependency is required")
    allowed = frozenset(origins)
    if not allowed:
        raise ValueError("Trusted origins required")
    validate_origins(allowed, development=development)

    def guard(request: Request):
        check_write_request(request, allowed)

    async def actor(_=Depends(guard), account=Depends(resolve_account)) -> str:
        if (getattr(account, "role", None) == "ADMIN" and getattr(account, "status", None) == "ACTIVE"):
            account = account.id
        if isinstance(account, UUID):
            return str(account)
        if isinstance(account, str):
            try:
                return str(UUID(account))
            except ValueError:
                pass
        raise HTTPException(403, "Session required")

    return actor
