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
