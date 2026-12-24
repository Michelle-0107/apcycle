import type { Dashboard, Item } from '@/types'

export const CO2_FACTOR = 1.39

export const MATERIAL_META = [
  { key: 'metalsKg', name: 'Metals', color: '#214DDB' },
  { key: 'pcbKg', name: 'PCB', color: '#C25206' },
  { key: 'plasticsKg', name: 'Plastics', color: '#0F766E' },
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

export function sumItemWeight(items: Item[]) {
  return items.reduce((acc, i) => acc + (i.actualWeightKg ?? i.initialWeightKg ?? 0), 0)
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

export function computeMaterialTotals(items: Item[]) {
  const totals = { metalsKg: 0, pcbKg: 0, plasticsKg: 0, batteriesKg: 0, otherKg: 0 }
  for (const item of items) {
    if (!item.materials) continue
    totals.metalsKg += item.materials.metalsKg
    totals.pcbKg += item.materials.pcbKg
    totals.plasticsKg += item.materials.plasticsKg
    totals.batteriesKg += item.materials.batteriesKg
    totals.otherKg += item.materials.otherKg
  }
  const grandTotal =
    totals.metalsKg + totals.pcbKg + totals.plasticsKg + totals.batteriesKg + totals.otherKg
  const maxVal = Math.max(
    totals.metalsKg,
    totals.pcbKg,
    totals.plasticsKg,
    totals.batteriesKg,
    totals.otherKg,
    0.01,
  )
  return {
    grandTotal,
    rows: MATERIAL_META.map((m) => {
      const value = totals[m.key]
      const pct = grandTotal > 0 ? (value / grandTotal) * 100 : 0
      const bar = value > 0 ? Math.max(4, (value / maxVal) * 100) : 0
      return {
        ...m,
        value,
        kgText: `${value.toFixed(2)} kg`,
        pctText: `${pct.toFixed(1)}%`,
        bar,
      }
    }),
  }
}

export function computeDashboardMetrics(data: Dashboard) {
  const reused = data.items.filter((i) => i.status === 'REUSED')
  const recycled = data.items.filter((i) => i.status === 'RECYCLED')
  const inLab = data.items.filter(
    (i) => i.status !== 'REUSED' && i.status !== 'RECYCLED',
  )
  const divertedItems = [...reused, ...recycled]
  const divertedKg = sumItemWeight(divertedItems)
  const recycledKg = sumItemWeight(recycled)
  const co2SavedKg = divertedKg * CO2_FACTOR
  const confirmedBatches = data.batches.filter((b) => b.status === 'CONFIRMED')
  const pendingBatches = data.batches.filter((b) => b.status === 'PENDING_ADMIN')
  const awaitingDrops = data.slots.filter((s) => s.status === 'PENDING_DROP')
  const lockedCollectors = data.accounts.filter(
    (a) => a.role === 'COLLECTOR' && a.status === 'ACTIVE' && (a.depositStakePts ?? 0) < 25,
  )
  const suspendedUsers = data.accounts.filter(
    (a) => a.role === 'CAMPUS_USER' && a.status === 'SUSPENDED',
  )
  const nowMs = Date.now()
  const overdueHazardous = data.items.filter(
    (i) =>
      i.isHazardous &&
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
    lockedCollectors,
    suspendedUsers,
    overdueHazardous,
    rejectedCount: data.rejections.length,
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
  const end = new Date(Date.parse(weekIso) + 4 * 86400_000 + 8 * 3600_000)
  const sDay = start.getUTCDate()
  const eDay = end.getUTCDate()
  const sMon = MONTH_SHORT[start.getUTCMonth()]
  const eMon = MONTH_SHORT[end.getUTCMonth()]
  const yr = end.getUTCFullYear()
  return `${sDay} ${sMon} – ${eDay} ${eMon} ${yr}`
}
