import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  BarChart3,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileDown,
  FileText,
  Lock,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import '@/shared/components/print.css'
import { mockMode } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { getDemoSeedExports, isDemoMode } from '@/services'
import {
  RPT_MONTH_NAMES,
  RPT_MONTH_SHORT,
  RPT_PERIOD_META,
  RPT_PLATFORM_START,
  RPT_WEEKDAYS,
  getRptSimToday,
  rptAddDays,
  rptComputeNiceMax,
  rptDaysBetween,
  rptBuildExportFromItems,
  rptFormatShortDisplay,
  rptFormatYMD,
  rptGetMonday,
  rptPad2,
  rptParseYMD,
  rptSameDay,
  type ExportRecord,
  type ReportPeriod,
} from '../components/reportUtils'

type PresetKey =
  | 'normal'
  | 'charts'
  | 'custom-error'
  | 'loading'
  | 'empty'
  | 'no-results'
  | 'api-error'
  | 'drawer-error'
  | 'retry-limit'
  | 'printable'

type ModalState =
  | { kind: 'duplicate'; rec: ExportRecord }
  | { kind: 'cancel'; id: string }
  | { kind: 'failed'; rec: ExportRecord }
  | null

function TrendAreaSvg({
  rec,
  onHover,
  onLeave,
  height = 178,
}: {
  rec: ExportRecord
  onHover?: (e: React.MouseEvent, html: string) => void
  onLeave?: () => void
  height?: number
}) {
  const data = rec.weeklyTrend
  if (!data.length) return null
  const W = 450
  const H = height
  const m = { top: 14, right: 16, bottom: 26, left: 36 }
  const iw = W - m.left - m.right
  const ih = H - m.top - m.bottom
  const maxVal = rptComputeNiceMax(Math.max(...data.map((d) => d.weight), 1))
  const pts = data.map((d, i) => ({
    ...d,
    x: m.left + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw),
    y: m.top + ih - (d.weight / maxVal) * ih,
  }))
  const lineD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ')
  const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${(m.top + ih).toFixed(1)} L${pts[0].x.toFixed(1)},${(m.top + ih).toFixed(1)} Z`

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block max-h-[190px]">
      <defs>
        <linearGradient id="rptSvgTrendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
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
            <text x={m.left - 8} y={y + 3.5} textAnchor="end" fontSize={10} fill="#94A3B8">
              {Math.round(v)}
            </text>
          </g>
        )
      })}
      <path d={areaD} fill="url(#rptSvgTrendGrad)" />
      <path
        d={lineD}
        fill="none"
        stroke="#2563EB"
        strokeWidth={2.3}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {pts.map((p) => (
        <g key={p.label}>
          <circle
            cx={p.x}
            cy={p.y}
            r={4.5}
            fill="#FFFFFF"
            stroke="#2563EB"
            strokeWidth={2.2}
            className="cursor-pointer transition-transform"
            onMouseMove={(e) =>
              onHover?.(
                e,
                `${p.label} · ${p.range}\n${p.weight.toFixed(1)} kg diverted · ${p.co2.toFixed(2)} kg CO₂e saved`,
              )
            }
            onMouseLeave={onLeave}
          />
          <text
            x={p.x}
            y={H - 6}
            textAnchor="middle"
            fontSize={10.5}
            fill="#64748B"
            fontWeight={500}
          >
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  )
}

function OutcomeDonutSvg({
  rec,
  onHover,
  onLeave,
}: {
  rec: ExportRecord
  onHover?: (e: React.MouseEvent, html: string) => void
  onLeave?: () => void
}) {
  const cx = 76
  const cy = 76
  const oR = 66
  const iR = 45
  const total = rec.items || rec.outcomes.reduce((s, o) => s + o.count, 0)
  let cursor = -Math.PI / 2

  return (
    <svg viewBox="0 0 152 152" width={152} height={152} className="block shrink-0">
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
        rec.outcomes.map((o) => {
          if (o.count <= 0) return null
          const a = (o.count / total) * Math.PI * 2
          const s = cursor + 0.02
          const e = cursor + Math.max(a - 0.02, 0.02)
          cursor += a
          const p1 = { x: cx + oR * Math.cos(s), y: cy + oR * Math.sin(s) }
          const p2 = { x: cx + oR * Math.cos(e), y: cy + oR * Math.sin(e) }
          const p3 = { x: cx + iR * Math.cos(e), y: cy + iR * Math.sin(e) }
          const p4 = { x: cx + iR * Math.cos(s), y: cy + iR * Math.sin(s) }
          const lg = e - s > Math.PI ? 1 : 0
          const d = `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${oR} ${oR} 0 ${lg} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} A ${iR} ${iR} 0 ${lg} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`
          const pct = ((o.count / total) * 100).toFixed(1)
          return (
            <path
              key={o.name}
              d={d}
              fill={o.color}
              className="cursor-pointer transition-opacity hover:opacity-85"
              onMouseMove={(ev) =>
                onHover?.(ev, `${o.name}\n${o.count} items · ${pct}% of ${total} items`)
              }
              onMouseLeave={onLeave}
            />
          )
        })
      )}
      <text x={cx} y={cy - 2} textAnchor="middle" fontSize={23} fontWeight={800} fill="#0F172A">
        {total}
      </text>
      <text x={cx} y={cy + 15} textAnchor="middle" fontSize={11} fontWeight={500} fill="#64748B">
        Items
      </text>
    </svg>
  )
}

function getNextExportSeq(list: readonly ExportRecord[]): number {
  let maxSeq = 0
  for (const rec of list) {
    const match = /-(\d+)$/.exec(rec.id)
    if (match) maxSeq = Math.max(maxSeq, Number(match[1]))
  }
  return maxSeq + 1
}

export function ReportsPage() {
  const { data } = useWorkspace()
  const [demoMode, setDemoMode] = useState(() => mockMode && isDemoMode())
  const [, setClockTick] = useState(0)
  const [period, setPeriod] = useState<ReportPeriod>('Monthly')
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const t = getRptSimToday()
    return { year: t.getFullYear(), month: t.getMonth() }
  })
  const [selectedYear, setSelectedYear] = useState(() => getRptSimToday().getFullYear())
  const [selectedWeekStart, setSelectedWeekStart] = useState(() => rptGetMonday(getRptSimToday()))
  const [customStart, setCustomStart] = useState(() =>
    rptFormatYMD(rptAddDays(getRptSimToday(), -6)),
  )
  const [customEnd, setCustomEnd] = useState(() => rptFormatYMD(getRptSimToday()))
  const [customCalTarget, setCustomCalTarget] = useState<'start' | 'end'>('start')
  const [pickerYearView, setPickerYearView] = useState(() => getRptSimToday().getFullYear())
  const [calViewMonth, setCalViewMonth] = useState(() => {
    const t = getRptSimToday()
    return { year: t.getFullYear(), month: t.getMonth() }
  })
  const [genError, setGenError] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)

  const [openMenu, setOpenMenu] = useState<'period' | 'context' | 'custom' | null>(null)
  const [exports, setExports] = useState<ExportRecord[]>(() =>
    mockMode && isDemoMode() ? getDemoSeedExports() : [],
  )
  const [nextSeq, setNextSeq] = useState(() =>
    mockMode && isDemoMode() ? getNextExportSeq(getDemoSeedExports()) : 1,
  )
  const [historyMode, setHistoryMode] = useState<'ready' | 'loading' | 'empty' | 'error'>(() =>
    mockMode && isDemoMode() ? 'ready' : 'empty',
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [refreshing, setRefreshing] = useState(false)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerExportId, setDrawerExportId] = useState(() => getDemoSeedExports()[0]?.id ?? '')
  const [drawerMode, setDrawerMode] = useState<'ready' | 'loading' | 'empty' | 'error'>('ready')
  const [previewRec, setPreviewRec] = useState<ExportRecord | null>(null)
  const [modal, setModal] = useState<ModalState>(null)
  const [auditOpen, setAuditOpen] = useState(false)
  const [activePreset, setActivePreset] = useState<PresetKey>('normal')
  const [toast, setToast] = useState<{ tone: 'info' | 'success' | 'warning' | 'error'; msg: string } | null>(null)
  const [tooltip, setTooltip] = useState<{ x: number; y: number; text: string } | null>(null)

  const genRef = useRef<HTMLDivElement>(null)
  const exportsRef = useRef(exports)
  exportsRef.current = exports
  const nextSeqRef = useRef(nextSeq)
  nextSeqRef.current = nextSeq
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const pageSize = 4

  const today = getRptSimToday()
  const maxYear = Math.max(today.getFullYear(), new Date(Date.now()).getFullYear())
  const selectableYears = Array.from(
    { length: Math.max(1, maxYear - 2022 + 1) },
    (_, i) => maxYear - i,
  )

  const scheduleTimeout = (fn: () => void, ms: number) => {
    const handle = setTimeout(() => {
      timersRef.current.delete(handle)
      fn()
    }, ms)
    timersRef.current.add(handle)
    return handle
  }

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((h) => clearTimeout(h))
      timers.clear()
    }
  }, [])

  useEffect(() => {
    const syncDemo = () => {
      const demo = mockMode && isDemoMode()
      const initial = demo ? getDemoSeedExports() : []
      const next = demo ? getNextExportSeq(initial) : 1
      setDemoMode(demo)
      setExports(initial)
      nextSeqRef.current = next
      setNextSeq(next)
      setHistoryMode(demo ? 'ready' : 'empty')
      setCurrentPage(1)
      if (!demo) setAuditOpen(false)
    }
    const syncClock = () => setClockTick((t) => t + 1)
    window.addEventListener('apcycle-demo', syncDemo)
    window.addEventListener('apcycle-clock', syncClock)
    return () => {
      window.removeEventListener('apcycle-demo', syncDemo)
      window.removeEventListener('apcycle-clock', syncClock)
    }
  }, [])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (genRef.current && !genRef.current.contains(e.target as Node)) setOpenMenu(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null)
        setModal(null)
        setAuditOpen(false)
        setPreviewRec(null)
        setDrawerOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  const showToast = (tone: 'info' | 'success' | 'warning' | 'error', msg: string) =>
    setToast({ tone, msg })

  const getActiveRange = () => {
    if (period === 'Monthly') {
      const start = new Date(selectedMonth.year, selectedMonth.month, 1)
      const end = new Date(selectedMonth.year, selectedMonth.month + 1, 0)
      return {
        start: rptFormatYMD(start),
        end: rptFormatYMD(end),
        label: `Monthly (${RPT_MONTH_SHORT[selectedMonth.month]} ${selectedMonth.year})`,
        display: `${rptFormatShortDisplay(start)} – ${rptFormatShortDisplay(end)}`,
        shortWeek: '',
      }
    }
    if (period === 'Yearly') {
      const start = new Date(selectedYear, 0, 1)
      const end = new Date(selectedYear, 11, 31)
      return {
        start: rptFormatYMD(start),
        end: rptFormatYMD(end),
        label: `Yearly (${selectedYear})`,
        display: `${rptFormatShortDisplay(start)} – ${rptFormatShortDisplay(end)}`,
        shortWeek: '',
      }
    }
    if (period === 'Weekly') {
      const s = rptGetMonday(selectedWeekStart)
      const e = rptAddDays(s, 6)
      const capped = e > today ? today : e
      const sameMonth =
        s.getMonth() === capped.getMonth() && s.getFullYear() === capped.getFullYear()
      const shortWeek = sameMonth
        ? `${rptPad2(s.getDate())}–${rptPad2(capped.getDate())} ${RPT_MONTH_SHORT[capped.getMonth()]} ${capped.getFullYear()}`
        : `${rptPad2(s.getDate())} ${RPT_MONTH_SHORT[s.getMonth()]}–${rptPad2(capped.getDate())} ${RPT_MONTH_SHORT[capped.getMonth()]}`
      return {
        start: rptFormatYMD(s),
        end: rptFormatYMD(capped),
        label: `Weekly (${shortWeek})`,
        display: `${rptFormatShortDisplay(s)} – ${rptFormatShortDisplay(capped)}`,
        shortWeek,
      }
    }
    if (period === 'All-Time') {
      return {
        start: 'First record',
        end: 'Today',
        label: `All-Time (2023–${String(today.getFullYear()).slice(-2)})`,
        display: `01 Jan 2023 – ${rptFormatShortDisplay(today)}`,
        shortWeek: '',
      }
    }
    const s = rptParseYMD(customStart)
    const e = rptParseYMD(customEnd)
    return {
      start: customStart,
      end: customEnd,
      label:
        s && e
          ? `Custom (${rptPad2(s.getDate())} ${RPT_MONTH_SHORT[s.getMonth()]}–${rptPad2(e.getDate())} ${RPT_MONTH_SHORT[e.getMonth()]})`
          : 'Custom Range',
      display:
        s && e
          ? `${rptFormatShortDisplay(s)} – ${rptFormatShortDisplay(e)}`
          : 'Unselected date range',
      shortWeek: '',
    }
  }

  const validateCustom = (sStr: string, eStr: string) => {
    const liveToday = getRptSimToday()
    const s = rptParseYMD(sStr)
    const e = rptParseYMD(eStr)
    if (!s || !e) return 'Select both a start date and an end date.'
    if (s > e) return 'Start Date cannot be later than End Date.'
    if (e > liveToday) return `End Date must be on or before ${rptFormatShortDisplay(liveToday)} (MYT).`
    const span = rptDaysBetween(sStr, eStr)
    if (span > 366) return `${span} days exceeds the 366-day limit. Choose All-Time or Yearly.`
    return null
  }

  const activeRange = getActiveRange()

  const executeGenerate = (range = activeRange) => {
    setModal(null)
    setIsGenerating(true)
    scheduleTimeout(() => {
      const liveToday = getRptSimToday()
      const seq = Math.max(nextSeqRef.current, getNextExportSeq(exportsRef.current))
      nextSeqRef.current = seq + 1
      setNextSeq(seq + 1)
      const newId = `EXP-${liveToday.getFullYear()}-${String(seq).padStart(3, '0')}`
      const now = new Date(Date.now())
      const newRec = rptBuildExportFromItems(
        data.items,
        {
          id: newId,
          periodType: period,
          periodLabel: range.label,
          dateStart: range.start === 'First record' ? '2023-01-01' : range.start,
          dateEnd: range.end === 'Today' ? rptFormatYMD(liveToday) : range.end,
          dateDisplay: range.display,
          requestedBy: data.me.name,
          requestedAt: `${rptPad2(liveToday.getDate())} ${RPT_MONTH_SHORT[liveToday.getMonth()]}, ${rptPad2(now.getHours())}:${rptPad2(now.getMinutes())}`,
          status: 'In Progress',
          progress: 22,
        },
        data.batches,
      )
      setExports((prev) => [newRec, ...prev])
      setHistoryMode('ready')
      setCurrentPage(1)
      setIsGenerating(false)
      showToast('info', `${newId} queued.`)
      scheduleTimeout(() => {
        setExports((prev) =>
          prev.map((x) =>
            x.id === newId && x.status === 'In Progress'
              ? { ...x, status: 'Completed', progress: 100 }
              : x,
          ),
        )
        showToast('success', `${newId} is ready. View charts or download the PDF.`)
      }, 2800)
    }, 550)
  }

  const handleGenerateClick = () => {
    if (isGenerating) return
    if (period === 'Custom') {
      const err = validateCustom(customStart, customEnd)
      setGenError(err)
      if (err) {
        showToast('error', err)
        return
      }
    }
    const existing = exports.find(
      (e) => e.status === 'Completed' && e.periodLabel === activeRange.label,
    )
    if (existing) {
      setModal({ kind: 'duplicate', rec: existing })
      return
    }
    executeGenerate(activeRange)
  }

  const applyPreset = (preset: PresetKey) => {
    if (import.meta.env.VITE_DATA_MODE === 'api') return
    setOpenMenu(null)
    setModal(null)
    setPreviewRec(null)
    setAuditOpen(false)
    setGenError(null)
    setSearchQuery('')
    setCurrentPage(1)
    setHistoryMode('ready')
    setDrawerMode('ready')
    setActivePreset(preset)

    if (preset === 'normal') {
      const liveToday = getRptSimToday()
      setPeriod('Monthly')
      setSelectedMonth({ year: liveToday.getFullYear(), month: liveToday.getMonth() })
      setDrawerOpen(false)
      if (demoMode && exportsRef.current.length === 0) {
        const restored = getDemoSeedExports()
        setExports(restored)
        const next = getNextExportSeq(restored)
        nextSeqRef.current = next
        setNextSeq(next)
        setHistoryMode('ready')
      } else if (exportsRef.current.length === 0) {
        setHistoryMode('empty')
      }
    } else if (preset === 'charts') {
      setDrawerExportId('EXP-2026-064')
      setDrawerMode('ready')
      setDrawerOpen(true)
    } else if (preset === 'custom-error') {
      const liveToday = getRptSimToday()
      setDrawerOpen(false)
      setPeriod('Custom')
      const errStart = rptFormatYMD(liveToday)
      const errEnd = rptFormatYMD(rptAddDays(liveToday, -6))
      setCustomStart(errStart)
      setCustomEnd(errEnd)
      setGenError(validateCustom(errStart, errEnd))
    } else if (preset === 'loading') {
      setDrawerOpen(false)
      setHistoryMode('loading')
    } else if (preset === 'empty') {
      setDrawerOpen(false)
      setHistoryMode('empty')
    } else if (preset === 'no-results') {
      setDrawerOpen(false)
      setSearchQuery('EXP-999')
    } else if (preset === 'api-error') {
      setDrawerOpen(false)
      setHistoryMode('error')
    } else if (preset === 'drawer-error') {
      setDrawerExportId('EXP-2026-064')
      setDrawerMode('error')
      setDrawerOpen(true)
    } else if (preset === 'retry-limit') {
      setDrawerOpen(false)
      setExports((prev) =>
        prev.map((x) =>
          x.id === 'EXP-2026-061'
            ? { ...x, status: 'Failed', retries: 3, maxRetries: 3, errorReason: 'Retry limit reached' }
            : x,
        ),
      )
      const target = exports.find((x) => x.id === 'EXP-2026-061')
      if (target) setModal({ kind: 'failed', rec: { ...target, retries: 3, maxRetries: 3 } })
    } else if (preset === 'printable') {
      setDrawerOpen(false)
      setPreviewRec(exports.find((x) => x.id === 'EXP-2026-064') ?? exports[0])
    }
  }

  const retryExport = (id: string) => {
    const rec = exports.find((x) => x.id === id)
    if (!rec) return
    if (rec.status === 'Failed' && (rec.retries ?? 0) >= (rec.maxRetries ?? 3)) {
      setModal({ kind: 'failed', rec })
      return
    }
    setModal(null)
    setExports((prev) =>
      prev.map((x) =>
        x.id === id
          ? { ...x, retries: (x.retries ?? 0) + 1, status: 'Retrying', errorReason: null }
          : x,
      ),
    )
    showToast('info', `Retrying ${id}...`)
    scheduleTimeout(() => {
      setExports((prev) =>
        prev.map((x) => (x.id === id && x.status === 'Retrying' ? { ...x, status: 'Completed' } : x)),
      )
      showToast('success', `${id} retry succeeded.`)
    }, 2000)
  }

  const regenerateExport = (id: string) => {
    setExports((prev) => prev.map((x) => (x.id === id ? { ...x, status: 'In Progress' } : x)))
    showToast('info', `Regenerating ${id}...`)
    scheduleTimeout(() => {
      const liveToday = getRptSimToday()
      setExports((prev) =>
        prev.map((x) =>
          x.id === id && x.status === 'In Progress'
            ? {
                ...x,
                status: 'Completed',
                requestedAt: `${rptPad2(liveToday.getDate())} ${RPT_MONTH_SHORT[liveToday.getMonth()]}, Just now`,
              }
            : x,
        ),
      )
      showToast('success', `${id} regenerated for another 90 days.`)
    }, 1800)
  }

  const triggerRefresh = () => {
    setRefreshing(true)
    setHistoryMode('loading')
    scheduleTimeout(() => {
      setRefreshing(false)
      setHistoryMode(exportsRef.current.length === 0 ? 'empty' : 'ready')
      setActivePreset('normal')
      showToast('info', 'Export history refreshed.')
    }, 650)
  }

  const q = searchQuery.trim().toLowerCase()
  const filtered = q
    ? exports.filter((e) =>
        `${e.id} ${e.periodLabel} ${e.dateDisplay} ${e.requestedBy} ${e.status}`
          .toLowerCase()
          .includes(q),
      )
    : exports
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const startIdx = (safePage - 1) * pageSize
  const pageItems = filtered.slice(startIdx, startIdx + pageSize)
  const drawerRec = exports.find((e) => e.id === drawerExportId) ?? exports[0]

  const presets: { key: PresetKey; label: string; tone: 'default' | 'amber' | 'emerald' }[] = [
    { key: 'normal', label: 'Normal', tone: 'default' },
    { key: 'charts', label: 'View Charts', tone: 'default' },
    { key: 'custom-error', label: 'Custom Error', tone: 'amber' },
    { key: 'loading', label: 'Skeleton', tone: 'amber' },
    { key: 'empty', label: 'Empty', tone: 'amber' },
    { key: 'no-results', label: 'No Results', tone: 'amber' },
    { key: 'api-error', label: 'API Error', tone: 'amber' },
    { key: 'drawer-error', label: 'Chart Error', tone: 'amber' },
    { key: 'retry-limit', label: 'Retry Limit', tone: 'amber' },
    { key: 'printable', label: 'Printable PDF', tone: 'emerald' },
  ]

  const renderStatusBadge = (rec: ExportRecord) => {
    if (rec.status === 'Completed')
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Completed
        </span>
      )
    if (rec.status === 'In Progress')
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
          In Progress
        </span>
      )
    if (rec.status === 'Failed') {
      const lim = (rec.retries ?? 0) >= (rec.maxRetries ?? 3)
      return (
        <div className="inline-flex flex-col items-start gap-0.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/80">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Failed
          </span>
          <button
            type="button"
            onClick={() => setModal({ kind: 'failed', rec })}
            className="text-[10.5px] text-rose-600 hover:underline pl-0.5 font-medium"
          >
            {lim ? 'Retry limit reached' : rec.errorReason || 'Error'} · Details
          </button>
        </div>
      )
    }
    if (rec.status === 'Cancelled')
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          Cancelled
        </span>
      )
    if (rec.status === 'Retrying')
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
          Retrying...
        </span>
      )
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        Expired
      </span>
    )
  }

  const renderActions = (rec: ExportRecord, isMob: boolean) => {
    if (rec.status === 'Completed')
      return (
        <div className={`flex items-center ${isMob ? 'gap-2 pt-2.5 border-t border-slate-100' : 'justify-end gap-1.5'}`}>
          <button
            type="button"
            onClick={() => {
              setDrawerExportId(rec.id)
              setDrawerMode('ready')
              setDrawerOpen(true)
            }}
            className={`${isMob ? 'flex-1 h-9' : 'h-8 px-2.5'} rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-slate-500" />
            View Charts
          </button>
          <button
            type="button"
            onClick={() => setPreviewRec(rec)}
            title="Open printable PDF report"
            aria-label={`Open printable PDF report for ${rec.id}`}
            className={`${isMob ? 'h-9 w-9' : 'h-8 w-8'} rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600 text-slate-500 inline-flex items-center justify-center transition shrink-0`}
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
        </div>
      )
    if (rec.status === 'In Progress')
      return (
        <div className={`flex items-center ${isMob ? 'gap-2 pt-2.5 border-t border-slate-100' : 'justify-end gap-2'}`}>
          <span className={`${isMob ? 'flex-1 h-9 justify-center' : 'h-8 px-2.5'} rounded-lg bg-slate-50 border border-slate-200 text-slate-500 text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap`}>
            <RefreshCw className="w-3.5 h-3.5 text-blue-500 rpt-spin-slow" />
            Generating...
          </span>
          <button
            type="button"
            onClick={() => setModal({ kind: 'cancel', id: rec.id })}
            className="text-[11.5px] font-medium text-slate-400 hover:text-rose-600 transition px-1.5"
          >
            Cancel
          </button>
        </div>
      )
    if (rec.status === 'Retrying')
      return (
        <div className={`flex items-center ${isMob ? 'pt-2.5 border-t border-slate-100' : 'justify-end'}`}>
          <span className={`${isMob ? 'w-full h-9' : 'h-8 px-3'} rounded-lg bg-slate-50 border border-slate-200 text-slate-500 text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap`}>
            <RefreshCw className="w-3.5 h-3.5 text-blue-500 rpt-spin-slow" />
            Retrying...
          </span>
        </div>
      )
    if (rec.status === 'Failed' || rec.status === 'Cancelled') {
      const lim = rec.status === 'Failed' && (rec.retries ?? 0) >= (rec.maxRetries ?? 3)
      if (lim)
        return (
          <div className={`flex items-center ${isMob ? 'pt-2.5 border-t border-slate-100' : 'justify-end'}`}>
            <button
              type="button"
              onClick={() => setModal({ kind: 'failed', rec })}
              className={`${isMob ? 'w-full h-9' : 'h-8 px-3'} rounded-lg border border-slate-200 bg-slate-50 text-[11.5px] font-semibold text-slate-400 inline-flex items-center justify-center`}
            >
              Retry limit reached
            </button>
          </div>
        )
      return (
        <div className={`flex items-center ${isMob ? 'pt-2.5 border-t border-slate-100' : 'justify-end'}`}>
          <button
            type="button"
            onClick={() => retryExport(rec.id)}
            className={`${isMob ? 'w-full h-9' : 'h-8 px-3'} rounded-lg border border-rose-200 bg-rose-50/60 hover:bg-rose-100/70 text-[12px] font-semibold text-rose-700 inline-flex items-center justify-center gap-1.5`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )
    }
    return (
      <div className={`flex items-center ${isMob ? 'pt-2.5 border-t border-slate-100' : 'justify-end'}`}>
        <button
          type="button"
          onClick={() => regenerateExport(rec.id)}
          className={`${isMob ? 'w-full h-9' : 'h-8 px-3'} rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100/80 text-[12px] font-semibold text-amber-800 inline-flex items-center justify-center`}
        >
          Regenerate
        </button>
      </div>
    )
  }

  const calCells = (() => {
    const { year, month } = calViewMonth
    const firstOfMonth = new Date(year, month, 1)
    const calStart = rptAddDays(firstOfMonth, -((firstOfMonth.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, idx) => rptAddDays(calStart, idx))
  })()

  const auditGroups = import.meta.env.VITE_DATA_MODE === 'api' ? [] : [
    {
      group: 'Download & Core',
      badge: 'bg-indigo-100 text-indigo-700',
      items: [
        { title: '01 · Printable Report & PDF with Charts', desc: 'A4 preview & Print / Export PDF embedding KPIs plus all 3 visual charts.', run: () => applyPreset('printable') },
        { title: '02 · Custom Calendar (Start & End Focus)', desc: 'Expanded range calendar with max date limit and 7d / 30d shortcuts.', run: () => { setAuditOpen(false); setPeriod('Custom'); setCustomCalTarget('end'); setOpenMenu('custom') } },
        { title: '03 · Range Validation Errors (4 rules)', desc: 'Empty date, Start > End, future End Date, and > 366-day limit.', run: () => applyPreset('custom-error') },
      ],
    },
    {
      group: 'Dialogs & Feedback',
      badge: 'bg-amber-100 text-amber-800',
      items: [
        { title: '04a · Duplicate Report Warning Dialog', desc: 'Warns before duplicating a completed period.', run: () => { setAuditOpen(false); setModal({ kind: 'duplicate', rec: exports[0] }) } },
        { title: '04b · Cancel Export Job Dialog', desc: 'Confirms cancelling an in-progress generation.', run: () => { setAuditOpen(false); setModal({ kind: 'cancel', id: 'EXP-2026-062' }) } },
        { title: '04c · Export Failed & Retry Limit Dialog', desc: 'Shows error code and locks Retry at 3/3.', run: () => applyPreset('retry-limit') },
        { title: '05 · History Skeleton / Empty / No Results / Error', desc: 'Loading shimmer, 0-total empty, zero-match search, HTTP 503.', run: () => applyPreset('loading') },
        { title: '06 · Visual Charts Drawer States', desc: 'Normal charts, loading skeleton, empty, and chart error reload.', run: () => applyPreset('drawer-error') },
      ],
    },
    {
      group: 'Edge Cases',
      badge: 'bg-rose-100 text-rose-700',
      items: [
        { title: '09 · Expired Report (Page 3)', desc: 'Jump to Page 3 to inspect EXP-2026-076 Regenerate button.', run: () => { applyPreset('normal'); setCurrentPage(3) } },
        { title: '10 · Pre-launch Year Selector (2022 Disabled)', desc: 'Select Year dropdown with 2022 disabled as Pre-launch.', run: () => { applyPreset('normal'); setPeriod('Yearly'); setOpenMenu('context') } },
        { title: '11 · Chart Hover Tooltips', desc: 'Open Visual Charts and hover points, bars, or donut slices.', run: () => applyPreset('charts') },
      ],
    },
  ]

  const isCustom = period === 'Custom'
  const showContext = period === 'Monthly' || period === 'Yearly' || period === 'Weekly'

  return (
    <div className="max-w-[1160px] space-y-5">
      {/* Page Heading + States Strip */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[20px] sm:text-[22px] font-bold text-[#0F172A] tracking-tight">
              Reports &amp; Export
            </h1>
          </div>
          {import.meta.env.VITE_DATA_MODE !== 'api' && demoMode && (
            <button
              type="button"
              onClick={() => setAuditOpen(true)}
              className="px-2.5 py-1.5 text-[11.5px] font-semibold rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 whitespace-nowrap inline-flex items-center gap-1.5 transition"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              State Catalog (17)
            </button>
          )}
        </div>

        {import.meta.env.VITE_DATA_MODE !== 'api' && demoMode && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <span className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold mr-1 shrink-0">
              States:
            </span>
            {presets.map((p) => {
              const active = activePreset === p.key
              const cls = active
                ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                : p.tone === 'emerald'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : p.tone === 'amber'
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => applyPreset(p.key)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border whitespace-nowrap transition ${cls}`}
                >
                  {p.label}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* CARD 1: GENERATE NEW EXPORT */}
      <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3.5 gap-2">
          <h2 className="text-[14px] font-semibold text-[#0F172A]">Generate New Export</h2>
          <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
            {isCustom ? 'Custom range · Editable' : 'Auto range · Read-only'}
          </span>
        </div>

        <div ref={genRef} className="relative grid grid-cols-2 sm:flex sm:flex-col lg:flex-row lg:items-end gap-3">
          {/* Report Period */}
          <div className={`relative w-full lg:w-[140px] shrink-0 ${!showContext ? 'col-span-2' : ''}`}>
            <label className="block text-[11.5px] font-medium text-slate-600 mb-1.5">
              Report Period
            </label>
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'period' ? null : 'period')}
              className="w-full h-10 px-3 rounded-lg bg-white border border-slate-300 hover:border-slate-400 flex items-center justify-between text-[13px] font-medium text-slate-800 transition"
            >
              <span>{period}</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${openMenu === 'period' ? 'rotate-180' : ''}`}
              />
            </button>
            {openMenu === 'period' && (
              <div className="absolute left-0 right-0 top-[calc(100%+6px)] bg-white rounded-xl border border-slate-200 shadow-popover py-1.5 z-30 ap-pop-in">
                {RPT_PERIOD_META.map((p) => {
                  const active = p.key === period
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => {
                        setPeriod(p.key)
                        setGenError(
                          p.key === 'Custom' ? validateCustom(customStart, customEnd) : null,
                        )
                        setOpenMenu(null)
                      }}
                      className={`w-full px-3.5 py-2 flex items-center justify-between text-[13px] transition ${
                        active
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{p.title}</span>
                      {active && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Contextual Picker */}
          {showContext && (
            <div className="relative w-full lg:w-[168px] shrink-0">
              <label className="block text-[11.5px] font-medium text-slate-600 mb-1.5">
                {period === 'Monthly' ? 'Month' : period === 'Yearly' ? 'Year' : 'Week'}
              </label>
              <button
                type="button"
                onClick={() => {
                  if (period === 'Monthly') setPickerYearView(selectedMonth.year)
                  if (period === 'Weekly')
                    setCalViewMonth({
                      year: selectedWeekStart.getFullYear(),
                      month: selectedWeekStart.getMonth(),
                    })
                  setOpenMenu(openMenu === 'context' ? null : 'context')
                }}
                className="w-full h-10 px-3 rounded-lg bg-white border border-slate-300 hover:border-slate-400 flex items-center justify-between text-[13px] font-medium text-slate-800 transition"
              >
                <span className="truncate">
                  {period === 'Monthly'
                    ? `${RPT_MONTH_NAMES[selectedMonth.month]} ${selectedMonth.year}`
                    : period === 'Yearly'
                      ? String(selectedYear)
                      : activeRange.shortWeek}
                </span>
                <Calendar className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
              </button>

              {openMenu === 'context' && period === 'Monthly' && (
                <div className="absolute left-0 top-[calc(100%+6px)] w-[260px] max-w-[90vw] bg-white rounded-xl border border-slate-200 shadow-popover p-3.5 z-30 ap-pop-in">
                  <div className="flex items-center justify-between mb-3 px-1">
                    <button
                      type="button"
                      disabled={pickerYearView <= 2022}
                      onClick={() => setPickerYearView((y) => Math.max(2022, y - 1))}
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600 disabled:text-slate-300"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-[13px] font-bold text-[#0F172A]">{pickerYearView}</span>
                    <button
                      type="button"
                      disabled={pickerYearView >= maxYear}
                      onClick={() => setPickerYearView((y) => Math.min(maxYear, y + 1))}
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600 disabled:text-slate-300"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {RPT_MONTH_SHORT.map((name, idx) => {
                      const sel =
                        selectedMonth.year === pickerYearView && selectedMonth.month === idx
                      const dis =
                        pickerYearView < 2023 ||
                        pickerYearView > today.getFullYear() ||
                        (pickerYearView === today.getFullYear() &&
                          idx > today.getMonth())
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
                  <div className="mt-2.5 pt-2 border-t border-slate-100 text-[10.5px] text-slate-400">
                    Reports are available from January 2023.
                  </div>
                </div>
              )}

              {openMenu === 'context' && period === 'Yearly' && (
                <div className="absolute left-0 top-[calc(100%+6px)] w-[205px] bg-white rounded-xl border border-slate-200 shadow-popover py-1.5 z-30 ap-pop-in">
                  <div className="px-3.5 py-1.5 text-[11px] font-semibold text-slate-400 border-b border-slate-100 mb-1">
                    Select year
                  </div>
                  {selectableYears.map((y) => {
                    const dis = y < 2023
                    const active = selectedYear === y
                    return (
                      <button
                        key={y}
                        type="button"
                        disabled={dis}
                        onClick={() => {
                          setSelectedYear(y)
                          setOpenMenu(null)
                        }}
                        className={`w-full px-3.5 py-2 flex items-center justify-between text-[13px] transition ${
                          active
                            ? 'bg-blue-50 text-blue-700 font-semibold'
                            : dis
                              ? 'text-slate-300 cursor-not-allowed'
                              : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="tnum">{y}</span>
                        {dis ? (
                          <span className="text-[10.5px] font-medium text-slate-400">
                            Pre-launch
                          </span>
                        ) : active ? (
                          <Check className="w-3.5 h-3.5 text-blue-600" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              )}

              {openMenu === 'context' && period === 'Weekly' && (
                <div className="absolute left-0 top-[calc(100%+6px)] w-[290px] max-w-[90vw] bg-white rounded-xl border border-slate-200 shadow-popover p-3.5 z-30 ap-pop-in">
                  <div className="flex items-center justify-between mb-2.5 px-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCalViewMonth((v) =>
                          v.month === 0
                            ? { year: Math.max(2023, v.year - 1), month: 11 }
                            : { year: v.year, month: v.month - 1 },
                        )
                      }
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-[13px] font-bold text-[#0F172A]">
                      {RPT_MONTH_NAMES[calViewMonth.month]} {calViewMonth.year}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCalViewMonth((v) =>
                          v.month === 11
                            ? { year: Math.min(maxYear, v.year + 1), month: 0 }
                            : { year: v.year, month: v.month + 1 },
                        )
                      }
                      className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                    >
                      <ChevronRight className="w-4 h-4" />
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
                      const wkEnd = calCells[w * 7 + 6]
                      const dis = wkStart > today || wkEnd < RPT_PLATFORM_START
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
                                      : dt.getMonth() === calViewMonth.month
                                        ? 'text-slate-700'
                                        : 'text-slate-300'
                                }`}
                              >
                                {dt.getDate()}
                              </span>
                            )
                          })}
                        </button>
                      )
                    })}
                  </div>
                  <div className="mt-2.5 pt-2 border-t border-slate-100 text-[10.5px] text-slate-400">
                    Latest available date · {rptFormatShortDisplay(today)} (MYT)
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
                  <Lock className="w-3 h-3" />
                  Read-only
                </span>
              )}
            </div>

            {!isCustom ? (
              <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                <div className="h-10 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-500 flex items-center justify-between gap-1.5 tnum select-none min-w-0">
                  <span className="truncate">{activeRange.start}</span>
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />
                </div>
                <span className="hidden sm:flex h-10 items-center text-slate-400 text-xs font-medium shrink-0">
                  →
                </span>
                <div className="h-10 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-500 flex items-center justify-between gap-1.5 tnum select-none min-w-0">
                  <span className="truncate">{activeRange.end}</span>
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />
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
                    genError
                      ? 'border-rose-400 ring-2 ring-rose-500/15 bg-rose-50/40 text-rose-700'
                      : customCalTarget === 'start' && openMenu === 'custom'
                        ? 'border-blue-600 ring-2 ring-blue-500/20 bg-white text-slate-800'
                        : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <span className="truncate">{customStart || 'Start Date'}</span>
                  <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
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
                    genError
                      ? 'border-rose-400 ring-2 ring-rose-500/15 bg-rose-50/40 text-rose-700'
                      : customCalTarget === 'end' && openMenu === 'custom'
                        ? 'border-blue-600 ring-2 ring-blue-500/20 bg-white text-slate-800'
                        : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <span className="truncate">{customEnd || 'End Date'}</span>
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              </div>
            )}

            {openMenu === 'custom' && isCustom && (
              <div className="absolute left-0 top-[calc(100%+6px)] w-[300px] max-w-[90vw] bg-white rounded-xl border border-slate-200 shadow-popover p-3.5 z-30 ap-pop-in">
                <div className="flex items-center justify-between mb-2.5 px-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCalViewMonth((v) =>
                        v.month === 0
                          ? { year: Math.max(2023, v.year - 1), month: 11 }
                          : { year: v.year, month: v.month - 1 },
                      )
                    }
                    className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-[13px] font-bold text-[#0F172A]">
                    {RPT_MONTH_NAMES[calViewMonth.month]} {calViewMonth.year}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCalViewMonth((v) =>
                        v.month === 11
                          ? { year: Math.min(maxYear, v.year + 1), month: 0 }
                          : { year: v.year, month: v.month + 1 },
                      )
                    }
                    className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                  >
                    <ChevronRight className="w-4 h-4" />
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
                    const dis = dt < RPT_PLATFORM_START || dt > today
                    const isEdge = rptSameDay(dt, sDt) || rptSameDay(dt, eDt)
                    const inRange = Boolean(sDt && eDt && sDt <= eDt && dt > sDt && dt < eDt)
                    return (
                      <button
                        key={ymd}
                        type="button"
                        disabled={dis}
                        onClick={() => {
                          if (customCalTarget === 'start') {
                            setCustomStart(ymd)
                            setGenError(validateCustom(ymd, customEnd))
                            setCustomCalTarget('end')
                          } else {
                            setCustomEnd(ymd)
                            setGenError(validateCustom(customStart, ymd))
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
                                : dt.getMonth() === calViewMonth.month
                                  ? 'text-slate-700 hover:bg-slate-100 rounded-lg'
                                  : 'text-slate-300 hover:bg-slate-50 rounded-lg'
                        }`}
                      >
                        {dt.getDate()}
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
                        const s = rptFormatYMD(rptAddDays(today, -6))
                        const e = rptFormatYMD(today)
                        setCustomStart(s)
                        setCustomEnd(e)
                        setGenError(null)
                        setOpenMenu(null)
                      }}
                      className="text-slate-500 font-medium hover:text-blue-600"
                    >
                      7d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const s = rptFormatYMD(rptAddDays(today, -29))
                        const e = rptFormatYMD(today)
                        setCustomStart(s)
                        setCustomEnd(e)
                        setGenError(null)
                        setOpenMenu(null)
                      }}
                      className="text-slate-500 font-medium hover:text-blue-600"
                    >
                      30d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomStart('')
                        setCustomEnd('')
                        setGenError(validateCustom('', ''))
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

          {/* CTA */}
          <div className="col-span-2 w-full lg:w-auto shrink-0 pt-0.5 lg:pt-0">
            <button
              type="button"
              disabled={isGenerating || Boolean(isCustom && genError)}
              onClick={handleGenerateClick}
              className="w-full lg:w-auto h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-[13px] font-semibold shadow-sm transition flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {isGenerating ? (
                <RefreshCw className="w-4 h-4 rpt-spin-slow" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              <span>{isGenerating ? 'Queuing...' : 'Generate PDF Export'}</span>
            </button>
          </div>
        </div>

        {genError && (
          <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-[12px] text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <span className="font-medium leading-snug">{genError}</span>
          </div>
        )}
      </section>

      {/* CARD 2: EXPORT HISTORY */}
      <section className="bg-white rounded-xl border border-slate-200/80 shadow-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[14px] font-semibold text-[#0F172A] truncate">
              {historyMode === 'loading'
                ? 'Export History'
                : historyMode === 'empty'
                  ? 'Export History (0 total)'
                  : `Export History (${exports.length} total)`}
            </h2>
            {historyMode === 'loading' && (
              <span className="text-[11px] font-medium text-slate-400 shrink-0">
                Refreshing...
              </span>
            )}
            {historyMode === 'ready' && searchQuery.trim() && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium shrink-0">
                {filtered.length} matched
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                  if (historyMode !== 'ready') setHistoryMode('ready')
                }}
                className="w-full h-9 pl-8 pr-7 rounded-lg bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 text-[12.5px] text-slate-800 placeholder-slate-400 outline-none transition"
              />
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setCurrentPage(1)
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={triggerRefresh}
              title="Refresh history"
              className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center transition"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'rpt-spin-slow' : ''}`} />
            </button>
          </div>
        </div>

        {historyMode === 'loading' ? (
          <div className="p-5 space-y-3.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="grid grid-cols-5 gap-4 items-center">
                <div className="h-4 rounded rpt-skeleton" />
                <div className="h-4 rounded rpt-skeleton" />
                <div className="h-4 rounded rpt-skeleton" />
                <div className="h-5 w-20 rounded-full rpt-skeleton" />
                <div className="h-8 w-24 rounded-lg rpt-skeleton ml-auto" />
              </div>
            ))}
          </div>
        ) : historyMode === 'empty' || (historyMode === 'ready' && exports.length === 0 && !q) ? (
          <div className="px-6 py-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="text-[14.5px] font-bold text-[#0F172A]">No exports generated yet</h3>
            <p className="text-[12.5px] text-slate-500 mt-1 max-w-[320px] mx-auto">
              Choose a report period and select Generate PDF Export to create your first
              sustainability report.
            </p>
            {import.meta.env.VITE_DATA_MODE !== 'api' && demoMode && (
              <button
                type="button"
                onClick={() => applyPreset('normal')}
                className="mt-4 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-semibold"
              >
                Restore sample history
              </button>
            )}
          </div>
        ) : historyMode === 'error' ? (
          <div className="px-6 py-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center mb-3">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-[14.5px] font-bold text-[#0F172A]">
              Unable to load export history
            </h3>
            <p className="text-[12.5px] text-slate-500 mt-1 max-w-[330px] mx-auto">
              The reporting service is unavailable (HTTP 503). Check your connection and try again.
            </p>
            <button
              type="button"
              onClick={triggerRefresh}
              className="mt-4 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-semibold"
            >
              Retry loading
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-[14.5px] font-bold text-[#0F172A]">
              No results for &ldquo;{searchQuery.trim()}&rdquo;
            </h3>
            <p className="text-[12.5px] text-slate-500 mt-1">
              Try another export ID, requester, or period.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-4 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-semibold"
            >
              Clear search
            </button>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="py-3 pl-5 pr-3">Export ID</th>
                    <th className="py-3 px-3">Report Period</th>
                    <th className="py-3 px-3">Requested By</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-3 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {pageItems.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/75 transition">
                      <td className="py-3.5 pl-5 pr-3 font-semibold text-[#0F172A] whitespace-nowrap tnum">
                        {rec.id}
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap">
                        {rec.periodLabel}
                      </td>
                      <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap">
                        {rec.requestedBy} <span className="text-slate-300 mx-1">·</span>{' '}
                        <span className="tnum">{rec.requestedAt}</span>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">{renderStatusBadge(rec)}</td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        {renderActions(rec, false)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {pageItems.map((rec) => (
                <article key={rec.id} className="p-4 hover:bg-slate-50/50 transition">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-[#0F172A] tnum">{rec.id}</div>
                      <div className="text-[12.5px] text-slate-600 mt-0.5 truncate">
                        {rec.periodLabel}
                      </div>
                    </div>
                    <div className="shrink-0">{renderStatusBadge(rec)}</div>
                  </div>
                  <div className="text-[11.5px] text-slate-400 mt-1.5 tnum">
                    {rec.requestedBy} · {rec.requestedAt}
                  </div>
                  {renderActions(rec, true)}
                </article>
              ))}
            </div>
          </>
        )}

        {/* Pagination */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/40 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[12px] text-slate-500">
          <span className="tnum">
            {historyMode === 'empty' || (historyMode === 'ready' && exports.length === 0 && !q)
              ? '0 exports'
              : historyMode === 'error'
                ? 'Connection interrupted'
                : filtered.length === 0
                  ? '0 exports matched'
                  : (
                    <>
                      Showing <strong className="text-slate-700">{startIdx + 1}–{startIdx + pageItems.length}</strong> of{' '}
                      <strong className="text-slate-700">{filtered.length}</strong> exports
                    </>
                  )}
          </span>
          {historyMode === 'ready' && totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="h-7 w-7 rounded-md flex items-center justify-center border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCurrentPage(p)}
                  className={`h-7 min-w-[28px] px-2 rounded-md text-[12px] font-semibold tnum transition ${
                    p === safePage
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 w-7 rounded-md flex items-center justify-center border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 460px VISUAL CHARTS DRAWER */}
      {drawerOpen && drawerRec && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-end sm:items-stretch sm:justify-end ap-fade-in"
          onClick={() => {
            setDrawerOpen(false)
            setTooltip(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:w-[460px] max-h-[90vh] sm:max-h-full bg-white shadow-2xl rounded-t-2xl sm:rounded-none flex flex-col overflow-hidden ap-sheet-or-drawer"
          >
            <div className="px-5 pt-4 pb-3.5 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-[16px] font-bold text-[#0F172A] truncate">
                  {drawerRec.id} – Visual Charts
                </h2>
                <p className="text-[12px] text-slate-500 mt-0.5">
                  {drawerRec.periodType} Report · {drawerRec.dateDisplay}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1 tnum">
                  <span>Requested by {drawerRec.requestedBy}</span>
                  <span>·</span>
                  <span>Generated {drawerRec.requestedAt}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false)
                  setTooltip(null)
                }}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto nice-scroll p-4 space-y-3.5 bg-slate-50/70">
              {drawerMode === 'loading' ? (
                <div className="space-y-3">
                  <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                    <div className="h-4 w-44 rounded rpt-skeleton" />
                    <div className="h-[168px] w-full rounded-lg rpt-skeleton" />
                  </div>
                </div>
              ) : drawerMode === 'empty' ? (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
                  <h3 className="text-[14px] font-bold text-[#0F172A]">
                    No recycling records in this period
                  </h3>
                  <p className="text-[12px] text-slate-500 mt-1">
                    0.0 kg collected and 0 items audited.
                  </p>
                  <button
                    type="button"
                    onClick={() => setDrawerMode('ready')}
                    className="mt-4 h-9 px-4 rounded-lg bg-blue-600 text-white text-[12px] font-semibold"
                  >
                    Load report data
                  </button>
                </div>
              ) : drawerMode === 'error' ? (
                <div className="bg-white rounded-xl border border-rose-200 p-8 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center mb-3">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                  <h3 className="text-[14px] font-bold text-[#0F172A]">
                    Failed to render analytics charts
                  </h3>
                  <p className="text-[12px] text-slate-500 mt-1">
                    We couldn&rsquo;t fetch the snapshot metrics. Reload the charts to try again.
                  </p>
                  <button
                    type="button"
                    onClick={() => setDrawerMode('ready')}
                    className="mt-4 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold"
                  >
                    Reload Charts
                  </button>
                </div>
              ) : (
                <>
                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-[13px] font-bold text-[#0F172A]">
                          Weight &amp; CO₂ Trend (RPT-03)
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5 tnum">
                          {drawerRec.totalWeight.toFixed(1)} kg diverted ·{' '}
                          {drawerRec.co2Saved.toFixed(2)} kg CO₂e saved
                        </p>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold">
                        Interactive
                      </span>
                    </div>
                    <div className="mt-3">
                      <TrendAreaSvg
                        rec={drawerRec}
                        onHover={(e, text) =>
                          setTooltip({ x: e.clientX, y: e.clientY, text })
                        }
                        onLeave={() => setTooltip(null)}
                      />
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4">
                    <h3 className="text-[13px] font-bold text-[#0F172A] mb-3">
                      Sorted Materials Breakdown
                    </h3>
                    <div className="space-y-3">
                      {drawerRec.materials.map((m) => (
                        <div
                          key={m.name}
                          onMouseMove={(e) =>
                            setTooltip({
                              x: e.clientX,
                              y: e.clientY,
                              text: `${m.name}\n${m.weight.toFixed(1)} kg · ${m.pct.toFixed(1)}% of ${drawerRec.totalWeight.toFixed(1)} kg`,
                            })
                          }
                          onMouseLeave={() => setTooltip(null)}
                        >
                          <div className="flex items-center justify-between text-[12px] mb-1">
                            <span className="font-medium text-slate-700">{m.name}</span>
                            <span className="tnum text-slate-500">
                              {m.weight.toFixed(1)} kg{' '}
                              <strong className="text-[#0F172A] ml-1.5 inline-block w-[42px] text-right">
                                {m.pct.toFixed(1)}%
                              </strong>
                            </span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${m.pct}%`, background: m.color }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4">
                    <h3 className="text-[13px] font-bold text-[#0F172A] mb-3">
                      Item Outcome Distribution
                    </h3>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <OutcomeDonutSvg
                        rec={drawerRec}
                        onHover={(e, text) =>
                          setTooltip({ x: e.clientX, y: e.clientY, text })
                        }
                        onLeave={() => setTooltip(null)}
                      />
                      <div className="w-full flex-1 space-y-1">
                        {drawerRec.outcomes.map((o) => {
                          const pct =
                            drawerRec.items > 0
                              ? ((o.count / drawerRec.items) * 100).toFixed(1)
                              : '0.0'
                          return (
                            <div key={o.name}>
                              <div
                                onMouseMove={(e) =>
                                  setTooltip({
                                    x: e.clientX,
                                    y: e.clientY,
                                    text: `${o.name}\n${o.count} items · ${pct}% of ${drawerRec.items} items`,
                                  })
                                }
                                onMouseLeave={() => setTooltip(null)}
                                className="flex items-center justify-between text-[12px] hover:bg-slate-50 px-2 py-1 -mx-2 rounded-lg"
                              >
                                <span className="flex items-center gap-2 text-slate-700 font-medium">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ background: o.color }}
                                  />
                                  {o.name}
                                </span>
                                <span className="tnum text-slate-500">
                                  {o.count} items{' '}
                                  <strong className="text-[#0F172A] ml-1 inline-block w-[42px] text-right">
                                    {pct}%
                                  </strong>
                                </span>
                              </div>
                              {o.sub?.map((s) => (
                                <div
                                  key={s.label}
                                  className="flex items-center justify-between text-[11px] text-slate-500 pl-5 pr-0 py-0.5"
                                >
                                  <span>↳ {s.label}</span>
                                  <span className="tnum">
                                    {s.count} items · {s.kg.toFixed(2)} kg
                                  </span>
                                </div>
                              ))}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="px-4 py-3.5 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={drawerMode !== 'ready'}
                onClick={() => {
                  const target = drawerRec
                  setDrawerOpen(false)
                  setPreviewRec(target)
                }}
                className="h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 disabled:opacity-45 inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                Preview A4
              </button>
              <button
                type="button"
                disabled={drawerMode !== 'ready'}
                onClick={() => {
                  const target = drawerRec
                  setDrawerOpen(false)
                  setPreviewRec(target)
                  scheduleTimeout(() => window.print(), 120)
                }}
                className="flex-1 h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Export PDF ({drawerRec.id})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE A4 REPORT PREVIEW */}
      {previewRec &&
        createPortal(
        <div
          className="apc-print-report-backdrop fixed inset-0 z-50 bg-[#0F172A]/60 flex flex-col overflow-hidden"
          onClick={() => setPreviewRec(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="apc-print-report-toolbar bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <div>
              <div className="text-[14.5px] font-bold text-[#0F172A]">
                Printable Report · {previewRec.id}
              </div>
              <div className="text-[11.5px] text-slate-500">
                {previewRec.periodType} report · {previewRec.dateDisplay} (MYT)
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                Print PDF
              </button>
              <button
                type="button"
                aria-label="Close printable report preview"
                onClick={() => setPreviewRec(null)}
                className="h-9 w-9 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            className="apc-print-report-scroll flex-1 overflow-y-auto nice-scroll p-4 sm:p-8 bg-[#EEF2F7]"
            onClick={() => setPreviewRec(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="apc-print-report max-w-[794px] mx-auto bg-white border border-slate-200 rounded-[10px] p-6 sm:p-11 shadow-lg"
            >
              <div className="flex justify-between items-center pb-2.5 border-b-2 border-[#2563EB]">
                <span className="text-[15px] font-extrabold text-[#2563EB]">APCycle</span>
                <span className="text-[12px] font-semibold text-[#64748B] tnum">
                  {previewRec.id}
                </span>
              </div>
              <div className="mt-5 mb-4">
                <h2 className="text-[26px] font-extrabold text-[#0F172A]">Sustainability Export</h2>
                <div className="text-[13px] text-[#334155] font-medium mt-1">
                  {previewRec.periodType} report / {previewRec.dateDisplay} (MYT)
                </div>
                <div className="text-[11.5px] text-[#64748B] mt-0.5">
                  Requested by {previewRec.requestedBy} · {previewRec.requestedAt}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 mb-4">
                {[
                  ['Total diverted', `${previewRec.totalWeight.toFixed(1)} kg`],
                  ['CO₂e saved', `${previewRec.co2Saved.toFixed(2)} kg`],
                  ['Total items', String(previewRec.items)],
                ].map(([lbl, val]) => (
                  <div
                    key={lbl}
                    className="border border-[#E2E8F0] rounded-[10px] p-3 bg-[#F8FAFC]"
                  >
                    <div className="text-[11px] text-[#64748B] font-medium">{lbl}</div>
                    <div className="text-[20px] font-extrabold text-[#0F172A] mt-0.5 tnum">
                      {val}
                    </div>
                  </div>
                ))}
              </div>
              <div className="border border-[#E2E8F0] rounded-[12px] p-4 mb-4">
                <div className="text-[13.5px] font-bold text-[#0F172A]">
                  Weight &amp; CO₂ Trend (RPT-03)
                </div>
                <div className="text-[11.5px] text-[#64748B] mt-0.5 tnum">
                  {previewRec.totalWeight.toFixed(1)} kg diverted · {previewRec.co2Saved.toFixed(2)}{' '}
                  kg CO₂e saved
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_190px] gap-4 items-center mt-3">
                  <TrendAreaSvg rec={previewRec} />
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[9px] p-3 space-y-1.5">
                    <div className="text-[11px] font-bold text-[#475569]">Diverted weight</div>
                    {previewRec.weeklyTrend.slice(0, 6).map((d) => (
                      <div key={d.label} className="flex justify-between text-[11.5px]">
                        <span className="text-[#64748B]">{d.range}</span>
                        <span className="font-bold text-[#0F172A] tnum">
                          {d.weight.toFixed(1)} kg
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="border border-[#E2E8F0] rounded-[12px] p-4 mb-4">
                <div className="text-[13.5px] font-bold text-[#0F172A] mb-3.5">
                  Sorted Materials Breakdown
                </div>
                <div className="space-y-3">
                  {previewRec.materials.map((m) => (
                    <div key={m.name}>
                      <div className="flex justify-between text-[12px] mb-1">
                        <span className="font-semibold text-[#1E293B]">{m.name}</span>
                        <span className="tnum text-[#475569]">
                          {m.weight.toFixed(1)} kg{' '}
                          <strong className="text-[#0F172A] ml-2">{m.pct.toFixed(1)}%</strong>
                        </span>
                      </div>
                      <div className="w-full h-[9px] rounded-full bg-[#F1F5F9] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${m.pct}%`, background: m.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="border border-[#E2E8F0] rounded-[12px] p-4 mb-5">
                <div className="text-[13.5px] font-bold text-[#0F172A] mb-3.5">
                  Item Outcome Distribution
                </div>
                <div className="flex items-center gap-7 flex-wrap">
                  <OutcomeDonutSvg rec={previewRec} />
                  <div className="flex-1 min-w-[210px] space-y-1.5">
                    {previewRec.outcomes.map((o) => {
                      const pct =
                        previewRec.items > 0
                          ? ((o.count / previewRec.items) * 100).toFixed(1)
                          : '0.0'
                      return (
                        <div key={o.name} className="space-y-0.5">
                          <div className="flex justify-between text-[12px]">
                            <span className="flex items-center gap-2 text-[#1E293B] font-medium">
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ background: o.color }}
                              />
                              {o.name}
                            </span>
                            <span className="tnum text-[#64748B]">
                              {o.count} items{' '}
                              <strong className="text-[#0F172A] ml-2">{pct}%</strong>
                            </span>
                          </div>
                          {o.sub?.map((s) => (
                            <div
                              key={s.label}
                              className="flex justify-between text-[11px] text-[#64748B] pl-5"
                            >
                              <span>↳ {s.label}</span>
                              <span className="tnum">
                                {s.count} items · {s.kg.toFixed(2)} kg
                              </span>
                            </div>
                          ))}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#E2E8F0] text-[11px] text-[#64748B]">
                <span>APCycle / Sustainability reporting</span>
                <span>1 / 1</span>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* STATE CATALOG MODAL */}
      {import.meta.env.VITE_DATA_MODE !== 'api' && demoMode && auditOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          onClick={() => setAuditOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-[580px] max-h-[85vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[#0F172A]">
                Reports &amp; Export · State Catalog (17)
              </h3>
              <button
                type="button"
                onClick={() => setAuditOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto nice-scroll p-5 space-y-5">
              {auditGroups.map((g) => (
                <div key={g.group}>
                  <div className="flex items-center gap-2 mb-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${g.badge}`}>
                      {g.group}
                    </span>
                    <span className="text-[11px] text-slate-400">{g.items.length} states</span>
                  </div>
                  <div className="space-y-2">
                    {g.items.map((it) => (
                      <button
                        key={it.title}
                        type="button"
                        onClick={it.run}
                        className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition"
                      >
                        <div className="text-[12.5px] font-semibold text-[#0F172A]">
                          {it.title}
                        </div>
                        <div className="text-[11.5px] text-slate-500 mt-0.5">{it.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ACTION MODALS (Duplicate / Cancel / Failed) */}
      {modal && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          onClick={() => setModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-[440px] overflow-hidden"
          >
            {modal.kind === 'duplicate' && (
              <>
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-[14.5px] font-bold text-[#0F172A]">Report already exists</h3>
                  <button type="button" onClick={() => setModal(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 text-[12.5px] text-slate-600 leading-relaxed">
                  <strong className="text-[#0F172A]">{modal.rec.id}</strong> covers{' '}
                  <strong>{modal.rec.periodLabel}</strong> and was generated on{' '}
                  <span className="tnum">{modal.rec.requestedAt}</span>. Open the existing report,
                  or generate another copy.
                </div>
                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const id = modal.rec.id
                      setModal(null)
                      setDrawerExportId(id)
                      setDrawerMode('ready')
                      setDrawerOpen(true)
                    }}
                    className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[12.5px] font-semibold text-slate-700"
                  >
                    View Existing
                  </button>
                  <button
                    type="button"
                    onClick={() => executeGenerate(activeRange)}
                    className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-semibold"
                  >
                    Generate New Anyway
                  </button>
                </div>
              </>
            )}

            {modal.kind === 'cancel' && (
              <>
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-[14.5px] font-bold text-[#0F172A]">Cancel export job?</h3>
                  <button type="button" onClick={() => setModal(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 text-[12.5px] text-slate-600 leading-relaxed">
                  Cancel <strong className="text-[#0F172A]">{modal.id}</strong>? Any partial PDF
                  data will be discarded.
                </div>
                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-[12.5px] font-semibold text-slate-700"
                  >
                    Keep Generating
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = modal.id
                      setModal(null)
                      setExports((prev) =>
                        prev.map((x) =>
                          x.id === id
                            ? { ...x, status: 'Cancelled', errorCode: null, errorReason: null }
                            : x,
                        ),
                      )
                      showToast('warning', `${id} generation cancelled.`)
                    }}
                    className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[12.5px] font-semibold"
                  >
                    Yes, Cancel Job
                  </button>
                </div>
              </>
            )}

            {modal.kind === 'failed' && (() => {
              const retries = modal.rec.retries ?? 1
              const maxR = modal.rec.maxRetries ?? 3
              const lim = retries >= maxR
              return (
                <>
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                        <AlertCircle className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-[14.5px] font-bold text-[#0F172A]">
                          Export failed · {modal.rec.id}
                        </h3>
                        <p className="text-[11px] text-slate-500">{modal.rec.periodLabel}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setModal(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-5 space-y-3 text-[12.5px]">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                        <div className="text-[10.5px] text-slate-400 uppercase font-semibold">
                          Error Code
                        </div>
                        <div className="font-mono font-semibold text-rose-700 mt-0.5">
                          {modal.rec.errorCode || 'ERR_TIMEOUT_504'}
                        </div>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                        <div className="text-[10.5px] text-slate-400 uppercase font-semibold">
                          Retry Attempts
                        </div>
                        <div className="font-semibold text-slate-800 mt-0.5 tnum">
                          {retries} / {maxR}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`border rounded-lg p-3 leading-relaxed ${
                        lim
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-rose-50/70 border-rose-100 text-rose-900'
                      }`}
                    >
                      {lim
                        ? 'All retry attempts have been used. Close this dialog and generate a new export.'
                        : modal.rec.errorDetail ||
                          'Aggregation timed out after 120 seconds. Retry to process this report in smaller batches.'}
                    </div>
                  </div>
                  <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-[12.5px] font-semibold text-slate-700"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={lim}
                      onClick={() => retryExport(modal.rec.id)}
                      className={`h-9 px-4 rounded-lg text-[12.5px] font-semibold ${
                        lim
                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      Retry Export
                    </button>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}

      {/* Floating Chart Tooltip */}
      {tooltip && (
        <div
          className="fixed z-[95] pointer-events-none px-2.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-[11.5px] leading-snug shadow-lg whitespace-pre-line"
          style={{
            left: Math.min(window.innerWidth - 220, tooltip.x + 14),
            top: Math.max(12, tooltip.y - 48),
          }}
        >
          {tooltip.text}
        </div>
      )}

      {/* Scoped Reports Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-[90] px-3.5 py-2.5 rounded-xl border shadow-xl text-[12px] flex items-center gap-2.5 ${
            toast.tone === 'success'
              ? 'bg-emerald-950 text-emerald-50 border-emerald-700/70'
              : toast.tone === 'error'
                ? 'bg-rose-950 text-rose-50 border-rose-700/70'
                : toast.tone === 'warning'
                  ? 'bg-amber-950 text-amber-50 border-amber-700/70'
                  : 'bg-slate-900 text-slate-100 border-slate-700'
          }`}
        >
          <span>{toast.msg}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-white/60 hover:text-white"
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}
