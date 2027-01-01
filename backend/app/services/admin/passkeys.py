"""Admin passkey policy. The credential verifier is provided by the Auth adapter."""
from datetime import timedelta
from typing import Protocol
from secrets import compare_digest
from app.services.admin.errors import ApiError


class Verifier(Protocol):
    def __call__(self, actor: str, candidate: str) -> bool: ...


def configured_verifier(secret: str):
    """Shared Admin gate. Account-level attempts remain serialized in PostgreSQL."""
    if not secret or not secret.strip():
        return None
    expected = secret.encode("utf-8")

    def verify(actor, candidate):
        return bool(actor) and compare_digest(expected, candidate.encode("utf-8"))

    return verify


class AttemptDenied(ApiError):
    """Only the actor's attempt state may survive a failed command."""

    def __init__(self, actor, count, until=None):
        self.actor = actor
        self.state = (count, until)
        if until:
            super().__init__(403, "Passkey locked.", code="PASSKEY_LOCKED",
                             remainingAttempts=0, lockedUntil=until)
        else:
            super().__init__(403, "Invalid passkey.", code="PASSKEY_INVALID",
                             remainingAttempts=5-count)


def require_passkey(tx, actor: str, candidate: str | None, verify: Verifier | None):
    failures, until = tx.attempts.get(actor, (0, None))
    if until and tx.instant < until:
        raise AttemptDenied(actor, failures, until)
    if not candidate or not candidate.strip():
        raise ApiError(422, "Passkey required.")
    if verify is None:
        raise ApiError(403, "Passkey verification unavailable.")
    if not verify(actor, candidate):
        failures += 1
        if failures >= 5:
            raise AttemptDenied(actor, 0, tx.instant + timedelta(minutes=30))
        raise AttemptDenied(actor, failures)
    tx.attempts.pop(actor, None)
