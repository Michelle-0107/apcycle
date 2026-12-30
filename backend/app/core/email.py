import logging
from typing import Literal
import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

EmailPurpose = Literal[
    "SIGNUP_VERIFICATION",
    "PASSWORD_RESET",
    "STAFF_INVITE",
    "URGENT_BOOTH_CLOSURE",
]

_ALLOWED_PURPOSES = frozenset(
    {"SIGNUP_VERIFICATION", "PASSWORD_RESET", "STAFF_INVITE", "URGENT_BOOTH_CLOSURE"}
)


def send_email(
    *,
    to_email: str,
    subject: str,
    html_body: str,
    purpose: EmailPurpose,
) -> bool:
    """Dispatch one of the 4 official APCycle v3 email triggers via Resend."""
    if purpose not in _ALLOWED_PURPOSES:
        raise ValueError(f"Unsupported email trigger purpose: {purpose}")

    settings = get_settings()
    if not settings.RESEND_API_KEY.strip() or not settings.EMAIL_FROM.strip():
        logger.warning(
            "Skipping %s email to %s because RESEND_API_KEY or EMAIL_FROM is not configured.",
            purpose,
            to_email,
        )
        return False

    try:
        resp = httpx.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {settings.RESEND_API_KEY.strip()}",
                "Content-Type": "application/json",
            },
            json={
                "from": settings.EMAIL_FROM.strip(),
                "to": [to_email.strip().lower()],
                "subject": subject,
                "html": html_body,
            },
            timeout=10.0,
        )
        if resp.status_code >= 400:
            logger.error("Resend %s email failed (%s): %s", purpose, resp.status_code, resp.text[:300])
            return False
        return True
    except Exception as exc:
        logger.error("Resend %s email exception: %s", purpose, exc)
        return False
