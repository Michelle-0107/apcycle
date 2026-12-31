"""Server-only Supabase Auth adapter for staff reservation and compensation."""
import re
from uuid import UUID

import httpx
from psycopg.conninfo import conninfo_to_dict

from app.services.admin.postgres_invitations import EmailInUse


class IdentityUnavailable(Exception):
    """Never expose a provider body, request headers or connection string."""


class PasswordRejected(Exception):
    pass


class SupabaseStaffAuth:
    def __init__(self, settings, *, transport=None):
        url = settings.SUPABASE_URL.rstrip("/")
        match = re.fullmatch(r"https://([a-z0-9]+)\.supabase\.co", url)
        if not match:
            raise ValueError("Expected a hosted Supabase project URL")
        ref = match[1]
        try:
            db = conninfo_to_dict(settings.DATABASE_URL)
        except Exception:
            raise ValueError("Invalid project database configuration") from None
        host = db.get("host", "")
        if not (host == f"db.{ref}.supabase.co" or
                (re.fullmatch(r"[a-z0-9-]+\.pooler\.supabase\.com", host)
                 and db.get("user", "").endswith("." + ref))):
            raise ValueError("Auth and database project mismatch")
        key = settings.SUPABASE_SERVICE_ROLE_KEY.strip()
        self._headers = {"apikey": key}
        if key.startswith("sb_secret_") and len(key) > len("sb_secret_"):
            pass
        elif re.fullmatch(r"[\w-]+\.[\w-]+\.[\w-]+", key):
            self._headers["Authorization"] = "Bearer " + key
        else:
            raise ValueError("Supabase backend key required")
        self._url = url + "/auth/v1/admin/users"
        self._transport = transport

    def _call(self, method, uid=None, payload=None):
        url = self._url if uid is None else f"{self._url}/{UUID(str(uid))}"
        try:
            with httpx.Client(timeout=8, follow_redirects=False, trust_env=False,
                              transport=self._transport) as client:
                response = client.request(method, url, headers=self._headers, json=payload)
            if response.status_code == 404 and uid is not None:
                if response.json().get("error_code") == "user_not_found":
                    return None
            if method == "PUT" and response.status_code in (400, 422):
                if response.json().get("error_code") in {"weak_password", "same_password"}:
                    raise PasswordRejected()
            if method == "POST" and response.status_code in (400, 409, 422):
                if response.json().get("error_code") in {"email_exists", "user_already_exists"}:
                    raise EmailInUse()
            if response.is_success:
                return {} if method == "DELETE" else response.json()
        except EmailInUse:
            raise
        except (httpx.HTTPError, ValueError, TypeError, AttributeError):
            pass
        raise IdentityUnavailable()

    def reserve(self, email, request_id):
        row = self._call("POST", payload={
            "email": email, "email_confirm": False,
            "app_metadata": {"apcycle_invite_request": str(request_id)},
            "user_metadata": {"signup_type": "STAFF"},
        })
        try:
            return UUID(row["id"])
        except (KeyError, ValueError, TypeError, AttributeError):
            raise IdentityUnavailable() from None

    def cancel(self, request_id, *, user_id):
        # Called only after the recovery transaction checked the server tag,
        # unique orphan and absent public account under the reservation lock.
        row = self._call("GET", user_id)
        if row is None:
            return
        if (not isinstance(row, dict) or row.get("id") != str(user_id)
                or row.get("email_confirmed_at") or row.get("confirmed_at")
                or (row.get("app_metadata") or {}).get("apcycle_invite_request") != str(request_id)
                or (row.get("user_metadata") or {}).get("signup_type") != "STAFF"):
            raise IdentityUnavailable()
        self._call("DELETE", user_id)

    def activate(self, user_id, password, marker):
        """Called only after the handler locks and verifies the latest invite."""
        self._call("PUT", user_id, {"password": password, "email_confirm": True,
            "app_metadata": {"apcycle_staff_activation": marker}})
