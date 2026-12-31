from pydantic import Field, StrictBool, StrictInt, StrictStr, field_validator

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


class ClearPendingPhotoRequest(StrictModel):
    formId: StrictStr = Field(..., min_length=1, max_length=64)
    expectedVersion: StrictInt = Field(..., ge=0)

    @field_validator("formId")
    @classmethod
    def _non_blank_form_id(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("formId is required.")
        return trimmed


class UploadPendingPhotoRequest(ClearPendingPhotoRequest):
    photo: StrictStr = Field(..., min_length=1, max_length=2048)

    @field_validator("photo")
    @classmethod
    def _non_blank_photo(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("photo URL is required.")
        return trimmed
