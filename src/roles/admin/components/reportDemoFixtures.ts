import { CO2_FACTOR } from './adminMetrics'
import type { ExportRecord } from './reportUtils'

type TrendPoint = ExportRecord['weeklyTrend'][number]
type MaterialSlice = ExportRecord['materials'][number]
type OutcomeSlice = ExportRecord['outcomes'][number]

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
    raw.materials ?? [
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
        {
          label: 'Direct Reuse',
          count: raw.directReuseCount,
          kg: Number(((totalW * raw.directReuseCount) / Math.max(1, raw.items)).toFixed(2)),
        },
        {
          label: 'Repaired to Reuse',
          count: raw.repairedCount,
          kg: Number(((totalW * raw.repairedCount) / Math.max(1, raw.items)).toFixed(2)),
        },
      ],
    },
    { name: 'Recycled', count: raw.recycledCount, color: '#F59E0B' },
  ]
  const weeklyTrend: TrendPoint[] = raw.weeklyTrend ?? [
    {
      label: 'W1',
      range: 'Period 1',
      weight: Number((totalW * 0.18).toFixed(1)),
      co2: Number((totalW * 0.18 * CO2_FACTOR).toFixed(1)),
    },
    {
      label: 'W2',
      range: 'Period 2',
      weight: Number((totalW * 0.28).toFixed(1)),
      co2: Number((totalW * 0.28 * CO2_FACTOR).toFixed(1)),
    },
    {
      label: 'W3',
      range: 'Period 3',
      weight: Number((totalW * 0.22).toFixed(1)),
      co2: Number((totalW * 0.22 * CO2_FACTOR).toFixed(1)),
    },
    {
      label: 'W4',
      range: 'Period 4',
      weight: Number((totalW * 0.32).toFixed(1)),
      co2: Number((totalW * 0.32 * CO2_FACTOR).toFixed(1)),
    },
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

export const RPT_DEMO_EXPORTS: ExportRecord[] = [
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
