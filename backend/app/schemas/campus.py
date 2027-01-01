from typing import ClassVar, Literal
import unicodedata

from pydantic import Field, StrictBool, StrictInt, StrictStr, field_validator

from app.schemas.common import (
    Category,
    DeviceIn,
    EntrySource,
    OutputModel,
    SizeTier,
    StrictModel,
    TicketStatus,
    VisitorType,
)

BookingStatus = Literal["CONFIRMED", "CANCELLED", "NO_SHOW", "COMPLETED"]
DeclaredItemStatus = Literal["PENDING", "ACCEPTED", "REJECTED", "MISSING"]
RewardCategory = Literal[
    "CAFETERIA_VOUCHER",
    "BOOKSHOP_VOUCHER",
    "WORKSHOP_PASS",
    "DIGITAL_VOUCHER",
]
VoucherStatus = Literal["ACTIVE", "EXPIRED"]


def _non_blank_str(value: str, msg: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise ValueError(msg)
    return trimmed


# ---------------------------------------------------------------------------
# Request DTOs (StrictModel: rejects extra fields & coerced types with 422)
# ---------------------------------------------------------------------------


class UpdateProfileRequest(StrictModel):
    name: StrictStr = Field(..., min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        if any(unicodedata.category(ch) == "Cc" for ch in value):
            raise ValueError("Full name cannot contain control characters.")
        trimmed = value.strip()
        if not trimmed or len(trimmed) > 120:
            raise ValueError("Enter your full name.")
        return trimmed


class BookSlotRequest(StrictModel):
    slotId: StrictStr = Field(..., min_length=1, max_length=64)
    items: list[DeviceIn] = Field(..., min_length=1, max_length=5)
    ownershipConfirmed: StrictBool

    @field_validator("slotId")
    @classmethod
    def _clean_slot_id(cls, value: str) -> str:
        return _non_blank_str(value, "Slot ID is required.")

    @field_validator("ownershipConfirmed")
    @classmethod
    def _must_confirm_ownership(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("Ownership transfer confirmation is required.")
        return value


class RescheduleBookingRequest(StrictModel):
    id: StrictStr = Field(..., min_length=1, max_length=64)
    slotId: StrictStr = Field(..., min_length=1, max_length=64)

    @field_validator("id")
    @classmethod
    def _clean_id(cls, value: str) -> str:
        return _non_blank_str(value, "Booking ID is required.")

    @field_validator("slotId")
    @classmethod
    def _clean_slot_id(cls, value: str) -> str:
        return _non_blank_str(value, "Target slot ID is required.")


class CancelBookingRequest(StrictModel):
    id: StrictStr = Field(..., min_length=1, max_length=64)
    expectedLate: StrictBool

    @field_validator("id")
    @classmethod
    def _clean_id(cls, value: str) -> str:
        return _non_blank_str(value, "Booking ID is required.")


class LeaveQueueRequest(StrictModel):
    id: StrictStr = Field(..., min_length=1, max_length=64)

    @field_validator("id")
    @classmethod
    def _clean_id(cls, value: str) -> str:
        return _non_blank_str(value, "Ticket ID is required.")


class JoinQueueRequest(StrictModel):
    code: StrictStr = Field(..., min_length=1, max_length=16)

    @field_validator("code")
    @classmethod
    def _clean_code(cls, value: str) -> str:
        return _non_blank_str(value, "Enter a booth code.")


class OptInQueueRequest(StrictModel):
    id: StrictStr = Field(..., min_length=1, max_length=64)

    @field_validator("id")
    @classmethod
    def _clean_id(cls, value: str) -> str:
        return _non_blank_str(value, "Booking ID is required.")


class RedeemRewardRequest(StrictModel):
    id: StrictStr = Field(..., min_length=1, max_length=64)
    expectedVersion: StrictInt = Field(..., ge=1)
    expectedCost: StrictInt = Field(..., ge=1)
    idempotencyKey: StrictStr = Field(..., min_length=1, max_length=128)

    @field_validator("id")
    @classmethod
    def _clean_id(cls, value: str) -> str:
        return _non_blank_str(value, "Reward ID is required.")

    @field_validator("idempotencyKey")
    @classmethod
    def _clean_idempotency_key(cls, value: str) -> str:
        return _non_blank_str(value, "An idempotency key is required.")


# ---------------------------------------------------------------------------
# Response DTOs (OutputModel: matches docs/api-contract.md & httpApi.ts 1:1)
# ---------------------------------------------------------------------------


class DeclaredItemOut(OutputModel):
    _omit_when_none: ClassVar[frozenset[str]] = frozenset({"itemId", "rejectionId"})

    id: str
    status: DeclaredItemStatus
    category: Category
    sizeTier: SizeTier
    model: str
    itemId: str | None = None
    rejectionId: str | None = None


class BookingOut(OutputModel):
    id: str
    slotId: str
    visitor: str
    number: str
    status: BookingStatus
    items: list[DeclaredItemOut]


class QueueBoardOut(OutputModel):
    nowCalling: str | None
    position: int | None
    upNext: list[str]


class BoothStatusOut(OutputModel):
    _omit_when_none: ClassVar[frozenset[str]] = frozenset({"serverTime"})

    serverTime: str | None = None
    slotId: str | None
    status: Literal["OPEN", "PAUSED", "CLOSED"]
    checkInOpen: bool
    checkInUntil: str | None
    codeExpiresAt: str | None


class QueueTicketOut(OutputModel):
    _omit_when_none: ClassVar[frozenset[str]] = frozenset({"bookingId", "cooldownUntil"})

    id: str
    ticketCode: str
    slotId: str
    visitor: str
    number: str
    bookingId: str | None = None
    status: TicketStatus
    visitorType: VisitorType
    entrySource: EntrySource
    donorUserId: str | None
    skips: int
    deadline: int | None
    remaining: int
    override: bool
    cooldownUntil: str | None = None
    queueBoard: QueueBoardOut
    booth: BoothStatusOut


class DigitalVoucherOut(OutputModel):
    id: str
    code: str
    rewardId: str
    userId: str
    name: str
    category: RewardCategory
    cost: int
    status: VoucherStatus
    redeemedAt: str
    expiresAt: str
