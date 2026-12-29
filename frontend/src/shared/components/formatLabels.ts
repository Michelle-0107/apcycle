export const STRIKE_REASON_LABELS: Record<string, string> = {
  BOOKING_NO_SHOW: 'Priority Booking No-Show',
  NORMAL_QUEUE_NO_SHOW: 'Normal Queue No-Show',
  LATE_CANCELLATION: 'Late Cancellation',
}

export function formatStrikeReason(reason: string): string {
  return STRIKE_REASON_LABELS[reason] ?? formatEventLabel(reason)
}

export function formatTrackLabel(track: string): string {
  if (track === 'SOFTWARE') return 'Software'
  if (track === 'HARDWARE') return 'Hardware'
  return track
}

export const EVENT_LABELS: Record<string, string> = {
  OPS_POINTS_AWARDED: 'Ops Points Awarded',
  OPS_POINTS_REDEEMED: 'Ops Points Redeemed',
  ECO_POINTS_AWARDED: 'Eco-Points Awarded',
  REWARD_POINTS_REDEEMED: 'Reward Redeemed',
  VOUCHER_REDEEMED: 'Voucher Redeemed',
  REWARD_CREATED: 'Reward Created',
  REWARD_UPDATED: 'Reward Updated',
  REWARD_DEACTIVATED: 'Reward Deactivated',
  STAKE_RESET: 'Stake Reset',
  STAKE_TOP_UP: 'Stake Top-Up',
  SHIFT_REWARD: 'Shift Reward',
  TECH_DISPOSITION: 'Tech Disposition',
  PAYOUT: 'Payout',
  SLOT_CLAIMED: 'Slot Claimed',
  SLOT_REASSIGNED: 'Slot Reassigned',
  DROP_REQUESTED: 'Drop Requested',
  DROP_APPROVED: 'Drop Approved',
  DROP_REJECTED: 'Drop Rejected',
  BOOTH_AUTO_CLOSED: 'Booth Auto-Closed',
  BOOTH_EMERGENCY_CLOSED: 'Booth Closed',
  WEEKLY_MISS: 'Weekly Miss',
  NO_SHOW: 'No-Show',
  NO_SHOW_PENALTY: 'No-Show Penalty',
  BOOKING_NO_SHOW: 'Priority Booking No-Show',
  NORMAL_QUEUE_NO_SHOW: 'Normal Queue No-Show',
  LATE_CANCELLATION: 'Late Cancellation',
  HANDOVER_SUBMITTED: 'Handover Submitted',
  HANDOVER_CONFIRMED: 'Handover Confirmed',
  HANDOVER_CANCELLED: 'Handover Cancelled',
  WEIGHT_RECORDED: 'Weight Recorded',
  WEIGHT_EDITED: 'Weight Edited',
  REPAIR_STARTED: 'Repair Started',
  COMPLIANCE_UPDATED: 'Compliance Updated',
  SLA_EVALUATED: 'SLA Evaluated',
  SLA_OVERDUE: 'SLA Overdue',
  ITEM_REASSIGNED: 'Item Reassigned',
  BATCH_SUBMITTED: 'Batch Submitted',
  BATCH_CONFIRMED: 'Batch Confirmed',
  DIRECT_REUSE: 'Direct Reuse',
  REPAIRED_TO_REUSE: 'Repaired to Reuse',
  DIRECT_RECYCLE: 'Direct Recycle',
  BER_RECYCLE: 'BER Recycle',
  RECYCLED: 'Recycled',
  INTAKE_EDITED: 'Intake Edited',
  'COL-15': 'Item Rejected',
  'COL-16': 'Walk-In Logged',
  MISSING: 'Item Missing',
  PROFILE_UPDATED: 'Profile Updated',
  ADMIN_PROFILE_UPDATED: 'Profile Updated',
  ACCOUNT_INVITED: 'Account Invited',
  ACCOUNT_RESEND_INVITE: 'Invite Resent',
  ACCOUNT_DEACTIVATED: 'Account Deactivated',
  ACCOUNT_REACTIVATED: 'Account Reactivated',
  ACCOUNT_UNSUSPENDED: 'Account Unsuspended',
  ACCOUNT_SUSPENDED: 'Account Suspended',
  ACCOUNT_BANNED: 'Account Banned',
  SETTINGS_UPDATED: 'Settings Updated',
}

const ACRONYMS = new Set(['SLA', 'ISO', 'ID', 'COL', 'MYT', 'PCB', 'RM', 'QR', 'BER', 'APU'])

export function formatEventLabel(action: string): string {
  const mapped = EVENT_LABELS[action]
  if (mapped) return mapped
  return action
    .replace(/_/g, ' ')
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((word) => {
      const upper = word.toUpperCase()
      if (ACRONYMS.has(upper)) return upper
      return word[0].toUpperCase() + word.slice(1)
    })
    .join(' ')
}

const ENUM_REPLACEMENTS: Record<string, string> = {
  ...EVENT_LABELS,
  DATA_WIPED: 'Data Wiped',
  STORAGE_REMOVED: 'Storage Removed',
  NO_STORAGE: 'No Storage',
  NOT_REQUIRED: 'Not Required',
  SOFTWARE: 'Software',
  HARDWARE: 'Hardware',
  OVERDUE: 'Overdue',
  ON_TIME: 'On Time',
  OPS_POINTS: 'Ops Points',
  DEPOSIT_STAKE_PTS: 'Deposit Stake',
  QR_WALK_IN: 'QR Walk-In',
  DIRECT_WALK_IN: 'Direct Walk-In',
  PRIORITY_BOOKING: 'Priority Booking',
  WALK_IN: 'Walk-In',
  NOT_BROUGHT: 'Not Brought',
}

const ENUM_PATTERN = new RegExp(
  `\\b(${Object.keys(ENUM_REPLACEMENTS)
    .filter((k) => !k.includes('-'))
    .sort((a, b) => b.length - a.length)
    .join('|')})\\b`,
  'g',
)

/**
 * Humanizes raw uppercase UI enum tokens inside notifications or detail copy
 * while explicitly leaving canonical public/staff IDs and SRS double-entry
 * ledger accounts (`SYSTEM_OPS_POOL`, `STAFF_OPS_POINTS`, `PAYOUT_DISBURSED`) untouched.
 */
export function humanizeUiEnums(text: string): string {
  if (!text) return text
  return text.replace(ENUM_PATTERN, (match) => ENUM_REPLACEMENTS[match] ?? match)
}
