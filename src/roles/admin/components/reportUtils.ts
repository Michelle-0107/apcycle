import {
  categories,
  type Category,
  type EnvironmentalReport,
  type Item,
  type RecyclingBatch,
  type SizeTier,
} from '@/types'
import { units } from '@/lib/format'
import {
  environmentalReport,
  mytWindow,
  resolveVerifiedReportItems,
} from '@/lib/reporting'
import { CO2_FACTOR, MATERIAL_META, mytDateParts } from './adminMetrics'

export type ReportPeriod = 'Monthly' | 'Yearly' | 'Weekly' | 'All-Time' | 'Custom'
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

interface ComputedReportSummary {
  periodLabel: string
  rangeText: string
  report: EnvironmentalReport
  totalItems: number
  totalKg: number
  filteredItems: Item[]
  bars: { label: string; kg: number; co2: number }[]
  window?: { start: number; endExclusive: number }
}

export const SIZE_META: { key: SizeTier; label: string }[] = [
  { key: 'SMALL', label: 'Small · ≤ 10 × 10 cm' },
  { key: 'MEDIUM', label: 'Medium · ≤ 30 × 30 cm' },
  { key: 'LARGE', label: 'Large · > 30 × 30 cm' },
]

export function getRptSimToday(): Date {
  const mytNow = new Date(Date.now() + 8 * 3600_000)
  return new Date(mytNow.getUTCFullYear(), mytNow.getUTCMonth(), mytNow.getUTCDate())
}
export const RPT_PLATFORM_START = new Date(2023, 0, 1) // 01 Jan 2023
export const RPT_MONTH_NAMES = [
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
export const RPT_MONTH_SHORT = [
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
export const RPT_WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const

export const RPT_PERIOD_META: { key: ReportPeriod; title: string; desc: string }[] = [
  { key: 'Monthly', title: 'Monthly', desc: 'One calendar month' },
  { key: 'Yearly', title: 'Yearly', desc: 'Full calendar year' },
  { key: 'Weekly', title: 'Weekly', desc: 'Monday to Sunday (MYT)' },
  { key: 'All-Time', title: 'All-Time', desc: 'Platform launch to today' },
  { key: 'Custom', title: 'Custom', desc: 'Choose start and end dates' },
]

export const rptPad2 = (n: number) => String(n).padStart(2, '0')
export const rptFormatYMD = (d: Date) =>
  `${d.getFullYear()}-${rptPad2(d.getMonth() + 1)}-${rptPad2(d.getDate())}`

export function rptParseYMD(str: string): Date | null {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null
  const [y, m, d] = str.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null
  return dt
}

export const rptFormatShortDisplay = (d: Date) =>
  `${rptPad2(d.getDate())} ${RPT_MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`

export function rptDaysBetween(sStr: string, eStr: string) {
  const s = rptParseYMD(sStr)
  const e = rptParseYMD(eStr)
  if (!s || !e) return 0
  return Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1
}

export function rptAddDays(d: Date, n: number) {
  const c = new Date(d.getTime())
  c.setDate(c.getDate() + n)
  return c
}

export function rptGetMonday(d: Date) {
  const c = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  c.setDate(c.getDate() - ((c.getDay() + 6) % 7))
  return c
}

export const rptSameDay = (a: Date | null, b: Date | null) =>
  Boolean(
    a &&
      b &&
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate(),
  )

export function rptComputeNiceMax(val: number) {
  if (val <= 100) return Math.ceil(val / 20) * 20 || 20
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

function filterFinalizedItems(
  items: readonly Item[],
  period: 'Monthly' | 'Yearly' | 'Custom',
  year: number,
  month: number,
  customStart: string,
  customEnd: string,
  batches?: readonly RecyclingBatch[],
): Item[] {
  const sourceItems = resolveReportItems(items, batches)
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const firstDay =
    period === 'Yearly'
      ? `${year}-01-01`
      : period === 'Monthly'
        ? `${year}-${rptPad2(month + 1)}-01`
        : customStart
  const endDay =
    period === 'Yearly'
      ? `${year}-12-31`
      : period === 'Monthly'
        ? `${year}-${rptPad2(month + 1)}-${rptPad2(lastDay)}`
        : customEnd
  const win = safeMytWindow(firstDay, endDay)
  if (!win) return []
  return sourceItems.filter((i) => {
    if (i.status !== 'REUSED' && i.status !== 'RECYCLED') return false
    const ms = Date.parse(i.disposedAt ?? '')
    return (
      Number.isFinite(ms) &&
      Boolean(i.actualWeightKg) &&
      Number.isFinite(i.actualWeightKg) &&
      ms >= win.start &&
      ms < win.endExclusive
    )
  })
}

export function buildRealReport(
  items: readonly Item[],
  period: 'Monthly' | 'Yearly' | 'Custom',
  year: number,
  month: number,
  customStart: string,
  customEnd: string,
  monthShort: readonly string[],
  batches?: readonly RecyclingBatch[],
): ComputedReportSummary {
  const sourceItems = resolveReportItems(items, batches)
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const firstDay =
    period === 'Yearly'
      ? `${year}-01-01`
      : period === 'Monthly'
        ? `${year}-${rptPad2(month + 1)}-01`
        : customStart
  const endDay =
    period === 'Yearly'
      ? `${year}-12-31`
      : period === 'Monthly'
        ? `${year}-${rptPad2(month + 1)}-${rptPad2(lastDay)}`
        : customEnd
  const win = safeMytWindow(firstDay, endDay)
  const filteredItems = filterFinalizedItems(
    items,
    period,
    year,
    month,
    customStart,
    customEnd,
    batches,
  )
  const report = win ? environmentalReport(sourceItems, win) : environmentalReport([])
  const totalItems = report.totalItems
  const totalKg = report.totalKg

  let bars: { label: string; kg: number; co2: number }[] = []
  if (period === 'Yearly') {
    bars = monthShort.map((lbl, idx) => {
      const mItems = filteredItems.filter((i) => mytDateParts(i.disposedAt ?? i.createdAt).month === idx)
      const mRep = environmentalReport(mItems)
      const mKg = (units(mRep.REUSED.kg) + units(mRep.RECYCLED.kg)) / 100
      return { label: lbl, kg: mKg, co2: mRep.co2Kg }
    })
  } else if (period === 'Monthly') {
    const wkRanges = [
      { label: `W1 (01–07 ${monthShort[month]})`, from: 1, to: 7 },
      { label: `W2 (08–14 ${monthShort[month]})`, from: 8, to: 14 },
      { label: `W3 (15–21 ${monthShort[month]})`, from: 15, to: 21 },
      { label: `W4 (22–${lastDay} ${monthShort[month]})`, from: 22, to: lastDay },
    ]
    bars = wkRanges.map((w) => {
      const wItems = filteredItems.filter((i) => {
        const d = mytDateParts(i.disposedAt ?? i.createdAt).day
        return d >= w.from && d <= w.to
      })
      const wRep = environmentalReport(wItems)
      const wKg = (units(wRep.REUSED.kg) + units(wRep.RECYCLED.kg)) / 100
      return { label: w.label, kg: wKg, co2: wRep.co2Kg }
    })
  } else {
    const buckets = new Map<string, Item[]>()
    for (const item of filteredItems) {
      const p = mytDateParts(item.disposedAt ?? item.createdAt)
      const key = `${monthShort[p.month]} ${p.year}`
      const arr = buckets.get(key) ?? []
      arr.push(item)
      buckets.set(key, arr)
    }
    bars =
      buckets.size > 0
        ? Array.from(buckets.entries()).map(([label, arr]) => {
            const bRep = environmentalReport(arr)
            const bKg = (units(bRep.REUSED.kg) + units(bRep.RECYCLED.kg)) / 100
            return { label, kg: bKg, co2: bRep.co2Kg }
          })
        : [{ label: `${customStart} → ${customEnd}`, kg: 0, co2: 0 }]
  }

  const periodLabel =
    period === 'Yearly'
      ? `Yearly (${year})`
      : period === 'Monthly'
        ? `Monthly (${monthShort[month]} ${year})`
        : `Custom (${customStart} to ${customEnd})`
  const rangeText =
    period === 'Yearly'
      ? `01 Jan – 31 Dec ${year} (MYT)`
      : period === 'Monthly'
        ? `01 ${monthShort[month]} – ${lastDay} ${monthShort[month]} ${year} (MYT)`
        : `${customStart} → ${customEnd} (MYT)`

  return { periodLabel, rangeText, report, totalItems, totalKg, filteredItems, bars, window: win }
}

export function downloadReportCsv(summary: ComputedReportSummary) {
  const { report, periodLabel, rangeText, totalItems, totalKg } = summary
  const rows: (string | number)[][] = [
    ['APCycle v3 Environmental Impact Report'],
    ['Period', periodLabel],
    ['Range (MYT)', rangeText],
    ['CO2 Conversion Factor', `${CO2_FACTOR} kg CO2 / kg`],
    [],
    ['Canonical Outcome', 'Items', 'Weight (kg)'],
    ['REUSED (Total)', report.REUSED.count, report.REUSED.kg.toFixed(2)],
    ['  Direct Reuse', report.REUSED.directReuse.count, report.REUSED.directReuse.kg.toFixed(2)],
    ['  Repaired to Reuse', report.REUSED.repaired.count, report.REUSED.repaired.kg.toFixed(2)],
    ['RECYCLED (Confirmed)', report.RECYCLED.count, report.RECYCLED.kg.toFixed(2)],
    ['TOTAL FINALIZED', totalItems, totalKg.toFixed(2)],
    ['Estimated CO2 Saved (kg)', '', report.co2Kg.toFixed(2)],
    ['Hazardous Items Processed', report.hazardousCount, ''],
    [],
    ['5 Recyclable Materials', 'Weight (kg)'],
    ...MATERIAL_META.map((m) => [m.name, report.materials[m.key].toFixed(2)]),
    [],
    ['Category (9 Canonical)', 'Items', 'Weight (kg)'],
    ...categories.map((c: Category) => [c, report.categories[c].count, report.categories[c].kg.toFixed(2)]),
    [],
    ['Size Tier (3 Canonical)', 'Items', 'Weight (kg)'],
    ...SIZE_META.map((s) => [s.label, report.sizes[s.key].count, report.sizes[s.key].kg.toFixed(2)]),
  ]

  const csv = rows
    .map((r) => r.map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`).join(','))
    .join('\r\n')
  const slug = periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  rptDownloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `apcycle-impact-${slug}.csv`)
}

/**
 * Builds a real v3 ExportRecord strictly from finalized REUSED & RECYCLED items
 * using the shared environmentalReport() aggregation (1.39 kg CO2/kg, 5 materials, 2 outcomes).
 */
export function rptBuildExportFromItems(
  items: readonly Item[],
  meta: Pick<
    ExportRecord,
    | 'id'
    | 'periodType'
    | 'periodLabel'
    | 'dateStart'
    | 'dateEnd'
    | 'dateDisplay'
    | 'requestedBy'
    | 'requestedAt'
    | 'status'
    | 'progress'
  >,
  batches?: readonly RecyclingBatch[],
): ExportRecord {
  const sourceItems = resolveReportItems(items, batches)
  const win =
    meta.periodType === 'All-Time'
      ? undefined
      : safeMytWindow(meta.dateStart, meta.dateEnd)
  const filtered = sourceItems.filter((i) => {
    if (i.status !== 'REUSED' && i.status !== 'RECYCLED') return false
    const ms = Date.parse(i.disposedAt ?? '')
    if (!Number.isFinite(ms) || !i.actualWeightKg || !Number.isFinite(i.actualWeightKg)) return false
    if (!win) return meta.periodType === 'All-Time'
    return ms >= win.start && ms < win.endExclusive
  })
  const rep =
    meta.periodType === 'All-Time'
      ? environmentalReport(sourceItems)
      : win
        ? environmentalReport(sourceItems, win)
        : environmentalReport([])
  const totalWeight = rep.totalKg
  const totalItems = rep.totalItems

  const matTotal =
    MATERIAL_META.reduce((sum, m) => sum + units(rep.materials[m.key]), 0) / 100
  const materials: MaterialSlice[] = MATERIAL_META.map((m) => {
    const w = rep.materials[m.key]
    return {
      name: m.name,
      weight: Number(w.toFixed(2)),
      pct: matTotal > 0 ? Number(((w / matTotal) * 100).toFixed(1)) : 0,
      color: m.color,
    }
  })

  const buckets = new Map<string, Item[]>()
  for (const it of filtered) {
    if (!it.disposedAt) continue
    const p = mytDateParts(it.disposedAt)
    const key =
      meta.periodType === 'Monthly' || meta.periodType === 'Weekly'
        ? `${rptPad2(p.day)} ${RPT_MONTH_SHORT[p.month]}`
        : `${RPT_MONTH_SHORT[p.month]} ${p.year}`
    const arr = buckets.get(key) ?? []
    arr.push(it)
    buckets.set(key, arr)
  }
  const weeklyTrend: TrendPoint[] =
    buckets.size > 0
      ? Array.from(buckets.entries()).map(([label, arr]) => {
          const bRep = environmentalReport(arr)
          const bKg = (units(bRep.REUSED.kg) + units(bRep.RECYCLED.kg)) / 100
          return {
            label,
            range: label,
            weight: Number(bKg.toFixed(2)),
            co2: Number(bRep.co2Kg.toFixed(2)),
          }
        })
      : [{ label: 'Total', range: meta.dateDisplay, weight: 0, co2: 0 }]

  const outcomes: OutcomeSlice[] = [
    {
      name: 'Reused',
      count: rep.REUSED.count,
      color: '#2563EB',
      sub: [
        {
          label: 'Direct Reuse',
          count: rep.REUSED.directReuse.count,
          kg: rep.REUSED.directReuse.kg,
        },
        {
          label: 'Repaired to Reuse',
          count: rep.REUSED.repaired.count,
          kg: rep.REUSED.repaired.kg,
        },
      ],
    },
    { name: 'Recycled', count: rep.RECYCLED.count, color: '#F59E0B' },
  ]

  return {
    ...meta,
    totalWeight: Number(totalWeight.toFixed(2)),
    co2Saved: Number(rep.co2Kg.toFixed(2)),
    items: totalItems,
    hazardousCount: rep.hazardousCount,
    weeklyTrend,
    materials,
    outcomes,
  }
}

function rptDownloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
