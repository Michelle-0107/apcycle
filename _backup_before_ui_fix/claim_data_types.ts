/**
 * Domain types for APCycle. These mirror the shapes the backend API is expected
 * to return, so swapping mockApi for real HTTP calls should not touch the UI.
 * Dates are ISO-8601 strings; points are integers.
 */
export type ISODateString = string

export type TierName = 'Bronze' | 'Silver' | 'Gold' | 'Champion'

export interface User {
  id: string
  name: string
  email: string
  role: 'Campus User'
  /** Everything ever earned. Drives tier progress and never decreases on redeem. */
  lifetimePoints: number
  /** Spendable balance. Decreases when a reward is redeemed. */
  availablePoints: number
}

export type RewardCategory = 'Merchandise' | 'Voucher' | 'Tech'
export type RewardIconKey = 'tumbler' | 'tote' | 'voucher' | 'organizer'

export interface Reward {
  id: string
  name: string
  description: string
  category: RewardCategory
  cost: number
  stock: number
  icon: RewardIconKey
}

export type RedemptionStatus = 'Pending' | 'Approved' | 'Fulfilled' | 'Rejected'

export interface Redemption {
  id: string
  userId: string
  rewardId: string
  rewardName: string
  cost: number
  status: RedemptionStatus
  createdAt: ISODateString
}

export type PointsEntryKind = 'earn' | 'redeem' | 'refund' | 'adjustment'

export interface PointsEntry {
  id: string
  userId: string
  kind: PointsEntryKind
  /** Positive for earned or refunded points, negative for spent points. */
  delta: number
  description: string
  createdAt: ISODateString
  /** Related record, e.g. a redemption or item ID. */
  referenceId?: string
}

export type NotificationType = 'items' | 'queue' | 'rewards'

export interface AppNotification {
  id: string
  userId: string
  type: NotificationType
  severity: 'info' | 'warning'
  title: string
  body: string
  createdAt: ISODateString
  read: boolean
}

export interface AppData {
  schemaVersion: number
  user: User
  rewards: Reward[]
  redemptions: Redemption[]
  pointsHistory: PointsEntry[]
  notifications: AppNotification[]
}
