from pydantic import Field, StrictBool, StrictInt, StrictStr, field_validator

from app.schemas.common import IntakeIn, RejectionReason, StrictModel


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


class AcceptItemRequest(TicketIdRequest):
    declaration: StrictStr | None = Field(default=None, max_length=64)
    device: IntakeIn
    expectedVersion: StrictInt = Field(..., ge=0)

    @field_validator("declaration")
    @classmethod
    def _clean_optional_declaration(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("declaration cannot be blank.")
        return trimmed


class RejectItemRequest(TicketIdRequest):
    declaration: StrictStr | None = Field(default=None, max_length=64)
    reason: RejectionReason
    notes: StrictStr = Field(..., min_length=1, max_length=1000)
    photo: StrictStr = Field(..., min_length=1, max_length=2048)
    expectedVersion: StrictInt = Field(..., ge=0)

    @field_validator("declaration")
    @classmethod
    def _clean_optional_declaration(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("declaration cannot be blank.")
        return trimmed

    @field_validator("notes")
    @classmethod
    def _non_blank_notes(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Rejection notes are required.")
        return trimmed

    @field_validator("photo")
    @classmethod
    def _non_blank_photo(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Evidence photo is required.")
        return trimmed


class MissingDeclarationRequest(TicketIdRequest):
    declaration: StrictStr = Field(..., min_length=1, max_length=64)
    expectedVersion: StrictInt = Field(..., ge=0)

    @field_validator("declaration")
    @classmethod
    def _non_blank_declaration(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("declaration is required.")
        return trimmed


class EditItemRequest(StrictModel):
    id: StrictStr = Field(..., min_length=1, max_length=64)
    device: IntakeIn
    reason: StrictStr = Field(..., min_length=1, max_length=1000)
    expectedVersion: StrictInt = Field(..., ge=0)

    @field_validator("id")
    @classmethod
    def _non_blank_id(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Item ID is required.")
        return trimmed

    @field_validator("reason")
    @classmethod
    def _non_blank_reason(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Explain the edit.")
        return trimmed


class SubmitHandoverRequest(StrictModel):
    slotId: StrictStr = Field(..., min_length=1, max_length=64)
    ids: list[StrictStr] = Field(..., min_length=1)
    placementConfirmed: StrictBool
    expectedRevision: StrictInt = Field(..., ge=0)

    @field_validator("slotId")
    @classmethod
    def _non_blank_slot_id(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("slotId is required.")
        return trimmed

    @field_validator("ids")
    @classmethod
    def _clean_ids(cls, values: list[str]) -> list[str]:
        cleaned = [v.strip() for v in values]
        if any(not v for v in cleaned):
            raise ValueError("Item IDs cannot be blank.")
        return cleaned


class HandoverIdRequest(StrictModel):
    id: StrictStr = Field(..., min_length=1, max_length=64)

    @field_validator("id")
    @classmethod
    def _non_blank_id(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Handover ID is required.")
        return trimmed
