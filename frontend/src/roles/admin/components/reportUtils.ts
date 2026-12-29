import { authoritativeNow } from '@/lib/authoritativeClock'
import {
  categories,
  type Category,
  type EnvironmentalReport,
  type ReportExportRecord,
  type ReportExportSnapshot,
  type Item,
  type RecyclingBatch,
  type SizeTier,
} from '@/types'
import { units } from '@/lib/format'
import {
  aggregateReport,
  mytWindow,
  resolveVerifiedReportItems,
} from '@/lib/reporting'
import { MATERIAL_META, MONTH_NAMES, MONTH_SHORT, mytDateParts } from './adminMetrics'

export type ReportPeriod = 'Monthly' | 'Yearly' | 'Weekly' | 'All-Time' | 'Custom'

export interface ReportPeriodSelection {
  period: ReportPeriod
  year?: number
  month?: number
  weekStart?: string
  customStart?: string
  customEnd?: string
  openPreview?: boolean
}

type ExportStatus =
  | 'Completed'
  | 'In Progress'
  | 'Failed'
  | 'Cancelled'
  | 'Retrying'
  | 'Expired'

interface TrendPoint {
  label: string
  range: string
  weight: number
  co2: number
}

interface MaterialSlice {
  name: string
  weight: number
  pct: number
  color: string
}

interface OutcomeSlice {
  name: string
  count: number
  color: string
  sub?: { label: string; count: number; kg: number }[]
}

/** Retained for runtime service type compatibility; ReportsPage renders live synchronous summaries. */
export interface ExportRecord {
  id: string
  periodType: ReportPeriod
  periodLabel: string
  dateStart: string
  dateEnd: string
  dateDisplay: string
  requestedBy: string
  requestedAt: string
  status: ExportStatus
  progress?: number
  errorCode?: string | null
  errorReason?: string | null
  errorDetail?: string | null
  retries?: number
  maxRetries?: number
  totalWeight: number
  co2Saved: number
  items: number
  hazardousCount?: number
  weeklyTrend: TrendPoint[]
  materials: MaterialSlice[]
  outcomes: OutcomeSlice[]
}

export type TrendBucket = ReportExportSnapshot['trend'][number]

export interface MaterialBreakdownRow {
  key: (typeof MATERIAL_META)[number]['key']
  name: string
  color: string
  kg: number
  pctOfRecycled: number
}

export interface CategoryBreakdownRow {
  category: Category
  count: number
  kg: number
  pctOfTotalKg: number
}

export interface SizeBreakdownRow {
  key: SizeTier
  name: string
  dimensions: string
  label: string
  count: number
  kg: number
  pctOfTotalKg: number
}

export interface ReportDataBounds {
  hasRecords: boolean
  minYmd: string | null
  maxYmd: string | null
  minYear: number
  maxYear: number
  todayYmd: string
}

export interface ValidatedReportSummary {
  period: ReportPeriod
  periodLabel: string
  dateStart: string
  dateEnd: string
  dateDisplay: string
  rangeText: string
  hasRecordsInData: boolean
  generatedAtMyt: string
  report: EnvironmentalReport
  totalItems: number
  totalKg: number
  co2Kg: number
  hazardousCount: number
  reused: {
    count: number
    kg: number
    pctOfItems: number
    pctOfKg: number
    directReuse: { count: number; kg: number }
    repaired: { count: number; kg: number }
  }
  recycled: {
    count: number
    kg: number
    pctOfItems: number
    pctOfKg: number
    confirmedBatchesCount: number
  }
  materials: MaterialBreakdownRow[]
  categories: CategoryBreakdownRow[]
  sizes: SizeBreakdownRow[]
  trend: TrendBucket[]
  trendGranularityLabel: string
  filteredItems: Item[]
  window?: { start: number; endExclusive: number }
}

export const SIZE_META: {
  key: SizeTier
  name: string
  dimensions: string
  label: string
}[] = [
  { key: 'SMALL', name: 'Small', dimensions: '≤ 10 × 10 cm', label: 'Small · ≤ 10 × 10 cm' },
  { key: 'MEDIUM', name: 'Medium', dimensions: '≤ 30 × 30 cm', label: 'Medium · ≤ 30 × 30 cm' },
  { key: 'LARGE', name: 'Large', dimensions: '> 30 × 30 cm', label: 'Large · > 30 × 30 cm' },
]

export const RPT_MONTH_NAMES = MONTH_NAMES
export const RPT_MONTH_SHORT = MONTH_SHORT
export const RPT_WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const

export const RPT_PERIOD_META: { key: ReportPeriod; title: string; desc: string }[] = [
  { key: 'Yearly', title: 'Yearly', desc: 'Full calendar year (MYT)' },
  { key: 'Monthly', title: 'Monthly', desc: 'One calendar month (MYT)' },
  { key: 'Weekly', title: 'Weekly', desc: 'Monday to Sunday (MYT)' },
  { key: 'All-Time', title: 'All-Time', desc: 'Earliest to latest finalized record' },
  { key: 'Custom', title: 'Custom', desc: 'Choose start and end dates (MYT)' },
]

export const rptPad2 = (n: number) => String(n).padStart(2, '0')

const MYT_PARTS_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function getMytClockParts(ms = authoritativeNow()) {
  const parts = MYT_PARTS_FORMATTER.formatToParts(new Date(ms))
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00'
  const year = Number(get('year'))
  const month = Number(get('month')) - 1
  const day = Number(get('day'))
  const rawHour = Number(get('hour'))
  const hour = rawHour === 24 ? 0 : rawHour
  const minute = Number(get('minute'))
  return {
    year,
    month,
    day,
    hour,
    minute,
    ymd: `${year}-${rptPad2(month + 1)}-${rptPad2(day)}`,
  }
}

export function formatMytTimestamp(ms = authoritativeNow()): string {
  const p = getMytClockParts(ms)
  return `${rptPad2(p.day)} ${RPT_MONTH_SHORT[p.month]} ${p.year}, ${rptPad2(p.hour)}:${rptPad2(p.minute)} MYT`
}

export function getRptSimToday(now = authoritativeNow()): Date {
  const p = getMytClockParts(now)
  return new Date(Date.UTC(p.year, p.month, p.day))
}

export const rptFormatYMD = (d: Date) =>
  `${d.getUTCFullYear()}-${rptPad2(d.getUTCMonth() + 1)}-${rptPad2(d.getUTCDate())}`

export function rptParseYMD(str: string): Date | null {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null
  const [y, m, d] = str.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return dt
}

export const rptFormatShortDisplay = (d: Date) =>
  `${rptPad2(d.getUTCDate())} ${RPT_MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`

export function rptFormatYmdDisplay(ymd: string): string {
  const dt = rptParseYMD(ymd)
  return dt ? rptFormatShortDisplay(dt) : ymd
}

export function rptDaysBetween(sStr: string, eStr: string) {
  const s = rptParseYMD(sStr)
  const e = rptParseYMD(eStr)
  if (!s || !e) return 0
  return Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1
}

export function rptAddDays(d: Date, n: number) {
  return new Date(d.getTime() + n * 86_400_000)
}

export function rptGetMonday(d: Date) {
  const dayOffset = (d.getUTCDay() + 6) % 7
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dayOffset))
}

export const rptSameDay = (a: Date | null, b: Date | null) =>
  Boolean(
    a &&
      b &&
      a.getUTCFullYear() === b.getUTCFullYear() &&
      a.getUTCMonth() === b.getUTCMonth() &&
      a.getUTCDate() === b.getUTCDate(),
  )

export function rptComputeNiceMax(val: number) {
  if (val <= 10) return Math.ceil(val / 2) * 2 || 4
  if (val <= 40) return Math.ceil(val / 10) * 10
  if (val <= 100) return Math.ceil(val / 20) * 20
  if (val <= 200) return Math.ceil(val / 40) * 40
  if (val <= 500) return Math.ceil(val / 100) * 100
  return Math.ceil(val / 500) * 500
}

function safeMytWindow(firstDay: string, lastDay: string) {
  try {
    return mytWindow(firstDay, lastDay)
  } catch {
    return undefined
  }
}

export function resolveReportItems(
  items: readonly Item[],
  batches?: readonly RecyclingBatch[],
): Item[] {
  return resolveVerifiedReportItems(items, batches)
}

export function getReportDataBounds(
  sourceItems: readonly Item[],
  nowMs = authoritativeNow(),
): ReportDataBounds {
  const today = getMytClockParts(nowMs)
  let minYmd: string | null = null
  let maxYmd: string | null = null

  for (const item of sourceItems) {
    if (item.status !== 'REUSED' && item.status !== 'RECYCLED') continue
    const ms = Date.parse(item.disposedAt ?? '')
    if (ms > nowMs || !Number.isFinite(ms) || !item.actualWeightKg || !Number.isFinite(item.actualWeightKg)) {
      continue
    }
    const ymd = mytDateParts(item.disposedAt!).ymd
    if (!minYmd || ymd < minYmd) minYmd = ymd
    if (!maxYmd || ymd > maxYmd) maxYmd = ymd
  }

  const minYear = minYmd ? Math.min(today.year, Number(minYmd.slice(0, 4))) : today.year
  const maxYear = maxYmd ? Math.max(today.year, Number(maxYmd.slice(0, 4))) : today.year

  return {
    hasRecords: Boolean(minYmd && maxYmd),
    minYmd,
    maxYmd,
    minYear,
    maxYear,
    todayYmd: today.ymd,
  }
}

export function validateCustomDateRange(
  sStr: string,
  eStr: string,
  bounds?: Pick<ReportDataBounds, 'todayYmd' | 'maxYmd'>,
): string | null {
  const s = rptParseYMD(sStr)
  const e = rptParseYMD(eStr)
  if (!s || !e) return 'Select both a start date and an end date.'
  if (s.getTime() > e.getTime()) return 'Start Date cannot be later than End Date.'
  const latestAllowedYmd =
    bounds?.maxYmd && bounds.maxYmd > bounds.todayYmd
      ? bounds.maxYmd
      : (bounds?.todayYmd ?? getMytClockParts(authoritativeNow()).ymd)
  const latestAllowed = rptParseYMD(latestAllowedYmd)
  if (latestAllowed && e.getTime() > latestAllowed.getTime()) {
    return `End Date must be on or before ${rptFormatShortDisplay(latestAllowed)} (MYT).`
  }
  const span = rptDaysBetween(sStr, eStr)
  if (span > 366) {
    return `${span} days exceeds the 366-day custom limit. Choose All-Time or Yearly.`
  }
  return null
}

function buildTrendBuckets(
  period: ReportPeriod,
  filteredItems: readonly Item[],
  opts: {
    year: number
    month: number
    dateStart: string
    dateEnd: string
    hasRecordsInData: boolean
  },
): { trend: TrendBucket[]; granularityLabel: string } {
  const toBucket = (key: string, label: string, range: string, bucketItems: readonly Item[]): TrendBucket => {
    const rep = aggregateReport(bucketItems)
    return {
      key,
      label,
      range,
      kg: rep.totalKg,
      co2: rep.co2Kg,
      items: rep.totalItems,
    }
  }

  if (period === 'Yearly') {
    const byMonth = Array.from({ length: 12 }, () => [] as Item[])
    for (const item of filteredItems) {
      if (!item.disposedAt) continue
      const p = mytDateParts(item.disposedAt)
      if (p.year === opts.year) byMonth[p.month].push(item)
    }
    const trend = RPT_MONTH_SHORT.map((mon, idx) =>
      toBucket(`${opts.year}-${rptPad2(idx + 1)}`, mon, `${mon} ${opts.year}`, byMonth[idx]),
    )
    return { trend, granularityLabel: 'Monthly breakdown (12 calendar months, MYT)' }
  }

  if (period === 'Monthly') {
    const lastDay = new Date(Date.UTC(opts.year, opts.month + 1, 0)).getUTCDate()
    const mon = RPT_MONTH_SHORT[opts.month]
    const weeks = [
      { key: `${opts.year}-${rptPad2(opts.month + 1)}-W1`, label: 'W1', range: `01–07 ${mon} ${opts.year}`, from: 1, to: 7 },
      { key: `${opts.year}-${rptPad2(opts.month + 1)}-W2`, label: 'W2', range: `08–14 ${mon} ${opts.year}`, from: 8, to: 14 },
      { key: `${opts.year}-${rptPad2(opts.month + 1)}-W3`, label: 'W3', range: `15–21 ${mon} ${opts.year}`, from: 15, to: 21 },
      { key: `${opts.year}-${rptPad2(opts.month + 1)}-W4`, label: 'W4', range: `22–${rptPad2(lastDay)} ${mon} ${opts.year}`, from: 22, to: lastDay },
    ]
    const trend = weeks.map((w) => {
      const wItems = filteredItems.filter((item) => {
        if (!item.disposedAt) return false
        const d = mytDateParts(item.disposedAt).day
        return d >= w.from && d <= w.to
      })
      return toBucket(w.key, w.label, w.range, wItems)
    })
    return { trend, granularityLabel: 'Weekly breakdown (4 intervals, MYT)' }
  }

  if (period === 'Weekly') {
    const startDt = rptParseYMD(opts.dateStart)
    const endDt = rptParseYMD(opts.dateEnd)
    if (!startDt || !endDt || startDt.getTime() > endDt.getTime()) {
      return { trend: [], granularityLabel: 'Daily breakdown (MYT)' }
    }
    const byYmd = new Map<string, Item[]>()
    for (const item of filteredItems) {
      if (!item.disposedAt) continue
      const ymd = mytDateParts(item.disposedAt).ymd
      const arr = byYmd.get(ymd) ?? []
      arr.push(item)
      byYmd.set(ymd, arr)
    }
    const trend: TrendBucket[] = []
    for (let cur = startDt; cur.getTime() <= endDt.getTime(); cur = rptAddDays(cur, 1)) {
      const ymd = rptFormatYMD(cur)
      const shortLbl = `${rptPad2(cur.getUTCDate())} ${RPT_MONTH_SHORT[cur.getUTCMonth()]}`
      trend.push(toBucket(ymd, shortLbl, rptFormatShortDisplay(cur), byYmd.get(ymd) ?? []))
    }
    return { trend, granularityLabel: 'Daily breakdown (MYT)' }
  }

  if (period === 'All-Time') {
    if (!opts.hasRecordsInData) {
      return {
        trend: [
          {
            key: 'empty',
            label: 'All-Time',
            range: 'No finalized records',
            kg: 0,
            co2: 0,
            items: 0,
          },
        ],
        granularityLabel: 'All finalized records (MYT)',
      }
    }
    const startDt = rptParseYMD(opts.dateStart)
    const endDt = rptParseYMD(opts.dateEnd)
    if (!startDt || !endDt) {
      return { trend: [], granularityLabel: 'All finalized records (MYT)' }
    }
    const monthSpan =
      (endDt.getUTCFullYear() - startDt.getUTCFullYear()) * 12 +
      (endDt.getUTCMonth() - startDt.getUTCMonth()) +
      1

    if (monthSpan <= 12) {
      const byYm = new Map<string, Item[]>()
      for (const item of filteredItems) {
        if (!item.disposedAt) continue
        const p = mytDateParts(item.disposedAt)
        const ym = `${p.year}-${rptPad2(p.month + 1)}`
        const arr = byYm.get(ym) ?? []
        arr.push(item)
        byYm.set(ym, arr)
      }
      const trend: TrendBucket[] = []
      let y = startDt.getUTCFullYear()
      let m = startDt.getUTCMonth()
      for (let i = 0; i < monthSpan; i++) {
        const ym = `${y}-${rptPad2(m + 1)}`
        const label = `${RPT_MONTH_SHORT[m]} ${y}`
        trend.push(toBucket(ym, label, label, byYm.get(ym) ?? []))
        m++
        if (m === 12) {
          m = 0
          y++
        }
      }
      return {
        trend,
        granularityLabel: `Monthly breakdown (${monthSpan} month${monthSpan === 1 ? '' : 's'}, MYT)`,
      }
    }

    const byYear = new Map<number, Item[]>()
    for (const item of filteredItems) {
      if (!item.disposedAt) continue
      const y = mytDateParts(item.disposedAt).year
      const arr = byYear.get(y) ?? []
      arr.push(item)
      byYear.set(y, arr)
    }
    const trend: TrendBucket[] = []
    for (let y = startDt.getUTCFullYear(); y <= endDt.getUTCFullYear(); y++) {
      trend.push(toBucket(String(y), String(y), String(y), byYear.get(y) ?? []))
    }
    return {
      trend,
      granularityLabel: 'Yearly breakdown (aggregated across full data span, MYT)',
    }
  }

  // Custom range: deterministic chronological bucketing covering the entire selected interval.
  const startDt = rptParseYMD(opts.dateStart)
  const endDt = rptParseYMD(opts.dateEnd)
  if (!startDt || !endDt || startDt.getTime() > endDt.getTime()) {
    return {
      trend: [
        {
          key: 'invalid',
          label: 'Range',
          range: `${opts.dateStart} → ${opts.dateEnd}`,
          kg: 0,
          co2: 0,
          items: 0,
        },
      ],
      granularityLabel: 'Custom range (MYT)',
    }
  }

  const span = rptDaysBetween(opts.dateStart, opts.dateEnd)
  if (span <= 14) {
    const byYmd = new Map<string, Item[]>()
    for (const item of filteredItems) {
      if (!item.disposedAt) continue
      const ymd = mytDateParts(item.disposedAt).ymd
      const arr = byYmd.get(ymd) ?? []
      arr.push(item)
      byYmd.set(ymd, arr)
    }
    const trend: TrendBucket[] = []
    for (let cur = startDt; cur.getTime() <= endDt.getTime(); cur = rptAddDays(cur, 1)) {
      const ymd = rptFormatYMD(cur)
      const lbl = `${rptPad2(cur.getUTCDate())} ${RPT_MONTH_SHORT[cur.getUTCMonth()]}`
      trend.push(toBucket(ymd, lbl, rptFormatShortDisplay(cur), byYmd.get(ymd) ?? []))
    }
    return { trend, granularityLabel: `Daily breakdown (${span} day${span === 1 ? '' : 's'}, MYT)` }
  }

  if (span <= 62) {
    const trend: TrendBucket[] = []
    let cursor = startDt
    let idx = 1
    while (cursor.getTime() <= endDt.getTime()) {
      const chunkEndCandidate = rptAddDays(cursor, 6)
      const chunkEnd = chunkEndCandidate.getTime() > endDt.getTime() ? endDt : chunkEndCandidate
      const sYmd = rptFormatYMD(cursor)
      const eYmd = rptFormatYMD(chunkEnd)
      const bucketItems = filteredItems.filter((item) => {
        if (!item.disposedAt) return false
        const ymd = mytDateParts(item.disposedAt).ymd
        return ymd >= sYmd && ymd <= eYmd
      })
      const sameMon =
        cursor.getUTCMonth() === chunkEnd.getUTCMonth() &&
        cursor.getUTCFullYear() === chunkEnd.getUTCFullYear()
      const rangeLbl = sameMon
        ? `${rptPad2(cursor.getUTCDate())}–${rptPad2(chunkEnd.getUTCDate())} ${RPT_MONTH_SHORT[chunkEnd.getUTCMonth()]} ${chunkEnd.getUTCFullYear()}`
        : `${rptPad2(cursor.getUTCDate())} ${RPT_MONTH_SHORT[cursor.getUTCMonth()]}–${rptPad2(chunkEnd.getUTCDate())} ${RPT_MONTH_SHORT[chunkEnd.getUTCMonth()]} ${chunkEnd.getUTCFullYear()}`
      trend.push(toBucket(`${sYmd}_${eYmd}`, `W${idx}`, rangeLbl, bucketItems))
      cursor = rptAddDays(chunkEnd, 1)
      idx++
    }
    return {
      trend,
      granularityLabel: `Weekly breakdown (${trend.length} intervals, MYT)`,
    }
  }

  const byYm = new Map<string, Item[]>()
  for (const item of filteredItems) {
    if (!item.disposedAt) continue
    const p = mytDateParts(item.disposedAt)
    const ym = `${p.year}-${rptPad2(p.month + 1)}`
    const arr = byYm.get(ym) ?? []
    arr.push(item)
    byYm.set(ym, arr)
  }
  const monthCount =
    (endDt.getUTCFullYear() - startDt.getUTCFullYear()) * 12 +
    (endDt.getUTCMonth() - startDt.getUTCMonth()) +
    1
  const trend: TrendBucket[] = []
  let y = startDt.getUTCFullYear()
  let m = startDt.getUTCMonth()
  for (let i = 0; i < monthCount; i++) {
    const ym = `${y}-${rptPad2(m + 1)}`
    const lbl = `${RPT_MONTH_SHORT[m]} ${y}`
    trend.push(toBucket(ym, lbl, lbl, byYm.get(ym) ?? []))
    m++
    if (m === 12) {
      m = 0
      y++
    }
  }
  return {
    trend,
    granularityLabel: `Monthly breakdown (${monthCount} months, MYT)`,
  }
}

function reportBreakdowns(report: EnvironmentalReport, confirmedBatchesCount: number) {
  const totalItems = report.totalItems
  const totalKg = report.totalKg
  const totalKgUnits = units(totalKg)
  const recycledKgUnits = units(report.RECYCLED.kg)

  const materials: MaterialBreakdownRow[] = MATERIAL_META.map((m) => {
    const val = report.materials[m.key]
    return {
      key: m.key,
      name: m.name,
      color: m.color,
      kg: val,
      pctOfRecycled: recycledKgUnits > 0 ? (units(val) / recycledKgUnits) * 100 : 0,
    }
  })

  const categoryRows: CategoryBreakdownRow[] = categories.map((category) => {
    const row = report.categories[category]
    return {
      category,
      count: row.count,
      kg: row.kg,
      pctOfTotalKg: totalKgUnits > 0 ? (units(row.kg) / totalKgUnits) * 100 : 0,
    }
  })

  const sizeRows: SizeBreakdownRow[] = SIZE_META.map((s) => {
    const row = report.sizes[s.key]
    return {
      key: s.key,
      name: s.name,
      dimensions: s.dimensions,
      label: s.label,
      count: row.count,
      kg: row.kg,
      pctOfTotalKg: totalKgUnits > 0 ? (units(row.kg) / totalKgUnits) * 100 : 0,
    }
  })

  return {
    totalItems,
    totalKg,
    co2Kg: report.co2Kg,
    hazardousCount: report.hazardousCount,
    reused: {
      count: report.REUSED.count,
      kg: report.REUSED.kg,
      pctOfItems: totalItems > 0 ? (report.REUSED.count / totalItems) * 100 : 0,
      pctOfKg: report.reusedKgPercent,
      directReuse: { ...report.REUSED.directReuse },
      repaired: { ...report.REUSED.repaired },
    },
    recycled: {
      count: report.RECYCLED.count,
      kg: report.RECYCLED.kg,
      pctOfItems: totalItems > 0 ? (report.RECYCLED.count / totalItems) * 100 : 0,
      pctOfKg: report.recycledKgPercent,
      confirmedBatchesCount,
    },
    materials,
    categories: categoryRows,
    sizes: sizeRows,
  }
}

export type DisplayReport = Pick<ValidatedReportSummary,
  'periodLabel' | 'dateDisplay' | 'generatedAtMyt' | 'trend' | 'trendGranularityLabel'
> & ReturnType<typeof reportBreakdowns>

export function savedReport(record: ReportExportRecord): DisplayReport {
  const { report, confirmedBatchesCount, dateDisplay, trend, trendGranularityLabel } = record.snapshot
  return {
    periodLabel: record.periodLabel,
    generatedAtMyt: formatMytTimestamp(Date.parse(record.generatedAt)),
    dateDisplay,
    trend,
    trendGranularityLabel,
    ...reportBreakdowns(report, confirmedBatchesCount),
  }
}

export function buildValidatedReportSummary(
  items: readonly Item[],
  batches: readonly RecyclingBatch[] | undefined,
  selection: { period: 'All-Time' } | {
    period: Exclude<ReportPeriod, 'All-Time'>
    year: number
    month: number
    weekStart?: string
    customStart?: string
    customEnd?: string
  },
  nowMs = authoritativeNow(),
): ValidatedReportSummary {
  const sourceItems = resolveReportItems(items, batches).filter(item => Date.parse(item.disposedAt ?? '') <= nowMs)
  const bounds = getReportDataBounds(sourceItems, nowMs)
  const todayDt = rptParseYMD(bounds.todayYmd) ?? getRptSimToday()

  let dateStart = ''
  let dateEnd = ''
  let dateDisplay = ''
  let periodLabel = ''
  let rangeText = ''
  let win: ReturnType<typeof mytWindow> | undefined

  if (selection.period === 'Yearly') {
    const startDt = new Date(Date.UTC(selection.year, 0, 1))
    const endDt = new Date(Date.UTC(selection.year, 11, 31))
    dateStart = rptFormatYMD(startDt)
    dateEnd = rptFormatYMD(endDt)
    dateDisplay = `${rptFormatShortDisplay(startDt)} – ${rptFormatShortDisplay(endDt)}`
    periodLabel = `Yearly (${selection.year})`
    rangeText = `01 Jan – 31 Dec ${selection.year} (MYT)`
    win = safeMytWindow(dateStart, dateEnd)
  } else if (selection.period === 'Monthly') {
    const lastDay = new Date(Date.UTC(selection.year, selection.month + 1, 0)).getUTCDate()
    const startDt = new Date(Date.UTC(selection.year, selection.month, 1))
    const endDt = new Date(Date.UTC(selection.year, selection.month, lastDay))
    const mon = RPT_MONTH_SHORT[selection.month]
    dateStart = rptFormatYMD(startDt)
    dateEnd = rptFormatYMD(endDt)
    dateDisplay = `${rptFormatShortDisplay(startDt)} – ${rptFormatShortDisplay(endDt)}`
    periodLabel = `Monthly (${mon} ${selection.year})`
    rangeText = `01 ${mon} – ${rptPad2(lastDay)} ${mon} ${selection.year} (MYT)`
    win = safeMytWindow(dateStart, dateEnd)
  } else if (selection.period === 'Weekly') {
    const parsedWeek = selection.weekStart ? rptParseYMD(selection.weekStart) : null
    const mondayDt = rptGetMonday(parsedWeek ?? todayDt)
    const sundayDt = rptAddDays(mondayDt, 6)
    const latestAllowedDt =
      bounds.maxYmd && bounds.maxYmd > bounds.todayYmd
        ? (rptParseYMD(bounds.maxYmd) ?? todayDt)
        : todayDt
    const endDt = sundayDt.getTime() > latestAllowedDt.getTime() ? latestAllowedDt : sundayDt
    const sameMonth =
      mondayDt.getUTCMonth() === endDt.getUTCMonth() &&
      mondayDt.getUTCFullYear() === endDt.getUTCFullYear()
    const shortWeek = sameMonth
      ? `${rptPad2(mondayDt.getUTCDate())}–${rptPad2(endDt.getUTCDate())} ${RPT_MONTH_SHORT[endDt.getUTCMonth()]} ${endDt.getUTCFullYear()}`
      : `${rptPad2(mondayDt.getUTCDate())} ${RPT_MONTH_SHORT[mondayDt.getUTCMonth()]}–${rptPad2(endDt.getUTCDate())} ${RPT_MONTH_SHORT[endDt.getUTCMonth()]} ${endDt.getUTCFullYear()}`
    dateStart = rptFormatYMD(mondayDt)
    dateEnd = rptFormatYMD(endDt)
    dateDisplay = `${rptFormatShortDisplay(mondayDt)} – ${rptFormatShortDisplay(endDt)}`
    periodLabel = `Weekly (${shortWeek})`
    rangeText = `${dateDisplay} (MYT)`
    win = safeMytWindow(dateStart, dateEnd)
  } else if (selection.period === 'All-Time') {
    if (bounds.hasRecords && bounds.minYmd && bounds.maxYmd) {
      dateStart = bounds.minYmd
      dateEnd = bounds.maxYmd
      const minY = bounds.minYmd.slice(0, 4)
      const maxY = bounds.maxYmd.slice(0, 4)
      dateDisplay = `${rptFormatYmdDisplay(dateStart)} – ${rptFormatYmdDisplay(dateEnd)}`
      periodLabel = minY === maxY ? `All-Time (${minY})` : `All-Time (${minY}–${maxY})`
      rangeText = `${dateDisplay} (MYT)`
    } else {
      dateStart = 'No finalized records'
      dateEnd = 'No finalized records'
      dateDisplay = 'No finalized records'
      periodLabel = 'All-Time (No finalized records)'
      rangeText = 'No finalized records in dataset (MYT)'
    }
    win = undefined
  } else {
    const startStr = selection.customStart ?? ''
    const endStr = selection.customEnd ?? ''
    const sDt = rptParseYMD(startStr)
    const eDt = rptParseYMD(endStr)
    dateStart = startStr
    dateEnd = endStr
    dateDisplay =
      sDt && eDt
        ? `${rptFormatShortDisplay(sDt)} – ${rptFormatShortDisplay(eDt)}`
        : 'Unselected date range'
    periodLabel =
      sDt && eDt
        ? `Custom (${rptPad2(sDt.getUTCDate())} ${RPT_MONTH_SHORT[sDt.getUTCMonth()]}–${rptPad2(eDt.getUTCDate())} ${RPT_MONTH_SHORT[eDt.getUTCMonth()]} ${eDt.getUTCFullYear()})`
        : 'Custom Range'
    rangeText = sDt && eDt ? `${dateDisplay} (MYT)` : `${startStr} → ${endStr} (MYT)`
    win = safeMytWindow(startStr, endStr)
  }

  const filteredItems = sourceItems.filter((item) => {
    if (item.status !== 'REUSED' && item.status !== 'RECYCLED') return false
    const ms = Date.parse(item.disposedAt ?? '')
    if (!item.actualWeightKg || !Number.isFinite(item.actualWeightKg)) return false
    if (selection.period === 'All-Time') return true
    if (!win) return false
    return ms >= win.start && ms < win.endExclusive
  })

  const report =
    selection.period === 'All-Time'
      ? aggregateReport(sourceItems)
      : win
        ? aggregateReport(sourceItems, win)
        : aggregateReport([])

  const activeBatchIds = new Set(
    filteredItems
      .filter((i) => i.status === 'RECYCLED' && i.batchId)
      .map((i) => i.batchId!),
  )
  const confirmedBatchesCount = (batches ?? []).filter(
    (b) => b.status === 'CONFIRMED' && activeBatchIds.has(b.id),
  ).length

  const { trend, granularityLabel } = buildTrendBuckets(selection.period, filteredItems, {
    year: selection.period === 'All-Time' ? todayDt.getUTCFullYear() : selection.year,
    month: selection.period === 'All-Time' ? todayDt.getUTCMonth() : selection.month,
    dateStart,
    dateEnd,
    hasRecordsInData: bounds.hasRecords,
  })

  return {
    period: selection.period,
    periodLabel,
    dateStart,
    dateEnd,
    dateDisplay,
    rangeText,
    hasRecordsInData: bounds.hasRecords,
    generatedAtMyt: formatMytTimestamp(nowMs),
    report,
    ...reportBreakdowns(report, confirmedBatchesCount),
    trend,
    trendGranularityLabel: granularityLabel,
    filteredItems,
    window: win,
  }
}
