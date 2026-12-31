from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class ErrorBody(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    message: str
    code: Literal["ACCOUNT_BANNED", "CUTOFF_CHANGED", "PHOTO_VERSION_CONFLICT",
                  "PASSKEY_INVALID", "PASSKEY_LOCKED", "SETTINGS_VERSION_CONFLICT"] | None = None
    lockedUntil: datetime | None = None
    remainingAttempts: int | None = Field(default=None, ge=0, le=4)


class ApiError(Exception):
    def __init__(self, status, message, **fields):
        self.status = status
        self.body = ErrorBody(message=message, **fields)
        super().__init__(message)
