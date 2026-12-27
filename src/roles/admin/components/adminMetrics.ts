import { resolveVerifiedReportItems } from '@/lib/reporting'
import { day, hour, monday, units } from '@/lib/format'
import type { Account, Dashboard, Item } from '@/types'

export const CO2_FACTOR = 1.39

export const MATERIAL_META = [
  { key: 'metalsKg', name: 'Metals', color: '#214DDB' },
  { key: 'plasticsKg', name: 'Plastics', color: '#0F766E' },
  { key: 'pcbKg', name: 'PCB', color: '#C25206' },
  { key: 'batteriesKg', name: 'Batteries', color: '#6D28D9' },
  { key: 'otherKg', name: 'Other', color: '#64748B' },
] as const

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

function sumItemWeight(items: Item[]) {
  return items.reduce((acc, i) => acc + units(i.actualWeightKg ?? i.initialWeightKg ?? 0), 0) / 100
}

export function mytDateParts(isoStr: string) {
  const d = new Date(Date.parse(isoStr) + 8 * 3600_000)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(), // 0-indexed
    day: d.getUTCDate(),
    ymd: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`,
  }
}

// The roster locks at Sunday midnight MYT immediately before its Monday.
const sundayLock = (week: string) => monday(Date.parse(week)) - day

export function computeDashboardMetrics(data: Dashboard, nowMs: number) {
  const verified = resolveVerifiedReportItems(data.items, data.batches)
    .filter(i => Date.parse(i.disposedAt ?? '') <= nowMs)
  const reused = verified.filter((i) => i.status === 'REUSED')
  const recycled = verified.filter((i) => i.status === 'RECYCLED')
  const inLab = data.items.filter(
    (i) => i.status !== 'REUSED' && i.status !== 'RECYCLED',
  )
  const divertedItems = [...reused, ...recycled]
  const divertedKg = sumItemWeight(divertedItems)
  const recycledKg = sumItemWeight(recycled)
  const co2SavedKg = divertedKg * CO2_FACTOR
  const confirmedBatches = data.batches.filter((b) => b.status === 'CONFIRMED')
  const pendingBatches = data.batches.filter((b) => b.status === 'PENDING_ADMIN')
  const awaitingDrops = data.slots.filter(
    (s) => s.status === 'PENDING_DROP' && nowMs < sundayLock(s.week),
  )
  const actionableClosures = data.slots.filter(
    (s) => s.status === 'TEMPORARILY_CLOSED' &&
      nowMs >= sundayLock(s.week) && nowMs < Date.parse(s.start) + hour / 4,
  )
  const lockedCollectors = data.accounts.filter(
    (a) => a.role === 'COLLECTOR' && a.status === 'ACTIVE' && (a.depositStakePts ?? 0) < 25,
  )
  const suspendedUsers = data.accounts.filter(
    (a) => a.role === 'CAMPUS_USER' && a.status === 'SUSPENDED',
  )
  const overdueHazardous = data.items.filter(
    (i) =>
      i.isHazardous &&
      !i.slaEvaluated &&
      ['INSPECTING', 'UNDER_REPAIR'].includes(i.status) &&
      i.slaDueAt !== null &&
      Date.parse(i.slaDueAt) < nowMs,
  )

  return {
    reused,
    recycled,
    inLab,
    divertedItems,
    divertedKg,
    recycledKg,
    co2SavedKg,
    confirmedBatches,
    pendingBatches,
    awaitingDrops,
    actionableClosures,
    lockedCollectors,
    suspendedUsers,
    overdueHazardous,
    rejectedCount: data.rejections.length,
  }
}

export function getTechCustodySummary(account: Account, data: Dashboard) {
  const activeTechs = data.accounts.filter(
    (a) => a.role === 'TECHNICIAN' && a.status === 'ACTIVE',
  )
  const hasBackup = activeTechs.filter((t) => t.id !== account.id).length >= 1
  const openItems = data.items.filter(
    (i) =>
      i.ownerTechId === account.id &&
      ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status),
  )
  const pendingBatches = data.batches.filter(
    (b) => b.techId === account.id && b.status === 'PENDING_ADMIN',
  )
  const awaitingHandovers = data.handovers.filter(
    (h) => h.status === 'AWAITING' && h.assignedTechId === account.id,
  )
  const canDeactivate =
    hasBackup &&
    openItems.length === 0 &&
    pendingBatches.length === 0 &&
    awaitingHandovers.length === 0
  const isProtected =
    account.role === 'TECHNICIAN' && account.status === 'ACTIVE' && !canDeactivate
  return {
    hasBackup,
    openItems,
    pendingBatches,
    awaitingHandovers,
    canDeactivate,
    isProtected,
  }
}

export function formatSlotWindow(startIso: string) {
  const d = new Date(Date.parse(startIso) + 8 * 3600_000)
  const end = new Date(Date.parse(startIso) + 10 * 3600_000)
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]
  const dayNum = d.getUTCDate()
  const mon = MONTH_SHORT[d.getUTCMonth()]
  const sh = String(d.getUTCHours()).padStart(2, '0')
  const eh = String(end.getUTCHours()).padStart(2, '0')
  return {
    dayDate: `${wd}, ${dayNum} ${mon}`,
    period: d.getUTCHours() < 12 ? 'Morning' : 'Afternoon',
    time: `${sh}:00–${eh}:00 MYT`,
    shortTime: `${sh}:00–${eh}:00`,
  }
}

export function formatWeekRange(weekIso: string) {
  const start = new Date(Date.parse(weekIso) + 8 * 3600_000)
  const end = new Date(Date.parse(weekIso) + 6 * day + 8 * 3600_000)
  const sDay = start.getUTCDate()
  const eDay = end.getUTCDate()
  const sMon = MONTH_SHORT[start.getUTCMonth()]
  const eMon = MONTH_SHORT[end.getUTCMonth()]
  const yr = end.getUTCFullYear()
  return `${sDay} ${sMon} – ${eDay} ${eMon} ${yr}`
}
