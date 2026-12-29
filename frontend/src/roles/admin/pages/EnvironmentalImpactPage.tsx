import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, Calendar, Check, ChevronDown, Printer, ShieldAlert } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { BatchSnapshotError } from '@/lib/reporting'
import { CO2_FACTOR, MONTH_NAMES } from '../components/adminMetrics'
import {
  buildValidatedReportSummary,
  getMytClockParts,
  getReportDataBounds,
  resolveReportItems,
  validateCustomDateRange,
  type ReportPeriod,
} from '../components/reportUtils'
import type { AdminNavPayload } from './DashboardPage'

function niceScale(maxVal: number) {
  const safe = Math.max(maxVal, 4)
  const step = Math.ceil(safe / 4 / 2) * 2
  const yMax = Math.max(step * 4, 8)
  const ticks = [0, step, step * 2, step * 3, yMax]
  return { yMax, ticks }
}

function ImpactComboSvg({
  bars,
  showPointLabels,
}: {
  bars: { key: string; label: string; kg: number; co2: number }[]
  showPointLabels: boolean
}) {
  const W = 1080
  const H = 220
  const m = { top: 26, right: 20, bottom: 34, left: 56 }
  const iw = W - m.left - m.right
  const ih = H - m.top - m.bottom
  const maxVal = Math.max(...bars.map((b) => Math.max(b.kg, b.co2)), 1)
  const { yMax, ticks } = niceScale(maxVal * 1.15)
  const n = Math.max(bars.length, 1)
  const slotW = iw / n
  const barW = n > 6 ? Math.min(48, slotW * 0.58) : Math.min(82, slotW * 0.34)

  const pts = bars.map((b, i) => {
    const cx = m.left + i * slotW + slotW / 2
    const barH = (b.kg / yMax) * ih
    const barY = m.top + ih - barH
    const lineY = m.top + ih - (Math.min(b.co2, yMax) / yMax) * ih
    return { ...b, cx, barY, barH, lineY }
  })

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.cx.toFixed(1)},${p.lineY.toFixed(1)}`)
    .join(' ')

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto block"
      role="img"
      aria-label="Diverted mass and CO2 saved"
    >
      {ticks.map((t) => {
        const y = m.top + ih - (t / yMax) * ih
        return (
          <g key={t}>
            <line
              x1={m.left}
              y1={y.toFixed(1)}
              x2={W - m.right}
              y2={y.toFixed(1)}
              stroke="#E2E8F0"
              strokeWidth={1}
            />
            <text
              x={m.left - 10}
              y={(y + 4).toFixed(1)}
              textAnchor="end"
              fontSize={11.5}
              fontWeight={500}
              fill="#475569"
            >
              {t} kg
            </text>
          </g>
        )
      })}
      {pts.map((p) => (
        <g key={p.key}>
          <rect
            x={(p.cx - barW / 2).toFixed(1)}
            y={p.barY.toFixed(1)}
            width={barW.toFixed(1)}
            height={Math.max(p.barH, p.kg > 0 ? 4 : 0).toFixed(1)}
            rx={5}
            fill="#214DDB"
          />
          <text
            x={p.cx.toFixed(1)}
            y={(H - 10).toFixed(1)}
            textAnchor="middle"
            fontSize={11.5}
            fontWeight={500}
            fill="#475569"
          >
            {p.label}
          </text>
          {showPointLabels && p.barH > 24 && (
            <text
              x={p.cx.toFixed(1)}
              y={(p.barY + 18).toFixed(1)}
              textAnchor="middle"
              fontSize={11.5}
              fontWeight={600}
              fill="#FFFFFF"
            >
              {p.kg.toFixed(2)} kg
            </text>
          )}
        </g>
      ))}
      <path
        d={linePath}
        fill="none"
        stroke="#0F766E"
        strokeWidth={2.4}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {pts.map((p) => (
        <g key={`dot-${p.key}`}>
          <circle
            cx={p.cx.toFixed(1)}
            cy={p.lineY.toFixed(1)}
            r={5}
            fill="#0F766E"
            stroke="#FFFFFF"
            strokeWidth={1.6}
          />
          {showPointLabels && (
            <text
              x={p.cx.toFixed(1)}
              y={(p.lineY - 12).toFixed(1)}
              textAnchor="middle"
              fontSize={12}
              fontWeight={600}
              fill="#0F172A"
            >
              {p.co2.toFixed(2)} kg
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}

function OutcomeDonutSvg({
  reusedCount,
  recycledCount,
}: {
  reusedCount: number
  recycledCount: number
}) {
  const total = reusedCount + recycledCount
  const size = 152
  const cx = 76
  const cy = 76
  const outerR = 68
  const innerR = 46
  const slices = [
    { name: 'Reused', count: reusedCount, color: '#214DDB' },
    { name: 'Recycled', count: recycledCount, color: '#C25206' },
  ]
  let cursor = -Math.PI / 2

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={150} height={150} className="shrink-0 block">
      {total === 0 ? (
        <circle
          cx={cx}
          cy={cy}
          r={(outerR + innerR) / 2}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={outerR - innerR}
        />
      ) : (
        slices.map((o) => {
          if (o.count <= 0) return null
          const angle = (o.count / total) * Math.PI * 2
          if (angle >= Math.PI * 2 - 0.001) {
            return (
              <circle
                key={o.name}
                cx={cx}
                cy={cy}
                r={(outerR + innerR) / 2}
                fill="none"
                stroke={o.color}
                strokeWidth={outerR - innerR}
              />
            )
          }
          const start = cursor
          const end = cursor + angle
          cursor = end
          const p1 = { x: cx + outerR * Math.cos(start), y: cy + outerR * Math.sin(start) }
          const p2 = { x: cx + outerR * Math.cos(end), y: cy + outerR * Math.sin(end) }
          const p3 = { x: cx + innerR * Math.cos(end), y: cy + innerR * Math.sin(end) }
          const p4 = { x: cx + innerR * Math.cos(start), y: cy + innerR * Math.sin(start) }
          const large = angle > Math.PI ? 1 : 0
          const d = `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${outerR} ${outerR} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} A ${innerR} ${innerR} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`
          return <path key={o.name} d={d} fill={o.color} />
        })
      )}
      <text
        x={cx}
        y={cy - 1}
        textAnchor="middle"
        fontSize={21}
        fontWeight={700}
        fill="#0F172A"
      >
        {total}
      </text>
      <text
        x={cx}
        y={cy + 18}
        textAnchor="middle"
        fontSize={12.5}
        fontWeight={500}
        fill="#475569"
      >
        finalized
      </text>
    </svg>
  )
}

const IMPACT_PERIODS: Extract<ReportPeriod, 'Yearly' | 'Monthly' | 'All-Time' | 'Custom'>[] = [
  'Yearly',
  'Monthly',
  'All-Time',
  'Custom',
]

export function EnvironmentalImpactPage({
  go,
}: {
  go?: (page: string, payload?: AdminNavPayload) => void
}) {
  const { data } = useWorkspace()
  const now = useAuthoritativeNow()
  const nowParts = getMytClockParts(now)
  const nowYear = nowParts.year
  const nowMonth = nowParts.month
  const [period, setPeriod] = useState<'Yearly' | 'Monthly' | 'All-Time' | 'Custom'>('Yearly')
  const [chosenYear, setYear] = useState<number>()
  const [chosenMonth, setMonth] = useState<number>()
  const [custom, setCustom] = useState<{ start: string; end: string }>()
  const year = chosenYear ?? nowYear
  const month = chosenMonth ?? nowMonth
  const customStart = custom?.start ?? `${nowYear}-01-01`
  const customEnd = custom?.end ?? nowParts.ymd
  const [openMenu, setOpenMenu] = useState<'period' | 'year' | 'month' | null>(null)
  const barRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpenMenu(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const computed = useMemo(() => {
    try {
      const verified = resolveReportItems(data.items, data.batches)
      const bounds = getReportDataBounds(verified, now)
      const customError =
        period === 'Custom' ? validateCustomDateRange(customStart, customEnd, bounds) : null
      const summary = buildValidatedReportSummary(data.items, data.batches, {
        period,
        year,
        month,
        customStart,
        customEnd,
      }, now)
      return { summary, bounds, customError, error: null as BatchSnapshotError | null }
    } catch (err) {
      return {
        summary: null,
        bounds: null,
        customError: null,
        error: err instanceof BatchSnapshotError ? err : new BatchSnapshotError('REPORT', String(err)),
      }
    }
  }, [now, data.items, data.batches, period, year, month, customStart, customEnd])

  const openReportsWithPeriod = (openPreview = false) => {
    if (!go) return
    go('Reports & Export', {
      reportPeriod: {
        period,
        year,
        month,
        customStart,
        customEnd,
        openPreview,
      },
    })
  }

  if (computed.error || !computed.summary || !computed.bounds) {
    return (
      <div className="max-w-[1156px] space-y-4">
        <h1 className="text-[21px] sm:text-[24px] font-bold text-[#0F172A] tracking-tight">
          Environmental Impact
        </h1>
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-[9px] p-4 flex items-start gap-3 text-[#991B1B]"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1 text-[13px]">
            <div className="font-bold">Confirmed batch snapshot validation failed</div>
            <p>{computed.error?.message ?? 'Unable to verify confirmed batch snapshots.'}</p>
          </div>
        </div>
      </div>
    )
  }

  const { summary, bounds, customError } = computed
  const { totalItems, totalKg, co2Kg, rangeText, periodLabel, trend } = summary
  const maxMaterial = Math.max(...summary.materials.map((m) => m.kg), 0.01)
  const selectableYears = Array.from(
    { length: Math.max(1, bounds.maxYear - bounds.minYear + 1) },
    (_, i) => bounds.maxYear - i,
  )
  const maxCategoryKg = Math.max(...summary.categories.map((c) => c.kg), 0.01)
  const activeCategoryCount = summary.categories.filter((c) => c.count > 0 || c.kg > 0).length
  const maxSizeKg = Math.max(...summary.sizes.map((s) => s.kg), 0.01)
  const sizePalette: Record<
    (typeof summary.sizes)[number]['key'],
    { color: string; tint: string; border: string }
  > = {
    SMALL: { color: '#0F766E', tint: 'bg-teal-50/60', border: 'border-teal-200/80' },
    MEDIUM: { color: '#214DDB', tint: 'bg-blue-50/60', border: 'border-blue-200/80' },
    LARGE: { color: '#C25206', tint: 'bg-orange-50/60', border: 'border-orange-200/80' },
  }
  const hazardPct = totalItems > 0 ? (summary.hazardousCount / totalItems) * 100 : 0

  return (
    <div className="space-y-[16px] max-w-[1156px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h1 className="text-[21px] sm:text-[24px] font-bold text-[#0F172A] tracking-tight">
            Environmental Impact
          </h1>
          <span className="px-[9px] py-[4px] rounded-[5px] bg-[#E8EEF5] text-[#475569] text-[12px] font-semibold whitespace-nowrap">
            CO₂ Factor · {CO2_FACTOR} kg CO₂/kg
          </span>
        </div>
        <div className="flex items-center gap-2">
          {go && (
            <>
              <button
                type="button"
                disabled={Boolean(customError)}
                onClick={() => openReportsWithPeriod(false)}
                className="h-[34px] px-[12px] rounded-[6px] border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-50 text-[#0F172A] text-[13px] font-semibold transition whitespace-nowrap"
              >
                Open Reports &amp; PDF
              </button>
              <button
                type="button"
                disabled={Boolean(customError)}
                onClick={() => openReportsWithPeriod(true)}
                className="h-[34px] px-[12px] rounded-[6px] bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 text-white text-[13px] font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                Preview A4 PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* Period Filter Bar */}
      <section
        ref={barRef}
        className="relative bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm px-[15px] py-[11px] flex flex-wrap items-center gap-[12px]"
      >
        <span className="text-[13px] font-semibold text-[#0F172A]">Report Period</span>
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'period' ? null : 'period')}
            className="h-[32px] min-w-[104px] px-[10px] rounded-[6px] bg-white border border-[#CBD5E1] text-[13px] font-medium text-[#0F172A] inline-flex items-center justify-between gap-2"
          >
            {period}
            <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
          </button>
          {openMenu === 'period' && (
            <div className="absolute left-0 top-[calc(100%+6px)] w-[180px] bg-white border border-[#DCE3EC] rounded-[9px] shadow-lg p-[5px] z-30">
              {IMPACT_PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setPeriod(p)
                    setOpenMenu(null)
                  }}
                  className={`w-full h-[36px] px-[10px] rounded-[5px] flex items-center justify-between text-[13px] ${
                    period === p
                      ? 'bg-[#EAF1FF] text-[#214DDB] font-bold'
                      : 'text-[#0F172A] font-medium hover:bg-[#F8FAFC]'
                  }`}
                >
                  <span>{p}</span>
                  {period === p && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {(period === 'Yearly' || period === 'Monthly') && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'year' ? null : 'year')}
              className="h-[32px] min-w-[84px] px-[10px] rounded-[6px] bg-white border border-[#CBD5E1] text-[13px] font-medium text-[#0F172A] inline-flex items-center justify-between gap-2 tabular-nums"
            >
              {year}
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
            </button>
            {openMenu === 'year' && (
              <div className="absolute left-0 top-[calc(100%+6px)] w-[140px] bg-white border border-[#DCE3EC] rounded-[9px] shadow-lg p-[5px] z-30">
                {selectableYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => {
                      setYear(y)
                      setOpenMenu(null)
                    }}
                    className={`w-full h-[36px] px-[10px] rounded-[5px] flex items-center justify-between text-[13px] ${
                      year === y
                        ? 'bg-[#EAF1FF] text-[#214DDB] font-bold'
                        : 'text-[#0F172A] font-medium hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span>{y}</span>
                    {year === y && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {period === 'Monthly' && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'month' ? null : 'month')}
              className="h-[32px] min-w-[155px] px-[10px] rounded-[6px] bg-white border border-[#CBD5E1] text-[13px] font-medium text-[#0F172A] inline-flex items-center justify-between gap-2"
            >
              {MONTH_NAMES[month]} {year}
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
            </button>
            {openMenu === 'month' && (
              <div className="absolute left-0 top-[calc(100%+6px)] w-[320px] max-w-[90vw] bg-white border border-[#DCE3EC] rounded-[9px] shadow-lg p-[6px] grid grid-cols-2 gap-[2px] z-30">
                {MONTH_NAMES.map((mName, idx) => (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => {
                      setYear(year)
                      setMonth(idx)
                      setOpenMenu(null)
                    }}
                    className={`h-[36px] px-[10px] rounded-[5px] flex items-center justify-between text-[12.5px] ${
                      month === idx
                        ? 'bg-[#EAF1FF] text-[#214DDB] font-bold'
                        : 'text-[#0F172A] font-medium hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span className="truncate">
                      {mName} {year}
                    </span>
                    {month === idx && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {period === 'Custom' ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="h-[32px] px-[10px] rounded-[6px] bg-white border border-[#CBD5E1] text-[13px] font-medium text-[#0F172A] inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
              <input
                type="date"
                aria-label="Custom start date"
                value={customStart}
                onChange={(e) => setCustom({ start: e.target.value, end: customEnd })}
                className="bg-transparent outline-none text-[12.5px] text-[#0F172A]"
              />
            </label>
            <span className="text-[#64748B] text-[12px]">→</span>
            <label className="h-[32px] px-[10px] rounded-[6px] bg-white border border-[#CBD5E1] text-[13px] font-medium text-[#0F172A] inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
              <input
                type="date"
                aria-label="Custom end date"
                value={customEnd}
                onChange={(e) => setCustom({ start: customStart, end: e.target.value })}
                className="bg-transparent outline-none text-[12.5px] text-[#0F172A]"
              />
            </label>
            <span className="text-[12px] font-medium text-[#475569]">(MYT)</span>
          </div>
        ) : (
          <span className="text-[13px] font-medium text-[#475569]">{rangeText}</span>
        )}

        {customError && (
          <div className="w-full mt-1 flex items-center gap-1.5 text-[12px] font-medium text-[#B91C1C]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{customError}</span>
          </div>
        )}
      </section>

      {/* Overview KPIs + Chart */}
      <section className="bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm p-[17px] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold text-[#0F172A]">{periodLabel} · Live Totals</h2>
            <p className="text-[13px] font-medium text-[#475569] mt-0.5">
              {rangeText} · {summary.trendGranularityLabel}
            </p>
          </div>
          <div className="flex items-center gap-4 text-[12px] font-medium text-[#0F172A]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-[11px] h-[11px] rounded-[2px] bg-[#214DDB] inline-block" />
              Diverted (kg)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-[11px] h-[11px] rounded-full bg-[#0F766E] inline-block" />
              CO₂ Saved (kg CO₂e)
            </span>
          </div>
        </div>

        <div className="bg-[#F8FAFC] border border-[#DCE3EC] rounded-[9px] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Total Diverted Mass</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {totalKg.toFixed(2)} kg
            </div>
            <div className="text-[12px] font-medium text-[#047857]">
              REUSED + CONFIRMED RECYCLED
            </div>
          </div>
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Estimated CO₂ Saved</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {co2Kg.toFixed(2)} kg
            </div>
            <div className="text-[12px] font-medium text-[#475569]">
              1.39 kg CO₂ / kg
            </div>
          </div>
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Confirmed Recycled</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {summary.recycled.kg.toFixed(2)} kg
            </div>
            <div className="text-[12px] font-medium text-[#475569]">
              {summary.recycled.confirmedBatchesCount} confirmed batch
              {summary.recycled.confirmedBatchesCount === 1 ? '' : 'es'}
            </div>
          </div>
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Finalized / Hazardous</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {totalItems}
            </div>
            <div className="text-[12px] font-medium text-[#B91C1C]">
              {summary.hazardousCount} hazardous item{summary.hazardousCount === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto pt-1">
          <div className="min-w-[540px] w-full">
            <ImpactComboSvg bars={trend} showPointLabels={trend.length <= 7} />
          </div>
        </div>
      </section>

      {/* Two Canonical Outcomes & 5 Materials */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[18px]">
        <section className="bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm p-[17px] space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[16px] font-bold text-[#0F172A]">
              5 Recyclable Materials ({periodLabel})
            </h3>
            <span className="text-[11.5px] font-medium text-[#475569] tabular-nums">
              % of Recycled kg ({summary.recycled.kg.toFixed(2)} kg)
            </span>
          </div>
          <div className="space-y-4 pt-1">
            {summary.materials.map((m) => {
              const barW = m.kg > 0 ? Math.max(4, (m.kg / maxMaterial) * 100) : 0
              return (
                <div
                  key={m.key}
                  className="grid grid-cols-[76px_1fr_132px] items-center gap-3 text-[13px] font-medium"
                >
                  <span className="text-[#0F172A]">{m.name}</span>
                  <div className="h-[13px] rounded-[7px] bg-[#EEF2F7] overflow-hidden">
                    <div
                      className="h-full rounded-[7px]"
                      style={{ width: `${barW}%`, background: m.color }}
                    />
                  </div>
                  <span className="text-[#475569] text-right tabular-nums whitespace-nowrap">
                    {m.kg.toFixed(2)} kg · {m.pctOfRecycled.toFixed(1)}%
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        <section className="bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm p-[17px] space-y-3">
          <h3 className="text-[16px] font-bold text-[#0F172A]">
            Canonical Outcomes ({periodLabel})
          </h3>
          <div className="flex flex-col sm:flex-row items-center gap-6 pt-1">
            <OutcomeDonutSvg
              reusedCount={summary.reused.count}
              recycledCount={summary.recycled.count}
            />
            <div className="flex-1 w-full space-y-3 text-[13px]">
              <div className="space-y-1.5 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
                <div className="flex items-center justify-between font-bold text-[#0F172A]">
                  <span className="inline-flex items-center gap-2">
                    <span className="w-[10px] h-[10px] rounded-[2px] bg-[#214DDB]" />
                    REUSED
                  </span>
                  <span className="tabular-nums">
                    {summary.reused.count} · {summary.reused.kg.toFixed(2)} kg (
                    {summary.reused.pctOfItems.toFixed(1)}%)
                  </span>
                </div>
                <div className="pl-5 text-[12px] text-slate-600 flex justify-between tabular-nums">
                  <span>Direct Reuse</span>
                  <span>
                    {summary.reused.directReuse.count} · {summary.reused.directReuse.kg.toFixed(2)} kg
                  </span>
                </div>
                <div className="pl-5 text-[12px] text-slate-600 flex justify-between tabular-nums">
                  <span>Repaired</span>
                  <span>
                    {summary.reused.repaired.count} · {summary.reused.repaired.kg.toFixed(2)} kg
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-orange-200 bg-orange-50/50 p-3 flex items-center justify-between font-bold text-[#0F172A]">
                <span className="inline-flex items-center gap-2">
                  <span className="w-[10px] h-[10px] rounded-[2px] bg-[#C25206]" />
                  RECYCLED
                </span>
                <span className="tabular-nums">
                  {summary.recycled.count} · {summary.recycled.kg.toFixed(2)} kg (
                  {summary.recycled.pctOfItems.toFixed(1)}%)
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 9 Categories & 3 Size Tiers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-[18px] items-stretch">
        <section className="lg:col-span-7 bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm flex flex-col overflow-hidden">
          <div className="px-[17px] py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-bold text-[#0F172A]">
                Breakdown by 9 Canonical Categories
              </h3>
              <p className="text-[12px] font-medium text-[#64748B] mt-0.5 tabular-nums">
                {activeCategoryCount} of {summary.categories.length} categories active in {periodLabel}
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] bg-[#F1F5F9] border border-[#E2E8F0] text-[12px] font-semibold text-[#334155] tabular-nums">
              {totalItems} item{totalItems === 1 ? '' : 's'} · {totalKg.toFixed(2)} kg
            </span>
          </div>

          <div className="px-[17px] py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] grid grid-cols-[minmax(120px,1.2fr)_54px_124px] sm:grid-cols-[minmax(120px,1.2fr)_minmax(80px,1fr)_54px_124px] items-center gap-3 text-[11.5px] font-semibold uppercase tracking-wide text-[#64748B]">
            <span>Category</span>
            <span className="hidden sm:block">Share</span>
            <span className="text-right">Items</span>
            <span className="text-right">Weight · %</span>
          </div>

          <div className="flex-1 divide-y divide-[#F1F5F9]">
            {summary.categories.map((row) => {
              const hasData = row.count > 0 || row.kg > 0
              const barW = row.kg > 0 ? Math.max(4, (row.kg / maxCategoryKg) * 100) : 0
              return (
                <div
                  key={row.category}
                  className={`px-[17px] py-2.5 grid grid-cols-[minmax(120px,1.2fr)_54px_124px] sm:grid-cols-[minmax(120px,1.2fr)_minmax(80px,1fr)_54px_124px] items-center gap-3 text-[13px] transition-colors ${
                    hasData ? 'hover:bg-[#F8FAFC]' : 'text-[#94A3B8]'
                  }`}
                >
                  <span
                    className={`truncate flex items-center gap-2 ${
                      hasData ? 'font-semibold text-[#0F172A]' : 'font-medium text-[#64748B]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        hasData ? 'bg-[#214DDB]' : 'bg-[#CBD5E1]'
                      }`}
                    />
                    <span className="truncate">{CATEGORY_LABELS[row.category]}</span>
                  </span>
                  <div className="hidden sm:block h-[9px] rounded-[5px] bg-[#EEF2F7] overflow-hidden">
                    <div
                      className="h-full rounded-[5px] bg-[#214DDB] transition-all"
                      style={{ width: `${barW}%` }}
                    />
                  </div>
                  <span
                    className={`text-right tabular-nums ${
                      hasData ? 'font-bold text-[#0F172A]' : 'text-[#94A3B8]'
                    }`}
                  >
                    {row.count}
                  </span>
                  <span className="text-right tabular-nums whitespace-nowrap">
                    <strong className={hasData ? 'text-[#0F172A]' : 'font-medium text-[#94A3B8]'}>
                      {row.kg.toFixed(2)} kg
                    </strong>
                    <span className="text-[11.5px] text-[#64748B] ml-1.5 inline-block w-[42px] text-right">
                      {row.pctOfTotalKg.toFixed(1)}%
                    </span>
                  </span>
                </div>
              )
            })}
          </div>

          <div className="px-[17px] py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between text-[12.5px] tabular-nums">
            <span className="font-semibold text-[#475569]">Total Finalized</span>
            <span className="font-bold text-[#0F172A]">
              {totalItems} item{totalItems === 1 ? '' : 's'} · {totalKg.toFixed(2)} kg (
              {totalKg > 0 ? '100.0%' : '0.0%'})
            </span>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm flex flex-col overflow-hidden">
          <div className="px-[17px] py-3.5 border-b border-[#E2E8F0]">
            <h3 className="text-[16px] font-bold text-[#0F172A]">
              Breakdown by 3 Size Tiers
            </h3>
            <p className="text-[12px] font-medium text-[#64748B] mt-0.5">
              Weight distribution across canonical intake dimensions
            </p>
          </div>

          <div className="flex-1 p-[17px] flex flex-col gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#64748B] tabular-nums">
                <span>Mass Proportion</span>
                <span>{totalKg.toFixed(2)} kg total</span>
              </div>
              <div className="h-[12px] rounded-[6px] bg-[#EEF2F7] overflow-hidden flex gap-px">
                {summary.sizes.map((tier) => {
                  if (tier.pctOfTotalKg <= 0) return null
                  return (
                    <div
                      key={tier.key}
                      title={`${tier.name}: ${tier.pctOfTotalKg.toFixed(1)}%`}
                      style={{ width: `${tier.pctOfTotalKg}%`, background: sizePalette[tier.key].color }}
                      className="h-full transition-all first:rounded-l-[6px] last:rounded-r-[6px]"
                    />
                  )
                })}
              </div>
            </div>

            <div className="space-y-2.5 flex-1">
              {summary.sizes.map((tier) => {
                const palette = sizePalette[tier.key]
                const hasData = tier.count > 0 || tier.kg > 0
                const barW = tier.kg > 0 ? Math.max(4, (tier.kg / maxSizeKg) * 100) : 0
                return (
                  <div
                    key={tier.key}
                    className={`rounded-lg border p-3 space-y-2 transition-colors ${
                      hasData ? `${palette.border} ${palette.tint}` : 'border-[#E2E8F0] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-[10px] h-[10px] rounded-[2px] shrink-0"
                          style={{ background: hasData ? palette.color : '#CBD5E1' }}
                        />
                        <span className="font-bold text-[#0F172A]">{tier.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/80 border border-[#E2E8F0] text-[11px] font-medium text-[#64748B] whitespace-nowrap">
                          {tier.dimensions}
                        </span>
                      </div>
                      <span className="text-right tabular-nums whitespace-nowrap">
                        <strong className={hasData ? 'text-[#0F172A]' : 'text-[#94A3B8]'}>
                          {tier.kg.toFixed(2)} kg
                        </strong>
                        <span className="text-[11.5px] text-[#64748B] ml-1.5">
                          ({tier.pctOfTotalKg.toFixed(1)}%)
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-[7px] rounded-full bg-white border border-[#E2E8F0]/80 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${barW}%`, background: palette.color }}
                        />
                      </div>
                      <span className="text-[11.5px] font-semibold text-[#475569] tabular-nums whitespace-nowrap w-[52px] text-right">
                        {tier.count} item{tier.count === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>

            <div
              className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
                summary.hazardousCount > 0
                  ? 'border-[#FECACA] bg-[#FEF2F2]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    summary.hazardousCount > 0
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-white border border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-[13px] font-bold ${
                      summary.hazardousCount > 0 ? 'text-[#991B1B]' : 'text-[#0F172A]'
                    }`}
                  >
                    Hazardous Items Processed
                  </div>
                  <div className="text-[11.5px] text-[#64748B]">
                    Fireproof containment · {hazardPct.toFixed(1)}% of finalized items
                  </div>
                </div>
              </div>
              <strong
                className={`text-[22px] font-extrabold tabular-nums shrink-0 ${
                  summary.hazardousCount > 0 ? 'text-[#B91C1C]' : 'text-[#475569]'
                }`}
              >
                {summary.hazardousCount}
              </strong>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
