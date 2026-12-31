from typing import Any
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
import psycopg


class ApiError(Exception):
    """Canonical APCycle v3 API error matching docs/api-contract.md."""

    def __init__(
        self,
        status_code: int,
        message: str,
        *,
        code: str | None = None,
        locked_until: str | None = None,
        remaining_attempts: int | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.code = code
        self.locked_until = locked_until
        self.remaining_attempts = remaining_attempts

    def to_payload(self) -> dict[str, Any]:
        payload: dict[str, Any] = {"message": self.message}
        if self.code is not None:
            payload["code"] = self.code
        if self.locked_until is not None:
            payload["lockedUntil"] = self.locked_until
        if self.remaining_attempts is not None:
            payload["remainingAttempts"] = self.remaining_attempts
        return payload


def _format_validation_error(exc: RequestValidationError) -> str:
    errors = exc.errors()
    if not errors:
        return "Invalid request payload."
    first = errors[0]
    loc_parts = [str(p) for p in first.get("loc", ()) if p != "body"]
    loc = ".".join(loc_parts)
    msg = first.get("msg", "Invalid input.")
    if first.get("type") == "extra_forbidden":
        return f"Unexpected field: {loc}." if loc else "Unexpected field in request."
    return f"{loc}: {msg}" if loc else msg


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def handle_api_error(_request: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=exc.to_payload())

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"message": _format_validation_error(exc)})

    @app.exception_handler(psycopg.errors.UniqueViolation)
    async def handle_unique_violation(_request: Request, exc: psycopg.errors.UniqueViolation) -> JSONResponse:
        detail = (exc.diag.constraint_name or "unique constraint").replace("_", " ")
        return JSONResponse(status_code=409, content={"message": f"Conflict on {detail}."})

    @app.exception_handler(psycopg.errors.CheckViolation)
    async def handle_check_violation(_request: Request, exc: psycopg.errors.CheckViolation) -> JSONResponse:
        detail = (exc.diag.constraint_name or "data constraint").replace("_", " ")
        return JSONResponse(status_code=422, content={"message": f"Invalid state or value ({detail})."})

    @app.exception_handler(psycopg.errors.RaiseException)
    async def handle_pg_raise(_request: Request, exc: psycopg.errors.RaiseException) -> JSONResponse:
        msg = (exc.diag.message_primary or "Operation rejected by database rule.").strip()
        return JSONResponse(status_code=409, content={"message": msg})
