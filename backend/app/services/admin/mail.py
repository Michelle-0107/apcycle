"""Staff activation links and idempotent Resend delivery for the Admin worker."""
from datetime import timezone, timedelta
from hashlib import sha256
from hmac import digest, compare_digest
from html import escape
import re
from urllib.parse import urlencode
from uuid import UUID

import httpx

from app.services.admin.errors import ApiError
from app.services.admin.host import validate_origins


class DeliveryFailed(Exception):
    pass


class InvitationLinks:
    def __init__(self, settings):
        self.origin = settings.FRONTEND_URL.rstrip("/")
        validate_origins([self.origin], development=settings.APP_ENV == "development")
        if self.origin not in settings.cors_origin_list or not settings.SESSION_SECRET.strip():
            raise ValueError("Trusted frontend and session signing secret required")
        self._key = digest(settings.SESSION_SECRET.encode(), b"APCycle/staff-invite/v1", "sha256")

    def token(self, job, email):
        if not job.startswith("invite:"):
            raise ValueError("Expected an invitation")
        nonce = UUID(job[7:]).hex
        tag = digest(self._key, (nonce+"|"+email.lower()).encode(), "sha256").hex()
        return nonce+"."+tag

    def resolve(self, token, email):
        if re.fullmatch(r"[0-9a-f]{32}\.[0-9a-f]{64}", token):
            job = "invite:"+str(UUID(token[:32]))
            if compare_digest(token, self.token(job, email)):
                return job
        raise ApiError(403, "Invalid or expired invitation.")

    def url(self, job, email):
        return self.origin+"/?"+urlencode(dict(view="activate", email=email, token=self.token(job,email)))


class ResendDelivery:
    """The team's send_email helper does not yet support Idempotency-Key."""
    def __init__(self, settings, *, delete_pending=None, transport=None):
        self.links = InvitationLinks(settings)
        self._sender = settings.EMAIL_FROM.strip()
        self._key = settings.RESEND_API_KEY.strip()
        if (not self._key or not self._sender or "@" not in self._sender
                or any(c in self._sender for c in "\r\n") or (delete_pending is not None and not callable(delete_pending))):
            raise ValueError("Check EMAIL_FROM, RESEND_API_KEY and optional cleanup callback")
        self._transport = transport
        self.delete_pending = delete_pending

    def _send(self, job, email, subject, html, text):
        headers = {"Authorization":"Bearer "+self._key,
                   "Idempotency-Key":"apcycle/"+sha256(job.encode()).hexdigest()}
        payload = {"from":self._sender, "to":[email], "html":html, "text":text, "subject":subject}
        try:
            with httpx.Client(timeout=10, trust_env=False, follow_redirects=False,
                              transport=self._transport) as client:
                result = client.post("https://api.resend.com/emails", headers=headers, json=payload)
            if result.is_success and UUID(result.json()["id"]):
                return
        except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError):
            pass
        raise DeliveryFailed("Resend delivery not acknowledged")

    def invite(self, job_key, account, email, expires):
        url = self.links.url(job_key,email)
        note = ("This invitation expires 24 hours after issue. Only the latest link works. "
                "If you did not expect this invitation, ignore this email.")
        self._send(job_key,email,"Activate your APCycle staff account",
                   '<h2>Welcome to APCycle</h2><p>Set a password to access your staff account.</p>'
                   f'<p><a href="{escape(url)}">Activate staff account</a></p><p>{note}</p>',
                   f"Activate your APCycle staff account: {url}\n\n{note}")

    def closure(self, job_key, email, booking, slot, starts):
        when = starts.astimezone(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M MYT")
        message = (f"The booth for {slot} on {when} has closed. Booking {booking} has been "
                   "cancelled without a strike. Please choose another available slot in APCycle.")
        self._send(job_key,email,"APCycle booth closure",f"<p>{escape(message)}</p>",message)
