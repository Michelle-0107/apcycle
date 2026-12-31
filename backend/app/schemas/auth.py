from typing import ClassVar, Literal
from pydantic import Field, StrictBool, StrictStr, field_validator

from app.schemas.common import OutputModel, StrictModel, UserRole


class RegisterRequest(StrictModel):
    name: StrictStr = Field(..., min_length=1, max_length=120)
    email: StrictStr = Field(..., min_length=3, max_length=255)
    password: StrictStr = Field(..., min_length=8, max_length=256)

    @field_validator("name")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Full name is required.")
        return trimmed


class EmailOnlyRequest(StrictModel):
    email: StrictStr = Field(..., min_length=3, max_length=255)


class VerifyEmailRequest(StrictModel):
    email: StrictStr = Field(..., min_length=3, max_length=255)
    token: StrictStr = Field(..., min_length=1, max_length=128)

    @field_validator("token")
    @classmethod
    def _clean_token(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Verification code is required.")
        return trimmed


class ActivateStaffRequest(VerifyEmailRequest):
    password: StrictStr = Field(..., min_length=8, max_length=256)


class ResetPasswordRequest(VerifyEmailRequest):
    password: StrictStr = Field(..., min_length=8, max_length=256)


class LoginRequest(StrictModel):
    identity: StrictStr = Field(..., min_length=1, max_length=255)
    password: StrictStr = Field(..., min_length=1, max_length=256)
    remember: StrictBool = False


class ChallengeOut(OutputModel):
    email: str


class StrikeOut(OutputModel):
    _omit_when_none: ClassVar[frozenset[str]] = frozenset({"ref", "active"})

    id: str
    at: str
    reason: Literal["BOOKING_NO_SHOW", "NORMAL_QUEUE_NO_SHOW", "LATE_CANCELLATION"]
    ref: str | None = None
    active: bool | None = None


class AccountOut(OutputModel):
    id: str
    accountCode: str
    name: str
    email: str
    role: UserRole
    status: Literal["ACTIVE", "SUSPENDED", "BANNED", "INVITED", "DEACTIVATED"]
    createdAt: str
    verified: bool
    strikeCount: int | None
    strikes: list[StrikeOut]
    strikesExpireAt: str | None
    strikesPaused: bool
    depositStakePts: int | None
    opsPointsBalance: float | None
    ecoPoints: int
    rewardPoints: int
