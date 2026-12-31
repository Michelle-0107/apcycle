"""Admin REST request and response models."""
from typing import Literal, Annotated
import re
import unicodedata

from pydantic import (AwareDatetime, BaseModel, ConfigDict, Field, SecretStr,
                      StringConstraints, field_validator, model_validator)

LOCAL = re.compile(r"[a-z0-9!#$%&'*+/=?^_`{|}~-]+")


LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")


class Invite(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    role: Literal["ADMIN", "TECHNICIAN", "COLLECTOR"]
    name: str
    email: str
    passkey: SecretStr | None = None

    @field_validator("name")
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if not 1 <= len(value) <= 120 or not value.isprintable():
            raise ValueError("Invalid name")
        return value

    @field_validator("email")
    @classmethod
    def normalize(cls, value):
        value = value.strip().lower()
        local, _, domain = value.partition("@")
        if (len(value) > 254 or len(local) > 64 or "." not in domain
                or not all(LOCAL.fullmatch(x) for x in local.split("."))
                or not all(LABEL.fullmatch(x) for x in domain.split("."))):
            raise ValueError("Invalid email")
        return value


class Resend(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    action: Literal["RESEND_INVITE"]
    id: str = Field(pattern=r"^\S+$")


class Challenge(BaseModel):
    email: str


class StaffAction(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str = Field(pattern=r"^\S+$")


class Reactivate(StaffAction):
    action: Literal["REACTIVATE"]


class ReasonedAction(StaffAction):
    reason: str

    @field_validator("reason")
    @classmethod
    def required_reason(cls, value):
        value = value.strip()
        if not value or "\x00" in value:
            raise ValueError("Reason required")
        return value


class Deactivate(ReasonedAction):
    action: Literal["DEACTIVATE"]
    passkey: SecretStr


class Ban(ReasonedAction):
    action: Literal["BAN"]
    passkey: SecretStr


class Unsuspend(ReasonedAction):
    action: Literal["UNSUSPEND"]


class ResetStake(ReasonedAction):
    action: Literal["RESET_STAKE"]


MAX_INT = 2**31 - 1


class CatalogReward(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    id: str = Field(pattern=r"^\S*$")
    version: int = Field(ge=0, le=MAX_INT)
    name: str
    category: Literal["CAFETERIA_VOUCHER", "BOOKSHOP_VOUCHER", "WORKSHOP_PASS", "DIGITAL_VOUCHER"]
    cost: int = Field(gt=0, le=MAX_INT)
    stock: int = Field(ge=0, le=MAX_INT)
    validityDays: int = Field(gt=0, le=MAX_INT)
    isActive: bool

    @field_validator("name")
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if not 1 <= len(value) <= 120 or "\x00" in value:
            raise ValueError("Invalid reward name")
        return value


class SaveReward(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    reward: CatalogReward


NonNegative = Annotated[int, Field(ge=0, le=MAX_INT)]


Positive = Annotated[int, Field(ge=1, le=MAX_INT)]


class StrictDTO(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")


class Recycler(StrictDTO):
    id: str = Field(pattern=r"^REC-[0-9]{3,}$")
    name: str = Field(min_length=1, max_length=150)
    contact: str = Field(min_length=1)
    isActive: bool

    @field_validator("name", "contact", mode="before")
    @classmethod
    def clean(cls, value):
        if not isinstance(value, str) or "\x00" in value:
            raise ValueError("Invalid recycler field")
        return value.strip()


class EcoRates(StrictDTO):
    directReuse: Positive
    repairedToReuse: Positive
    recycled: Positive


class Settings(StrictDTO):
    version: Positive
    first: NonNegative
    extra: NonNegative
    stakeLoss: int = Field(ge=1, le=75)
    miss: NonNegative
    collectorGraceDays: NonNegative
    normalHours: Positive
    hazardHours: Positive
    tech: list[NonNegative] = Field(min_length=3, max_length=3)
    eco: EcoRates
    recyclers: list[Recycler]

    @model_validator(mode="after")
    def check_limits(self):
        if self.first + 2 * self.extra > 70:
            raise ValueError("Weekly collector rewards exceed 70")
        if len({r.id for r in self.recyclers}) != len(self.recyclers):
            raise ValueError("Duplicate recycler code")
        return self


class SettingsRequest(StrictDTO):
    settings: Settings


Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, pattern=r"^[^\x00]+$")]


Key = Annotated[str, Field(pattern=r"^\S+$")]


class SlotCommand(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    id: Key


class Release(SlotCommand):
    action: Literal["RELEASE"]


class Assign(SlotCommand):
    action: Literal["ASSIGN"]
    collectorId: Key
    reason: Reason | None = None


class Decision(SlotCommand):
    action: Literal["REJECT", "CLOSE"]
    reason: Reason


class Reassign(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    ids: list[Key] = Field(min_length=1)
    targetType: Literal["HANDOVER", "ITEM"]
    techId: Key
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, pattern=r"^[^\x00]+$")]

    @model_validator(mode="after")
    def unique_selection(self):
        if len(set(self.ids)) != len(self.ids):
            raise ValueError("Duplicate selection")
        return self


class ConfirmBatch(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    id: Key
    expectedVersion: int = Field(ge=1, le=2147483647)
    reviewedIds: list[Key]
    reviewConfirmed: bool


Period = Literal["MONTHLY", "YEARLY", "CUSTOM", "ALL_TIME"]


class CreateReportExport(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    period: Period
    dateStart: str | None
    dateEnd: str | None


class Requester(BaseModel):
    id: str = Field(pattern=r"^ACC-[0-9]{4}-[0-9]{6,}$")
    name: str


class TrendBucket(BaseModel):
    key: str
    label: str
    range: str
    kg: float
    co2: float
    items: int


class Impact(BaseModel):
    count: int
    kg: float


class ReuseImpact(Impact):
    directReuse: Impact
    repaired: Impact


class EnvironmentalReport(BaseModel):
    totalItems: int
    totalKg: float
    co2Kg: float
    hazardousCount: int
    reusedKgPercent: float
    recycledKgPercent: float
    REUSED: ReuseImpact
    RECYCLED: Impact
    categories: dict[str, Impact]
    sizes: dict[str, Impact]
    materials: dict[str, float]


class ReportSnapshot(BaseModel):
    report: EnvironmentalReport
    confirmedBatchesCount: int
    dateDisplay: str
    trend: list[TrendBucket]
    trendGranularityLabel: str


class ReportExportRecord(CreateReportExport):
    id: str
    format: Literal["PDF"]
    status: Literal["COMPLETED"]
    # JSONB stores the timestamp as ISO text. Reject timestamps without an offset.
    generatedAt: AwareDatetime = Field(strict=False)
    periodLabel: str
    requestedBy: Requester
    snapshot: ReportSnapshot


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str = Field(min_length=1, pattern=r"^\S+$")
    name: str
    expectedName: str

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        if any(unicodedata.category(c) == "Cc" for c in value):
            raise ValueError("Control character")
        value = value.strip()
        if not 1 <= len(value) <= 100:
            raise ValueError("Invalid name length")
        return value


class DeleteReward(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str = Field(min_length=1, pattern=r"^\S+$")
    expectedVersion: int = Field(ge=1, le=2147483647)
