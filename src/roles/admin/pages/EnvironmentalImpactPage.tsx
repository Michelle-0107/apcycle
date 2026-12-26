import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Check, ChevronDown, Download, ShieldAlert } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { categories } from '@/types'
import { units } from '@/lib/format'
import { CO2_FACTOR, MATERIAL_META, MONTH_NAMES, MONTH_SHORT } from '../components/adminMetrics'
import { buildRealReport, downloadReportCsv, SIZE_META } from '../components/reportUtils'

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
  bars: { label: string; kg: number; co2: number }[]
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
        <g key={p.label}>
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
              {p.kg.toFixed(1)} kg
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
        <g key={`dot-${p.label}`}>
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
              {p.co2.toFixed(1)} kg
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

export function EnvironmentalImpactPage({ go }: { go?: (page: string) => void }) {
  const { data } = useWorkspace()
  const nowYear = new Date(Date.now() + 8 * 3600_000).getUTCFullYear()
  const nowMonth = new Date(Date.now() + 8 * 3600_000).getUTCMonth()
  const [period, setPeriod] = useState<'Monthly' | 'Yearly' | 'Custom'>('Yearly')
  const [year, setYear] = useState(nowYear)
  const [month, setMonth] = useState(nowMonth)
  const [customStart, setCustomStart] = useState(`${nowYear}-01-01`)
  const [customEnd, setCustomEnd] = useState(`${nowYear}-12-31`)
  const [openMenu, setOpenMenu] = useState<'period' | 'year' | 'month' | null>(null)
  const barRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpenMenu(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const summary = useMemo(
    () =>
      buildRealReport(
        data.items,
        period,
        year,
        month,
        customStart,
        customEnd,
        MONTH_SHORT,
        data.batches,
      ),
    [data.items, data.batches, period, year, month, customStart, customEnd],
  )

  const { report, totalItems, totalKg, rangeText, periodLabel, bars } = summary
  const materialTotal =
    MATERIAL_META.reduce((acc, m) => acc + units(report.materials[m.key]), 0) / 100
  const maxMaterial = Math.max(
    ...MATERIAL_META.map((m) => report.materials[m.key]),
    0.01,
  )
  const activeBatchIds = new Set(
    summary.filteredItems
      .filter((i) => i.status === 'RECYCLED' && i.batchId)
      .map((i) => i.batchId!),
  )
  const confirmedBatchesCount = data.batches.filter((b) => {
    if (b.status !== 'CONFIRMED') return false
    if (activeBatchIds.has(b.id)) return true
    if (summary.window && (b.itemSnapshots?.length ?? b.items.length) === 0) {
      const ts = Date.parse(b.submittedAt || b.receipt.createdAt)
      return Number.isFinite(ts) && ts >= summary.window.start && ts < summary.window.endExclusive
    }
    return false
  }).length
  const selectableYears = Array.from(
    { length: Math.max(3, nowYear - 2023 + 1) },
    (_, i) => nowYear - i,
  )
  const reusedPct = totalItems > 0 ? Math.round((report.REUSED.count / totalItems) * 100) : 0
  const maxCategoryKg = Math.max(...categories.map((c) => report.categories[c].kg), 0.01)
  const activeCategoryCount = categories.filter(
    (c) => report.categories[c].count > 0 || report.categories[c].kg > 0,
  ).length
  const maxSizeKg = Math.max(...SIZE_META.map((s) => report.sizes[s.key].kg), 0.01)
  const sizePalette: Record<(typeof SIZE_META)[number]['key'], { color: string; tint: string; border: string; name: string; dim: string }> = {
    SMALL: { color: '#0F766E', tint: 'bg-teal-50/60', border: 'border-teal-200/80', name: 'Small', dim: '≤ 10 × 10 cm' },
    MEDIUM: { color: '#214DDB', tint: 'bg-blue-50/60', border: 'border-blue-200/80', name: 'Medium', dim: '≤ 30 × 30 cm' },
    LARGE: { color: '#C25206', tint: 'bg-orange-50/60', border: 'border-orange-200/80', name: 'Large', dim: '> 30 × 30 cm' },
  }
  const hazardPct = totalItems > 0 ? (report.hazardousCount / totalItems) * 100 : 0
  const recycledPct = totalItems > 0 ? 100 - reusedPct : 0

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
          <button
            type="button"
            onClick={() => downloadReportCsv(summary)}
            className="h-[34px] px-[12px] rounded-[6px] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[13px] font-semibold text-[#0F172A] inline-flex items-center gap-[7px] transition whitespace-nowrap"
          >
            <Download className="w-[14px] h-[14px]" />
            Export CSV
          </button>
          {go && (
            <button
              type="button"
              onClick={() => go('Reports & Export')}
              className="h-[34px] px-[12px] rounded-[6px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold transition whitespace-nowrap"
            >
              Open Reports &amp; PDF
            </button>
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
            className="h-[32px] min-w-[98px] px-[10px] rounded-[6px] bg-white border border-[#CBD5E1] text-[13px] font-medium text-[#0F172A] inline-flex items-center justify-between gap-2"
          >
            {period}
            <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
          </button>
          {openMenu === 'period' && (
            <div className="absolute left-0 top-[calc(100%+6px)] w-[180px] bg-white border border-[#DCE3EC] rounded-[9px] shadow-lg p-[5px] z-30">
              {(['Yearly', 'Monthly', 'Custom'] as const).map((p) => (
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
                  {period === p && <Check className="w-3.5 h-3.5" />}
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
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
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
                    {year === y && <Check className="w-3.5 h-3.5" />}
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
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
            </button>
            {openMenu === 'month' && (
              <div className="absolute left-0 top-[calc(100%+6px)] w-[320px] max-w-[90vw] bg-white border border-[#DCE3EC] rounded-[9px] shadow-lg p-[6px] grid grid-cols-2 gap-[2px] z-30">
                {MONTH_NAMES.map((mName, idx) => (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => {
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
                    {month === idx && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {period === 'Custom' ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="h-[32px] px-[10px] rounded-[6px] bg-white border border-[#CBD5E1] text-[13px] font-medium text-[#0F172A] inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="bg-transparent outline-none text-[12.5px] text-[#0F172A]"
              />
            </label>
            <span className="text-[#64748B] text-[12px]">→</span>
            <label className="h-[32px] px-[10px] rounded-[6px] bg-white border border-[#CBD5E1] text-[13px] font-medium text-[#0F172A] inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="bg-transparent outline-none text-[12.5px] text-[#0F172A]"
              />
            </label>
            <span className="text-[12px] font-medium text-[#475569]">(MYT)</span>
          </div>
        ) : (
          <span className="text-[13px] font-medium text-[#475569]">{rangeText}</span>
        )}
      </section>

      {/* Overview KPIs + Chart */}
      <section className="bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm p-[17px] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold text-[#0F172A]">{periodLabel} · Live Totals</h2>
            <p className="text-[13px] font-medium text-[#475569] mt-0.5">{rangeText}</p>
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
              {report.co2Kg.toFixed(2)} kg
            </div>
            <div className="text-[12px] font-medium text-[#475569]">
              1.39 kg CO₂ / kg
            </div>
          </div>
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Confirmed Recycled</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {report.RECYCLED.kg.toFixed(2)} kg
            </div>
            <div className="text-[12px] font-medium text-[#475569]">
              {confirmedBatchesCount} confirmed batch{confirmedBatchesCount === 1 ? '' : 'es'}
            </div>
          </div>
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Finalized / Hazardous</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {totalItems}
            </div>
            <div className="text-[12px] font-medium text-[#B91C1C]">
              {report.hazardousCount} hazardous item{report.hazardousCount === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto pt-1">
          <div className="min-w-[540px] w-full">
            <ImpactComboSvg bars={bars} showPointLabels={period !== 'Yearly'} />
          </div>
        </div>
      </section>

      {/* Two Canonical Outcomes & 5 Materials */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[18px]">
        <section className="bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm p-[17px] space-y-4">
          <h3 className="text-[16px] font-bold text-[#0F172A]">
            5 Recyclable Materials ({periodLabel})
          </h3>
          <div className="space-y-4 pt-1">
            {MATERIAL_META.map((m) => {
              const val = report.materials[m.key]
              const pct = materialTotal > 0 ? (val / materialTotal) * 100 : 0
              const barW = val > 0 ? Math.max(4, (val / maxMaterial) * 100) : 0
              return (
                <div
                  key={m.key}
                  className="grid grid-cols-[76px_1fr_114px] items-center gap-3 text-[13px] font-medium"
                >
                  <span className="text-[#0F172A]">{m.name}</span>
                  <div className="h-[13px] rounded-[7px] bg-[#EEF2F7] overflow-hidden">
                    <div
                      className="h-full rounded-[7px]"
                      style={{ width: `${barW}%`, background: m.color }}
                    />
                  </div>
                  <span className="text-[#475569] text-right tabular-nums whitespace-nowrap">
                    {val.toFixed(2)} kg · {pct.toFixed(1)}%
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
              reusedCount={report.REUSED.count}
              recycledCount={report.RECYCLED.count}
            />
            <div className="flex-1 w-full space-y-3 text-[13px]">
              <div className="space-y-1.5 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
                <div className="flex items-center justify-between font-bold text-[#0F172A]">
                  <span className="inline-flex items-center gap-2">
                    <span className="w-[10px] h-[10px] rounded-[2px] bg-[#214DDB]" />
                    REUSED
                  </span>
                  <span className="tabular-nums">
                    {report.REUSED.count} · {report.REUSED.kg.toFixed(2)} kg ({reusedPct}%)
                  </span>
                </div>
                <div className="pl-5 text-[12px] text-slate-600 flex justify-between tabular-nums">
                  <span>Direct Reuse</span>
                  <span>
                    {report.REUSED.directReuse.count} · {report.REUSED.directReuse.kg.toFixed(2)} kg
                  </span>
                </div>
                <div className="pl-5 text-[12px] text-slate-600 flex justify-between tabular-nums">
                  <span>Repaired to Reuse</span>
                  <span>
                    {report.REUSED.repaired.count} · {report.REUSED.repaired.kg.toFixed(2)} kg
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-orange-200 bg-orange-50/50 p-3 flex items-center justify-between font-bold text-[#0F172A]">
                <span className="inline-flex items-center gap-2">
                  <span className="w-[10px] h-[10px] rounded-[2px] bg-[#C25206]" />
                  RECYCLED
                </span>
                <span className="tabular-nums">
                  {report.RECYCLED.count} · {report.RECYCLED.kg.toFixed(2)} kg ({recycledPct}%)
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
                {activeCategoryCount} of {categories.length} categories active in {periodLabel}
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] bg-[#F1F5F9] border border-[#E2E8F0] text-[12px] font-semibold text-[#334155] tabular-nums">
              {totalItems} item{totalItems === 1 ? '' : 's'} · {totalKg.toFixed(2)} kg
            </span>
          </div>

          <div className="px-[17px] py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] grid grid-cols-[minmax(120px,1.2fr)_54px_110px] sm:grid-cols-[minmax(120px,1.2fr)_minmax(80px,1fr)_54px_110px] items-center gap-3 text-[11.5px] font-semibold uppercase tracking-wide text-[#64748B]">
            <span>Category</span>
            <span className="hidden sm:block">Share</span>
            <span className="text-right">Items</span>
            <span className="text-right">Weight · %</span>
          </div>

          <div className="flex-1 divide-y divide-[#F1F5F9]">
            {categories.map((c) => {
              const row = report.categories[c]
              const hasData = row.count > 0 || row.kg > 0
              const pct = totalKg > 0 ? (row.kg / totalKg) * 100 : 0
              const barW = row.kg > 0 ? Math.max(4, (row.kg / maxCategoryKg) * 100) : 0
              return (
                <div
                  key={c}
                  className={`px-[17px] py-2.5 grid grid-cols-[minmax(120px,1.2fr)_54px_110px] sm:grid-cols-[minmax(120px,1.2fr)_minmax(80px,1fr)_54px_110px] items-center gap-3 text-[13px] transition-colors ${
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
                    <span className="truncate">{c}</span>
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
                    <span className="text-[11.5px] text-[#64748B] ml-1.5 inline-block w-[38px] text-right">
                      {pct.toFixed(0)}%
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
              {totalKg > 0 ? '100%' : '0%'})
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
            {/* Stacked proportion bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#64748B] tabular-nums">
                <span>Mass Proportion</span>
                <span>{totalKg.toFixed(2)} kg total</span>
              </div>
              <div className="h-[12px] rounded-[6px] bg-[#EEF2F7] overflow-hidden flex gap-px">
                {SIZE_META.map((s) => {
                  const pct = totalKg > 0 ? (report.sizes[s.key].kg / totalKg) * 100 : 0
                  if (pct <= 0) return null
                  return (
                    <div
                      key={s.key}
                      title={`${sizePalette[s.key].name}: ${pct.toFixed(1)}%`}
                      style={{ width: `${pct}%`, background: sizePalette[s.key].color }}
                      className="h-full transition-all first:rounded-l-[6px] last:rounded-r-[6px]"
                    />
                  )
                })}
              </div>
            </div>

            {/* 3 Tier Cards matching Outcome cards above */}
            <div className="space-y-2.5 flex-1">
              {SIZE_META.map((s) => {
                const meta = sizePalette[s.key]
                const tier = report.sizes[s.key]
                const hasData = tier.count > 0 || tier.kg > 0
                const pct = totalKg > 0 ? (tier.kg / totalKg) * 100 : 0
                const barW = tier.kg > 0 ? Math.max(4, (tier.kg / maxSizeKg) * 100) : 0
                return (
                  <div
                    key={s.key}
                    className={`rounded-lg border p-3 space-y-2 transition-colors ${
                      hasData ? `${meta.border} ${meta.tint}` : 'border-[#E2E8F0] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-[10px] h-[10px] rounded-[2px] shrink-0"
                          style={{ background: hasData ? meta.color : '#CBD5E1' }}
                        />
                        <span className="font-bold text-[#0F172A]">{meta.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/80 border border-[#E2E8F0] text-[11px] font-medium text-[#64748B] whitespace-nowrap">
                          {meta.dim}
                        </span>
                      </div>
                      <span className="text-right tabular-nums whitespace-nowrap">
                        <strong className={hasData ? 'text-[#0F172A]' : 'text-[#94A3B8]'}>
                          {tier.kg.toFixed(2)} kg
                        </strong>
                        <span className="text-[11.5px] text-[#64748B] ml-1.5">
                          ({pct.toFixed(0)}%)
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-[7px] rounded-full bg-white border border-[#E2E8F0]/80 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${barW}%`, background: meta.color }}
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

            {/* Hazardous Summary Card */}
            <div
              className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
                report.hazardousCount > 0
                  ? 'border-[#FECACA] bg-[#FEF2F2]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    report.hazardousCount > 0
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-white border border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-[13px] font-bold ${
                      report.hazardousCount > 0 ? 'text-[#991B1B]' : 'text-[#0F172A]'
                    }`}
                  >
                    Hazardous Items Processed
                  </div>
                  <div className="text-[11.5px] text-[#64748B]">
                    Fireproof containment · {hazardPct.toFixed(0)}% of finalized items
                  </div>
                </div>
              </div>
              <strong
                className={`text-[22px] font-extrabold tabular-nums shrink-0 ${
                  report.hazardousCount > 0 ? 'text-[#B91C1C]' : 'text-[#475569]'
                }`}
              >
                {report.hazardousCount}
              </strong>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
