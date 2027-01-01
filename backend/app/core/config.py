from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_ROOT / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # App & CORS
    APP_ENV: str = "development"
    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ORIGINS: str = "http://localhost:5173"

    # Cookies & Sessions
    SESSION_SECRET: str = ""
    COOKIE_DOMAIN: str = ""
    COOKIE_SECURE: bool = False
    SESSION_COOKIE_NAME: str = "apcycle_session"
    GUEST_COOKIE_NAME: str = "apcycle_guest"

    # Database & Supabase
    DATABASE_URL: str = ""
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""

    # Cloudflare R2 (Evidence & Batch Photos)
    R2_ENDPOINT: str = ""
    R2_ACCESS_KEY_ID: str = ""
    R2_SECRET_ACCESS_KEY: str = ""
    R2_BUCKET: str = "apcycle-assets"
    R2_PUBLIC_URL: str = ""

    # Email (Resend — 4 Auth/Ops Triggers)
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = ""

    # Security & Staging Controls
    ADMIN_PASSKEY: str = ""
    ENABLE_VIRTUAL_CLOCK: bool = False

    @property
    def admin_cleanup_ready(self) -> bool:
        return bool(self.R2_ENDPOINT and self.R2_ACCESS_KEY_ID and self.R2_SECRET_ACCESS_KEY and self.R2_BUCKET)

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]
        if not origins and self.FRONTEND_URL:
            origins = [self.FRONTEND_URL.strip().rstrip("/")]
        return [o for o in origins if o != "*"]

    @property
    def cookie_domain_or_none(self) -> str | None:
        val = self.COOKIE_DOMAIN.strip()
        return val or None

    @property
    def r2_public_base(self) -> str:
        return self.R2_PUBLIC_URL.strip().rstrip("/")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
