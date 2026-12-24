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
  weeklyTrend: TrendPoint[]
  materials: MaterialSlice[]
  outcomes: OutcomeSlice[]
}

export const RPT_SIM_TODAY = new Date(2026, 11, 18) // 18 Dec 2026 (MYT)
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

export function rptEnsureMetrics(raw: Partial<ExportRecord> & Pick<ExportRecord, 'id' | 'periodType' | 'periodLabel' | 'dateStart' | 'dateEnd' | 'dateDisplay' | 'requestedBy' | 'requestedAt' | 'status'>): ExportRecord {
  const totalW = Number((raw.totalWeight ?? 0).toFixed(1))
  const totalC = Number((raw.co2Saved ?? Number((totalW * 0.452).toFixed(1))).toFixed(1))
  const totalItems = Math.max(1, Math.round(raw.items ?? 120))
  const ratio = totalW > 0 ? totalC / totalW : 0.452

  const weeklyTrend: TrendPoint[] =
    raw.weeklyTrend && raw.weeklyTrend.length > 0
      ? raw.weeklyTrend
      : [
          {
            label: 'W1',
            range: 'Period 1',
            weight: Number((totalW * 0.16).toFixed(1)),
            co2: Number((totalW * 0.16 * ratio).toFixed(1)),
          },
          {
            label: 'W2',
            range: 'Period 2',
            weight: Number((totalW * 0.29).toFixed(1)),
            co2: Number((totalW * 0.29 * ratio).toFixed(1)),
          },
          {
            label: 'W3',
            range: 'Period 3',
            weight: Number((totalW * 0.22).toFixed(1)),
            co2: Number((totalW * 0.22 * ratio).toFixed(1)),
          },
          {
            label: 'W4',
            range: 'Period 4',
            weight: Number((totalW * 0.33).toFixed(1)),
            co2: Number((totalW * 0.33 * ratio).toFixed(1)),
          },
        ]

  const materials: MaterialSlice[] =
    raw.materials && raw.materials.length > 0
      ? raw.materials
      : [
          { name: 'Metals', weight: Number((totalW * 0.448).toFixed(1)), pct: 44.8, color: '#2563EB' },
          { name: 'Plastics', weight: Number((totalW * 0.272).toFixed(1)), pct: 27.2, color: '#3B82F6' },
          {
            name: 'Circuit Boards (PCBs)',
            weight: Number((totalW * 0.18).toFixed(1)),
            pct: 18.0,
            color: '#60A5FA',
          },
          {
            name: 'Batteries & Hazardous',
            weight: Number((totalW * 0.1).toFixed(1)),
            pct: 10.0,
            color: '#93C5FD',
          },
        ]

  const c1 = Math.round(totalItems * 0.46)
  const c2 = Math.round(totalItems * 0.21)
  const c3 = Math.round(totalItems * 0.21)
  const c4 = Math.max(0, totalItems - c1 - c2 - c3)
  const outcomes: OutcomeSlice[] =
    raw.outcomes && raw.outcomes.length > 0
      ? raw.outcomes
      : [
          { name: 'Reused', count: c1, color: '#2563EB' },
          { name: 'Repaired', count: c2, color: '#10B981' },
          { name: 'Recycled', count: c3, color: '#F59E0B' },
          { name: 'Not Accepted', count: c4, color: '#EF4444' },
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

export const RPT_INITIAL_EXPORTS: ExportRecord[] = [
  rptEnsureMetrics({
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
    co2Saved: 186.4,
    items: 148,
    weeklyTrend: [
      { label: 'W1', range: '01–07 Nov', weight: 60.0, co2: 27.1 },
      { label: 'W2', range: '08–14 Nov', weight: 126.0, co2: 56.9 },
      { label: 'W3', range: '15–21 Nov', weight: 86.0, co2: 38.9 },
      { label: 'W4', range: '22–30 Nov', weight: 140.5, co2: 63.5 },
    ],
    materials: [
      { name: 'Metals', weight: 185.0, pct: 44.8, color: '#2563EB' },
      { name: 'Plastics', weight: 112.3, pct: 27.2, color: '#3B82F6' },
      { name: 'Circuit Boards (PCBs)', weight: 74.2, pct: 18.0, color: '#60A5FA' },
      { name: 'Batteries & Hazardous', weight: 41.0, pct: 10.0, color: '#93C5FD' },
    ],
    outcomes: [
      { name: 'Reused', count: 68, color: '#2563EB' },
      { name: 'Repaired', count: 31, color: '#10B981' },
      { name: 'Recycled', count: 31, color: '#F59E0B' },
      { name: 'Not Accepted', count: 18, color: '#EF4444' },
    ],
  }),
  rptEnsureMetrics({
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
    co2Saved: 684.2,
    items: 812,
  }),
  rptEnsureMetrics({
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
    co2Saved: 132.8,
    items: 121,
  }),
  rptEnsureMetrics({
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
    co2Saved: 3914.0,
    items: 4612,
  }),
  rptEnsureMetrics({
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
    co2Saved: 44.2,
    items: 46,
  }),
  rptEnsureMetrics({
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
    co2Saved: 174.9,
    items: 162,
  }),
  rptEnsureMetrics({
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
    co2Saved: 1218.5,
    items: 1418,
  }),
  rptEnsureMetrics({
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
    co2Saved: 155.1,
    items: 138,
  }),
  rptEnsureMetrics({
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
    co2Saved: 142.3,
    items: 129,
  }),
  rptEnsureMetrics({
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
    co2Saved: 496.4,
    items: 514,
  }),
  rptEnsureMetrics({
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
    co2Saved: 36.9,
    items: 38,
  }),
  rptEnsureMetrics({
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
    co2Saved: 981.0,
    items: 1126,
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
  ctx.fillText(`Requested by ${rec.requestedBy} · ${rec.requestedAt}`, px, 142)

  const kpiY = 166
  const kpiH = 74
  const kpiGap = 14
  const kpiW = (CW - kpiGap * 2) / 3
  ;[
    { l: 'Total diverted', v: `${rec.totalWeight.toFixed(1)} kg` },
    { l: 'CO₂e saved', v: `${rec.co2Saved.toFixed(1)} kg` },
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
  const c1H = 266
  drawRoundRect(ctx, px, c1Y, CW, c1H, 12)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = '#E2E8F0'
  ctx.stroke()
  ctx.fillStyle = '#0F172A'
  ctx.font = font(700, 13.5)
  ctx.fillText('Weight & CO₂ Trend (RPT-03)', px + 20, c1Y + 28)
  ctx.fillStyle = '#64748B'
  ctx.font = font(400, 11.5)
  ctx.fillText(
    `${rec.totalWeight.toFixed(1)} kg diverted · ${rec.co2Saved.toFixed(1)} kg CO₂e saved`,
    px + 20,
    c1Y + 46,
  )
  const data = rec.weeklyTrend
  const cX = px + 54
  const cY = c1Y + 74
  const cW = 418
  const cH = 148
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
  const bH = 166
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
    const ry = bY + 52 + idx * 30
    ctx.textAlign = 'left'
    ctx.fillStyle = '#64748B'
    ctx.font = font(400, 11.5)
    ctx.fillText(d.range, bX + 14, ry)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#0F172A'
    ctx.font = font(700, 11.5)
    ctx.fillText(`${d.weight.toFixed(1)} kg`, bX + bW - 14, ry)
  })

  // Card 2: Materials
  const c2Y = 546
  const c2H = 232
  drawRoundRect(ctx, px, c2Y, CW, c2H, 12)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = '#E2E8F0'
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.fillStyle = '#0F172A'
  ctx.font = font(700, 13.5)
  ctx.fillText('Sorted Materials Breakdown', px + 20, c2Y + 28)
  rec.materials.forEach((m, idx) => {
    const my = c2Y + 60 + idx * 42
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
    ctx.fillText(`${m.weight.toFixed(1)} kg`, W - px - 72, my)
    drawRoundRect(ctx, px + 20, my + 10, CW - 40, 9, 4.5)
    ctx.fillStyle = '#F1F5F9'
    ctx.fill()
    drawRoundRect(ctx, px + 20, my + 10, Math.max(8, ((CW - 40) * m.pct) / 100), 9, 4.5)
    ctx.fillStyle = m.color
    ctx.fill()
  })

  // Card 3: Outcomes
  const c3Y = 798
  const c3H = 242
  drawRoundRect(ctx, px, c3Y, CW, c3H, 12)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = '#E2E8F0'
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.fillStyle = '#0F172A'
  ctx.font = font(700, 13.5)
  ctx.fillText('Item Outcome Distribution', px + 20, c3Y + 28)
  const cx = px + 114
  const cy = c3Y + 134
  const oR = 68
  const iR = 45
  const totalI = rec.items || 1
  let cur = -Math.PI / 2
  rec.outcomes.forEach((o) => {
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
  ctx.textAlign = 'center'
  ctx.fillStyle = '#0F172A'
  ctx.font = font(800, 24)
  ctx.fillText(String(totalI), cx, cy + 4)
  ctx.fillStyle = '#64748B'
  ctx.font = font(500, 11)
  ctx.fillText('Items', cx, cy + 20)
  const lx = px + 240
  rec.outcomes.forEach((o, idx) => {
    const ly = c3Y + 86 + idx * 34
    ctx.beginPath()
    ctx.arc(lx, ly - 4, 4.5, 0, Math.PI * 2)
    ctx.fillStyle = o.color
    ctx.fill()
    ctx.textAlign = 'left'
    ctx.fillStyle = '#1E293B'
    ctx.font = font(500, 12.5)
    ctx.fillText(o.name, lx + 14, ly)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#0F172A'
    ctx.font = font(700, 12.5)
    ctx.fillText(`${((o.count / totalI) * 100).toFixed(1)}%`, W - px - 28, ly)
    ctx.fillStyle = '#64748B'
    ctx.font = font(400, 12.5)
    ctx.fillText(`${o.count} items`, W - px - 88, ly)
  })
  ctx.fillStyle = '#E2E8F0'
  ctx.fillRect(px, H - 56, CW, 1)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#64748B'
  ctx.font = font(400, 11)
  ctx.fillText('APCycle / Sustainability reporting', px, H - 34)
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
