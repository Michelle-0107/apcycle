import type { AppNotification, UserRole } from '@/types'

const destinations: Record<UserRole, Record<string, string>> = {
  ADMIN: {
    accounts: 'Accounts & Moderation',
    schedule: 'Schedule Oversight',
    batches: 'Operations & Audits',
    items: 'Operations & Audits',
    operations: 'Operations & Audits',
    audits: 'Operations & Audits',
    rewards: 'Rewards & Ledger',
    settings: 'System Settings & Rates',
    reports: 'Reports & Export',
    impact: 'Environmental Impact',
  },
  CAMPUS_USER: {
    bookings: 'Book Slot',
    status: 'Account Status',
    items: 'My Items',
    rewards: 'Rewards',
  },
  COLLECTOR: {
    schedule: 'Duty Schedule',
    handovers: 'Collected Items',
    payouts: 'Ops Points & Payouts',
  },
  TECHNICIAN: {
    items: 'Unified Workbench',
    handovers: 'Receive Handover',
    batches: 'Recycling Batches',
    payouts: 'Ops Points & Payouts',
  },
}

export function notificationTarget(role: UserRole, n: AppNotification) {
  const prefix = role === 'CAMPUS_USER' ? 'campus' : role.toLowerCase()
  try {
    const url = new URL(n.targetUrl, 'https://apcycle.local')
    const [base, section, segment] = url.pathname.split('/').filter(Boolean)
    if (
      url.origin !== 'https://apcycle.local' ||
      base !== prefix ||
      !Object.prototype.hasOwnProperty.call(destinations[role], section)
    )
      return
    const page = destinations[role][section]
    const key = section === 'accounts' ? 'accountId' : section === 'schedule' ? 'slotId' : 'batchId'
    const id = segment ? decodeURIComponent(segment) : (url.searchParams.get(key) ?? n.refId)
    if (role !== 'ADMIN') return { page }
    const payload =
      section === 'batches'
        ? { opsTab: 'Recycling Batches' as const, batchId: id }
        : section === 'accounts'
          ? { accountId: id }
          : section === 'schedule'
            ? { slotId: id }
            : section === 'audits'
              ? { opsTab: 'Audit Logs' as const }
              : section === 'items' || section === 'operations'
                ? { opsTab: 'Tech Workload' as const }
                : undefined
    return { page, payload }
  } catch {
    return
  }
}
