import { AlertTriangle, CheckCircle2, Clock, Lock } from 'lucide-react'
import type { Account } from '@/types'

const BADGE_CLASSES: Record<string, string> = {
  // Account & general statuses
  ACTIVE: 'bg-[#DCFCE7] text-[#15803D]',
  Active: 'bg-[#DCFCE7] text-[#15803D]',
  INVITED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  Invited: 'bg-[#DBEAFE] text-[#1D4ED8]',
  DEACTIVATED: 'bg-[#F1F5F9] text-[#475569]',
  Inactive: 'bg-[#F1F5F9] text-[#475569]',
  SUSPENDED: 'bg-[#FFEDD5] text-[#C2410C]',
  Suspended: 'bg-[#FFEDD5] text-[#C2410C]',
  BANNED: 'bg-[#FEE2E2] text-[#B91C1C]',
  Banned: 'bg-[#FEE2E2] text-[#B91C1C]',
  Protected: 'bg-[#FEF3C7] text-[#A16207]',
  // Slot statuses
  CLAIMED: 'bg-[#DCFCE7] text-[#15803D]',
  OPENING_CONFIRMED: 'bg-[#DBEAFE] text-[#1D4ED8]',
  OPEN: 'bg-[#DCFCE7] text-[#15803D]',
  UNCLAIMED: 'bg-[#FEE2E2] text-[#B91C1C]',
  DROP_REQUESTED: 'bg-[#FEF9C3] text-[#854D0E]',
  TEMPORARILY_CLOSED: 'bg-[#F1F5F9] text-[#475569]',
  COMPLETED: 'bg-[#F1F5F9] text-[#475569]',
  // Item & batch statuses
  INSPECTING: 'bg-[#DBEAFE] text-[#1D4ED8]',
  UNDER_REPAIR: 'bg-[#FEF3C7] text-[#92400E]',
  AWAITING_BATCH: 'bg-[#FFF7ED] text-[#C2410C]',
  REUSED: 'bg-[#DCFCE7] text-[#15803D]',
  RECYCLED: 'bg-[#DCFCE7] text-[#15803D]',
  HANDOVER_SUBMITTED: 'bg-[#FEF3C7] text-[#92400E]',
  RECEIVED: 'bg-[#F1F5F9] text-[#475569]',
  PENDING_ADMIN: 'bg-[#FEF9C3] text-[#A16207]',
  CONFIRMED: 'bg-[#DCFCE7] text-[#15803D]',
  // Severity / Pickup
  Urgent: 'bg-[#FEE2E2] text-[#DC2626]',
  Hazardous: 'bg-[#FEE2E2] text-[#DC2626]',
  Review: 'bg-[#FEF3C7] text-[#B45309]',
  Pending: 'bg-[#DBEAFE] text-[#1D4ED8]',
  READY_FOR_PICKUP: 'bg-[#FEF9C3] text-[#A16207]',
  COLLECTED: 'bg-[#DCFCE7] text-[#15803D]',
}

const LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  INVITED: 'Invited',
  DEACTIVATED: 'Inactive',
  SUSPENDED: 'Suspended',
  BANNED: 'Banned',
  CLAIMED: 'Claimed',
  OPENING_CONFIRMED: 'Opening Confirmed',
  OPEN: 'Live Open',
  UNCLAIMED: 'Unclaimed',
  DROP_REQUESTED: 'Pending Drop',
  TEMPORARILY_CLOSED: 'Temp. Closed',
  COMPLETED: 'Completed',
  INSPECTING: 'Inspecting',
  UNDER_REPAIR: 'Under Repair',
  AWAITING_BATCH: 'Awaiting Batch',
  REUSED: 'Reused',
  RECYCLED: 'Recycled',
  HANDOVER_SUBMITTED: 'Handover Pending',
  RECEIVED: 'Received',
  PENDING_ADMIN: 'Pending review',
  CONFIRMED: 'Confirmed',
  READY_FOR_PICKUP: 'Ready for Pickup',
  COLLECTED: 'Collected',
}

export function AdminBadge({
  value,
  label,
  className = '',
}: {
  value: string
  label?: string
  className?: string
}) {
  const cls = BADGE_CLASSES[value] ?? 'bg-[#F1F5F9] text-[#475569]'
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] text-[12px] font-semibold whitespace-nowrap ${cls} ${className}`}
    >
      {label ?? LABELS[value] ?? value.replace(/_/g, ' ')}
    </span>
  )
}

export function RoleLabel(role: Account['role']) {
  if (role === 'TECHNICIAN') return 'Unified Technician'
  if (role === 'COLLECTOR') return 'Collector'
  if (role === 'ADMIN') return 'Admin'
  return 'Campus User'
}

export function StandingBadge({
  account,
  isProtectedTech = false,
  compact = false,
}: {
  account: Account
  isProtectedTech?: boolean
  compact?: boolean
}) {
  if (account.status === 'BANNED') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-[6px] text-[12px] font-semibold bg-[#FEE2E2] text-[#B91C1C]">
        Banned
      </span>
    )
  }
  if (account.status === 'SUSPENDED') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] text-[12px] font-semibold bg-[#FFEDD5] text-[#C2410C]">
        <AlertTriangle className="w-3.5 h-3.5" />
        Suspended
      </span>
    )
  }
  if (account.status === 'INVITED') {
    return <AdminBadge value="INVITED" />
  }
  if (account.status === 'DEACTIVATED') {
    return <AdminBadge value="DEACTIVATED" />
  }
  if (account.role === 'TECHNICIAN' && isProtectedTech) {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <AdminBadge value="ACTIVE" />
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11.5px] font-semibold bg-[#FEF3C7] text-[#A16207]">
          <Lock className="w-3 h-3" />
          Protected
        </span>
      </div>
    )
  }
  if (account.role === 'COLLECTOR' && account.depositStakePts < 25) {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <AdminBadge value="ACTIVE" />
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11.5px] font-semibold bg-[#FEE2E2] text-[#B91C1C]">
          Stake Locked
        </span>
      </div>
    )
  }
  const strikes = account.strikeCount ?? 0
  if (account.role === 'CAMPUS_USER' && strikes >= 2) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] text-[12px] font-semibold bg-[#FEF3C7] text-[#A16207]">
        <AlertTriangle className="w-3.5 h-3.5" />
        {compact ? 'Final Warning' : 'Active · Final Warning'}
      </span>
    )
  }
  if (account.role === 'CAMPUS_USER' && strikes === 1) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] text-[12px] font-semibold bg-[#FEF3C7] text-[#A16207]">
        <AlertTriangle className="w-3.5 h-3.5" />
        {compact ? 'Warning' : 'Active · Warning'}
      </span>
    )
  }
  return <AdminBadge value="ACTIVE" />
}

export function AvatarCircle({ name, role }: { name: string; role: string }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const tone =
    role === 'ADMIN'
      ? 'bg-[#DBEAFE] text-[#1D4ED8]'
      : role === 'TECHNICIAN'
        ? 'bg-[#ECFDF5] text-[#047857]'
        : role === 'COLLECTOR'
          ? 'bg-[#FEF3C7] text-[#B45309]'
          : 'bg-[#F1F5F9] text-[#334155]'
  return (
    <span
      className={`w-8 h-8 rounded-full inline-flex items-center justify-center text-[11px] font-bold shrink-0 ${tone}`}
    >
      {initials || 'SY'}
    </span>
  )
}

export function EventPill({ action }: { action: string }) {
  const isError = /NO_SHOW|SUSPEND|BAN|MISS|DELETE|EXPIRE/.test(action)
  const isWarn = /DROP|WEIGHT|HANDOVER_SUBMITTED|REASSIGN/.test(action)
  const isGood = /CONFIRM|AWARD|REACTIVAT|REUSE|SALVAGE/.test(action)
  const cls = isError
    ? 'bg-[#FEE2E2] text-[#B91C1C]'
    : isWarn
      ? 'bg-[#FEF3C7] text-[#92400E]'
      : isGood
        ? 'bg-[#DCFCE7] text-[#15803D]'
        : 'bg-[#DBEAFE] text-[#1D4ED8]'
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11.5px] font-semibold whitespace-nowrap ${cls}`}
    >
      {isGood ? (
        <CheckCircle2 className="w-3 h-3" />
      ) : isWarn ? (
        <Clock className="w-3 h-3" />
      ) : null}
      {action.replace(/_/g, ' ')}
    </span>
  )
}
