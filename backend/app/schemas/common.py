from typing import Any, ClassVar, Literal
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictStr, field_validator, model_serializer


class StrictModel(BaseModel):
    """Base model for incoming JSON requests — rejects unexpected fields with 422."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)


class OutputModel(BaseModel):
    """Base model for outgoing JSON DTOs matching docs/api-contract.md.

    Fields listed in `_omit_when_none` are omitted from JSON when None (matching TS `field?: T`),
    while all other nullable fields serialize explicitly as JSON `null` (matching TS `field: T | null`).
    """

    model_config = ConfigDict(from_attributes=True)
    _omit_when_none: ClassVar[frozenset[str]] = frozenset()

    @model_serializer(mode="wrap")
    def _serialize_contract(self, handler: Any) -> dict[str, Any]:
        data: dict[str, Any] = handler(self)
        for key in self._omit_when_none:
            if data.get(key) is None:
                data.pop(key, None)
        return data


# Canonical UPPER_SNAKE_CASE ENUMs aligned 1-to-1 with PostgreSQL & frontend/src/types/domain.ts
UserRole = Literal["ADMIN", "COLLECTOR", "TECHNICIAN", "CAMPUS_USER"]
Category = Literal[
    "LAPTOP",
    "PHONE_TABLET",
    "BATTERY_POWERBANK",
    "CHARGER_CABLE",
    "AUDIO_ACCESSORY",
    "PERIPHERAL",
    "MONITOR",
    "DESKTOP",
    "EWASTE_METAL",
]
RejectionReason = Literal[
    "HOUSEHOLD_PLASTIC_PACKAGING",
    "CARDBOARD_PAPER_BOX",
    "GENERAL_HOUSEHOLD_TRASH",
    "NON_ELECTRONIC_GLASS_METAL",
    "LIQUID_CHEMICAL_CONTAINER",
    "OTHER_NON_EWASTE",
]
SizeTier = Literal["SMALL", "MEDIUM", "LARGE"]
ItemStatus = Literal[
    "RECEIVED",
    "HANDOVER_SUBMITTED",
    "INSPECTING",
    "UNDER_REPAIR",
    "AWAITING_BATCH",
    "REUSED",
    "RECYCLED",
]
DataWipeStatus = Literal["PENDING", "DATA_WIPED", "STORAGE_REMOVED", "NO_STORAGE", "EXEMPT"]
Track = Literal["SOFTWARE", "HARDWARE"]
Outcome = Literal["DIRECT_REUSE", "REPAIRED_TO_REUSE", "DIRECT_RECYCLE", "BER_RECYCLE"]
VisitorType = Literal["PRIORITY", "NORMAL_REGISTERED", "NORMAL_GUEST"]
EntrySource = Literal["UNKNOWN", "PRE_BOOKED", "QR_WALK_IN", "DIRECT_WALK_IN", "MISSED_BOOKING_OPT_IN"]
TicketStatus = Literal["WAITING", "CALLED", "SERVING", "SKIPPED", "COMPLETED", "NO_SHOW", "EVICTED", "LEFT"]
HandoverOrigin = Literal["COLLECTOR", "ADMIN_REASSIGN"]
HandoverStatus = Literal["AWAITING", "CONFIRMED", "CANCELLED"]
NotificationCategory = Literal["OPERATIONS", "SCHEDULE_COMPLIANCE", "ACCOUNTS_REWARDS"]
OpsAccount = Literal["COLLECTOR_DEPOSIT_STAKE", "SYSTEM_OPS_POOL", "STAFF_OPS_POINTS", "PAYOUT_DISBURSED"]


class DeviceIn(StrictModel):
    category: Category
    sizeTier: SizeTier
    model: StrictStr = Field(..., min_length=1, max_length=500)

    @field_validator("model")
    @classmethod
    def _non_blank_model(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Model description is required.")
        return trimmed


class IntakeIn(DeviceIn):
    isHazardous: StrictBool
    photo: StrictStr = Field(..., min_length=1, max_length=2048)

    @field_validator("photo")
    @classmethod
    def _non_blank_photo(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Evidence photo is required.")
        return trimmed


class MaterialsOut(OutputModel):
    metalsKg: float
    plasticsKg: float
    pcbKg: float
    batteriesKg: float
    otherKg: float
    otherNote: str | None = None


class EvidenceOut(OutputModel):
    key: str
    url: str


class PendingPhotoOut(OutputModel):
    _omit_when_none: ClassVar[frozenset[str]] = frozenset({"savedUrl"})

    formId: str
    version: int
    url: str | None
    updatedAt: str | None
    savedUrl: str | None = None


class ItemOut(OutputModel):
    _omit_when_none: ClassVar[frozenset[str]] = frozenset({"donorName"})

    id: str
    category: Category
    sizeTier: SizeTier
    model: str
    isHazardous: bool
    photo: str
    donorUserId: str | None
    donorName: str | None = None
    collectorId: str | None
    ticketId: str
    createdAt: str
    status: ItemStatus
    handoverId: str | None
    ownerTechId: str | None
    initialWeightKg: float | None
    actualWeightKg: float | None
    slaDueAt: str | None
    dataWipeStatus: DataWipeStatus
    tracks: list[Track]
    batchId: str | None
    materials: MaterialsOut | None
    activeRepairTrack: Track | None
    outcome: Outcome | None
    slaEvaluated: bool
    slaOutcome: Literal["ON_TIME", "OVERDUE"] | None
    disposedAt: str | None
    settledEcoPoints: int
    settledRewardPoints: int
    settledOpsPoints: float


class HandoverOut(OutputModel):
    _omit_when_none: ClassVar[frozenset[str]] = frozenset(
        {
            "itemCount",
            "collectorAccountCode",
            "assignedTechAccountCode",
            "sourceAccountCode",
            "sourceDisplayName",
            "reassignmentReason",
        }
    )

    id: str
    origin: HandoverOrigin = "COLLECTOR"
    slotId: str | None
    collectorId: str | None
    assignedTechId: str
    status: HandoverStatus
    submittedAt: str
    confirmedAt: str | None
    items: list[str]
    itemCount: int | None = None
    collectorAccountCode: str | None = None
    assignedTechAccountCode: str | None = None
    sourceAccountCode: str | None = None
    sourceDisplayName: str | None = None
    reassignmentReason: str | None = None


class PayoutOut(OutputModel):
    id: str
    userId: str
    amount: float
    status: Literal["PAID"] = "PAID"
    at: str
