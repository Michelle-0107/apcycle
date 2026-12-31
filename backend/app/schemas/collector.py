from pydantic import Field, StrictBool, StrictStr, field_validator

from app.schemas.common import StrictModel


class SlotIdRequest(StrictModel):
    id: str = Field(..., min_length=1, max_length=64)

    @field_validator("id")
    @classmethod
    def _non_blank_id(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Slot ID is required.")
        return trimmed


class DropSlotRequest(SlotIdRequest):
    reason: str = Field(..., min_length=1, max_length=1000)

    @field_validator("reason")
    @classmethod
    def _non_blank_reason(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Drop reason is required.")
        return trimmed


class TicketIdRequest(StrictModel):
    id: str = Field(..., min_length=1, max_length=64)

    @field_validator("id")
    @classmethod
    def _non_blank_id(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Ticket ID is required.")
        return trimmed


class DirectWalkInRequest(StrictModel):
    visitor: StrictStr = Field(..., max_length=255)
    override: StrictBool
