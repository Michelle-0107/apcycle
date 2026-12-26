# APCycle v3 REST contract

Generated with node scripts/api-contract.mjs from the TypeScript contract and fetch client.

Use same-origin session cookies. Identity and role come from the session. Guest tickets use a browser cookie. Send JSON except for multipart uploads. GET parameters use the query string. Success returns 200 JSON or 204 for void. The mock demo switch has no backend endpoint.

Errors return JSON with a message string. 400 covers missing records or malformed requests, 403 covers permission and authentication failures, 409 covers concurrent writes or stale workflow state, and 422 covers invalid values.

| Service method | HTTP | Route | Access | Request DTO | Response DTO | Errors |
|---|---|---|---|---|---|---|
| `auth.resendVerification` | POST | `/api/v3/auth/resendVerification` | Public | `{ email: string; }` | `Challenge` | 400, 403, 409, 422 |
| `auth.verifyEmail` | POST | `/api/v3/auth/verifyEmail` | Public | `{ email: string; token: string; }` | `Account` | 400, 403, 409, 422 |
| `auth.recover` | POST | `/api/v3/auth/recover` | Public | `{ email: string; }` | `Challenge` | 400, 403, 409, 422 |
| `auth.resetPassword` | POST | `/api/v3/auth/resetPassword` | Public | `{ email: string; token: string; password: string; }` | `void` | 400, 403, 409, 422 |
| `auth.login` | POST | `/api/v3/auth/login` | Public | `{ identity: string; password: string; remember?: boolean; }` | `Account` | 400, 403, 409, 422 |
| `auth.register` | POST | `/api/v3/auth/register` | Public | `{ id: string; name: string; email: string; password: string; }` | `Challenge` | 400, 403, 409, 422 |
| `auth.activate` | POST | `/api/v3/auth/activate` | Public | `{ email: string; token: string; password: string; }` | `Account` | 400, 403, 409, 422 |
| `auth.logout` | POST | `/api/v3/auth/logout` | Public | — | `void` | 400, 403, 409, 422 |
| `auth.session` | GET | `/api/v3/auth/session` | Public | — | `Account \| null` | 400, 403, 409, 422 |
| `auth.demo` | Local | `—` | Mock only | `{ id: string; }` | `Account` | 403 |
| `guest.join` | POST | `/api/v3/guest/join` | Guest browser | `{ code: string; }` | `QueueTicket` | 400, 403, 409, 422 |
| `guest.ticket` | GET | `/api/v3/guest/ticket` | Guest browser | — | `QueueTicket \| null` | 400, 403, 409, 422 |
| `guest.leave` | POST | `/api/v3/guest/leave` | Guest browser | — | `void` | 400, 403, 409, 422 |
| `shared.uploadEvidence` | POST | `/v3/uploads/evidence` | Active collector or technician | `multipart/form-data (file: Blob \| File)` | `Evidence` | 400, 403, 409, 422, 502 |
| `shared.dashboard` | GET | `/api/v3/shared/dashboard` | Signed in | — | `Dashboard` | 400, 403, 409, 422 |
| `shared.read` | POST | `/api/v3/shared/read` | Active account | — | `void` | 400, 403, 409, 422 |
| `campus.leaveQueue` | POST | `/api/v3/campus/leaveQueue` | Active campus user | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `campus.reschedule` | POST | `/api/v3/campus/reschedule` | Active campus user | `{ id: string; slotId: string; }` | `Booking` | 400, 403, 409, 422 |
| `campus.updateProfile` | POST | `/api/v3/campus/updateProfile` | Active campus user | `{ name: string; }` | `void` | 400, 403, 409, 422 |
| `campus.book` | POST | `/api/v3/campus/book` | Active campus user | `{ slotId: string; items: Device[]; ownershipConfirmed: boolean; }` | `Booking` | 400, 403, 409, 422 |
| `campus.cancel` | POST | `/api/v3/campus/cancel` | Active campus user | `{ id: string; expectedLate: boolean; }` | `void` | 400, 403, 409, 422 |
| `campus.join` | POST | `/api/v3/campus/join` | Active campus user | `{ code: string; }` | `QueueTicket` | 400, 403, 409, 422 |
| `campus.optIn` | POST | `/api/v3/campus/optIn` | Active campus user | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `campus.redeem` | POST | `/api/v3/campus/redeem` | Active campus user | `{ id: string; expectedVersion: number; expectedCost: number; idempotencyKey: string; }` | `DigitalVoucher` | 400, 403, 409, 422 |
| `collector.clearPendingPhoto` | POST | `/api/v3/collector/clearPendingPhoto` | Active collector | `{ formId: string; expectedVersion: number; }` | `PendingPhoto` | 400, 403, 409, 422 |
| `collector.getPendingPhoto` | GET | `/api/v3/collector/getPendingPhoto` | Active collector | `{ formId: string; }` | `PendingPhoto` | 400, 403, 409, 422 |
| `collector.uploadPendingPhoto` | POST | `/api/v3/collector/uploadPendingPhoto` | Active collector | `{ formId: string; photo: string; expectedVersion: number; }` | `PendingPhoto` | 400, 403, 409, 422 |
| `collector.claim` | POST | `/api/v3/collector/claim` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.drop` | POST | `/api/v3/collector/drop` | Active collector | `{ id: string; reason: string; }` | `void` | 400, 403, 409, 422 |
| `collector.confirmOpening` | POST | `/api/v3/collector/confirmOpening` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.open` | POST | `/api/v3/collector/open` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.call` | POST | `/api/v3/collector/call` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.pause` | POST | `/api/v3/collector/pause` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.resume` | POST | `/api/v3/collector/resume` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.skip` | POST | `/api/v3/collector/skip` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.serve` | POST | `/api/v3/collector/serve` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.direct` | POST | `/api/v3/collector/direct` | Active collector | `{ visitor: string; override: boolean; }` | `void` | 400, 403, 409, 422 |
| `collector.accept` | POST | `/api/v3/collector/accept` | Active collector | `{ id: string; declaration?: string; device: Intake; expectedVersion: number; }` | `Item` | 400, 403, 409, 422 |
| `collector.reject` | POST | `/api/v3/collector/reject` | Active collector | `{ id: string; declaration?: string; reason: string; notes: string; photo: string; expectedVersion: number; }` | `void` | 400, 403, 409, 422 |
| `collector.missing` | POST | `/api/v3/collector/missing` | Active collector | `{ id: string; declaration: string; expectedVersion: number; }` | `void` | 400, 403, 409, 422 |
| `collector.completeVisitAndCallNext` | POST | `/api/v3/collector/completeVisitAndCallNext` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.finish` | POST | `/api/v3/collector/finish` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.edit` | POST | `/api/v3/collector/edit` | Active collector | `{ id: string; device: Intake; reason: string; expectedVersion: number; }` | `void` | 400, 403, 409, 422 |
| `collector.handover` | POST | `/api/v3/collector/handover` | Active collector | `{ slotId: string; ids: string[]; placementConfirmed: boolean; expectedRevision: number; }` | `Handover` | 400, 403, 409, 422 |
| `collector.cancelHandover` | POST | `/api/v3/collector/cancelHandover` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `tech.receive` | POST | `/api/v3/tech/receive` | Active technician | `{ id: string; reviewedIds: string[]; }` | `void` | 400, 403, 409, 422 |
| `tech.weigh` | POST | `/api/v3/tech/weigh` | Active technician | `{ id: string; kg: number; }` | `void` | 400, 403, 409, 422 |
| `tech.repair` | POST | `/api/v3/tech/repair` | Active technician | `{ id: string; track: Track; }` | `void` | 400, 403, 409, 422 |
| `tech.wipe` | POST | `/api/v3/tech/wipe` | Active technician | `{ id: string; wipe: DataWipeStatus; }` | `void` | 400, 403, 409, 422 |
| `tech.close` | POST | `/api/v3/tech/close` | Active technician | `{ id: string; recycle: boolean; wipe: DataWipeStatus; berInspectionConfirmed?: boolean; materials?: Materials; }` | `void` | 400, 403, 409, 422 |
| `tech.batch` | POST | `/api/v3/tech/batch` | Active technician | `{ ids: string[]; recyclerId: string; recyclerName: string; reviewConfirmed: boolean; handoverPhoto: string; }` | `RecyclingBatch` | 400, 403, 409, 422 |
| `staff.payout` | POST | `/api/v3/staff/payout` | Collector or technician, active or deactivated | `{ amount: number; idempotencyKey: string; }` | `Dashboard['payouts'][number]` | 400, 403, 409, 422 |
| `admin.invite` | POST | `/api/v3/admin/invite` | Active admin | `{ name: string; email: string; role: 'COLLECTOR' \| 'TECHNICIAN' \| 'ADMIN'; }` | `Challenge` | 400, 403, 409, 422 |
| `admin.account` | POST | `/api/v3/admin/account` | Active admin | `{ id: string; passkey?: string; } & ({ action: 'UNSUSPEND'; reason: string; } \| { action: 'RESEND_INVITE' \| 'REACTIVATE' \| 'DEACTIVATE' \| 'RESET_STAKE' \| 'BAN'; reason?: string; })` | `Challenge \| void` | 400, 403, 409, 422 |
| `admin.schedule` | POST | `/api/v3/admin/schedule` | Active admin | `{ id: string; action: 'REJECT' \| 'RELEASE' \| 'ASSIGN' \| 'CLOSE'; collectorId?: string; reason?: string; }` | `void` | 400, 403, 409, 422 |
| `admin.reassign` | POST | `/api/v3/admin/reassign` | Active admin | `{ ids: string[]; targetType: 'HANDOVER' \| 'ITEM'; techId: string; reason: string; }` | `void` | 400, 403, 409, 422 |
| `admin.confirm` | POST | `/api/v3/admin/confirm` | Active admin | `{ id: string; expectedRevision: string; reviewedIds: string[]; reviewConfirmed: boolean; }` | `void` | 400, 403, 409, 422 |
| `admin.saveReward` | POST | `/api/v3/admin/saveReward` | Active admin | `{ reward: CatalogReward; }` | `void` | 400, 403, 409, 422 |
| `admin.deleteReward` | POST | `/api/v3/admin/deleteReward` | Active admin | `{ id: string; expectedVersion: number; }` | `void` | 400, 403, 409, 422 |
| `admin.settings` | POST | `/api/v3/admin/settings` | Active admin | `{ settings: Settings; }` | `void` | 400, 403, 409, 422 |

## Persistence and concurrency

Store ISO timestamps as TIMESTAMPTZ. Use Asia/Kuala_Lumpur for display, week boundaries and six-month strike expiry. Roster rows are unique by start time. Each booking owns 1–5 declarations. Each ticket belongs to one slot and optionally one booking. A declaration resolves once to an item ID, rejection ID or MISSING.

Lock affected rows before changing queue order, cancelling or receiving handovers, issuing payouts, redeeming stock. Roll back failed commands. Reject stale transitions with 409. Keep an append-only audit ledger. Never return password data or verification tokens in production. Challenge.demoToken only appears in mock mode.

Preserve initial weight after the first measurement. Sum Math.round(kg × 100) units of 10 g for each of the five explicit materials. Validate exact net balance. At first close, settle both ledgers in the item transaction with unique keys per item and ledger. Require JPEG, PNG or WebP evidence under 500000 bytes, with maximum dimension 1600px. Preserve smaller images. POST /v3/uploads/evidence as multipart/form-data with one file field (compressed File or Blob). The server must decode and validate content, size and dimensions, store in R2, and return a server-issued key and URL. Use the URL in intake, edit, pending photo, rejection and batch requests. Verify object ownership on use. Mock URLs are local data URLs. Clear pending_photos on submission or after 24 hours.

Ticket.id is the unique visit ID referenced by ticketId. ticketCode and number are slot-local display codes. completeVisitAndCallNext resolves the serving visit and calls the next waiting ticket in one transaction. Publish queue_tickets changes as scoped invalidations only. watchQueue refreshes the authorized ticket/dashboard on changes or polls every 2500 ms when disconnected. Queue events do not create notifications. Login may return 403 with code ACCOUNT_BANNED.

Lock unlocked AWAITING_BATCH items during batch creation. Only a different administrator may confirm a PENDING_ADMIN batch. Stamp its receipt and transition all included items to RECYCLED atomically. Omit private recycler information, receipts and batch evidence from campus responses. Deactivated operational staff have payout access only. Suspended campus accounts have read access.

The HTTP client rejects an invalid evidence key or HTTPS object URL with 502. The mock returns a data URL instead.

Process MYT deadlines before schedule overrides. Preserve the original Collector and slot on each attendance record. Persist policy and eligibility at weekly evaluation. Combined stake top-ups and spendable shift rewards may never exceed 70 per Collector per week. Require first + 2 × extra ≤ 70. Ledger dimension DEPOSIT_STAKE_PTS is unspendable. Only STAFF_OPS_POINTS funds payouts.

Suspending or banning a donor cancels confirmed bookings and ends active visits without further strikes. Recheck active status at booth opening, direct intake and dispatch. Expiry resets the active count and preserves strike history. Compare timestamps as instants. Compute registered donor credits as max(1, floor((weightHundredths × rate + 50) / 100)). Identical weight retries do not create audit edits.

Use a fresh idempotencyKey per confirmed redemption or payout intent. A matching retry by the same principal returns the original voucher or payment before checking stock or funds. Reject changed parameters with 409. Redemption requires the displayed reward version and cost. New catalog entries start at version 1. Editing, deactivating and redeeming increment the version. Submit the existing version for edits and deactivation, and version 0 for creation.

Submit slotId, the reviewed slot.handoverRevision as expectedRevision, placement confirmation and exactly the received IDs for that shift. Receipt requires every reviewed ID. Batch submission requires the current active recycler ID and name, evidence and confirmation. Verify the submitted revision, exact reviewed and linked IDs, frozen recycler, receipt, evidence, item weights and material totals before Admin confirmation. Later directory edits leave submitted snapshots intact.

## Integration notes

Use settings.eco.directReuse, settings.eco.repairedToReuse and settings.eco.recycled. Compute claimLimit(depositStakePts) from the current stake. Settings have no editable cap. beforeBookingCutoff uses the strict 23:59 MYT boundary. Pass ticket.id to queue commands and display ticket.ticketCode. Sum accepts and rejections per ticketId. The fifth stays SERVING until finish. Only empty-queue direct visits may override the limit. Priority requires completeVisitAndCallNext after every declaration resolves, including when nobody waits.

Send expectedLate from the cancellation prompt. On 409 CUTOFF_CHANGED, refresh and ask again. Only waiting tickets have a one-based position. Pass slot.id to pause/resume. Emergency backups at T-30 through before T+15 have CLAIMED plus emergencyReady and may open from T until before T+15.

Pending photos are scoped by session Collector and formId (normal ticket.id, priority declaration.id or edit item.id). Read version 0 initially. Send expectedVersion on upload, clear, accept, reject, missing and edit. Each successful mutation or 24-hour expiry increments version, retaining a null URL after consumption. On 409 PHOTO_VERSION_CONFLICT refetch. Poll every 2 seconds when offline from realtime. Ignore older versions.

Confirmed technician receipts only include still-owned IDs and original itemCount. Authorize operational details and logs by current ownership. Keep personal settlement ledger entries. Freeze batch snapshots and submittedAt at lock. Notify only the submitting technician of confirmation once. RESEND_INVITE returns a fresh Challenge, invalidating previous tokens.

Use mytWindow(firstDay, lastDay) and environmentalReport(items, window) from src/lib/reporting.ts. Filter disposedAt from MYT midnight through the exclusive next midnight. Eco rates are positive integers. BACKEND_DEFERRED covers database locks, realtime infrastructure, R2, SMTP and scheduled jobs.

Send all five numeric material weights explicitly. Weights and payouts accept at most two decimal places. Use the itemSnapshots on each batch for historical values and notes. The report includes only REUSED and RECYCLED items. Repaired items are a subset of REUSED. The conversion factor is 1.39 kg CO₂ per kg.

## DTO definitions

```ts
export type QueueTicket = Ticket & { queueBoard: QueueBoard }
export type QueueSubscription = (
  refresh: () => void,
  disconnected: () => void,
  connected: () => void,
) => () => void
export interface Evidence {
  key: string
  url: string
}
export interface Challenge {
  email: string
  demoToken?: string
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: 'ACCOUNT_BANNED' | 'CUTOFF_CHANGED' | 'PHOTO_VERSION_CONFLICT',
  ) {
    super(message)
  }
}
export type ISODateString = string
export type TierName = 'Bronze' | 'Silver' | 'Gold'
export type UserRole = 'ADMIN' | 'COLLECTOR' | 'TECHNICIAN' | 'CAMPUS_USER'
export type ISO = string
export type EmailPurpose =
  | 'SIGNUP_VERIFICATION'
  | 'PASSWORD_RESET'
  | 'STAFF_INVITE'
  | 'URGENT_BOOTH_CLOSURE'
export type CampusAccount = AccountDetails & {
  role: 'CAMPUS_USER'
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED'
  strikeCount: number
}
export type StaffAccount = AccountDetails & {
  role: Exclude<UserRole, 'CAMPUS_USER'>
  status: 'ACTIVE' | 'DEACTIVATED' | 'INVITED'
  strikeCount: null
}
export type Account = CampusAccount | StaffAccount
interface AccountDetails {
  id: string
  accountCode: string
  campusId?: string
  name: string
  email: string
  createdAt: ISO
  verified: boolean
  strikes: {
    id: string
    at: ISO
    reason: 'BOOKING_NO_SHOW' | 'NORMAL_QUEUE_NO_SHOW' | 'LATE_CANCELLATION'
    ref?: string
  }[]
  strikesExpireAt: ISO | null
  strikesPaused: boolean
  depositStakePts: number | null
  opsPointsBalance: number
  ecoPoints: number
  rewardPoints: number
}
export const categories = [
  'Laptop',
  'Phone / Tablet',
  'Battery / Powerbank',
  'Charger / Cable',
  'Audio / Accessory',
  'Peripheral',
  'Monitor',
  'Desktop',
  'E-Waste / Metal',
] as const
export type Category = (typeof categories)[number]
export type SizeTier = 'SMALL' | 'MEDIUM' | 'LARGE'
type ItemStatus =
  | 'RECEIVED'
  | 'HANDOVER_SUBMITTED'
  | 'INSPECTING'
  | 'UNDER_REPAIR'
  | 'AWAITING_BATCH'
  | 'REUSED'
  | 'RECYCLED'
export type DataWipeStatus = 'PENDING' | 'DATA_WIPED' | 'STORAGE_REMOVED' | 'NO_STORAGE' | 'EXEMPT'
export type Track = 'SOFTWARE' | 'HARDWARE'
export type Outcome = 'DIRECT_REUSE' | 'REPAIRED_TO_REUSE' | 'DIRECT_RECYCLE' | 'BER_RECYCLE'
export const keys = ['metalsKg', 'plasticsKg', 'pcbKg', 'batteriesKg', 'otherKg'] as const
export type Materials = Record<(typeof keys)[number], number> & { otherNote: string | null }
export interface Device {
  category: Category
  sizeTier: SizeTier
  model: string
}
export interface Intake extends Device {
  isHazardous: boolean
  photo: string
}

export interface Settlement {
  slaEvaluated: boolean
  slaOutcome: 'ON_TIME' | 'OVERDUE' | null
  disposedAt: ISO | null
  settledEcoPoints: number
  settledRewardPoints: number
  settledOpsPoints: number
}
export interface Item extends Intake, Settlement {
  id: string
  donorUserId: string | null
  donorName?: string
  collectorId: string
  ticketId: string
  createdAt: ISO
  status: ItemStatus
  handoverId: string | null
  ownerTechId: string | null
  initialWeightKg: number | null
  actualWeightKg: number | null
  slaDueAt: ISO | null
  dataWipeStatus: DataWipeStatus
  tracks: Track[]
  batchId: string | null
  materials: Materials | null
  activeRepairTrack: Track | null
  outcome: Outcome | null
}
export interface Slot {
  handoverRevision: number
  collectorName?: string
  availablePlaces?: number
  id: string
  start: ISO
  week: ISO
  collectorId: string | null
  status:
    | 'UNCLAIMED'
    | 'CLAIMED'
    | 'PENDING_DROP'
    | 'CONFIRMED'
    | 'OPEN'
    | 'PAUSED'
    | 'TEMPORARILY_CLOSED'
    | 'COMPLETED'
  dropReason?: string
  missed?: boolean
  emptySlotsAtLock?: number
  emergencyReady?: boolean
}
export interface Booking {
  id: string
  slotId: string
  visitor: string
  number: string
  status: 'CONFIRMED' | 'CANCELLED' | 'NO_SHOW' | 'COMPLETED'
  items: (Device & {
    id: string
    status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'MISSING'
    itemId?: string
    rejectionId?: string
  })[]
}
export interface QueueBoard {
  nowCalling: string | null
  position: number | null
  upNext: string[]
}
export interface Ticket {
  ticketCode: string
  id: string
  slotId: string
  visitor: string
  number: string
  bookingId?: string
  status:
    | 'WAITING'
    | 'CALLED'
    | 'SERVING'
    | 'SKIPPED'
    | 'COMPLETED'
    | 'NO_SHOW'
    | 'EVICTED'
    | 'LEFT'
  visitorType: 'PRIORITY' | 'WALK_IN' | 'GUEST'
  donorUserId: string | null
  skips: number
  deadline: number | null
  remaining: number
  override: boolean
  cooldownUntil?: ISO
}
export interface Handover {
  slotId: string
  id: string
  collectorId: string
  assignedTechId: string
  status: 'AWAITING' | 'CONFIRMED' | 'CANCELLED'
  submittedAt: ISO
  confirmedAt: ISO | null
  items: string[]
  itemCount?: number
}
export interface RecyclingBatch {
  revision: string
  id: string
  techId: string
  items: string[]
  submittedAt: ISO
  recyclerId: string
  recyclerSnapshot: { id: string; name: string }
  itemSnapshots: readonly Readonly<
    Omit<Item, 'materials' | 'tracks'> & {
      materials: Readonly<Materials>
      tracks: readonly Track[]
    }
  >[]
  materialsTotal: Materials
  totalWeightKg: number
  handoverPhoto: string
  status: 'PENDING_ADMIN' | 'CONFIRMED'
  receipt: { id: string; stamp: 'PENDING_ADMIN' | 'CONFIRMED'; createdAt: ISO }
}
export interface CatalogReward {
  version: number
  id: string
  name: string
  cost: number
  stock: number
  category: 'Cafeteria Voucher' | 'Bookshop Voucher' | 'Workshop Pass' | 'Digital Voucher'
  validityDays: number
  isActive: boolean
}
export interface DigitalVoucher {
  id: string
  code: string
  rewardId: string
  userId: string
  name: string
  category: CatalogReward['category']
  cost: number
  status: 'ACTIVE' | 'EXPIRED'
  redeemedAt: ISO
  expiresAt: ISO
}
export interface Audit {
  id: string
  actor: string
  action: string
  ref: string
  detail: string
  at: ISO
  delta?: number
  beneficiary?: string
}
export interface Settings {
  first: number
  extra: number
  stakeLoss: number
  miss: number
  normalHours: number
  hazardHours: number
  tech: [number, number, number]
  eco: { directReuse: number; repairedToReuse: number; recycled: number }
  collectorGraceDays: number
  guideSop?: string
  recyclers: { id: string; name: string; contact?: string; isActive: boolean }[]
}
type OpsAccount = 'DEPOSIT_STAKE_PTS' | 'SYSTEM_OPS_POOL' | 'STAFF_OPS_POINTS' | 'PAYOUT_DISBURSED'
export interface Impact {
  count: number
  kg: number
}
export interface EnvironmentalReport {
  totalItems: number
  totalKg: number
  reusedKgPercent: number
  recycledKgPercent: number
  REUSED: Impact & { directReuse: Impact; repaired: Impact }
  RECYCLED: Impact
  categories: Record<Category, Impact>
  sizes: Record<SizeTier, Impact>
  hazardousCount: number
  materials: Record<(typeof keys)[number], number>
  co2Kg: number
}
export interface PendingPhoto {
  formId: string
  version: number
  url: string | null
  updatedAt: ISO | null
}
export interface Dashboard {
  queueBoard?: QueueBoard
  report?: EnvironmentalReport
  demoAccounts?: Pick<Account, 'id' | 'name'>[]
  me: Account
  accounts: Account[]
  slots: Slot[]
  bookings: Booking[]
  tickets: Ticket[]
  items: Item[]
  handovers: Handover[]
  batches: RecyclingBatch[]
  rewards: CatalogReward[]
  vouchers: DigitalVoucher[]
  auditLogs: Audit[]
  settings: Settings
  notifications: {
    id: string
    title: string
    targetUrl: string
    userId: string
    message: string
    read: boolean
    at: ISO
  }[]
  payouts: { id: string; userId: string; amount: number; status: 'PAID'; at: ISO }[]
  rejections: {
    id: string
    ticketId: string
    collectorId: string
    visitorType: Ticket['visitorType']
    donorUserId: string | null
    createdAt: ISO
    reason: string
    notes: string
    photo: string
  }[]
  opsLedger: {
    id: string
    userId: string
    type:
      | 'STAKE_TOP_UP'
      | 'SHIFT_REWARD'
      | 'NO_SHOW_PENALTY'
      | 'WEEKLY_MISS'
      | 'STAKE_RESET'
      | 'TECH_DISPOSITION'
      | 'PAYOUT'
    dimension: 'DEPOSIT_STAKE_PTS' | 'STAFF_OPS_POINTS'
    debitAccount: OpsAccount
    creditAccount: OpsAccount
    amount: number
    ref?: string
    note: string
    at: ISO
  }[]
  leaderboard: {
    name: string
    points: number
    monthly: number
    recycledKg: number
    mine: boolean
  }[]
  code: string
}
```
