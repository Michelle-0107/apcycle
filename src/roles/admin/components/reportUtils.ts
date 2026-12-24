import { categories, type Category, type EnvironmentalReport, type Item, type SizeTier } from '@/types'
import { units } from '@/lib/format'
import { environmentalReport, mytWindow } from '@/lib/reporting'
import { CO2_FACTOR, MATERIAL_META, mytDateParts } from './adminMetrics'

export type ReportPeriod = 'Monthly' | 'Yearly' | 'Weekly' | 'All-Time' | 'Custom'
export type ExportStatus =
  | 'Completed'
  | 'In Progress'
  | 'Failed'
  | 'Cancelled'
  | 'Retrying'
  | 'Expired'

export interface TrendPoint {
  label: string
  range: string
  weight: number
  co2: number
}

export interface MaterialSlice {
  name: string
  weight: number
  pct: number
  color: string
}

export interface OutcomeSlice {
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

export interface ComputedReportSummary {
  periodLabel: string
  rangeText: string
  report: EnvironmentalReport
  totalItems: number
  totalKg: number
  filteredItems: Item[]
  bars: { label: string; kg: number; co2: number }[]
}

export const SIZE_META: { key: SizeTier; label: string }[] = [
  { key: 'SMALL', label: 'Small · ≤ 10 × 10 cm' },
  { key: 'MEDIUM', label: 'Medium · ≤ 30 × 30 cm' },
  { key: 'LARGE', label: 'Large · > 30 × 30 cm' },
]

const _mytNow = new Date(Date.now() + 8 * 3600_000)
export const RPT_SIM_TODAY = new Date(
  _mytNow.getUTCFullYear(),
  _mytNow.getUTCMonth(),
  _mytNow.getUTCDate(),
)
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

export function filterFinalizedItems(
  items: readonly Item[],
  period: 'Monthly' | 'Yearly' | 'Custom',
  year: number,
  month: number,
  customStart: string,
  customEnd: string,
): Item[] {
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
  return items.filter((i) => {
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
): ComputedReportSummary {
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
  const filteredItems = filterFinalizedItems(items, period, year, month, customStart, customEnd)
  const report = win ? environmentalReport(items, win) : environmentalReport([])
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

  return { periodLabel, rangeText, report, totalItems, totalKg, filteredItems, bars }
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

export function rptEnsureMetrics(
  raw: Partial<ExportRecord> &
    Pick<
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
    >,
): ExportRecord {
  const totalW = Number((raw.totalWeight ?? 0).toFixed(2))
  const totalC = Number((raw.co2Saved ?? Number((totalW * CO2_FACTOR).toFixed(2))).toFixed(2))
  const totalItems = Math.max(0, Math.round(raw.items ?? 0))

  const weeklyTrend: TrendPoint[] =
    raw.weeklyTrend && raw.weeklyTrend.length > 0
      ? raw.weeklyTrend
      : [{ label: 'Period', range: raw.dateDisplay, weight: totalW, co2: totalC }]

  const materials: MaterialSlice[] =
    raw.materials && raw.materials.length > 0
      ? raw.materials
      : MATERIAL_META.map((m) => ({
          name: m.name,
          weight: 0,
          pct: 0,
          color: m.color,
        }))

  const outcomes: OutcomeSlice[] =
    raw.outcomes && raw.outcomes.length > 0
      ? raw.outcomes
      : [
          { name: 'Reused', count: 0, color: '#2563EB' },
          { name: 'Recycled', count: 0, color: '#F59E0B' },
        ]

  return {
    ...raw,
    totalWeight: totalW,
    co2Saved: totalC,
    items: totalItems,
    weeklyTrend,
    materials,
    outcomes,
  }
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
): ExportRecord {
  const win =
    meta.periodType === 'All-Time'
      ? undefined
      : safeMytWindow(meta.dateStart, meta.dateEnd)
  const filtered = items.filter((i) => {
    if (i.status !== 'REUSED' && i.status !== 'RECYCLED') return false
    const ms = Date.parse(i.disposedAt ?? '')
    if (!Number.isFinite(ms) || !i.actualWeightKg || !Number.isFinite(i.actualWeightKg)) return false
    if (!win) return meta.periodType === 'All-Time'
    return ms >= win.start && ms < win.endExclusive
  })
  const rep =
    meta.periodType === 'All-Time'
      ? environmentalReport(items)
      : win
        ? environmentalReport(items, win)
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

function makeSampleExport(
  raw: Pick<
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
    | 'errorCode'
    | 'errorReason'
    | 'errorDetail'
    | 'retries'
    | 'maxRetries'
  > & {
    totalWeight: number
    items: number
    reusedCount: number
    directReuseCount: number
    repairedCount: number
    recycledCount: number
    weeklyTrend?: TrendPoint[]
    materials?: MaterialSlice[]
  },
): ExportRecord {
  const totalW = Number(raw.totalWeight.toFixed(2))
  const totalC = Number((totalW * CO2_FACTOR).toFixed(2))
  const materials: MaterialSlice[] =
    raw.materials ??
    [
      { name: 'Metals', weight: Number((totalW * 0.42).toFixed(2)), pct: 42.0, color: '#214DDB' },
      { name: 'PCB', weight: Number((totalW * 0.16).toFixed(2)), pct: 16.0, color: '#C25206' },
      { name: 'Plastics', weight: Number((totalW * 0.25).toFixed(2)), pct: 25.0, color: '#0F766E' },
      { name: 'Batteries', weight: Number((totalW * 0.12).toFixed(2)), pct: 12.0, color: '#6D28D9' },
      { name: 'Other', weight: Number((totalW * 0.05).toFixed(2)), pct: 5.0, color: '#64748B' },
    ]
  const outcomes: OutcomeSlice[] = [
    {
      name: 'Reused',
      count: raw.reusedCount,
      color: '#2563EB',
      sub: [
        { label: 'Direct Reuse', count: raw.directReuseCount, kg: Number(((totalW * raw.directReuseCount) / Math.max(1, raw.items)).toFixed(2)) },
        { label: 'Repaired to Reuse', count: raw.repairedCount, kg: Number(((totalW * raw.repairedCount) / Math.max(1, raw.items)).toFixed(2)) },
      ],
    },
    { name: 'Recycled', count: raw.recycledCount, color: '#F59E0B' },
  ]
  const weeklyTrend: TrendPoint[] = raw.weeklyTrend ?? [
    { label: 'W1', range: 'Period 1', weight: Number((totalW * 0.18).toFixed(1)), co2: Number((totalW * 0.18 * CO2_FACTOR).toFixed(1)) },
    { label: 'W2', range: 'Period 2', weight: Number((totalW * 0.28).toFixed(1)), co2: Number((totalW * 0.28 * CO2_FACTOR).toFixed(1)) },
    { label: 'W3', range: 'Period 3', weight: Number((totalW * 0.22).toFixed(1)), co2: Number((totalW * 0.22 * CO2_FACTOR).toFixed(1)) },
    { label: 'W4', range: 'Period 4', weight: Number((totalW * 0.32).toFixed(1)), co2: Number((totalW * 0.32 * CO2_FACTOR).toFixed(1)) },
  ]
  return {
    id: raw.id,
    periodType: raw.periodType,
    periodLabel: raw.periodLabel,
    dateStart: raw.dateStart,
    dateEnd: raw.dateEnd,
    dateDisplay: raw.dateDisplay,
    requestedBy: raw.requestedBy,
    requestedAt: raw.requestedAt,
    status: raw.status,
    progress: raw.progress,
    errorCode: raw.errorCode,
    errorReason: raw.errorReason,
    errorDetail: raw.errorDetail,
    retries: raw.retries,
    maxRetries: raw.maxRetries,
    totalWeight: totalW,
    co2Saved: totalC,
    items: raw.items,
    weeklyTrend,
    materials,
    outcomes,
  }
}

export const RPT_INITIAL_EXPORTS: ExportRecord[] = [
  makeSampleExport({
    id: 'EXP-2026-064',
    periodType: 'Monthly',
    periodLabel: 'Monthly (Nov 2026)',
    dateStart: '2026-11-01',
    dateEnd: '2026-11-30',
    dateDisplay: '01 Nov – 30 Nov 2026',
    requestedBy: 'Sarah Tan',
    requestedAt: '01 Dec, 14:40',
    status: 'Completed',
    errorReason: null,
    totalWeight: 412.5,
    items: 130,
    reusedCount: 99,
    directReuseCount: 68,
    repairedCount: 31,
    recycledCount: 31,
    weeklyTrend: [
      { label: 'W1', range: '01–07 Nov', weight: 60.0, co2: Number((60.0 * CO2_FACTOR).toFixed(1)) },
      { label: 'W2', range: '08–14 Nov', weight: 126.0, co2: Number((126.0 * CO2_FACTOR).toFixed(1)) },
      { label: 'W3', range: '15–21 Nov', weight: 86.0, co2: Number((86.0 * CO2_FACTOR).toFixed(1)) },
      { label: 'W4', range: '22–30 Nov', weight: 140.5, co2: Number((140.5 * CO2_FACTOR).toFixed(1)) },
    ],
  }),
  makeSampleExport({
    id: 'EXP-2026-063',
    periodType: 'Custom',
    periodLabel: 'Semester (Jul–Dec 2026)',
    dateStart: '2026-07-01',
    dateEnd: '2026-12-01',
    dateDisplay: '01 Jul – 01 Dec 2026',
    requestedBy: 'Sarah Tan',
    requestedAt: '01 Dec, 10:15',
    status: 'Completed',
    totalWeight: 1482.4,
    items: 812,
    reusedCount: 540,
    directReuseCount: 368,
    repairedCount: 172,
    recycledCount: 272,
  }),
  makeSampleExport({
    id: 'EXP-2026-062',
    periodType: 'Custom',
    periodLabel: 'Custom (01–31 Oct)',
    dateStart: '2026-10-01',
    dateEnd: '2026-10-31',
    dateDisplay: '01 Oct – 31 Oct 2026',
    requestedBy: 'Sarah Tan',
    requestedAt: '01 Dec, 10:12',
    status: 'In Progress',
    progress: 64,
    totalWeight: 294.0,
    items: 121,
    reusedCount: 82,
    directReuseCount: 56,
    repairedCount: 26,
    recycledCount: 39,
  }),
  makeSampleExport({
    id: 'EXP-2026-061',
    periodType: 'All-Time',
    periodLabel: 'All-Time (2023–26)',
    dateStart: '2023-01-01',
    dateEnd: '2026-12-01',
    dateDisplay: '01 Jan 2023 – 01 Dec 2026',
    requestedBy: 'Sarah Tan',
    requestedAt: '01 Dec, 10:10',
    status: 'Failed',
    errorCode: 'ERR_TIMEOUT_504',
    errorReason: 'Timeout',
    retries: 1,
    maxRetries: 3,
    errorDetail:
      'Aggregation timed out after 120 seconds. Retry to process this report in smaller batches.',
    totalWeight: 8420.5,
    items: 4612,
    reusedCount: 3110,
    directReuseCount: 2115,
    repairedCount: 995,
    recycledCount: 1502,
  }),
  makeSampleExport({
    id: 'EXP-2026-060',
    periodType: 'Weekly',
    periodLabel: 'Weekly (02–08 Nov 2026)',
    dateStart: '2026-11-02',
    dateEnd: '2026-11-08',
    dateDisplay: '02 Nov – 08 Nov 2026',
    requestedBy: 'Sarah Tan',
    requestedAt: '09 Nov, 09:05',
    status: 'Completed',
    totalWeight: 98.4,
    items: 46,
    reusedCount: 32,
    directReuseCount: 21,
    repairedCount: 11,
    recycledCount: 14,
  }),
  makeSampleExport({
    id: 'EXP-2026-059',
    periodType: 'Monthly',
    periodLabel: 'Monthly (Oct 2026)',
    dateStart: '2026-10-01',
    dateEnd: '2026-10-31',
    dateDisplay: '01 Oct – 31 Oct 2026',
    requestedBy: 'Sarah Tan',
    requestedAt: '02 Nov, 11:20',
    status: 'Completed',
    totalWeight: 388.2,
    items: 162,
    reusedCount: 109,
    directReuseCount: 74,
    repairedCount: 35,
    recycledCount: 53,
  }),
  makeSampleExport({
    id: 'EXP-2026-058',
    periodType: 'Yearly',
    periodLabel: 'Yearly (2025)',
    dateStart: '2025-01-01',
    dateEnd: '2025-12-31',
    dateDisplay: '01 Jan – 31 Dec 2025',
    requestedBy: 'Sarah Tan',
    requestedAt: '15 Oct, 16:40',
    status: 'Completed',
    totalWeight: 2614.0,
    items: 1418,
    reusedCount: 950,
    directReuseCount: 642,
    repairedCount: 308,
    recycledCount: 468,
  }),
  makeSampleExport({
    id: 'EXP-2026-057',
    periodType: 'Monthly',
    periodLabel: 'Monthly (Sep 2026)',
    dateStart: '2026-09-01',
    dateEnd: '2026-09-30',
    dateDisplay: '01 Sep – 30 Sep 2026',
    requestedBy: 'Daniel Lim',
    requestedAt: '02 Oct, 14:12',
    status: 'Completed',
    totalWeight: 342.6,
    items: 138,
    reusedCount: 94,
    directReuseCount: 65,
    repairedCount: 29,
    recycledCount: 44,
  }),
  makeSampleExport({
    id: 'EXP-2026-076',
    periodType: 'Monthly',
    periodLabel: 'Monthly (Aug 2026)',
    dateStart: '2026-08-01',
    dateEnd: '2026-08-31',
    dateDisplay: '01 Aug – 31 Aug 2026',
    requestedBy: 'Sarah Tan',
    requestedAt: '01 Sep, 09:30',
    status: 'Expired',
    totalWeight: 318.0,
    items: 129,
    reusedCount: 87,
    directReuseCount: 60,
    repairedCount: 27,
    recycledCount: 42,
  }),
  makeSampleExport({
    id: 'EXP-2026-055',
    periodType: 'Custom',
    periodLabel: 'Q2 Summary (Apr–Jun 2026)',
    dateStart: '2026-04-01',
    dateEnd: '2026-06-30',
    dateDisplay: '01 Apr – 30 Jun 2026',
    requestedBy: 'Sarah Tan',
    requestedAt: '03 Jul, 10:08',
    status: 'Completed',
    totalWeight: 1094.8,
    items: 514,
    reusedCount: 345,
    directReuseCount: 238,
    repairedCount: 107,
    recycledCount: 169,
  }),
  makeSampleExport({
    id: 'EXP-2026-054',
    periodType: 'Weekly',
    periodLabel: 'Weekly (20–26 Jul 2026)',
    dateStart: '2026-07-20',
    dateEnd: '2026-07-26',
    dateDisplay: '20 Jul – 26 Jul 2026',
    requestedBy: 'Daniel Lim',
    requestedAt: '27 Jul, 08:45',
    status: 'Cancelled',
    totalWeight: 82.0,
    items: 38,
    reusedCount: 26,
    directReuseCount: 18,
    repairedCount: 8,
    recycledCount: 12,
  }),
  makeSampleExport({
    id: 'EXP-2026-053',
    periodType: 'Yearly',
    periodLabel: 'Yearly (2024)',
    dateStart: '2024-01-01',
    dateEnd: '2024-12-31',
    dateDisplay: '01 Jan – 31 Dec 2024',
    requestedBy: 'Sarah Tan',
    requestedAt: '12 Jan, 15:20',
    status: 'Completed',
    totalWeight: 2145.2,
    items: 1126,
    reusedCount: 754,
    directReuseCount: 518,
    repairedCount: 236,
    recycledCount: 372,
  }),
]

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

export function rptBuildReportCanvas(rec: ExportRecord): HTMLCanvasElement {
  const W = 794
  const H = 1123
  const scale = 2
  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = H * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  const font = (w: number, s: number) =>
    `${w} ${s}px "Plus Jakarta Sans", Inter, Arial, sans-serif`
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)
  const px = 44
  const CW = W - px * 2
  ctx.fillStyle = '#2563EB'
  ctx.font = font(800, 15)
  ctx.textAlign = 'left'
  ctx.fillText('APCycle', px, 54)
  ctx.fillStyle = '#64748B'
  ctx.font = font(600, 12)
  ctx.textAlign = 'right'
  ctx.fillText(rec.id, W - px, 54)
  ctx.fillStyle = '#2563EB'
  ctx.fillRect(px, 64, CW, 2)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#0F172A'
  ctx.font = font(800, 26)
  ctx.fillText('Sustainability Export', px, 102)
  ctx.fillStyle = '#334155'
  ctx.font = font(500, 13)
  ctx.fillText(`${rec.periodType} report / ${rec.dateDisplay} (MYT)`, px, 124)
  ctx.fillStyle = '#64748B'
  ctx.font = font(400, 11.5)
  ctx.fillText(`Requested by ${rec.requestedBy} · ${rec.requestedAt} · Factor ${CO2_FACTOR} kg CO₂/kg`, px, 142)

  const kpiY = 166
  const kpiH = 74
  const kpiGap = 14
  const kpiW = (CW - kpiGap * 2) / 3
  ;[
    { l: 'Total diverted', v: `${rec.totalWeight.toFixed(2)} kg` },
    { l: 'CO₂e saved', v: `${rec.co2Saved.toFixed(2)} kg` },
    { l: 'Total items', v: String(rec.items) },
  ].forEach((k, i) => {
    const kx = px + i * (kpiW + kpiGap)
    drawRoundRect(ctx, kx, kpiY, kpiW, kpiH, 10)
    ctx.fillStyle = '#F8FAFC'
    ctx.fill()
    ctx.strokeStyle = '#E2E8F0'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = '#64748B'
    ctx.font = font(500, 11)
    ctx.fillText(k.l, kx + 16, kpiY + 26)
    ctx.fillStyle = '#0F172A'
    ctx.font = font(800, 21)
    ctx.fillText(k.v, kx + 16, kpiY + 54)
  })

  // Card 1: Trend
  const c1Y = 260
  const c1H = 260
  drawRoundRect(ctx, px, c1Y, CW, c1H, 12)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = '#E2E8F0'
  ctx.stroke()
  ctx.fillStyle = '#0F172A'
  ctx.font = font(700, 13.5)
  ctx.fillText('Weight & CO₂ Trend', px + 20, c1Y + 28)
  ctx.fillStyle = '#64748B'
  ctx.font = font(400, 11.5)
  ctx.fillText(
    `${rec.totalWeight.toFixed(2)} kg diverted · ${rec.co2Saved.toFixed(2)} kg CO₂e saved`,
    px + 20,
    c1Y + 46,
  )
  const data = rec.weeklyTrend
  const cX = px + 54
  const cY = c1Y + 74
  const cW = 418
  const cH = 142
  const maxV = rptComputeNiceMax(Math.max(...data.map((d) => d.weight), 1))
  for (let i = 0; i <= 4; i++) {
    const val = (maxV / 4) * i
    const gy = cY + cH - (val / maxV) * cH
    ctx.save()
    ctx.strokeStyle = '#E2E8F0'
    if (i > 0) ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(cX, gy)
    ctx.lineTo(cX + cW, gy)
    ctx.stroke()
    ctx.restore()
    ctx.fillStyle = '#94A3B8'
    ctx.font = font(400, 10)
    ctx.textAlign = 'right'
    ctx.fillText(String(Math.round(val)), cX - 10, gy + 3.5)
  }
  const pts = data.map((d, i) => ({
    ...d,
    x: cX + (data.length === 1 ? cW / 2 : (i / (data.length - 1)) * cW),
    y: cY + cH - (d.weight / maxV) * cH,
  }))
  const gr = ctx.createLinearGradient(0, cY, 0, cY + cH)
  gr.addColorStop(0, 'rgba(37,99,235,0.22)')
  gr.addColorStop(1, 'rgba(37,99,235,0.01)')
  ctx.beginPath()
  ctx.moveTo(pts[0].x, cY + cH)
  pts.forEach((p) => ctx.lineTo(p.x, p.y))
  ctx.lineTo(pts[pts.length - 1].x, cY + cH)
  ctx.closePath()
  ctx.fillStyle = gr
  ctx.fill()
  ctx.beginPath()
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.strokeStyle = '#2563EB'
  ctx.lineWidth = 2.4
  ctx.stroke()
  ctx.textAlign = 'center'
  pts.forEach((p) => {
    ctx.beginPath()
    ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2)
    ctx.fillStyle = '#FFFFFF'
    ctx.fill()
    ctx.strokeStyle = '#2563EB'
    ctx.stroke()
    ctx.fillStyle = '#64748B'
    ctx.font = font(500, 10.5)
    ctx.fillText(p.label, p.x, cY + cH + 20)
  })
  const bX = px + 494
  const bY = c1Y + 66
  const bW = 192
  const bH = 160
  drawRoundRect(ctx, bX, bY, bW, bH, 9)
  ctx.fillStyle = '#F8FAFC'
  ctx.fill()
  ctx.strokeStyle = '#E2E8F0'
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.fillStyle = '#475569'
  ctx.font = font(700, 11)
  ctx.fillText('Diverted weight', bX + 14, bY + 24)
  data.slice(0, 5).forEach((d, idx) => {
    const ry = bY + 50 + idx * 28
    ctx.textAlign = 'left'
    ctx.fillStyle = '#64748B'
    ctx.font = font(400, 11.5)
    ctx.fillText(d.range, bX + 14, ry)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#0F172A'
    ctx.font = font(700, 11.5)
    ctx.fillText(`${d.weight.toFixed(1)} kg`, bX + bW - 14, ry)
  })

  // Card 2: 5 Recyclable Materials
  const c2Y = 538
  const c2H = 262
  drawRoundRect(ctx, px, c2Y, CW, c2H, 12)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = '#E2E8F0'
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.fillStyle = '#0F172A'
  ctx.font = font(700, 13.5)
  ctx.fillText('Sorted Materials Breakdown (5 Canonical Materials)', px + 20, c2Y + 28)
  rec.materials.forEach((m, idx) => {
    const my = c2Y + 60 + idx * 38
    ctx.textAlign = 'left'
    ctx.fillStyle = '#1E293B'
    ctx.font = font(600, 12)
    ctx.fillText(m.name, px + 20, my)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#0F172A'
    ctx.font = font(700, 12)
    ctx.fillText(`${m.pct.toFixed(1)}%`, W - px - 20, my)
    ctx.fillStyle = '#64748B'
    ctx.font = font(400, 12)
    ctx.fillText(`${m.weight.toFixed(2)} kg`, W - px - 72, my)
    drawRoundRect(ctx, px + 20, my + 10, CW - 40, 8, 4)
    ctx.fillStyle = '#F1F5F9'
    ctx.fill()
    if (m.pct > 0) {
      drawRoundRect(ctx, px + 20, my + 10, Math.max(8, ((CW - 40) * m.pct) / 100), 8, 4)
      ctx.fillStyle = m.color
      ctx.fill()
    }
  })

  // Card 3: Canonical Outcomes (REUSED / RECYCLED)
  const c3Y = 818
  const c3H = 224
  drawRoundRect(ctx, px, c3Y, CW, c3H, 12)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = '#E2E8F0'
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.fillStyle = '#0F172A'
  ctx.font = font(700, 13.5)
  ctx.fillText('Item Outcome Distribution (REUSED vs RECYCLED)', px + 20, c3Y + 28)
  const cx = px + 114
  const cy = c3Y + 126
  const oR = 64
  const iR = 42
  const totalI = rec.items || 0
  if (totalI === 0) {
    ctx.beginPath()
    ctx.arc(cx, cy, (oR + iR) / 2, 0, Math.PI * 2)
    ctx.strokeStyle = '#E2E8F0'
    ctx.lineWidth = oR - iR
    ctx.stroke()
  } else {
    let cur = -Math.PI / 2
    rec.outcomes.forEach((o) => {
      if (o.count <= 0) return
      const a = (o.count / totalI) * Math.PI * 2
      const s = cur + 0.02
      const e = cur + Math.max(a - 0.02, 0.02)
      cur += a
      ctx.beginPath()
      ctx.arc(cx, cy, oR, s, e, false)
      ctx.arc(cx, cy, iR, e, s, true)
      ctx.closePath()
      ctx.fillStyle = o.color
      ctx.fill()
    })
  }
  ctx.textAlign = 'center'
  ctx.fillStyle = '#0F172A'
  ctx.font = font(800, 24)
  ctx.fillText(String(totalI), cx, cy + 4)
  ctx.fillStyle = '#64748B'
  ctx.font = font(500, 11)
  ctx.fillText('Items', cx, cy + 20)
  const lx = px + 240
  let ly = c3Y + 86
  rec.outcomes.forEach((o) => {
    const pct = totalI > 0 ? ((o.count / totalI) * 100).toFixed(1) : '0.0'
    ctx.beginPath()
    ctx.arc(lx, ly - 4, 4.5, 0, Math.PI * 2)
    ctx.fillStyle = o.color
    ctx.fill()
    ctx.textAlign = 'left'
    ctx.fillStyle = '#1E293B'
    ctx.font = font(600, 12.5)
    ctx.fillText(o.name, lx + 14, ly)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#0F172A'
    ctx.font = font(700, 12.5)
    ctx.fillText(`${pct}%`, W - px - 28, ly)
    ctx.fillStyle = '#64748B'
    ctx.font = font(400, 12.5)
    ctx.fillText(`${o.count} items`, W - px - 88, ly)
    ly += 24
    if (o.sub) {
      o.sub.forEach((s) => {
        ctx.textAlign = 'left'
        ctx.fillStyle = '#64748B'
        ctx.font = font(400, 11.5)
        ctx.fillText(`↳ ${s.label}`, lx + 22, ly)
        ctx.textAlign = 'right'
        ctx.fillText(`${s.count} items`, W - px - 88, ly)
        ly += 20
      })
    }
    ly += 10
  })

  ctx.fillStyle = '#E2E8F0'
  ctx.fillRect(px, H - 56, CW, 1)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#64748B'
  ctx.font = font(400, 11)
  ctx.fillText('APCycle v3 / Sustainability reporting', px, H - 34)
  ctx.textAlign = 'right'
  ctx.fillText('1 / 1', W - px, H - 34)
  return canvas
}

export function rptDownloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
