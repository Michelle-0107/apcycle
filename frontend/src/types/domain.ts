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
  /** @deprecated Compatibility only. Use accountCode for public identification. */
  campusId?: string
  name: string
  email: string
  createdAt: ISO
  verified: boolean
  strikes: {
    active?: boolean
    id: string
    at: ISO
    reason: 'BOOKING_NO_SHOW' | 'NORMAL_QUEUE_NO_SHOW' | 'LATE_CANCELLATION'
    ref?: string
  }[]
  strikesExpireAt: ISO | null
  strikesPaused: boolean
  depositStakePts: number | null
  opsPointsBalance: number | null
  ecoPoints: number
  rewardPoints: number
}
export const categories = [
  'LAPTOP',
  'PHONE_TABLET',
  'BATTERY_POWERBANK',
  'CHARGER_CABLE',
  'AUDIO_ACCESSORY',
  'PERIPHERAL',
  'MONITOR',
  'DESKTOP',
  'EWASTE_METAL',
] as const
export type Category = (typeof categories)[number]
export const rejectionReasons = [
  'HOUSEHOLD_PLASTIC_PACKAGING',
  'CARDBOARD_PAPER_BOX',
  'GENERAL_HOUSEHOLD_TRASH',
  'NON_ELECTRONIC_GLASS_METAL',
  'LIQUID_CHEMICAL_CONTAINER',
  'OTHER_NON_EWASTE',
] as const
export type RejectionReason = (typeof rejectionReasons)[number]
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
  collectorId: string | null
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
export type CampusItem = Omit<
  Item,
  'collectorId' | 'ownerTechId' | 'batchId' | 'materials' | 'slaOutcome' | 'settledOpsPoints'
> & {
  collectorId: null
  ownerTechId: null
  batchId: null
  materials: null
  slaOutcome: null
  settledOpsPoints: 0
}
export interface CampusSlot {
  id: string
  start: ISO
  week: ISO
  status:
    | 'UNCLAIMED'
    | 'CLAIMED'
    | 'CONFIRMED'
    | 'OPEN'
    | 'PAUSED'
    | 'TEMPORARILY_CLOSED'
    | 'COMPLETED'
  availablePlaces: number
  handoverRevision?: undefined
  collectorId?: null
  collectorName?: undefined
  dropReason?: undefined
  missed?: undefined
  emptySlotsAtLock?: undefined
  emergencyReady?: undefined
}
export interface Slot {
  handoverRevision: number
  collectorName?: string
  availablePlaces?: number
  id: string
  start: ISO
  week: ISO
  collectorId: string | null
  status: CampusSlot['status'] | 'PENDING_DROP'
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
export interface BoothStatus {
  serverTime?: ISO
  slotId: string | null
  status: 'OPEN' | 'PAUSED' | 'CLOSED'
  checkInOpen: boolean
  checkInUntil: ISO | null
  codeExpiresAt: ISO | null
}
export interface QueueBoard {
  nowCalling: string | null
  position: number | null
  upNext: string[]
}
export type VisitorType = 'PRIORITY' | 'NORMAL_REGISTERED' | 'NORMAL_GUEST'
export type EntrySource =
  | 'UNKNOWN'
  | 'PRE_BOOKED'
  | 'QR_WALK_IN'
  | 'DIRECT_WALK_IN'
  | 'MISSED_BOOKING_OPT_IN'
export interface Ticket {
  visitorAccountCode?: string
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
  visitorType: VisitorType
  entrySource: EntrySource
  donorUserId: string | null
  skips: number
  deadline: number | null
  remaining: number
  override: boolean
  cooldownUntil?: ISO
}
export interface Handover {
  origin?: 'COLLECTOR' | 'ADMIN_REASSIGN'
  sourceAccountCode?: string
  sourceDisplayName?: string
  reassignmentReason?: string
  collectorAccountCode?: string
  assignedTechAccountCode?: string
  assignedTechName?: string
  slotId: string | null
  id: string
  collectorId: string | null
  assignedTechId: string
  status: 'AWAITING' | 'CONFIRMED' | 'CANCELLED'
  submittedAt: ISO
  confirmedAt: ISO | null
  items: string[]
  itemCount?: number
}
export interface RecyclingBatch {
  confirmedAt?: ISO | null
  version: number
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
export const rewardCategories = ['CAFETERIA_VOUCHER', 'BOOKSHOP_VOUCHER', 'WORKSHOP_PASS', 'DIGITAL_VOUCHER'] as const
export interface CatalogReward {
  version: number
  id: string
  name: string
  cost: number
  stock: number
  category: (typeof rewardCategories)[number]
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
export interface AuthorizedRecycler {
  id: string
  name: string
  contact: string
  isActive: boolean
}
export interface Settings {
  version: number
  first: number
  extra: number
  stakeLoss: number
  miss: number
  normalHours: number
  hazardHours: number
  tech: [number, number, number]
  eco: { directReuse: number; repairedToReuse: number; recycled: number }
  collectorGraceDays: number
  recyclers: AuthorizedRecycler[]
}
type OpsAccount = 'COLLECTOR_DEPOSIT_STAKE' | 'SYSTEM_OPS_POOL' | 'STAFF_OPS_POINTS' | 'PAYOUT_DISBURSED'
export interface Impact {
  count: number
  kg: number
}
export type ReportExportPeriod = 'MONTHLY' | 'YEARLY' | 'CUSTOM' | 'ALL_TIME'

export interface CreateReportExportInput {
  period: ReportExportPeriod
  dateStart: string | null
  dateEnd: string | null
}

export interface ReportExportSnapshot {
  report: EnvironmentalReport
  confirmedBatchesCount: number
  dateDisplay: string
  trendGranularityLabel: string
  trend: {
    key: string
    label: string
    range: string
    kg: number
    co2: number
    items: number
  }[]
}

export interface ReportExportRecord extends CreateReportExportInput {
  id: string
  format: 'PDF'
  periodLabel: string
  generatedAt: ISO
  requestedBy: { id: string; name: string }
  status: 'COMPLETED'
  snapshot: ReportExportSnapshot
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
  savedUrl?: string
  formId: string
  version: number
  url: string | null
  updatedAt: ISO | null
}
export type NotificationKind =
  | 'LEGACY'
  | 'BOOKING_CONFIRMED'
  | 'BOOKING_RESCHEDULED'
  | 'BOOKING_CANCELLED'
  | 'STRIKE_ISSUED'
  | 'ACCOUNT_SUSPENDED'
  | 'ACCOUNT_UNSUSPENDED'
  | 'URGENT_BOOTH_CLOSURE'
  | 'ITEM_RECEIVED'
  | 'ITEM_RECYCLED'
  | 'POINTS_AWARDED'
  | 'OPS_POINTS_SETTLED'
  | 'VOUCHER_ISSUED'
  | 'DROP_REQUESTED'
  | 'DROP_DECISION'
  | 'SLOT_ASSIGNED'
  | 'BOOTH_CLOSED_ALERT'
  | 'HANDOVER_AWAITING'
  | 'HANDOVER_CONFIRMED'
  | 'CUSTODY_ASSIGNED'
  | 'BATCH_PENDING_ADMIN'
  | 'BATCH_CONFIRMED'
  | 'STAKE_LOCKED'
  | 'STAKE_RESET'
  | 'STAFF_INVITE_PENDING'
  | 'SLA_RISK'
export type NotificationCategory = 'OPERATIONS' | 'SCHEDULE_COMPLIANCE' | 'ACCOUNTS_REWARDS'
export type LiveQueueEventType = 'QUEUE_CALLED' | 'QUEUE_SKIPPED' | 'QUEUE_EVICTED'
export interface AppNotification {
  id: string
  kind: NotificationKind
  category: NotificationCategory
  title: string
  targetUrl: string
  refId?: string
  userId: string
  message: string
  read: boolean
  at: ISO
}
export interface Payout {
  id: string
  userId: string
  amount: number
  status: 'PAID'
  at: ISO
}
export interface Rejection {
  id: string
  ticketId: string
  collectorId: string | null
  visitorType: VisitorType
  entrySource: EntrySource
  donorUserId: string | null
  createdAt: ISO
  reason: RejectionReason
  notes: string
  photo: string
}
export type CampusRejection = Omit<Rejection, 'collectorId'> & { collectorId: null }
export interface OpsLedgerEntry {
  id: string
  userId: string
  type:
    | 'INITIAL_STAKE'
    | 'STAKE_TOP_UP'
    | 'SHIFT_REWARD'
    | 'NO_SHOW_PENALTY'
    | 'WEEKLY_MISS_PENALTY'
    | 'STAKE_ADMIN_RESET'
    | 'TECH_DISPOSITION_REWARD'
    | 'CASH_PAYOUT'
  dimension: 'COLLECTOR_DEPOSIT_STAKE' | 'STAFF_OPS_POINTS'
  debitAccount: OpsAccount
  creditAccount: OpsAccount
  amount: number
  ref?: string
  note: string
  at: ISO
}
export interface LeaderboardEntry {
  name: string
  points: number
  monthly: number
  recycledKg: number
  mine: boolean
}
export interface StaffDashboard {
  serverTime?: ISO
  booth?: BoothStatus
  queueBoard?: undefined
  report?: EnvironmentalReport
  me: StaffAccount & { status: 'ACTIVE' }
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
  notifications: AppNotification[]
  payouts: Payout[]
  rejections: Rejection[]
  opsLedger: OpsLedgerEntry[]
  leaderboard: LeaderboardEntry[]
  code: string
}
export interface CampusDashboard {
  serverTime: ISO
  booth?: BoothStatus
  queueBoard: QueueBoard
  report: EnvironmentalReport
  me: CampusAccount
  accounts: []
  slots: CampusSlot[]
  bookings: Booking[]
  tickets: Ticket[]
  items: CampusItem[]
  handovers: []
  batches: []
  rewards: CatalogReward[]
  vouchers: DigitalVoucher[]
  auditLogs: Audit[]
  settings: null
  notifications: AppNotification[]
  payouts: []
  rejections: CampusRejection[]
  opsLedger: []
  leaderboard: LeaderboardEntry[]
  code: ''
}
export interface DeactivatedStaffDashboard {
  booth?: undefined
  queueBoard?: undefined
  report?: undefined
  me: StaffAccount & { status: 'DEACTIVATED' }
  accounts: []
  slots: []
  bookings: []
  tickets: []
  items: []
  handovers: []
  batches: []
  rewards: []
  vouchers: []
  auditLogs: []
  settings: null
  notifications: []
  payouts: Payout[]
  rejections: []
  opsLedger: OpsLedgerEntry[]
  leaderboard: []
  code: ''
}
export type Dashboard = StaffDashboard | CampusDashboard | DeactivatedStaffDashboard
