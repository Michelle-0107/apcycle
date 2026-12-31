from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.db.pool import close_pool, init_pool
from app.services.admin.team import mount_admin


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    if settings.DATABASE_URL:
        init_pool()
    try:
        yield
    finally:
        close_pool()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="APCycle API",
        docs_url="/docs" if settings.APP_ENV == "development" else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.APP_ENV == "development" else None,
        lifespan=lifespan,
    )

    # Strict cross-origin CORS matching docs/api-contract.md (never '*' with credentials).
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    register_exception_handlers(app)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    if settings.APP_ENV == "development":
        mount_admin(app, admin_preview=True)
    else:
        mount_admin(app)
    return app


app = create_app()
