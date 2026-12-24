export type ISODateString = string
export type TierName = 'Bronze' | 'Silver' | 'Gold'
export type UserRole = 'ADMIN' | 'COLLECTOR' | 'TECHNICIAN' | 'CAMPUS_USER'
export type AccountStatus = 'INVITED' | 'ACTIVE' | 'DEACTIVATED' | 'SUSPENDED' | 'BANNED'
export type ISO = string
export interface Account {
  id: string
  accountCode: string
  campusId?: string
  name: string
  email: string
  role: UserRole
  status: AccountStatus
  createdAt: ISO
  verified: boolean
  strikeCount: number | null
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
export type ItemStatus =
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

export interface Item extends Intake {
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
export interface Ticket {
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
  recyclerSnapshot: { id: string; name: string }
  materialsTotal: Materials
  totalWeightKg: number
  handoverPhoto: string
  status: 'PENDING_ADMIN' | 'CONFIRMED'
  receipt: { id: string; stamp: 'PENDING_ADMIN' | 'CONFIRMED'; createdAt: ISO }
}
export interface CatalogReward {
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
  cap: number
  stakeLoss: number
  miss: number
  normalHours: number
  hazardHours: number
  tech: [number, number, number]
  eco: [number, number, number]
  collectorGraceDays: number
  guideSop?: string
  recyclers: { id: string; name: string; contact?: string; isActive: boolean }[]
}
type OpsAccount = 'SYSTEM_OPS_POOL' | 'STAFF_OPS_POINTS' | 'PAYOUT_DISBURSED'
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
  vouchers: DigitalVoucher[]
  auditLogs: Audit[]
  settings: Settings
  notifications: {
    id: string
    title: string
    targetUrl?: string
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
  pendingPhoto?: { url: string; updatedAt: ISO } | null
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
