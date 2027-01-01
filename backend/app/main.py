from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.db.pool import close_pool, init_pool, is_pool_initialized
from app.routers import auth, campus, clock, collector, shared
from app.services.admin.team import mount_admin


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    owned_pool = False
    if settings.DATABASE_URL and not is_pool_initialized():
        init_pool()
        owned_pool = True
    try:
        yield
    finally:
        if owned_pool:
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
    app.include_router(clock.router)
    app.include_router(auth.router)
    app.include_router(shared.router)
    app.include_router(campus.router)
    app.include_router(collector.router)
    mail_ready = bool(settings.EMAIL_FROM.strip() and settings.RESEND_API_KEY.strip()
                      and settings.SUPABASE_SERVICE_ROLE_KEY.strip() and settings.SUPABASE_URL.strip())
    mount_admin(app, resend_staff=mail_ready, r2_cleanup=settings.admin_cleanup_ready)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
