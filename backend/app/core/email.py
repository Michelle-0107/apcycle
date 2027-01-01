import logging
from typing import Literal
from uuid import uuid4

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
        logger.warning("Skipping %s email because email delivery is not configured.", purpose)
        return False

    headers = {
        "Authorization": f"Bearer {settings.RESEND_API_KEY.strip()}",
        "Content-Type": "application/json",
        "Idempotency-Key": f"apcycle/{uuid4()}",
    }
    payload = {
        "from": settings.EMAIL_FROM.strip(),
        "to": [to_email.strip().lower()],
        "subject": subject,
        "html": html_body,
    }
    # Retry a transient recovery failure once, using the same code and delivery key.
    attempts = 2 if purpose == "PASSWORD_RESET" else 1
    for attempt in range(attempts):
        try:
            resp = httpx.post("https://api.resend.com/emails", headers=headers, json=payload, timeout=10.0)
        except httpx.HTTPError:
            logger.warning("Resend %s transport failure on attempt %d", purpose, attempt + 1)
            continue
        if resp.is_success:
            return True
        logger.warning("Resend %s failed with HTTP %d", purpose, resp.status_code)
        if resp.status_code < 500:
            break
    return False
