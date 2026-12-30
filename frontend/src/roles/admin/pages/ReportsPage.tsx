import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  Minus,
  Plus,
  Printer,
  ShieldAlert,
  X,
} from 'lucide-react'
import '@/shared/components/print.css'
import { BatchSnapshotError } from '@/lib/reporting'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import type { CreateReportExportInput, ReportExportRecord } from '@/types'
import { ReportExportHistory } from '../components/ReportExportHistory'
import { CO2_FACTOR } from '../components/adminMetrics'
import {
  RPT_MONTH_NAMES,
  RPT_MONTH_SHORT,
  RPT_PERIOD_META,
  RPT_WEEKDAYS,
  buildValidatedReportSummary,
  getMytClockParts,
  getReportDataBounds,
  getRptSimToday,
  resolveReportItems,
  rptAddDays,
  rptComputeNiceMax,
  rptFormatShortDisplay,
  rptFormatYMD,
  rptGetMonday,
  rptPad2,
  rptParseYMD,
  rptSameDay,
  validateCustomDateRange,
  type ReportPeriod,
  type ReportPeriodSelection,
  type TrendBucket,
  savedReport,
  type DisplayReport,
} from '../components/reportUtils'

function TrendAreaSvg({
  trend,
  onHover,
  onLeave,
  height = 164,
  gradientId = 'rptSvgTrendGrad',
}: {
  trend: readonly TrendBucket[]
  onHover?: (e: React.MouseEvent, text: string) => void
  onLeave?: () => void
  height?: number
  gradientId?: string
}) {
  if (!trend.length) return null
  const W = 520
  const H = height
  const m = { top: 14, right: 16, bottom: 26, left: 40 }
  const iw = W - m.left - m.right
  const ih = H - m.top - m.bottom
  const maxVal = rptComputeNiceMax(Math.max(...trend.map((d) => d.kg), 1))
  const pts = trend.map((d, i) => ({
    ...d,
    x: m.left + (trend.length === 1 ? iw / 2 : (i / (trend.length - 1)) * iw),
    y: m.top + ih - (d.kg / maxVal) * ih,
  }))
  const lineD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ')
  const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${(m.top + ih).toFixed(1)} L${pts[0].x.toFixed(1)},${(m.top + ih).toFixed(1)} Z`
  const labelStride = trend.length > 12 ? Math.ceil(trend.length / 8) : 1

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto block"
      role="img"
      aria-label="Diverted weight trend"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#214DDB" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#214DDB" stopOpacity="0.01" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((i) => {
        const v = (maxVal / 4) * i
        const y = m.top + ih - (v / maxVal) * ih
        return (
          <g key={i}>
            <line
              x1={m.left}
              y1={y}
              x2={W - m.right}
              y2={y}
              stroke="#E2E8F0"
              strokeWidth={1}
              strokeDasharray={i === 0 ? undefined : '3,3'}
            />
            <text x={m.left - 8} y={y + 3.5} textAnchor="end" fontSize={10} fill="#64748B">
              {v.toFixed(0)}
            </text>
          </g>
        )
      })}
      <path d={areaD} fill={`url(#${gradientId})`} />
      <path
        d={lineD}
        fill="none"
        stroke="#214DDB"
        strokeWidth={2.2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {pts.map((p, idx) => (
        <g key={p.key}>
          <circle
            cx={p.x}
            cy={p.y}
            r={3.8}
            fill="#FFFFFF"
            stroke="#214DDB"
            strokeWidth={2}
            className={onHover ? 'cursor-pointer' : undefined}
            onMouseMove={
              onHover
                ? (e) =>
                    onHover(
                      e,
                      `${p.range}\n${p.kg.toFixed(2)} kg diverted · ${p.co2.toFixed(2)} kg CO₂e saved (${p.items} item${p.items === 1 ? '' : 's'})`,
                    )
                : undefined
            }
            onMouseLeave={onLeave}
          />
          {(idx % labelStride === 0 || idx === pts.length - 1) && (
            <text
              x={p.x}
              y={H - 6}
              textAnchor="middle"
              fontSize={9.5}
              fill="#475569"
              fontWeight={500}
            >
              {p.label}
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
  size = 128,
}: {
  reusedCount: number
  recycledCount: number
  size?: number
}) {
  const cx = 64
  const cy = 64
  const oR = 56
  const iR = 38
  const total = reusedCount + recycledCount
  const slices = [
    { name: 'REUSED', count: reusedCount, color: '#214DDB' },
    { name: 'RECYCLED', count: recycledCount, color: '#C25206' },
  ]
  let cursor = -Math.PI / 2

  return (
    <svg viewBox="0 0 128 128" width={size} height={size} className="block shrink-0">
      {total === 0 ? (
        <circle
          cx={cx}
          cy={cy}
          r={(oR + iR) / 2}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={oR - iR}
        />
      ) : (
        slices.map((o) => {
          if (o.count <= 0) return null
          const a = (o.count / total) * Math.PI * 2
          if (a >= Math.PI * 2 - 0.001) {
            return (
              <circle
                key={o.name}
                cx={cx}
                cy={cy}
                r={(oR + iR) / 2}
                fill="none"
                stroke={o.color}
                strokeWidth={oR - iR}
              />
            )
          }
          const s = cursor + 0.02
          const e = cursor + Math.max(a - 0.02, 0.02)
          cursor += a
          const p1 = { x: cx + oR * Math.cos(s), y: cy + oR * Math.sin(s) }
          const p2 = { x: cx + oR * Math.cos(e), y: cy + oR * Math.sin(e) }
          const p3 = { x: cx + iR * Math.cos(e), y: cy + iR * Math.sin(e) }
          const p4 = { x: cx + iR * Math.cos(s), y: cy + iR * Math.sin(s) }
          const lg = e - s > Math.PI ? 1 : 0
          const d = `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${oR} ${oR} 0 ${lg} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} A ${iR} ${iR} 0 ${lg} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`
          return <path key={o.name} d={d} fill={o.color} />
        })
      )}
      <text x={cx} y={cy - 1} textAnchor="middle" fontSize={20} fontWeight={800} fill="#0F172A">
        {total}
      </text>
      <text x={cx} y={cy + 14} textAnchor="middle" fontSize={10} fontWeight={500} fill="#475569">
        Finalized
      </text>
    </svg>
  )
}

const A4_PREVIEW_WIDTH = 794
const A4_MAX_ZOOM = 1.5
const A4_ZOOM_PRESETS = [0.75, 1.0, 1.25, 1.5] as const

function A4PreviewModal({
  open,
  sheet,
  preparedBy,
  saving,
  retry,
  onPrint,
  onClose,
}: {
  open: boolean
  sheet: DisplayReport
  preparedBy: string
  saving: boolean
  retry: React.ReactNode
  onPrint: () => void
  onClose: () => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const [fitScale, setFitScale] = useState(1)
  const [sheetHeight, setSheetHeight] = useState(0)
  const [zoomMode, setZoomMode] = useState<'fit' | 'custom'>('fit')
  const [customScale, setCustomScale] = useState(1)

  const reportResetKey = `${sheet.periodLabel}|${sheet.dateDisplay}|${sheet.generatedAtMyt}`

  useEffect(() => {
    setZoomMode('fit')
    setCustomScale(1)
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0
      scrollRef.current.scrollLeft = 0
    }
  }, [open, reportResetKey])

  useEffect(() => {
    if (!open) return
    const scroller = scrollRef.current
    const viewport = viewportRef.current
    const sheetEl = sheetRef.current
    if (!scroller || !viewport || !sheetEl) return

    const measure = () => {
      const style = getComputedStyle(viewport)
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
      if (scroller.clientWidth > 0) {
        const availW = Math.max(scroller.clientWidth - padX, 1)
        const raw = Math.min(1, availW / A4_PREVIEW_WIDTH)
        // Floor to 4 decimals so Math.ceil(794 * fitScale) + padX never exceeds clientWidth.
        const safeFit = Math.floor(raw * 10000) / 10000
        setFitScale(safeFit)
      }
      const nextH = sheetEl.offsetHeight
      if (nextH > 0) {
        setSheetHeight(nextH)
      }
    }

    measure()
    let ro: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure)
      ro.observe(scroller)
      ro.observe(sheetEl)
    }
    window.addEventListener('resize', measure)
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined
    let disposed = false
    if (fonts?.ready) {
      void fonts.ready.then(() => {
        if (!disposed) measure()
      })
    }
    return () => {
      disposed = true
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [open])

  const zoomSteps = [fitScale, ...A4_ZOOM_PRESETS.filter((s) => s > fitScale + 0.02)]
  const effectiveScale =
    zoomMode === 'fit' ? fitScale : Math.min(A4_MAX_ZOOM, Math.max(fitScale, customScale))
  const isZoomed = zoomMode === 'custom' && effectiveScale > fitScale + 0.005
  const showZoomBar = fitScale < 0.995
  const canZoomOut = isZoomed
  const canZoomIn = effectiveScale < A4_MAX_ZOOM - 0.005
  const zoomPercent = Math.round(effectiveScale * 100)
  const stageWidth = Math.ceil(A4_PREVIEW_WIDTH * effectiveScale)
  const stageHeight = sheetHeight > 0 ? Math.ceil(sheetHeight * effectiveScale) : undefined

  const selectFit = () => {
    setZoomMode('fit')
    setCustomScale(fitScale)
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = 0
    }
  }
  const selectActualSize = () => {
    setZoomMode('custom')
    setCustomScale(1)
  }
  const stepZoomOut = () => {
    const prev = [...zoomSteps].reverse().find((s) => s < effectiveScale - 0.015)
    if (!prev || prev <= fitScale + 0.005) {
      selectFit()
    } else {
      setZoomMode('custom')
      setCustomScale(prev)
    }
  }
  const stepZoomIn = () => {
    const next = zoomSteps.find((s) => s > effectiveScale + 0.015)
    if (next !== undefined) {
      setZoomMode('custom')
      setCustomScale(next)
    }
  }

  return (
    <div
      className={`apc-print-report-backdrop ${
        open ? 'fixed inset-0 z-50 flex flex-col bg-[#525659] overflow-hidden' : 'hidden'
      }`}
    >
      <div className="apc-print-report-toolbar h-12 shrink-0 bg-[#1E293B] text-white border-b border-white/10 px-3 flex items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            aria-label="Close printable report preview"
            onClick={onClose}
            className="h-8 w-8 p-0 rounded-md border-0 bg-transparent text-white/80 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
          <div className="text-[13px] sm:text-[13.5px] font-semibold text-white truncate">
            {sheet.periodLabel} · A4 Preview
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={onPrint}
          className="h-8 px-3 rounded-md border-0 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Print PDF
        </button>
      </div>

      {open && retry && (
        <div className="apc-print-report-toolbar bg-[#FEF2F2] border-b border-[#FECACA] px-3 py-2 shrink-0 print:hidden">
          {retry}
        </div>
      )}

      <div
        ref={scrollRef}
        className={`apc-print-report-scroll flex-1 min-h-0 nice-scroll bg-[#525659] ${
          isZoomed ? 'overflow-auto' : 'overflow-y-auto overflow-x-hidden'
        }`}
      >
        <div
          ref={viewportRef}
          className={`apc-print-report-viewport p-2 sm:p-5 ${showZoomBar ? 'pb-16 sm:pb-16' : ''} ${
            isZoomed ? 'w-max min-w-full flex justify-start' : 'w-full min-w-0 flex justify-center'
          }`}
        >
          <div
            className={`apc-print-report-stage relative shrink-0 ${isZoomed ? 'mx-0' : 'mx-auto'}`}
            style={{
              width: `${stageWidth}px`,
              height: stageHeight ? `${stageHeight}px` : undefined,
            }}
          >
            <div
              ref={sheetRef}
              className="apc-print-report-scale w-[794px]"
              style={{
                transform: effectiveScale !== 1 ? `scale(${effectiveScale})` : undefined,
                transformOrigin: 'top left',
              }}
            >
              <PrintableA4ReportSheet summary={sheet} preparedBy={preparedBy} />
            </div>
          </div>
        </div>
      </div>

      {showZoomBar && (
        <div className="apc-print-report-zoombar fixed bottom-4 left-1/2 -translate-x-1/2 z-10 bg-[#0F172A]/90 backdrop-blur text-white rounded-full shadow-lg border border-white/15 px-2 py-1 flex items-center gap-1.5 text-xs print:hidden">
          <button
            type="button"
            aria-pressed={!isZoomed}
            onClick={selectFit}
            className={`h-7 px-2.5 rounded-full border-0 text-xs font-semibold transition whitespace-nowrap ${
              !isZoomed
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-transparent text-white/75 hover:text-white hover:bg-white/10'
            }`}
          >
            Fit
          </button>
          <button
            type="button"
            aria-pressed={isZoomed && Math.abs(effectiveScale - 1) < 0.01}
            onClick={selectActualSize}
            className={`h-7 px-2.5 rounded-full border-0 text-xs font-semibold transition whitespace-nowrap ${
              isZoomed && Math.abs(effectiveScale - 1) < 0.01
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-transparent text-white/75 hover:text-white hover:bg-white/10'
            }`}
          >
            100%
          </button>
          <span className="h-4 w-px bg-white/15 shrink-0" aria-hidden="true" />
          <button
            type="button"
            aria-label="Zoom out"
            disabled={!canZoomOut}
            onClick={stepZoomOut}
            className="h-7 w-7 p-0 rounded-full border-0 bg-transparent text-white/85 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center shrink-0"
          >
            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-[38px] text-center text-xs font-semibold text-white tabular-nums">
            {zoomPercent}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            disabled={!canZoomIn}
            onClick={stepZoomIn}
            className="h-7 w-7 p-0 rounded-full border-0 bg-transparent text-white/85 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}

function PrintableA4ReportSheet({
  summary,
  preparedBy,
}: {
  summary: DisplayReport
  preparedBy: string
}) {
  const useCompactTrendGrid = summary.trend.length <= 12

  return (
    <article className="apc-print-report w-[794px] min-h-[1123px] flex flex-col bg-white p-7 shadow-[0_8px_28px_rgba(0,0,0,0.38)] text-[#0F172A]">
      {/* Header */}
      <header className="apc-print-section flex items-end justify-between gap-4 pb-2 border-b-2 border-[#214DDB]">
        <div>
          <div className="text-[11px] font-extrabold tracking-wide uppercase text-[#214DDB]">
            APCycle · Environmental Sustainability Report
          </div>
          <h2 className="text-[20px] font-extrabold text-[#0F172A] leading-tight mt-0.5">
            Sustainability Export
          </h2>
          <div className="text-[11.5px] text-[#334155] font-medium mt-0.5">
            {summary.periodLabel} · {summary.dateDisplay} (MYT)
          </div>
        </div>
        <div className="text-right text-[10px] text-[#475569] space-y-0.5 shrink-0 tabular-nums">
          <div className="font-semibold text-[#0F172A]">Prepared by {preparedBy}</div>
          <div>Generated {summary.generatedAtMyt}</div>
          <div>CO₂ Factor: {CO2_FACTOR} kg CO₂/kg</div>
        </div>
      </header>

      {/* Primary KPIs */}
      <section className="apc-print-section grid grid-cols-4 gap-2 mt-2.5">
        <div className="border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#F8FAFC]">
          <div className="text-[9.5px] font-semibold text-[#475569]">Total Diverted</div>
          <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums leading-tight mt-0.5">
            {summary.totalKg.toFixed(2)} kg
          </div>
          <div className="text-[9px] text-[#475569]">REUSED + Confirmed RECYCLED</div>
        </div>
        <div className="border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#F8FAFC]">
          <div className="text-[9.5px] font-semibold text-[#475569]">CO₂e Saved</div>
          <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums leading-tight mt-0.5">
            {summary.co2Kg.toFixed(2)} kg CO₂
          </div>
          <div className="text-[9px] text-[#475569]">1.39 kg CO₂/kg factor</div>
        </div>
        <div className="border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-[#F8FAFC]">
          <div className="text-[9.5px] font-semibold text-[#475569]">Finalized Items</div>
          <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums leading-tight mt-0.5">
            {summary.totalItems}
          </div>
          <div className="text-[9px] text-[#475569]">
            {summary.recycled.confirmedBatchesCount} confirmed batch
            {summary.recycled.confirmedBatchesCount === 1 ? '' : 'es'}
          </div>
        </div>
        <div className="border border-[#FECACA] rounded-lg px-2.5 py-1.5 bg-[#FEF2F2]">
          <div className="text-[9.5px] font-semibold text-[#991B1B]">Hazardous Items</div>
          <div className="text-[16px] font-extrabold text-[#B91C1C] tabular-nums leading-tight mt-0.5">
            {summary.hazardousCount}
          </div>
          <div className="text-[9px] text-[#7F1D1D]">Fireproof containment</div>
        </div>
      </section>

      {/* Row 1: Outcomes + 5 Recyclable Materials */}
      <div className="apc-print-section grid grid-cols-2 gap-2.5 mt-2.5">
        <section className="min-w-0 border border-[#E2E8F0] rounded-lg p-2.5">
          <div className="text-[11.5px] font-bold text-[#0F172A] mb-1.5">Canonical Outcomes</div>
          <div className="flex items-center gap-2.5">
            <OutcomeDonutSvg
              reusedCount={summary.reused.count}
              recycledCount={summary.recycled.count}
              size={84}
            />
            <div className="flex-1 min-w-0 space-y-1.5 text-[10px]">
              <div className="rounded-md bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-1 space-y-0.5">
                <div className="flex items-center justify-between font-bold text-[#0F172A] tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-xs bg-[#214DDB]" />
                    REUSED
                  </span>
                  <span>
                    {summary.reused.count} · {summary.reused.kg.toFixed(2)} kg
                  </span>
                </div>
                <div className="flex justify-between text-[9.5px] text-[#334155] pl-3 tabular-nums">
                  <span>Direct Reuse</span>
                  <span>
                    {summary.reused.directReuse.count} · {summary.reused.directReuse.kg.toFixed(2)}{' '}
                    kg
                  </span>
                </div>
                <div className="flex justify-between text-[9.5px] text-[#334155] pl-3 tabular-nums">
                  <span>Repaired</span>
                  <span>
                    {summary.reused.repaired.count} · {summary.reused.repaired.kg.toFixed(2)} kg
                  </span>
                </div>
              </div>
              <div className="rounded-md bg-[#FFF7ED] border border-[#FED7AA] px-2 py-1 flex items-center justify-between font-bold text-[#0F172A] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-[#C25206]" />
                  RECYCLED
                </span>
                <span>
                  {summary.recycled.count} · {summary.recycled.kg.toFixed(2)} kg
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="min-w-0 border border-[#E2E8F0] rounded-lg p-2.5">
          <div className="flex items-baseline justify-between gap-2 mb-1.5">
            <div className="text-[11.5px] font-bold text-[#0F172A]">5 Recyclable Materials</div>
            <div className="text-[9px] font-semibold text-[#475569] tabular-nums">
              % of Recycled kg ({summary.recycled.kg.toFixed(2)} kg)
            </div>
          </div>
          <div className="space-y-1">
            {summary.materials.map((m) => (
              <div key={m.key}>
                <div className="flex justify-between text-[10px] mb-0.5">
                  <span className="font-semibold text-[#1E293B]">{m.name}</span>
                  <span className="tabular-nums text-[#334155]">
                    {m.kg.toFixed(2)} kg{' '}
                    <strong className="text-[#0F172A] ml-1.5">
                      {m.pctOfRecycled.toFixed(1)}%
                    </strong>
                  </span>
                </div>
                <div className="w-full h-[5px] rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${m.pctOfRecycled}%`, background: m.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 2: 9 Canonical Categories + 3 Size Tiers */}
      <div className="apc-print-section grid grid-cols-[1.3fr_1fr] gap-2.5 mt-2.5">
        <section className="min-w-0 border border-[#E2E8F0] rounded-lg p-2.5">
          <div className="text-[11.5px] font-bold text-[#0F172A] mb-1">9 Canonical Categories</div>
          <table className="w-full min-w-0 border-collapse text-[9.5px]">
            <thead>
              <tr className="border-b border-[#CBD5E1] text-[#475569] text-left">
                <th className="py-0.5 px-1 h-auto bg-transparent border-0 text-[9.5px] font-semibold">
                  Category
                </th>
                <th className="py-0.5 px-1 h-auto bg-transparent border-0 text-[9.5px] text-right font-semibold">
                  Items
                </th>
                <th className="py-0.5 px-1 h-auto bg-transparent border-0 text-[9.5px] text-right font-semibold">
                  Mass (kg)
                </th>
                <th className="py-0.5 px-1 h-auto bg-transparent border-0 text-[9.5px] text-right font-semibold">
                  % Mass
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {summary.categories.map((row) => (
                <tr key={row.category}>
                  <td className="py-0.5 px-1 h-auto text-[9.5px] font-medium text-[#0F172A]">
                    {CATEGORY_LABELS[row.category]}
                  </td>
                  <td className="py-0.5 px-1 h-auto text-[9.5px] text-right text-[#334155]">
                    {row.count}
                  </td>
                  <td className="py-0.5 px-1 h-auto text-[9.5px] text-right font-semibold text-[#0F172A] whitespace-nowrap">
                    {row.kg.toFixed(2)} kg
                  </td>
                  <td className="py-0.5 px-1 h-auto text-[9.5px] text-right text-[#475569] whitespace-nowrap">
                    {row.pctOfTotalKg.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#CBD5E1] font-bold text-[#0F172A] tabular-nums">
                <td className="pt-1 pb-0 px-1 h-auto text-[9.5px]">Total Finalized</td>
                <td className="pt-1 pb-0 px-1 h-auto text-[9.5px] text-right">
                  {summary.totalItems}
                </td>
                <td className="pt-1 pb-0 px-1 h-auto text-[9.5px] text-right whitespace-nowrap">
                  {summary.totalKg.toFixed(2)} kg
                </td>
                <td className="pt-1 pb-0 px-1 h-auto text-[9.5px] text-right whitespace-nowrap">
                  {summary.totalKg > 0 ? '100.0%' : '0.0%'}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        <section className="min-w-0 border border-[#E2E8F0] rounded-lg p-2.5 flex flex-col justify-between gap-2">
          <div>
            <div className="text-[11.5px] font-bold text-[#0F172A] mb-1">3 Size Tiers</div>
            <table className="w-full min-w-0 border-collapse text-[9.5px]">
              <thead>
                <tr className="border-b border-[#CBD5E1] text-[#475569] text-left">
                  <th className="py-0.5 px-1 h-auto bg-transparent border-0 text-[9.5px] font-semibold">
                    Size Tier
                  </th>
                  <th className="py-0.5 px-1 h-auto bg-transparent border-0 text-[9.5px] text-right font-semibold">
                    Items
                  </th>
                  <th className="py-0.5 px-1 h-auto bg-transparent border-0 text-[9.5px] text-right font-semibold">
                    Mass (kg)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
                {summary.sizes.map((tier) => (
                  <tr key={tier.key}>
                    <td className="py-0.5 px-1 h-auto text-[9.5px]">
                      <div className="font-semibold text-[#0F172A] leading-tight">{tier.name}</div>
                      <div className="text-[8.5px] text-[#64748B] leading-tight">
                        {tier.dimensions}
                      </div>
                    </td>
                    <td className="py-0.5 px-1 h-auto text-[9.5px] text-right text-[#334155]">
                      {tier.count}
                    </td>
                    <td className="py-0.5 px-1 h-auto text-[9.5px] text-right font-semibold text-[#0F172A] whitespace-nowrap">
                      {tier.kg.toFixed(2)} kg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-md bg-[#F8FAFC] border border-[#E2E8F0] p-2 text-[9px] text-[#475569] space-y-0.5 leading-snug">
            <div className="font-semibold text-[#0F172A]">Verification &amp; Scope</div>
            <div>• REUSED items + Admin-confirmed RECYCLED batches only (pending excluded).</div>
            <div>• Material shares use Confirmed Recycled kg as denominator.</div>
            <div>• All period bounds follow Asia/Kuala_Lumpur (MYT / UTC+8).</div>
          </div>
        </section>
      </div>

      {/* Row 3: Weight & CO2 Trend + Full Chronological Breakdown */}
      <section
        className={`${useCompactTrendGrid ? 'apc-print-section ' : ''}border border-[#E2E8F0] rounded-lg p-2.5 mt-2.5`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
          <div>
            <div className="text-[11.5px] font-bold text-[#0F172A]">Weight &amp; CO₂ Trend</div>
            <div className="text-[9.5px] text-[#475569]">{summary.trendGranularityLabel}</div>
          </div>
          <div className="text-[10px] font-semibold text-[#0F172A] tabular-nums">
            {summary.totalKg.toFixed(2)} kg diverted · {summary.co2Kg.toFixed(2)} kg CO₂e saved
          </div>
        </div>

        <TrendAreaSvg trend={summary.trend} height={96} gradientId="rptPrintTrendGrad" />

        {useCompactTrendGrid ? (
          <div className="grid grid-cols-4 gap-x-3 gap-y-0.5 mt-1.5 pt-1.5 border-t border-[#E2E8F0] text-[9px] tabular-nums">
            {summary.trend.map((b) => (
              <div key={b.key} className="flex items-center justify-between gap-1">
                <span className="text-[#475569] truncate">{b.range}</span>
                <span className="font-semibold text-[#0F172A] whitespace-nowrap">
                  {b.kg.toFixed(2)} kg
                </span>
              </div>
            ))}
          </div>
        ) : (
          <table className="w-full min-w-0 border-collapse text-[9.5px] mt-1.5 pt-1.5 border-t border-[#E2E8F0]">
            <thead>
              <tr className="border-b border-[#CBD5E1] text-[#475569] text-left">
                <th className="py-1 px-1 h-auto bg-transparent border-0 text-[9.5px] font-semibold">
                  Interval (MYT)
                </th>
                <th className="py-1 px-1 h-auto bg-transparent border-0 text-[9.5px] text-right font-semibold">
                  Items
                </th>
                <th className="py-1 px-1 h-auto bg-transparent border-0 text-[9.5px] text-right font-semibold">
                  Diverted (kg)
                </th>
                <th className="py-1 px-1 h-auto bg-transparent border-0 text-[9.5px] text-right font-semibold">
                  CO₂e Saved (kg)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {summary.trend.map((b) => (
                <tr key={b.key}>
                  <td className="py-0.5 px-1 h-auto text-[9.5px] text-[#334155]">{b.range}</td>
                  <td className="py-0.5 px-1 h-auto text-[9.5px] text-right text-[#334155]">
                    {b.items}
                  </td>
                  <td className="py-0.5 px-1 h-auto text-[9.5px] text-right font-semibold text-[#0F172A]">
                    {b.kg.toFixed(2)} kg
                  </td>
                  <td className="py-0.5 px-1 h-auto text-[9.5px] text-right text-[#0F766E]">
                    {b.co2.toFixed(2)} kg
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Footer anchored at bottom of A4 sheet on screen; reset cleanly for 1-page @media print */}
      <footer className="apc-print-footer flex items-center justify-between pt-3 mt-auto border-t border-[#E2E8F0] text-[9px] text-[#64748B] tabular-nums">
        <span>APCycle · Environmental Sustainability Reporting (PDF)</span>
        <span>Asia/Kuala_Lumpur (MYT) · Generated {summary.generatedAtMyt}</span>
      </footer>
    </article>
  )
}

export function ReportsPage({ initialSelection }: { initialSelection?: ReportPeriodSelection }) {
  const { data, refresh } = useWorkspace()
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historical, setHistorical] = useState<ReportExportRecord | null>(null)
  const [printRecord, setPrintRecord] = useState<ReportExportRecord | null>(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [failure, setFailure] = useState<{ input: CreateReportExportInput; message: string } | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const now = useAuthoritativeNow()
  const initialParts = getMytClockParts(now)
  const today = getRptSimToday(now)
  const [period, setPeriod] = useState<ReportPeriod>(initialSelection?.period ?? 'Yearly')
  const [monthChoice, setSelectedMonth] = useState<{ year: number; month: number }>()
  const [yearChoice, setSelectedYear] = useState<number>()
  const [weekChoice, setSelectedWeekStart] = useState<Date>()
  const [custom, setCustom] = useState<{ start: string; end: string }>()
  const selectedMonth = monthChoice ?? initialParts
  const selectedYear = yearChoice ?? initialParts.year
  const selectedWeekStart = weekChoice ?? rptGetMonday(today)
  const customStart = custom?.start ?? rptFormatYMD(rptAddDays(today, -6))
  const customEnd = custom?.end ?? initialParts.ymd
  const [customCalTarget, setCustomCalTarget] = useState<'start' | 'end'>('start')
  const [pickerYearView, setPickerYearView] = useState(
    () => initialSelection?.year ?? initialParts.year,
  )
  const [calViewMonth, setCalViewMonth] = useState(() => ({
    year: initialSelection?.year ?? initialParts.year,
    month: initialSelection?.month ?? initialParts.month,
  }))
  const [openMenu, setOpenMenu] = useState<'period' | 'context' | 'custom' | null>(null)
  const [previewOpen, setPreviewOpen] = useState(() => Boolean(initialSelection?.openPreview))
  const [tooltip, setTooltip] = useState<{ x: number; y: number; text: string } | null>(null)

  const genRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!initialSelection) return
    setPeriod(initialSelection.period)
    const { year, month, weekStart, customStart, customEnd } = initialSelection
    if (year !== undefined) setPickerYearView(year)
    setSelectedYear(initialSelection.period === 'Yearly' ? year : undefined)
    setSelectedMonth(initialSelection.period === 'Monthly'
      ? { year: year ?? initialParts.year, month: month ?? initialParts.month } : undefined)
    const dt = weekStart && rptParseYMD(weekStart)
    setSelectedWeekStart(dt ? rptGetMonday(dt) : undefined)
    setCustom(customStart && customEnd ? { start: customStart, end: customEnd } : undefined)
    if (initialSelection.openPreview) setPreviewOpen(true)
  }, [initialSelection])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (genRef.current && !genRef.current.contains(e.target as Node)) setOpenMenu(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null)
        setPreviewOpen(false)
        setTooltip(null)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])


  const computed = useMemo(() => {
    if (historyOpen) return { summary: null, bounds: null, customError: null, error: null }
    try {
      const verified = resolveReportItems(data.items, data.batches)
      const bounds = getReportDataBounds(verified, now)
      const customError =
        period === 'Custom' ? validateCustomDateRange(customStart, customEnd, bounds) : null
      const summary = buildValidatedReportSummary(data.items, data.batches, {
        period,
        year: period === 'Monthly' ? selectedMonth.year : selectedYear,
        month: selectedMonth.month,
        weekStart: rptFormatYMD(selectedWeekStart),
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
  }, [
    historyOpen,
    now,
    data.items,
    data.batches,
    period,
    selectedYear,
    selectedMonth.year,
    selectedMonth.month,
    selectedWeekStart,
    customStart,
    customEnd,
  ])

  const minYear = computed.bounds?.minYear ?? today.getUTCFullYear()
  const maxYear = computed.bounds?.maxYear ?? today.getUTCFullYear()
  const selectableYears = Array.from(
    { length: Math.max(1, maxYear - minYear + 1) },
    (_, i) => maxYear - i,
  )
  const latestAllowedDt =
    computed.bounds?.maxYmd && computed.bounds.maxYmd > computed.bounds.todayYmd
      ? (rptParseYMD(computed.bounds.maxYmd) ?? today)
      : today

  const calCells = (() => {
    const { year, month } = calViewMonth
    const firstOfMonth = new Date(Date.UTC(year, month, 1))
    const calStart = rptAddDays(firstOfMonth, -((firstOfMonth.getUTCDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, idx) => rptAddDays(calStart, idx))
  })()

  const isCustom = period === 'Custom'
  const showContext = period === 'Monthly' || period === 'Yearly' || period === 'Weekly'
  const summary = historical ? savedReport(historical) : computed.summary
  const preparedBy = historical?.requestedBy.name ?? data.me.name
  const customError = computed.customError
  const canPrint = Boolean(summary && !customError && !computed.error &&
    (period !== 'All-Time' || computed.bounds?.hasRecords))
  const sheet = printRecord ? savedReport(printRecord) : summary

  function printSaved(record: ReportExportRecord) {
    // Commit the selected snapshot to the A4 portal before the browser reads the DOM.
    flushSync(() => setPrintRecord(record))
    try {
      window.print()
    } finally {
      setPrintRecord(null)
    }
  }

  async function createAndPrint(input: CreateReportExportInput) {
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setFailure(null)
    let record: ReportExportRecord
    try {
      record = await api.admin.createReportExport(input)
    } catch (error) {
      setFailure({ input, message: (error as Error).message })
      return
    } finally {
      savingRef.current = false
      setSaving(false)
      void refresh()
    }
    if (pageRef.current) printSaved(record)
  }

  function printLive() {
    const live = computed.summary
    if (!live || !canPrint) return
    const exportPeriod = ({
      Monthly: 'MONTHLY', Yearly: 'YEARLY', Weekly: 'CUSTOM', Custom: 'CUSTOM', 'All-Time': 'ALL_TIME',
    } as const)[live.period]
    void createAndPrint({
      period: exportPeriod,
      dateStart: exportPeriod === 'ALL_TIME' ? null : live.dateStart,
      dateEnd: exportPeriod === 'ALL_TIME' ? null : live.dateEnd,
    })
  }

  const retry = failure && (
    <div role="alert" className="flex flex-wrap gap-2 items-center text-sm text-rose-700">
      Failed to save PDF export ({failure.input.period === 'ALL_TIME' ? 'All-Time' : [failure.input.dateStart, failure.input.dateEnd].join(' – ')}). {failure.message}
      <button className="font-semibold underline" onClick={() => void createAndPrint(failure.input)}>Retry</button>
    </div>
  )

  const shortWeekLabel = (() => {
    const s = rptGetMonday(selectedWeekStart)
    const e = rptAddDays(s, 6)
    const capped = e.getTime() > latestAllowedDt.getTime() ? latestAllowedDt : e
    const sameMonth =
      s.getUTCMonth() === capped.getUTCMonth() && s.getUTCFullYear() === capped.getUTCFullYear()
    return sameMonth
      ? `${rptPad2(s.getUTCDate())}–${rptPad2(capped.getUTCDate())} ${RPT_MONTH_SHORT[capped.getUTCMonth()]} ${capped.getUTCFullYear()}`
      : `${rptPad2(s.getUTCDate())} ${RPT_MONTH_SHORT[s.getUTCMonth()]}–${rptPad2(capped.getUTCDate())} ${RPT_MONTH_SHORT[capped.getUTCMonth()]}`
  })()

  return (
    <div ref={pageRef} className="max-w-[1160px] space-y-5">
      {/* Page Heading */}
      <div className="flex items-center justify-between gap-2 lg:flex-wrap lg:gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h1 className="text-[20px] sm:text-[22px] font-bold text-[#0F172A] tracking-tight">
            Reports &amp; Export
          </h1>
        </div>
        <button type="button" disabled={saving}
          aria-label={historical ? 'Back to Export History' : historyOpen ? 'Back to Reports' : 'View Report History'}
          className="max-lg:h-8 max-lg:px-2.5 max-lg:py-0 max-lg:text-xs shrink-0 whitespace-nowrap max-lg:gap-1 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 h-10 text-sm font-semibold text-[#214DDB] hover:bg-blue-50 disabled:opacity-50"
          onClick={() => {
            if (historical) setHistorical(null)
            else setHistoryOpen(!historyOpen)
            setOpenMenu(null)
            setTooltip(null)
          }}>
          {historyOpen && <ChevronLeft size={16} />}
          <span className="lg:hidden">{historical ? 'Back to History' : historyOpen ? 'Back to Reports' : 'History'}</span>
          <span className="max-lg:hidden">{historical ? 'Back to Export History' : historyOpen ? 'Back to Reports' : 'View Report History'}</span>
        </button>
      </div>

      {historyOpen && (
        <div hidden={Boolean(historical)}>
          <ReportExportHistory onView={setHistorical} onPrint={printSaved} />
        </div>
      )}
      {historical && (
        <section className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-900">
          <div><strong>Read-only · {historical.id}</strong> · Generated {summary?.generatedAtMyt}</div>
          <button className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[#1D4ED8] text-white font-semibold"
            onClick={() => printSaved(historical)}><Printer size={16} />Print PDF</button>
        </section>
      )}

      {!historyOpen && (
      <section className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:p-0 max-lg:shadow-none bg-white rounded-xl border border-slate-200/80 shadow-card p-4 sm:p-5">
        <div className="max-lg:flex-wrap flex items-center justify-between mb-3.5 gap-2">
          <h2 className="text-[14px] font-semibold text-[#0F172A]">
            Environmental Sustainability PDF Report
          </h2>
          <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
            {isCustom ? 'Custom MYT range · Editable' : 'Auto MYT range · Read-only'}
          </span>
        </div>

        <div
          ref={genRef}
          className="relative grid grid-cols-2 lg:flex lg:flex-row lg:items-end gap-3"
        >
          {/* Report Period */}
          <div className={`relative w-full lg:w-[146px] shrink-0 ${!showContext ? 'col-span-2' : ''}`}>
            <label className="block text-[11.5px] font-medium text-slate-600 mb-1.5">
              Report Period
            </label>
            <BoundedSelect
              ariaLabel="Report period"
              value={period}
              options={RPT_PERIOD_META.map(({ key, title }) => ({ value: key, label: title }))}
              onChange={(value) => {
                const next = RPT_PERIOD_META.find(({ key }) => key === value)
                if (next) setPeriod(next.key)
                setOpenMenu(null)
              }}
              compact
              triggerClassName="lg:hidden w-full h-10 rounded-xl font-medium bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
            />
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'period' ? null : 'period')}
              className="max-lg:hidden w-full h-10 px-3 rounded-lg bg-white border border-slate-300 hover:border-slate-400 flex items-center justify-between text-[13px] font-medium text-slate-800 transition"
            >
              <span>{period}</span>
              <ChevronDown
                aria-hidden="true"
                className={`w-4 h-4 text-slate-400 transition-transform ${openMenu === 'period' ? 'rotate-180' : ''}`}
              />
            </button>
            {openMenu === 'period' && (
              <div className="max-lg:hidden absolute left-0 right-0 top-[calc(100%+6px)] bg-white rounded-xl border border-slate-200 shadow-popover py-1.5 z-30 ap-pop-in">
                {RPT_PERIOD_META.map((p) => {
                  const active = p.key === period
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => {
                        setPeriod(p.key)
                        setOpenMenu(null)
                      }}
                      className={`w-full px-3.5 py-2 flex items-center justify-between text-[13px] transition ${
                        active
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{p.title}</span>
                      {active && <Check className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Contextual Picker */}
          {showContext && (
            <div className="relative w-full lg:w-[172px] shrink-0">
              <label className="block text-[11.5px] font-medium text-slate-600 mb-1.5">
                {period === 'Monthly' ? 'Month' : period === 'Yearly' ? 'Year' : 'Week'}
              </label>
              {period === 'Yearly' && (
                <BoundedSelect
                  ariaLabel="Report year"
                  value={String(selectedYear)}
                  options={selectableYears.map((y) => ({ value: String(y), label: String(y) }))}
                  onChange={(value) => {
                    setSelectedYear(Number(value))
                    setOpenMenu(null)
                  }}
                  compact
                  triggerClassName="lg:hidden w-full h-10 rounded-xl font-medium bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  if (period === 'Monthly') setPickerYearView(selectedMonth.year)
                  if (period === 'Weekly') {
                    setCalViewMonth({
                      year: selectedWeekStart.getUTCFullYear(),
                      month: selectedWeekStart.getUTCMonth(),
                    })
                  }
                  setOpenMenu(openMenu === 'context' ? null : 'context')
                }}
                className={`${period === 'Yearly' ? 'max-lg:hidden' : ''} max-lg:rounded-xl max-lg:border-slate-200 w-full h-10 px-3 rounded-lg bg-white border border-slate-300 hover:border-slate-400 flex items-center justify-between text-[13px] font-medium text-slate-800 transition`}
              >
                <span className="truncate">
                  {period === 'Monthly'
                    ? `${RPT_MONTH_NAMES[selectedMonth.month]} ${selectedMonth.year}`
                    : period === 'Yearly'
                      ? String(selectedYear)
                      : shortWeekLabel}
                </span>
                <Calendar className="w-4 h-4 text-slate-400 shrink-0 ml-2" aria-hidden="true" />
              </button>

              {openMenu === 'context' && period === 'Monthly' && (
                <div className="absolute max-lg:right-0 lg:left-0 top-[calc(100%+6px)] w-[260px] max-w-[90vw] bg-white rounded-xl border border-slate-200 shadow-popover p-3.5 z-30 ap-pop-in">
                  <div className="flex items-center justify-between mb-3 px-1">
                    <button
                      type="button"
                      aria-label="Previous year"
                      disabled={pickerYearView <= minYear}
                      onClick={() => setPickerYearView((y) => Math.max(minYear, y - 1))}
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600 disabled:text-slate-300"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <span className="text-[13px] font-bold text-[#0F172A] tabular-nums">
                      {pickerYearView}
                    </span>
                    <button
                      type="button"
                      aria-label="Next year"
                      disabled={pickerYearView >= maxYear}
                      onClick={() => setPickerYearView((y) => Math.min(maxYear, y + 1))}
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600 disabled:text-slate-300"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {RPT_MONTH_SHORT.map((name, idx) => {
                      const sel =
                        selectedMonth.year === pickerYearView && selectedMonth.month === idx
                      const dis =
                        pickerYearView > latestAllowedDt.getUTCFullYear() ||
                        (pickerYearView === latestAllowedDt.getUTCFullYear() &&
                          idx > latestAllowedDt.getUTCMonth())
                      return (
                        <button
                          key={name}
                          type="button"
                          disabled={dis}
                          onClick={() => {
                            setSelectedMonth({ year: pickerYearView, month: idx })
                            setOpenMenu(null)
                          }}
                          className={`h-9 rounded-lg text-[12.5px] font-medium transition ${
                            sel
                              ? 'bg-blue-600 text-white shadow-sm'
                              : dis
                                ? 'text-slate-300 bg-slate-50/70 cursor-not-allowed'
                                : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                          }`}
                        >
                          {name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {openMenu === 'context' && period === 'Yearly' && (
                <div className="max-lg:hidden absolute left-0 top-[calc(100%+6px)] w-[180px] bg-white rounded-xl border border-slate-200 shadow-popover py-1.5 z-30 ap-pop-in">
                  <div className="px-3.5 py-1.5 text-[11px] font-semibold text-slate-400 border-b border-slate-100 mb-1">
                    Select year
                  </div>
                  {selectableYears.map((y) => {
                    const active = selectedYear === y
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => {
                          setSelectedYear(y)
                          setOpenMenu(null)
                        }}
                        className={`w-full px-3.5 py-2 flex items-center justify-between text-[13px] transition ${
                          active
                            ? 'bg-blue-50 text-blue-700 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="tnum">{y}</span>
                        {active && <Check className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />}
                      </button>
                    )
                  })}
                </div>
              )}

              {openMenu === 'context' && period === 'Weekly' && (
                <div className="absolute max-lg:right-0 lg:left-0 top-[calc(100%+6px)] w-[290px] max-w-[90vw] bg-white rounded-xl border border-slate-200 shadow-popover p-3.5 z-30 ap-pop-in">
                  <div className="flex items-center justify-between mb-2.5 px-1">
                    <button
                      type="button"
                      aria-label="Previous month"
                      onClick={() =>
                        setCalViewMonth((v) =>
                          v.month === 0
                            ? { year: Math.max(minYear, v.year - 1), month: 11 }
                            : { year: v.year, month: v.month - 1 },
                        )
                      }
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <span className="text-[13px] font-bold text-[#0F172A]">
                      {RPT_MONTH_NAMES[calViewMonth.month]} {calViewMonth.year}
                    </span>
                    <button
                      type="button"
                      aria-label="Next month"
                      onClick={() =>
                        setCalViewMonth((v) =>
                          v.month === 11
                            ? { year: Math.min(maxYear, v.year + 1), month: 0 }
                            : { year: v.year, month: v.month + 1 },
                        )
                      }
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-7 mb-1 text-center text-[10.5px] font-semibold text-slate-400">
                    {RPT_WEEKDAYS.map((w) => (
                      <span key={w} className="py-1">
                        {w}
                      </span>
                    ))}
                  </div>
                  <div className="space-y-1">
                    {[0, 1, 2, 3, 4, 5].map((w) => {
                      const wkStart = calCells[w * 7]
                      const dis = wkStart.getTime() > latestAllowedDt.getTime()
                      const sel = rptSameDay(wkStart, rptGetMonday(selectedWeekStart))
                      return (
                        <button
                          key={w}
                          type="button"
                          disabled={dis}
                          onClick={() => {
                            setSelectedWeekStart(rptGetMonday(wkStart))
                            setOpenMenu(null)
                          }}
                          className={`w-full grid grid-cols-7 rounded-full transition ${
                            sel
                              ? 'bg-blue-50 ring-1 ring-blue-200'
                              : dis
                                ? 'cursor-not-allowed opacity-60'
                                : 'hover:bg-slate-100'
                          }`}
                        >
                          {Array.from({ length: 7 }, (_, dIdx) => {
                            const dt = rptAddDays(wkStart, dIdx)
                            const edge = sel && (dIdx === 0 || dIdx === 6)
                            return (
                              <span
                                key={dIdx}
                                className={`h-8 flex items-center justify-center text-[12px] tnum ${
                                  edge
                                    ? 'bg-blue-600 text-white font-semibold rounded-full'
                                    : sel
                                      ? 'text-blue-700 font-semibold'
                                      : dt.getUTCMonth() === calViewMonth.month
                                        ? 'text-slate-700'
                                        : 'text-slate-300'
                                }`}
                              >
                                {dt.getUTCDate()}
                              </span>
                            )
                          })}
                        </button>
                      )
                    })}
                  </div>
                  <div className="mt-2.5 pt-2 border-t border-slate-100 text-[10.5px] text-slate-400">
                    Latest available date · {rptFormatShortDisplay(latestAllowedDt)} (MYT)
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Date Range (MYT) */}
          <div className="col-span-2 relative flex-1 min-w-0">
            <div className="hidden sm:flex items-center justify-between mb-1.5">
              <label className="text-[11.5px] font-medium text-slate-600">Date Range (MYT)</label>
              {!isCustom && (
                <span className="text-[10.5px] font-medium text-slate-400 flex items-center gap-1">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  {period === 'All-Time' ? 'Derived from finalized records' : 'Read-only'}
                </span>
              )}
            </div>

            {!isCustom ? (
              <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                <div className="h-10 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-600 flex items-center justify-between gap-1.5 tnum select-none min-w-0">
                  <span className="truncate">{computed.summary?.dateStart ?? '-'}</span>
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" aria-hidden="true" />
                </div>
                <span className="hidden sm:flex h-10 items-center text-slate-400 text-xs font-medium shrink-0">
                  →
                </span>
                <div className="h-10 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-600 flex items-center justify-between gap-1.5 tnum select-none min-w-0">
                  <span className="truncate">{computed.summary?.dateEnd ?? '-'}</span>
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" aria-hidden="true" />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCustomCalTarget('start')
                    setOpenMenu('custom')
                  }}
                  className={`w-full min-w-0 h-10 px-2.5 rounded-lg text-[12.5px] font-medium flex items-center justify-between gap-1.5 tnum border transition ${
                    customError
                      ? 'border-rose-400 ring-2 ring-rose-500/15 bg-rose-50/40 text-rose-700'
                      : customCalTarget === 'start' && openMenu === 'custom'
                        ? 'border-blue-600 ring-2 ring-blue-500/20 bg-white text-slate-800'
                        : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <span className="truncate">{customStart || 'Start Date'}</span>
                  <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                </button>
                <span className="hidden sm:flex h-10 items-center text-slate-400 text-xs font-medium shrink-0">
                  →
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCustomCalTarget('end')
                    setOpenMenu('custom')
                  }}
                  className={`w-full min-w-0 h-10 px-2.5 rounded-lg text-[12.5px] font-medium flex items-center justify-between gap-1.5 tnum border transition ${
                    customError
                      ? 'border-rose-400 ring-2 ring-rose-500/15 bg-rose-50/40 text-rose-700'
                      : customCalTarget === 'end' && openMenu === 'custom'
                        ? 'border-blue-600 ring-2 ring-blue-500/20 bg-white text-slate-800'
                        : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <span className="truncate">{customEnd || 'End Date'}</span>
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                </button>
              </div>
            )}

            {openMenu === 'custom' && isCustom && (
              <div className="absolute left-0 top-[calc(100%+6px)] w-[300px] max-w-[90vw] bg-white rounded-xl border border-slate-200 shadow-popover p-3.5 z-30 ap-pop-in">
                <div className="flex items-center justify-between mb-2.5 px-1">
                  <button
                    type="button"
                    aria-label="Previous calendar month"
                    onClick={() =>
                      setCalViewMonth((v) =>
                        v.month === 0
                          ? { year: v.year - 1, month: 11 }
                          : { year: v.year, month: v.month - 1 },
                      )
                    }
                    className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <span className="text-[13px] font-bold text-[#0F172A]">
                    {RPT_MONTH_NAMES[calViewMonth.month]} {calViewMonth.year}
                  </span>
                  <button
                    type="button"
                    aria-label="Next calendar month"
                    onClick={() =>
                      setCalViewMonth((v) =>
                        v.month === 11
                          ? { year: Math.min(maxYear, v.year + 1), month: 0 }
                          : { year: v.year, month: v.month + 1 },
                      )
                    }
                    className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-7 mb-1 text-center text-[10.5px] font-semibold text-slate-400">
                  {RPT_WEEKDAYS.map((w) => (
                    <span key={w} className="py-1">
                      {w}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-y-0.5">
                  {calCells.map((dt) => {
                    const ymd = rptFormatYMD(dt)
                    const sDt = rptParseYMD(customStart)
                    const eDt = rptParseYMD(customEnd)
                    const dis = dt.getTime() > latestAllowedDt.getTime()
                    const isEdge = rptSameDay(dt, sDt) || rptSameDay(dt, eDt)
                    const inRange = Boolean(
                      sDt &&
                        eDt &&
                        sDt.getTime() <= eDt.getTime() &&
                        dt.getTime() > sDt.getTime() &&
                        dt.getTime() < eDt.getTime(),
                    )
                    return (
                      <button
                        key={ymd}
                        type="button"
                        disabled={dis}
                        onClick={() => {
                          if (customCalTarget === 'start') {
                            setCustom({ start: ymd, end: customEnd })
                            setCustomCalTarget('end')
                          } else {
                            setCustom({ start: customStart, end: ymd })
                            setOpenMenu(null)
                          }
                        }}
                        className={`h-8 text-[12px] tnum transition flex items-center justify-center ${
                          isEdge
                            ? 'bg-blue-600 text-white font-semibold rounded-lg shadow-sm'
                            : inRange
                              ? 'bg-blue-50 text-blue-700 font-medium'
                              : dis
                                ? 'text-slate-300 cursor-not-allowed'
                                : dt.getUTCMonth() === calViewMonth.month
                                  ? 'text-slate-700 hover:bg-slate-100 rounded-lg'
                                  : 'text-slate-300 hover:bg-slate-50 rounded-lg'
                        }`}
                      >
                        {dt.getUTCDate()}
                      </button>
                    )
                  })}
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] gap-2">
                  <span className="text-blue-600 font-medium truncate">
                    Select {customCalTarget === 'start' ? 'Start' : 'End'} Date
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setCustom({ start: rptFormatYMD(rptAddDays(today, -6)), end: rptFormatYMD(today) })
                        setOpenMenu(null)
                      }}
                      className="text-slate-500 font-medium hover:text-blue-600"
                    >
                      7d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustom({ start: rptFormatYMD(rptAddDays(today, -29)), end: rptFormatYMD(today) })
                        setOpenMenu(null)
                      }}
                      className="text-slate-500 font-medium hover:text-blue-600"
                    >
                      30d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustom({ start: '', end: '' })
                        setOpenMenu(null)
                      }}
                      className="text-rose-500 font-medium hover:text-rose-700"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Synchronous PDF Actions */}
          <div className="col-span-2 flex items-center gap-2 w-full lg:w-auto shrink-0 pt-0.5 lg:pt-0">
            <button
              type="button"
              disabled={!canPrint || saving}
              onClick={() => setPreviewOpen(true)}
              className="max-sm:px-2 max-sm:text-xs flex-1 lg:flex-none h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed text-slate-800 text-[13px] font-semibold transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Eye className="w-4 h-4" aria-hidden="true" />
              Preview A4 PDF
            </button>
            <button
              type="button"
              disabled={!canPrint || saving}
              onClick={printLive}
              className="max-sm:px-2 max-sm:text-xs flex-1 lg:flex-none h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-[13px] font-semibold shadow-sm transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              Print / Save PDF
            </button>
          </div>
        </div>

        {customError && (
          <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-[12px] text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" aria-hidden="true" />
            <span className="font-medium leading-snug">{customError}</span>
          </div>
        )}
        {!previewOpen && retry}
      </section>
      )}

      {computed.error ? (
        <section
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-xl p-5 flex items-start gap-3 text-[#991B1B]"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-[13px]">
            <div className="font-bold">Confirmed batch snapshot validation failed</div>
            <p>{computed.error.message}</p>
          </div>
        </section>
      ) : summary ? (
        <div className="space-y-4">
          {/* KPI Summary Card */}
          <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-bold text-[#0F172A]">
                  {summary.periodLabel} · {historical ? 'Saved Summary' : 'Live Summary'}
                </h2>
                <p className="text-[12.5px] text-slate-500 mt-0.5">
                  {summary.dateDisplay} (MYT) · Prepared by {preparedBy} · Generated{' '}
                  {summary.generatedAtMyt}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-[11.5px] font-semibold tabular-nums">
                CO₂ Factor · {CO2_FACTOR} kg CO₂/kg
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="max-lg:bg-transparent max-lg:border-0 max-lg:p-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-[11.5px] font-semibold text-slate-500">Total Diverted</div>
                <div className="text-[20px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                  {summary.totalKg.toFixed(2)} kg
                </div>
                <div className="text-[11px] text-[#047857] font-medium mt-0.5">
                  REUSED + Confirmed RECYCLED
                </div>
              </div>
              <div className="max-lg:bg-transparent max-lg:border-0 max-lg:p-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-[11.5px] font-semibold text-slate-500">CO₂e Saved</div>
                <div className="text-[20px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                  {summary.co2Kg.toFixed(2)} kg CO₂
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">1.39 kg CO₂/kg factor</div>
              </div>
              <div className="max-lg:bg-transparent max-lg:border-0 max-lg:p-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-[11.5px] font-semibold text-slate-500">Finalized Items</div>
                <div className="text-[20px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                  {summary.totalItems}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {summary.recycled.confirmedBatchesCount} confirmed batch
                  {summary.recycled.confirmedBatchesCount === 1 ? '' : 'es'}
                </div>
              </div>
              <div className="max-lg:bg-transparent max-lg:border-0 max-lg:p-0 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3.5">
                <div className="text-[11.5px] font-semibold text-[#991B1B] inline-flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  Hazardous Items
                </div>
                <div className="text-[20px] font-extrabold text-[#B91C1C] tabular-nums mt-0.5">
                  {summary.hazardousCount}
                </div>
                <div className="text-[11px] text-[#7F1D1D] mt-0.5">Fireproof containment</div>
              </div>
            </div>

            {/* Trend chart + Full chronological breakdown */}
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-bold text-[#0F172A]">Weight &amp; CO₂ Trend</h3>
                  <p className="text-[11.5px] text-slate-500">
                    {summary.trendGranularityLabel} · {summary.totalKg.toFixed(2)} kg diverted ·{' '}
                    {summary.co2Kg.toFixed(2)} kg CO₂e saved
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(240px,1fr)] gap-4 items-start">
                <TrendAreaSvg
                  trend={summary.trend}
                  onHover={(e, text) => setTooltip({ x: e.clientX, y: e.clientY, text })}
                  onLeave={() => setTooltip(null)}
                />
                <div className="max-lg:bg-transparent max-lg:border-0 max-lg:p-0 bg-slate-50 border border-slate-200 rounded-lg p-3 max-h-[210px] overflow-y-auto nice-scroll">
                  <div className="text-[11px] font-bold text-slate-600 mb-2">
                    Chronological Intervals ({summary.trend.length})
                  </div>
                  <div className="divide-y divide-slate-200/70 text-[11.5px] tabular-nums">
                    {summary.trend.map((b) => (
                      <div key={b.key} className="max-lg:flex-wrap py-1 flex items-center justify-between gap-2">
                        <span className="text-slate-600">{b.range}</span>
                        <span className="font-semibold text-[#0F172A] whitespace-nowrap">
                          {b.kg.toFixed(2)} kg · {b.co2.toFixed(2)} kg CO₂
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Row 2: Canonical Outcomes & 5 Recyclable Materials */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4 sm:p-5">
              <h3 className="text-[14.5px] font-bold text-[#0F172A] mb-3.5">
                Canonical Outcomes
              </h3>
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <OutcomeDonutSvg
                  reusedCount={summary.reused.count}
                  recycledCount={summary.recycled.count}
                />
                <div className="flex-1 w-full space-y-2.5 text-[12.5px]">
                  <div className="max-lg:bg-transparent max-lg:border-0 max-lg:p-0 rounded-lg border border-blue-200 bg-blue-50/50 p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-[#0F172A] tabular-nums">
                      <span className="inline-flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#214DDB]" />
                        REUSED
                      </span>
                      <span>
                        {summary.reused.count} items · {summary.reused.kg.toFixed(2)} kg (
                        {summary.reused.pctOfItems.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="pl-4 flex justify-between text-[12px] text-slate-600 tabular-nums">
                      <span>Direct Reuse</span>
                      <span>
                        {summary.reused.directReuse.count} ·{' '}
                        {summary.reused.directReuse.kg.toFixed(2)} kg
                      </span>
                    </div>
                    <div className="pl-4 flex justify-between text-[12px] text-slate-600 tabular-nums">
                      <span>Repaired</span>
                      <span>
                        {summary.reused.repaired.count} · {summary.reused.repaired.kg.toFixed(2)}{' '}
                        kg
                      </span>
                    </div>
                  </div>

                  <div className="max-lg:bg-transparent max-lg:border-0 max-lg:p-0 rounded-lg border border-orange-200 bg-orange-50/50 p-3 flex items-center justify-between font-bold text-[#0F172A] tabular-nums">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#C25206]" />
                      RECYCLED
                    </span>
                    <span>
                      {summary.recycled.count} items · {summary.recycled.kg.toFixed(2)} kg (
                      {summary.recycled.pctOfItems.toFixed(1)}%)
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
                <h3 className="text-[14.5px] font-bold text-[#0F172A]">
                  5 Recyclable Materials
                </h3>
                <span className="text-[11.5px] font-medium text-slate-500 tabular-nums">
                  % of Recycled kg ({summary.recycled.kg.toFixed(2)} kg)
                </span>
              </div>
              <div className="space-y-3">
                {summary.materials.map((m) => (
                  <div
                    key={m.key}
                    onMouseMove={(e) =>
                      setTooltip({
                        x: e.clientX,
                        y: e.clientY,
                        text: `${m.name}\n${m.kg.toFixed(2)} kg · ${m.pctOfRecycled.toFixed(1)}% of Recycled kg (${summary.recycled.kg.toFixed(2)} kg)`,
                      })
                    }
                    onMouseLeave={() => setTooltip(null)}
                  >
                    <div className="flex items-center justify-between text-[12.5px] mb-1">
                      <span className="font-semibold text-slate-800">{m.name}</span>
                      <span className="tabular-nums text-slate-600">
                        {m.kg.toFixed(2)} kg{' '}
                        <strong className="text-[#0F172A] ml-1.5 inline-block w-[46px] text-right">
                          {m.pctOfRecycled.toFixed(1)}%
                        </strong>
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${m.pctOfRecycled}%`, background: m.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Row 3: 9 Canonical Categories & 3 Size Tiers */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200/80 shadow-card overflow-hidden">
              <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <h3 className="text-[14.5px] font-bold text-[#0F172A]">
                  9 Canonical Categories
                </h3>
                <span className="text-[11.5px] font-semibold text-slate-500 tabular-nums">
                  {summary.totalItems} items · {summary.totalKg.toFixed(2)} kg
                </span>
              </div>
              <div className="lg:overflow-x-auto">
                <table className="max-lg:block max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:text-[13px] w-full min-w-0 text-left border-collapse text-[12.5px]">
                  <thead className="max-lg:sr-only">
                    <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <th className="py-2.5 pl-4 pr-3 h-auto">Category</th>
                      <th className="py-2.5 px-3 h-auto text-right">Items</th>
                      <th className="py-2.5 px-3 h-auto text-right">Mass (kg)</th>
                      <th className="py-2.5 pl-3 pr-4 h-auto text-right">% Mass</th>
                    </tr>
                  </thead>
                  <tbody className="max-lg:block max-lg:divide-y divide-y divide-slate-100 tabular-nums">
                    {summary.categories.map((row) => (
                      <tr key={row.category} className={`max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto_auto] max-lg:gap-x-4 max-lg:gap-y-1 max-lg:px-4 max-lg:py-3 ${row.count === 0 ? 'text-slate-400' : ''}`}>
                        <td className="max-lg:col-span-full py-2 pl-4 pr-3 h-auto text-[12.5px] font-medium text-[#0F172A]">
                          {CATEGORY_LABELS[row.category]}
                        </td>
                        <td className="max-lg:text-left py-2 px-3 h-auto text-[12.5px] text-right">{row.count}<span className="lg:hidden">{row.count === 1 ? ' item' : ' items'}</span></td>
                        <td className="py-2 px-3 h-auto text-[12.5px] text-right font-semibold text-[#0F172A]">
                          {row.kg.toFixed(2)} kg
                        </td>
                        <td className="py-2 pl-3 pr-4 h-auto text-[12.5px] text-right text-slate-500">
                          {row.pctOfTotalKg.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200/80 shadow-card p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-[14.5px] font-bold text-[#0F172A] mb-3">3 Size Tiers</h3>
                <div className="max-lg:divide-y max-lg:divide-slate-100 max-lg:space-y-0 space-y-2.5">
                  {summary.sizes.map((tier) => (
                    <div
                      key={tier.key}
                      className="max-lg:border-x-0 max-lg:border-t-0 max-lg:last:border-b-0 max-lg:bg-transparent max-lg:rounded-none max-lg:px-0 max-lg:flex-wrap rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2 text-[12.5px]"
                    >
                      <div>
                        <div className="font-bold text-[#0F172A]">{tier.name}</div>
                        <div className="text-[11px] text-slate-500">{tier.dimensions}</div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-bold text-[#0F172A]">{tier.kg.toFixed(2)} kg</div>
                        <div className="text-[11px] text-slate-500">
                          {tier.count} item{tier.count === 1 ? '' : 's'} ({tier.pctOfTotalKg.toFixed(1)}
                          %)
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="max-lg:bg-transparent max-lg:border-0 max-lg:p-0 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11.5px] text-slate-600 space-y-1">
                <div className="font-bold text-[#0F172A]">PDF Scope &amp; Audit Rules</div>
                <p>
                  Includes finalized REUSED items and Admin-confirmed RECYCLED batch snapshots
                  only. Pending batches are excluded.
                </p>
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {/* PRINTABLE A4 REPORT PORTAL (visible on screen when previewOpen, always active for @media print) */}
      {sheet &&
        (printRecord || historical || canPrint) &&
        createPortal(
          <A4PreviewModal
            open={previewOpen}
            sheet={sheet}
            preparedBy={printRecord?.requestedBy.name ?? preparedBy}
            saving={saving}
            retry={retry}
            onPrint={printLive}
            onClose={() => setPreviewOpen(false)}
          />,
          document.body,
        )}

      {/* Floating Chart Tooltip */}
      {tooltip && (
        <div
          className="fixed z-[95] pointer-events-none px-2.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-[11.5px] leading-snug shadow-lg whitespace-pre-line"
          style={{
            left: Math.min(window.innerWidth - 240, tooltip.x + 14),
            top: Math.max(12, tooltip.y - 48),
          }}
        >
          {tooltip.text}
        </div>
      )}
    </div>
  )
}
