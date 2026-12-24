# APCycle v3 REST contract

Generated with node scripts/api-contract.mjs from the TypeScript contract and fetch client.

Use same-origin session cookies. Identity and role come from the session. Guest tickets use a browser cookie. Send JSON bodies. Success returns 200 JSON or 204 for void. The mock demo switch has no backend endpoint.

Errors return JSON with a message string. 400 covers missing records or malformed requests, 403 covers permission and authentication failures, 409 covers concurrent writes or stale workflow state, and 422 covers invalid values.

| Service method | HTTP | Route | Access | Request DTO | Response DTO | Errors |
|---|---|---|---|---|---|---|
| `auth.recover` | POST | `/api/v3/auth/recover` | Public | `{ email: string; }` | `Challenge` | 400, 403, 409, 422 |
| `auth.resetPassword` | POST | `/api/v3/auth/resetPassword` | Public | `{ email: string; token: string; password: string; }` | `void` | 400, 403, 409, 422 |
| `auth.login` | POST | `/api/v3/auth/login` | Public | `{ identity: string; password: string; remember?: boolean; }` | `Account` | 400, 403, 409, 422 |
| `auth.register` | POST | `/api/v3/auth/register` | Public | `{ id: string; name: string; email: string; password: string; }` | `Challenge` | 400, 403, 409, 422 |
| `auth.activate` | POST | `/api/v3/auth/activate` | Public | `{ email: string; token: string; password: string; }` | `Account` | 400, 403, 409, 422 |
| `auth.logout` | POST | `/api/v3/auth/logout` | Public | — | `void` | 400, 403, 409, 422 |
| `auth.session` | GET | `/api/v3/auth/session` | Public | — | `Account \| null` | 400, 403, 409, 422 |
| `auth.demo` | Local | `—` | Mock only | `{ id: string; }` | `Account` | 403 |
| `guest.join` | POST | `/api/v3/guest/join` | Guest browser | `{ code: string; }` | `Ticket` | 400, 403, 409, 422 |
| `guest.ticket` | GET | `/api/v3/guest/ticket` | Guest browser | — | `Ticket \| null` | 400, 403, 409, 422 |
| `guest.leave` | POST | `/api/v3/guest/leave` | Guest browser | — | `void` | 400, 403, 409, 422 |
| `shared.dashboard` | GET | `/api/v3/shared/dashboard` | Signed in | — | `Dashboard` | 400, 403, 409, 422 |
| `shared.read` | POST | `/api/v3/shared/read` | Active account | — | `void` | 400, 403, 409, 422 |
| `campus.updateProfile` | POST | `/api/v3/campus/updateProfile` | Active campus user | `{ name: string; }` | `void` | 400, 403, 409, 422 |
| `campus.book` | POST | `/api/v3/campus/book` | Active campus user | `{ slotId: string; items: Device[]; }` | `Booking` | 400, 403, 409, 422 |
| `campus.cancel` | POST | `/api/v3/campus/cancel` | Active campus user | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `campus.join` | POST | `/api/v3/campus/join` | Active campus user | `{ code: string; }` | `Ticket` | 400, 403, 409, 422 |
| `campus.optIn` | POST | `/api/v3/campus/optIn` | Active campus user | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `campus.redeem` | POST | `/api/v3/campus/redeem` | Active campus user | `{ id: string; }` | `Pickup` | 400, 403, 409, 422 |
| `collector.claim` | POST | `/api/v3/collector/claim` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.drop` | POST | `/api/v3/collector/drop` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.confirmOpening` | POST | `/api/v3/collector/confirmOpening` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.open` | POST | `/api/v3/collector/open` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.call` | POST | `/api/v3/collector/call` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.pause` | POST | `/api/v3/collector/pause` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.resume` | POST | `/api/v3/collector/resume` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.skip` | POST | `/api/v3/collector/skip` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.serve` | POST | `/api/v3/collector/serve` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.direct` | POST | `/api/v3/collector/direct` | Active collector | `{ visitor: string; override: boolean; }` | `void` | 400, 403, 409, 422 |
| `collector.accept` | POST | `/api/v3/collector/accept` | Active collector | `{ id: string; declaration?: string; device: Intake; }` | `Item` | 400, 403, 409, 422 |
| `collector.reject` | POST | `/api/v3/collector/reject` | Active collector | `{ id: string; declaration?: string; reason: string; notes: string; photo: string; }` | `void` | 400, 403, 409, 422 |
| `collector.missing` | POST | `/api/v3/collector/missing` | Active collector | `{ id: string; declaration: string; }` | `void` | 400, 403, 409, 422 |
| `collector.finish` | POST | `/api/v3/collector/finish` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `collector.edit` | POST | `/api/v3/collector/edit` | Active collector | `{ id: string; device: Intake; reason: string; }` | `void` | 400, 403, 409, 422 |
| `collector.handover` | POST | `/api/v3/collector/handover` | Active collector | `{ ids: string[]; }` | `Handover` | 400, 403, 409, 422 |
| `collector.cancelHandover` | POST | `/api/v3/collector/cancelHandover` | Active collector | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `tech.receive` | POST | `/api/v3/tech/receive` | Active technician | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `tech.weigh` | POST | `/api/v3/tech/weigh` | Active technician | `{ id: string; kg: number; }` | `void` | 400, 403, 409, 422 |
| `tech.repair` | POST | `/api/v3/tech/repair` | Active technician | `{ id: string; track: Track; }` | `void` | 400, 403, 409, 422 |
| `tech.wipe` | POST | `/api/v3/tech/wipe` | Active technician | `{ id: string; wipe: DataWipeStatus; }` | `void` | 400, 403, 409, 422 |
| `tech.close` | POST | `/api/v3/tech/close` | Active technician | `{ id: string; recycle: boolean; wipe: DataWipeStatus; parts: Part[]; materials?: Materials; }` | `void` | 400, 403, 409, 422 |
| `tech.batch` | POST | `/api/v3/tech/batch` | Active technician | `{ ids: string[]; recyclerId: string; handoverPhoto: string; }` | `RecyclingBatch` | 400, 403, 409, 422 |
| `staff.payout` | POST | `/api/v3/staff/payout` | Collector or technician, active or deactivated | `{ amount: number; }` | `Dashboard['payouts'][number]` | 400, 403, 409, 422 |
| `admin.invite` | POST | `/api/v3/admin/invite` | Active admin | `{ name: string; email: string; role: 'COLLECTOR' \| 'TECHNICIAN'; }` | `Challenge` | 400, 403, 409, 422 |
| `admin.account` | POST | `/api/v3/admin/account` | Active admin | `{ id: string; action: 'REVOKE' \| 'REACTIVATE' \| 'DEACTIVATE' \| 'RESET' \| 'UNSUSPEND'; }` | `void` | 400, 403, 409, 422 |
| `admin.schedule` | POST | `/api/v3/admin/schedule` | Active admin | `{ id: string; action: 'REJECT' \| 'RELEASE' \| 'ASSIGN' \| 'CLOSE'; collectorId?: string; }` | `void` | 400, 403, 409, 422 |
| `admin.reassign` | POST | `/api/v3/admin/reassign` | Active admin | `{ id: string; techId: string; }` | `void` | 400, 403, 409, 422 |
| `admin.confirm` | POST | `/api/v3/admin/confirm` | Active admin | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `admin.saveReward` | POST | `/api/v3/admin/saveReward` | Active admin | `{ reward: CatalogReward; }` | `void` | 400, 403, 409, 422 |
| `admin.deleteReward` | POST | `/api/v3/admin/deleteReward` | Active admin | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `admin.pickup` | POST | `/api/v3/admin/pickup` | Active admin | `{ id: string; }` | `void` | 400, 403, 409, 422 |
| `admin.settings` | POST | `/api/v3/admin/settings` | Active admin | `{ settings: Settings; }` | `void` | 400, 403, 409, 422 |

## Persistence and concurrency

Store ISO timestamps as TIMESTAMPTZ. Use Asia/Kuala_Lumpur for display, week boundaries and six-month strike expiry. Roster rows are unique by start time. Each booking owns 1–5 declarations. Each ticket belongs to one slot and optionally one booking. A declaration resolves once to an item ID, rejection ID or MISSING.

Lock affected rows before changing queue order, cancelling or receiving handovers, issuing payouts, redeeming stock or checking pickup codes. Roll back failed commands. Reject stale transitions with 409. Keep an append-only audit ledger. Never return password data or verification tokens in production. Challenge.demoToken only appears in mock mode.

Preserve initial weight after the first measurement. Sum Math.round(kg × 100) units of 10 g for each salvage part and material. Validate exact net balance. At first close, settle both ledgers in the item transaction with unique keys per item and ledger. Require JPEG, PNG or WebP evidence under 500000 bytes, represented as data URLs.

Lock unlocked AWAITING_BATCH items during batch creation. Only a different administrator may confirm a PENDING_ADMIN batch. Stamp its receipt and transition all included items to RECYCLED atomically. Omit private recycler information, receipts and batch evidence from campus responses. Deactivated operational staff have payout access only. Suspended campus accounts have read access.

## DTO definitions

```ts
export interface Challenge {
  email: string
  demoToken?: string
}
export type ISODateString = string
export type TierName = 'Bronze' | 'Silver' | 'Gold' | 'Champion'
export type UserRole = 'ADMIN' | 'COLLECTOR' | 'TECHNICIAN' | 'CAMPUS_USER'
export type AccountStatus = 'INVITED' | 'ACTIVE' | 'DEACTIVATED' | 'SUSPENDED' | 'BANNED'
export type ISO = string
export interface Account {
  id: string
  name: string
  email: string
  role: UserRole
  status: AccountStatus
  createdAt: ISO
  verified: boolean
  strikeCount: number | null
  strikes: ISO[]
  depositStakePts: number
  opsPointsBalance: number
  ecoPoints: number
  lifetimePoints: number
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
export type ItemStatus =
  | 'RECEIVED'
  | 'HANDOVER_SUBMITTED'
  | 'INSPECTING'
  | 'UNDER_REPAIR'
  | 'AWAITING_BATCH'
  | 'REUSED'
  | 'RECYCLED'
export type DataWipeStatus = 'PENDING' | 'DATA_WIPED' | 'STORAGE_REMOVED' | 'NO_STORAGE'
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
export interface Part {
  name: string
  kg: number
}
export interface Item extends Intake {
  id: string
  visitor: string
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
  parts: Part[]
  outcome: Outcome | null
}
export interface Slot {
 collectorName?:string
 availablePlaces?:number
  id: string
  start: ISO
  week: ISO
  collectorId: string | null
  status:
    | 'UNCLAIMED'
    | 'CLAIMED'
    | 'DROP_REQUESTED'
    | 'OPENING_CONFIRMED'
    | 'OPEN'
    | 'TEMPORARILY_CLOSED'
    | 'COMPLETED'
  missed?: boolean
  emptySlotsAtLock?: number
}
export interface Booking {
  id: string
  slotId: string
  visitor: string
  number: string
  status: 'BOOKED' | 'JOINED' | 'CANCELLED' | 'BOOKING_NO_SHOW' | 'COMPLETED'
  items: (Device & { id: string; result?: string })[]
}
export interface Ticket {
  id: string
  slotId: string
  visitor: string
  number: string
  bookingId?: string
  status: 'WAITING' | 'CALLED' | 'SERVING' | 'DONE' | 'REMOVED'
  skips: number
  deadline: number | null
  remaining: number
  override: boolean
  cooldownUntil?: ISO
}
export interface Handover {
  id: string
  collectorId: string
  assignedTechId: string
  status: 'AWAITING' | 'CONFIRMED' | 'CANCELLED'
  submittedAt: ISO
  confirmedAt: ISO | null
  items: string[]
}
export interface RecyclingBatch {
  id: string
  techId: string
  items: string[]
  recyclerId: string
  handoverPhoto: string
  status: 'PENDING_ADMIN' | 'CONFIRMED'
  receipt: { id: string; stamp: 'PENDING_ADMIN' | 'CONFIRMED'; createdAt: ISO }
}
export interface CatalogReward {
  id: string
  name: string
  cost: number
  stock: number
}
export interface Pickup {
  id: string
  visitor: string
  name: string
  cost: number
  status: 'READY_FOR_PICKUP' | 'COLLECTED'
}
export interface Audit {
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
  cap: number
  stakeLoss: number
  miss: number
  normalHours: number
  hazardHours: number
  tech: [number, number, number]
  eco: [number, number, number]
  recyclers: Record<string, string>
}
export interface Dashboard {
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
  pickups: Pickup[]
  auditLogs: Audit[]
  settings: Settings
  notifications: { userId: string; message: string; read: boolean; at: ISO }[]
  payouts: { id: string; userId: string; amount: number; status: 'PAID'; at: ISO }[]
  rejections: { id: string; ticketId: string; reason: string; notes: string; photo: string }[]
  leaderboard: { name: string; points: number; monthly:number; recycledKg:number; mine:boolean }[]
  code: string
}
```
