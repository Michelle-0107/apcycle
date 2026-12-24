import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Check, ChevronDown, Download } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import {
  CO2_FACTOR,
  MONTH_NAMES,
  MONTH_SHORT,
  computeMaterialTotals,
  mytDateParts,
  sumItemWeight,
} from '../components/adminMetrics'

type PeriodMode = 'Yearly' | 'Monthly' | 'Custom'

interface BarPoint {
  label: string
  kg: number
  co2: number
}

function niceScale(maxVal: number) {
  const safe = Math.max(maxVal, 4)
  const step = Math.ceil(safe / 4 / 2) * 2
  const yMax = Math.max(step * 4, 8)
  const ticks = [0, step, step * 2, step * 3, yMax]
  return { yMax, ticks }
}

function ImpactComboSvg({ bars, showPointLabels }: { bars: BarPoint[]; showPointLabels: boolean }) {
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

function ImpactDonutSvg({
  outcomes,
  totalLabel,
}: {
  outcomes: { name: string; count: number; pct: number; color: string }[]
  totalLabel: string
}) {
  const size = 152
  const cx = 76
  const cy = 76
  const outerR = 68
  const innerR = 46
  const total = outcomes.reduce((s, o) => s + o.count, 0) || 1
  let cursor = -Math.PI / 2

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={150} height={150} className="shrink-0 block">
      {outcomes.map((o) => {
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
      })}
      <text
        x={cx}
        y={cy - 1}
        textAnchor="middle"
        fontSize={21}
        fontWeight={700}
        fill="#0F172A"
      >
        {totalLabel}
      </text>
      <text
        x={cx}
        y={cy + 18}
        textAnchor="middle"
        fontSize={13}
        fontWeight={500}
        fill="#475569"
      >
        items
      </text>
    </svg>
  )
}

export function EnvironmentalImpactPage({ go }: { go?: (page: string) => void }) {
  const { data } = useWorkspace()
  const [period, setPeriod] = useState<PeriodMode>('Yearly')
  const [year, setYear] = useState(2026)
  const [month, setMonth] = useState(10) // November (0-indexed)
  const [customStart, setCustomStart] = useState('2026-10-01')
  const [customEnd, setCustomEnd] = useState('2026-12-31')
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
    const matchesPeriod = (isoStr: string) => {
      const p = mytDateParts(isoStr)
      if (period === 'Yearly') return p.year === year
      if (period === 'Monthly') return p.year === year && p.month === month
      return p.ymd >= customStart && p.ymd <= customEnd
    }

    const filteredItems = data.items.filter((i) => matchesPeriod(i.createdAt))
    const reused = filteredItems.filter((i) => i.status === 'REUSED')
    const recycled = filteredItems.filter((i) => i.status === 'RECYCLED')
    const inLab = filteredItems.filter(
      (i) => i.status !== 'REUSED' && i.status !== 'RECYCLED',
    )
    const diverted = [...reused, ...recycled]
    const divertedKg = sumItemWeight(diverted)
    const recycledKg = sumItemWeight(recycled)
    const co2Kg = divertedKg * CO2_FACTOR
    const periodConfirmedBatches = data.batches.filter(
      (b) =>
        b.status === 'CONFIRMED' &&
        b.items.some((id) => recycled.some((i) => i.id === id)),
    ).length
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

    // Build chart bars
    let bars: BarPoint[] = []
    if (period === 'Yearly') {
      bars = MONTH_SHORT.map((lbl, idx) => {
        const kg = sumItemWeight(
          diverted.filter((i) => mytDateParts(i.createdAt).month === idx),
        )
        return { label: lbl, kg: Number(kg.toFixed(2)), co2: Number((kg * CO2_FACTOR).toFixed(1)) }
      })
    } else if (period === 'Monthly') {
      const wkRanges = [
        { label: `W1 (01–07 ${MONTH_SHORT[month]})`, from: 1, to: 7 },
        { label: `W2 (08–14 ${MONTH_SHORT[month]})`, from: 8, to: 14 },
        { label: `W3 (15–21 ${MONTH_SHORT[month]})`, from: 15, to: 21 },
        { label: `W4 (22–${lastDay} ${MONTH_SHORT[month]})`, from: 22, to: lastDay },
      ]
      bars = wkRanges.map((w) => {
        const kg = sumItemWeight(
          diverted.filter((i) => {
            const d = mytDateParts(i.createdAt).day
            return d >= w.from && d <= w.to
          }),
        )
        return { label: w.label, kg: Number(kg.toFixed(2)), co2: Number((kg * CO2_FACTOR).toFixed(1)) }
      })
    } else {
      const monthBuckets = new Map<string, number>()
      for (const i of diverted) {
        const p = mytDateParts(i.createdAt)
        const key = `${MONTH_SHORT[p.month]} ${p.year}`
        monthBuckets.set(key, (monthBuckets.get(key) ?? 0) + (i.actualWeightKg ?? i.initialWeightKg ?? 0))
      }
      bars =
        monthBuckets.size > 0
          ? Array.from(monthBuckets.entries()).map(([label, kg]) => ({
              label,
              kg: Number(kg.toFixed(2)),
              co2: Number((kg * CO2_FACTOR).toFixed(1)),
            }))
          : [{ label: `${customStart} → ${customEnd}`, kg: 0, co2: 0 }]
    }

    const materialStats = computeMaterialTotals(recycled)
    const rejectedCount = period === 'Yearly' ? data.rejections.length : data.rejections.length > 0 ? 1 : 0
    const outcomeTotal = reused.length + recycled.length + inLab.length + rejectedCount
    const denom = Math.max(outcomeTotal, 1)
    const outcomes = [
      {
        name: 'Reused',
        count: reused.length,
        pct: Math.round((reused.length / denom) * 100),
        color: '#214DDB',
      },
      {
        name: 'Recycled',
        count: recycled.length,
        pct: Math.round((recycled.length / denom) * 100),
        color: '#C25206',
      },
      {
        name: 'In Lab',
        count: inLab.length,
        pct: Math.round((inLab.length / denom) * 100),
        color: '#0F766E',
      },
      {
        name: 'Rejected',
        count: rejectedCount,
        pct: Math.round((rejectedCount / denom) * 100),
        color: '#64748B',
      },
    ]

    const title =
      period === 'Yearly'
        ? 'Annual Environmental Impact & Overview'
        : period === 'Monthly'
          ? 'Monthly Environmental Impact & Overview'
          : 'Custom Environmental Impact & Overview'

    const shortLabel =
      period === 'Yearly'
        ? String(year)
        : period === 'Monthly'
          ? `${MONTH_SHORT[month]} ${year}`
          : 'Custom Range'

    const rangeText =
      period === 'Yearly'
        ? `01 Jan – 31 Dec ${year} (MYT)`
        : period === 'Monthly'
          ? `01 ${MONTH_SHORT[month]} – ${lastDay} ${MONTH_SHORT[month]} ${year} (MYT)`
          : `${customStart} → ${customEnd} (MYT)`

    return {
      title,
      shortLabel,
      rangeText,
      divertedKg,
      recycledKg,
      co2Kg,
      periodConfirmedBatches,
      finalizedCount: diverted.length,
      inLabCount: inLab.length,
      bars,
      materialStats,
      outcomes,
      outcomeTotal,
    }
  }, [data, period, year, month, customStart, customEnd])

  return (
    <div className="space-y-[16px] max-w-[1156px]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h1 className="text-[21px] sm:text-[24px] font-bold text-[#0F172A] tracking-tight">
            Environmental Impact
          </h1>
          <span className="px-[9px] py-[4px] rounded-[5px] bg-[#E8EEF5] text-[#475569] text-[12px] font-semibold whitespace-nowrap">
            CO₂ Factor v3.4 · 1.39 kg/kg
          </span>
        </div>
        <button
          type="button"
          onClick={() => go?.('Reports & Export')}
          className="h-[34px] px-[12px] rounded-[6px] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[13px] font-semibold text-[#0F172A] inline-flex items-center gap-[7px] transition whitespace-nowrap"
        >
          <Download className="w-[14px] h-[14px]" />
          Export Data
        </button>
      </div>

      {/* Report Period Bar */}
      <section
        ref={barRef}
        className="relative bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm px-[15px] py-[11px] flex flex-wrap items-center gap-[12px]"
      >
        <span className="text-[13px] font-semibold text-[#0F172A]">Report Period</span>
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'period' ? null : 'period')}
            className={`h-[32px] min-w-[98px] px-[10px] rounded-[6px] bg-white border ${
              openMenu === 'period' ? 'border-[#214DDB]' : 'border-[#CBD5E1]'
            } text-[13px] font-medium text-[#0F172A] inline-flex items-center justify-between gap-2`}
          >
            {period}
            <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
          </button>
          {openMenu === 'period' && (
            <div className="absolute left-0 top-[calc(100%+6px)] w-[180px] bg-white border border-[#DCE3EC] rounded-[9px] shadow-popover p-[5px] z-30 ap-pop-in">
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

        {period === 'Yearly' && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'year' ? null : 'year')}
              className={`h-[32px] min-w-[84px] px-[10px] rounded-[6px] bg-white border ${
                openMenu === 'year' ? 'border-[#214DDB]' : 'border-[#CBD5E1]'
              } text-[13px] font-medium text-[#0F172A] inline-flex items-center justify-between gap-2 tabular-nums`}
            >
              {year}
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
            </button>
            {openMenu === 'year' && (
              <div className="absolute left-0 top-[calc(100%+6px)] w-[150px] bg-white border border-[#DCE3EC] rounded-[9px] shadow-popover p-[5px] z-30 ap-pop-in">
                {[2026, 2025, 2024].map((y) => (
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
              className={`h-[32px] min-w-[155px] px-[10px] rounded-[6px] bg-white border ${
                openMenu === 'month' ? 'border-[#214DDB]' : 'border-[#CBD5E1]'
              } text-[13px] font-medium text-[#0F172A] inline-flex items-center justify-between gap-2`}
            >
              {MONTH_NAMES[month]} {year}
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
            </button>
            {openMenu === 'month' && (
              <div className="absolute left-0 top-[calc(100%+6px)] w-[320px] max-w-[90vw] bg-white border border-[#DCE3EC] rounded-[9px] shadow-popover p-[6px] grid grid-cols-2 gap-[2px] z-30 ap-pop-in">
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
          <span className="text-[13px] font-medium text-[#475569]">{computed.rangeText}</span>
        )}
      </section>

      {/* Overview Card */}
      <section className="bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm p-[17px] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold text-[#0F172A]">{computed.title}</h2>
            <p className="text-[13px] font-medium text-[#475569] mt-0.5">{computed.rangeText}</p>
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

        {/* Embedded 4 KPI Strip */}
        <div className="bg-[#F8FAFC] border border-[#DCE3EC] rounded-[9px] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Total Diverted Mass</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {computed.divertedKg.toFixed(2)} kg
            </div>
            <div className="text-[12px] font-medium text-[#047857]">
              Confirmed reuse + recycling
            </div>
          </div>
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Estimated CO₂ Saved</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {computed.co2Kg.toFixed(1)} kg
            </div>
            <div className="text-[12px] font-medium text-[#475569]">
              Factor v3.4 (1.39 kg/kg)
            </div>
          </div>
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Confirmed Recycled Mass</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {computed.recycledKg.toFixed(2)} kg
            </div>
            <div className="text-[12px] font-medium text-[#475569]">
              {computed.periodConfirmedBatches} confirmed{' '}
              {computed.periodConfirmedBatches === 1 ? 'batch' : 'batches'}
            </div>
          </div>
          <div className="p-[14px_16px] space-y-1">
            <div className="text-[13px] font-medium text-[#475569]">Finalized Items</div>
            <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
              {computed.finalizedCount}
            </div>
            <div className="text-[12px] font-medium text-[#475569]">
              {computed.inLabCount} currently active in lab
            </div>
          </div>
        </div>

        {/* Combo Bar + Line Chart */}
        <div className="overflow-x-auto nice-scroll pt-1">
          <div className="min-w-[540px] w-full">
            <ImpactComboSvg bars={computed.bars} showPointLabels={period !== 'Yearly'} />
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[18px]">
        {/* Sorted Weight by Material (all 5 v1.2 materials) */}
        <section className="bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm p-[17px] space-y-4">
          <h3 className="text-[16px] font-bold text-[#0F172A]">
            Sorted Weight by Material ({computed.shortLabel})
          </h3>
          <div className="space-y-4 pt-1">
            {computed.materialStats.rows.map((row) => (
              <div
                key={row.key}
                className="grid grid-cols-[76px_1fr_114px] items-center gap-3 text-[13px] font-medium"
              >
                <span className="text-[#0F172A]">{row.name}</span>
                <div className="h-[13px] rounded-[7px] bg-[#EEF2F7] overflow-hidden">
                  <div
                    className="h-full rounded-[7px]"
                    style={{ width: `${row.bar}%`, background: row.color }}
                  />
                </div>
                <span className="text-[#475569] text-right tabular-nums whitespace-nowrap">
                  {row.kgText} · {row.pctText}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Finalized Items by Outcome */}
        <section className="bg-white border border-[#DCE3EC] rounded-[9px] shadow-sm p-[17px] space-y-3">
          <h3 className="text-[16px] font-bold text-[#0F172A]">
            Finalized Items by Outcome ({computed.shortLabel})
          </h3>
          <div className="flex flex-col sm:flex-row items-center gap-6 pt-1">
            <ImpactDonutSvg
              outcomes={computed.outcomes}
              totalLabel={String(computed.outcomeTotal)}
            />
            <div className="flex-1 w-full space-y-3">
              {computed.outcomes.map((o) => (
                <div
                  key={o.name}
                  className="flex items-center justify-between gap-2 text-[13px] font-medium"
                >
                  <span className="inline-flex items-center gap-2 text-[#0F172A]">
                    <span
                      className="w-[10px] h-[10px] rounded-[2px] shrink-0"
                      style={{ background: o.color }}
                    />
                    {o.name}
                  </span>
                  <span className="text-[#475569] tabular-nums whitespace-nowrap">
                    {o.count} · {o.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Attribution Scope Callout */}
      <section className="relative bg-[#EEF3F9] rounded-[7px] overflow-hidden flex items-start gap-3 px-[14px] py-[14px] pl-[18px]">
        <div className="absolute left-0 top-0 bottom-0 w-[4px] bg-[#214DDB]" />
        <span className="w-[17px] h-[17px] rounded-full border border-[#214DDB] text-[#214DDB] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
          i
        </span>
        <p className="text-[13px] font-medium text-[#0F172A] leading-[21px]">
          Public totals cover campus-wide diverted mass, CO₂ saved and finalized items. Campus
          users see their own impact, tier and eco-badges. Historical totals use the factor in
          effect at the time. Recycled items count only after an admin confirms the batch.
        </p>
      </section>
    </div>
  )
}
