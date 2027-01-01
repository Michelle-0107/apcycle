import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useState } from 'react'
import { AlertTriangle, Box, Calendar, Package, ShieldAlert, UserX } from 'lucide-react'
import { useStaffWorkspace } from '@/state/AppContext'
import { monday, units } from '@/lib/format'
import { computeDashboardMetrics, formatSlotWindow } from '../components/adminMetrics'
import type { ReportPeriodSelection } from '../components/reportUtils'

export interface AdminNavPayload {
  opsTab?: 'Tech Workload' | 'Recycling Batches' | 'Audit Logs'
  accountId?: string
  slotId?: string
  batchId?: string
  rewardsTab?: 'catalog' | 'ledger' | 'payouts'
  ledgerRole?: 'ALL' | 'CAMPUS_USER' | 'STAFF'
  ledgerUserId?: string
  ledgerSearch?: string
  reportPeriod?: ReportPeriodSelection
}

function Sparkline({ color, points }: { color: string; points: number[] }) {
  const w = 52
  const h = 20
  const max = Math.max(...points, 1)
  const min = Math.min(...points, 0)
  const span = Math.max(max - min, 1)
  const d = points
    .map((p, i) => {
      const x = ((i / Math.max(points.length - 1, 1)) * w).toFixed(1)
      const y = (h - 2 - ((p - min) / span) * (h - 5)).toFixed(1)
      return `${i === 0 ? 'M' : 'L'}${x},${y}`
    })
    .join(' ')
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={d} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

interface AlertRow {
  id: string
  tab: 'Urgent' | 'Review' | 'Pending'
  type: string
  record: string
  owner: string
  severity: 'Urgent' | 'Review' | 'Pending' | 'Hazardous'
  sevCls: string
  icoCls: string
  icon: 'alert' | 'calendar' | 'hazard' | 'batch' | 'user'
  cta: string
  ctaPrimary: boolean
  onAction: () => void
}

export function DashboardPage({
  go,
}: {
  go: (page: string, payload?: AdminNavPayload) => void
}) {
  const { data } = useStaffWorkspace()
  const [alertTab, setAlertTab] = useState<'All' | 'Urgent' | 'Review' | 'Pending'>('All')

  const now = useAuthoritativeNow()
  const m = computeDashboardMetrics(data, now)
  const recycled = m.recycled
  const recycledCount = recycled.length
  const recycledUnits = recycled.reduce((sum, i) => sum + units(i.actualWeightKg!), 0)
  const reusedUnits = m.reused.reduce((sum, i) => sum + units(i.actualWeightKg!), 0)
  const divertedCount = m.reused.length + recycledCount
  const divertedUnits = reusedUnits + recycledUnits
  const recycledKg = recycledUnits / 100
  const divertedKg = divertedUnits / 100
  const co2SavedKg = (divertedUnits * 139) / 10000
  const accName = (id: string | null) =>
    data.accounts.find((a) => a.id === id)?.name ?? 'Unassigned'

  // Strictly v3 live alerts from state (zero DOE / Handover Discrepancy / Weight Variance)
  const alerts: AlertRow[] = []

  for (const h of m.overdueHazardous) {
    alerts.push({
      id: `haz-${h.id}`,
      tab: 'Urgent',
      type: 'Overdue Hazardous Item',
      record: `${h.id} · ${h.model}`,
      owner: `${accName(h.ownerTechId)} · SLA breached`,
      severity: 'Hazardous',
      sevCls: 'bg-[#FEE2E2] text-[#DC2626]',
      icoCls: 'text-[#DC2626]',
      icon: 'hazard',
      cta: 'View Workload →',
      ctaPrimary: true,
      onAction: () => go('Operations & Audits', { opsTab: 'Tech Workload' }),
    })
  }

  for (const b of m.pendingBatches) {
    const itemCount = b.itemSnapshots?.length ?? b.items.length
    const weight =
      typeof b.totalWeightKg === 'number'
        ? b.totalWeightKg
        : (b.itemSnapshots ?? []).reduce((s, i) => s + (i.actualWeightKg ?? 0), 0)
    const recycler = b.recyclerSnapshot?.name ?? b.recyclerId
    alerts.push({
      id: `batch-${b.id}`,
      tab: 'Review',
      type: 'Pending Recycling Batch',
      record: `${b.id} · ${itemCount} items · ${weight.toFixed(2)} kg`,
      owner: recycler,
      severity: 'Review',
      sevCls: 'bg-[#FEF3C7] text-[#B45309]',
      icoCls: 'text-[#D97706]',
      icon: 'batch',
      cta: 'Review Batch →',
      ctaPrimary: true,
      onAction: () => go('Operations & Audits', { opsTab: 'Recycling Batches', batchId: b.id }),
    })
  }

  for (const s of [...m.actionableClosures, ...m.awaitingDrops]) {
    const win = formatSlotWindow(s.start)
    const closed = s.status === 'TEMPORARILY_CLOSED'
    const tab = closed ? 'Urgent' : 'Pending'
    alerts.push({
      id: `slot-${s.id}`,
      tab,
      type: closed ? 'Temp. Closed' : 'Pending Drop',
      record: `${s.id} · ${win.dayDate} ${win.shortTime} MYT`,
      owner: closed ? 'Backup collector needed' : accName(s.collectorId ?? null),
      severity: tab,
      sevCls: closed ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#DBEAFE] text-[#1D4ED8]',
      icoCls: closed ? 'text-[#DC2626]' : 'text-[#1D4ED8]',
      icon: 'calendar',
      cta: closed ? 'Reassign →' : 'Assign →',
      ctaPrimary: closed,
      onAction: () => go('Schedule Oversight', { slotId: s.id }),
    })
  }

  for (const c of m.lockedCollectors) {
    alerts.push({
      id: `stake-${c.id}`,
      tab: 'Urgent',
      type: 'Collector Stake Locked',
      record: `${c.name} (${c.accountCode}) · ${c.depositStakePts} / 75 pts`,
      owner: 'Deposit < 25 pts · Claiming blocked',
      severity: 'Urgent',
      sevCls: 'bg-[#FEE2E2] text-[#DC2626]',
      icoCls: 'text-[#DC2626]',
      icon: 'user',
      cta: 'Reset Stake →',
      ctaPrimary: false,
      onAction: () => go('Accounts & Moderation', { accountId: c.id }),
    })
  }

  for (const u of m.suspendedUsers) {
    alerts.push({
      id: `sus-${u.id}`,
      tab: 'Review',
      type: 'Suspended User Account',
      record: `${u.name} (${u.accountCode}) · ${u.strikeCount ?? 0}/5 strikes`,
      owner: 'Eco-Points frozen · Review status',
      severity: 'Review',
      sevCls: 'bg-[#FEF3C7] text-[#B45309]',
      icoCls: 'text-[#D97706]',
      icon: 'alert',
      cta: 'Review →',
      ctaPrimary: false,
      onAction: () => go('Accounts & Moderation', { accountId: u.id }),
    })
  }

  const counts = {
    All: alerts.length,
    Urgent: alerts.filter((a) => a.tab === 'Urgent').length,
    Review: alerts.filter((a) => a.tab === 'Review').length,
    Pending: alerts.filter((a) => a.tab === 'Pending').length,
  }
  const filtered = alertTab === 'All' ? alerts : alerts.filter((a) => a.tab === alertTab)

  // Live Operational Summary metrics (explicit 0 denominators & active MYT week scope)
  const activeWeek = monday(now)
  const weekSlots = data.slots.filter((s) => Date.parse(s.week) === activeWeek)
  const openWeekSlots = weekSlots.filter((s) => s.status !== 'TEMPORARILY_CLOSED')
  const weekSlotIds = new Set(weekSlots.map((s) => s.id))
  const weekItemsCount = data.items.filter((i) => {
    const tk = data.tickets.find((t) => t.id === i.ticketId)
    return tk ? weekSlotIds.has(tk.slotId) : false
  }).length
  const itemsPerSlot = openWeekSlots.length > 0 ? weekItemsCount / openWeekSlots.length : null
  const reusedCount = m.reused.length
  const finalizedTotal = reusedCount + recycledCount
  const hasFinalized = finalizedTotal > 0
  const reusePct = hasFinalized ? Math.round((reusedCount / finalizedTotal) * 100) : 0
  const recyclePct = hasFinalized ? 100 - reusePct : 0
  const activeStrikes = data.accounts.reduce(
    (s, a) => s + (a.role === 'CAMPUS_USER' ? (a.strikeCount ?? 0) : 0),
    0,
  )
  const completedShifts = weekSlots.filter((s) => s.status === 'COMPLETED').length
  const missedShifts = weekSlots.filter((s) => s.missed).length
  const attendanceDenom = completedShifts + missedShifts
  const attendancePct =
    attendanceDenom > 0 ? Math.round((completedShifts / attendanceDenom) * 100) : null
  // Count only unevaluated owned items for live SLA risk (exclude settled AWAITING_BATCH)
  const openTechItems = data.items.filter(
    (i) =>
      Boolean(i.ownerTechId) &&
      !i.slaEvaluated &&
      ['INSPECTING', 'UNDER_REPAIR'].includes(i.status),
  )
  const overdueCount = openTechItems.filter(
    (i) => i.slaDueAt && Date.parse(i.slaDueAt) < now,
  ).length
  const slaPct =
    openTechItems.length > 0
      ? Math.round(((openTechItems.length - overdueCount) / openTechItems.length) * 100)
      : null
  const confirmedBatchesCount = m.confirmedBatches.length
  const batchRatePct =
    data.batches.length > 0
      ? Math.round((confirmedBatchesCount / data.batches.length) * 100)
      : null

  const renderIcon = (kind: AlertRow['icon']) => {
    if (kind === 'calendar') return <Calendar className="w-[15px] h-[15px]" />
    if (kind === 'hazard') return <ShieldAlert className="w-[15px] h-[15px]" />
    if (kind === 'batch') return <Package className="w-[15px] h-[15px]" />
    if (kind === 'user') return <UserX className="w-[15px] h-[15px]" />
    return <AlertTriangle className="w-[15px] h-[15px]" />
  }

  return (
    <div className="max-lg:pb-14 space-y-4 max-w-[1156px]">
      {/* PageHeader */}
      <div className="flex items-center justify-between gap-2 lg:flex-wrap lg:gap-3">
        <div className="min-w-0">
          <h1 className="text-[21px] sm:text-[24px] font-bold text-[#0F172A] tracking-tight leading-tight">
            Executive Dashboard
          </h1>
        </div>
        <button
          type="button"
          onClick={() => go('Environmental Impact')}
          aria-label="View Full Impact →"
          className="max-lg:h-8 max-lg:px-2.5 max-lg:py-0 max-lg:text-xs shrink-0 whitespace-nowrap inline-flex items-center px-[14px] py-[8px] rounded-[8px] bg-[#EFF6FF] border border-[#DBEAFE] hover:bg-[#DBEAFE]/70 text-[13px] font-semibold text-[#1D4ED8] transition whitespace-nowrap"
        >
          <span className="max-lg:hidden">View Full&nbsp;</span>Impact →
        </button>
      </div>

      {/* EnvironmentalSummaryStrip (3-column integrated card) */}
      <section className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden grid grid-cols-1 md:grid-cols-3 md:divide-y-0 md:divide-x divide-y divide-[#E2E8F0]">
        {/* KPI 1 */}
        <div className="px-[22px] py-[16px] flex flex-col gap-[8px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#475569]">Total Diverted Mass</span>
            <span className="w-[26px] h-[26px] rounded-[6px] bg-[#EEF2FF] border border-[#C7D2FE] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Box className="w-[13px] h-[13px]" strokeWidth={1.9} />
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-[8px] flex-wrap">
              <span className="text-[24px] font-bold text-[#0F172A] leading-none tabular-nums">
                {divertedKg.toFixed(2)} kg
              </span>
              <span className="px-[8px] py-[3px] rounded-full bg-[#DCFCE7] text-[#15803D] text-[11px] font-semibold whitespace-nowrap">
                {divertedCount} finalized
              </span>
            </div>
            <Sparkline color="#16A34A" points={[4, 7, 6, 11, 10, 15, 17]} />
          </div>
          <span className="text-[12px] text-[#64748B]">
            {m.reused.length} reused · {recycledCount} recycled · Atrium Booth A
          </span>
        </div>

        {/* KPI 2 */}
        <div className="px-[22px] py-[16px] flex flex-col gap-[8px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#475569]">Estimated CO₂ Saved</span>
            <span className="w-[26px] h-[26px] rounded-[6px] bg-[#ECFDF5] border border-[#A7F3D0] text-[#15803D] text-[9px] font-bold flex items-center justify-center shrink-0">
              CO₂
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-[8px] flex-wrap">
              <span className="text-[24px] font-bold text-[#0F172A] leading-none tabular-nums">
                {co2SavedKg.toFixed(1)} kg
              </span>
              <span className="px-[8px] py-[3px] rounded-full bg-[#F1F5F9] text-[#475569] text-[11px] font-semibold whitespace-nowrap">
                Factor v3.4 · 1.39 kg/kg
              </span>
            </div>
            <Sparkline color="#0D9488" points={[5, 8, 7, 12, 12, 15, 18]} />
          </div>
          <span className="text-[12px] text-[#64748B]">
            Carbon offset equivalent · Confirmed batches only
          </span>
        </div>

        {/* KPI 3 (v3 compliant, zero RM/money) */}
        <div className="px-[22px] py-[16px] flex flex-col gap-[8px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#475569]">
              Confirmed Recycling Batches
            </span>
            <span className="w-[26px] h-[26px] rounded-[6px] bg-[#FEF9C3] border border-[#FDE047] text-[#A16207] flex items-center justify-center shrink-0">
              <Package className="w-[13px] h-[13px]" strokeWidth={1.9} />
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-[8px] flex-wrap">
              <span className="text-[24px] font-bold text-[#0F172A] leading-none tabular-nums">
                {m.confirmedBatches.length} confirmed
              </span>
              <span className="px-[8px] py-[3px] rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-semibold whitespace-nowrap">
                {m.pendingBatches.length} pending review
              </span>
            </div>
            <Sparkline color="#D97706" points={[3, 6, 9, 8, 13, 14, 17]} />
          </div>
          <span className="text-[12px] text-[#64748B]">
            {recycledKg.toFixed(2)} kg confirmed recycled · {m.inLab.length} in pipeline
          </span>
        </div>
      </section>

      {/* LiveOperationalAlertFeed */}
      <section className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
        <div className="max-lg:px-3.5 max-lg:pb-2 px-[20px] py-[14px] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-[8px] flex-wrap">
              <h2 className="m-0 text-[15px] font-bold text-[#0F172A] leading-tight">
                Live Operational Alert Feed
              </h2>
              <span className="px-[8px] py-[2px] rounded-full bg-[#FEE2E2] text-[#DC2626] text-[11px] font-semibold leading-tight tabular-nums">
                {alerts.length} active
              </span>
            </div>
          </div>
          <div className="flex items-center gap-[16px] max-lg:grid max-lg:grid-cols-4 max-lg:gap-1 lg:overflow-x-auto no-scrollbar shrink-0">
            {(['All', 'Urgent', 'Review', 'Pending'] as const).map((label) => {
              const active = alertTab === label
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setAlertTab(label)}
                  className={`max-lg:justify-center max-sm:text-xs max-sm:gap-0.5 inline-flex items-center gap-[5px] py-[6px] px-[2px] border-b-2 text-[13px] whitespace-nowrap transition ${
                    active
                      ? 'border-[#1D4ED8] text-[#1D4ED8] font-semibold'
                      : 'border-transparent text-[#64748B] font-medium hover:text-[#0F172A]'
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`max-sm:px-1 px-[6px] py-[1px] rounded-full text-[11px] font-semibold tabular-nums ${
                      active ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}
                  >
                    {counts[label]}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6 border-t border-[#E2E8F0] space-y-2">
            <div className="text-[15px] font-semibold text-[#0F172A]">
              No escalations in this filter
            </div>
          </div>
        ) : (
          <div className="lg:overflow-x-auto">
            <table className="max-lg:block max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:text-[13px] w-full text-left border-collapse">
              <thead className="max-lg:sr-only">
                <tr className="bg-[#F8FAFC] border-t border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-[0.02em] text-[#64748B]">
                  <th className="py-[9px] pl-[20px] pr-[12px]">ALERT TYPE</th>
                  <th className="py-[9px] px-[12px]">AFFECTED RECORD</th>
                  <th className="py-[9px] px-[12px]">OWNER / SLA</th>
                  <th className="py-[9px] px-[12px]">SEVERITY</th>
                  <th className="py-[9px] pl-[12px] pr-[20px] text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="max-lg:block max-lg:border-t max-lg:border-slate-100 divide-y divide-[#F1F5F9]">
                {filtered.map((a) => (
                  <tr key={a.id} className="max-lg:relative max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-1.5 max-lg:before:col-span-full max-lg:before:row-start-3 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 max-lg:p-3.5 max-lg:[overflow-wrap:anywhere] hover:bg-[#F8FAFC]/80 transition">
                    <td className="max-lg:row-start-1 max-lg:col-start-1 max-lg:self-start max-lg:whitespace-normal py-[12px] pl-[20px] pr-[12px] whitespace-nowrap">
                      <div className="flex items-center gap-[8px]">
                        <span className={`${a.icoCls} shrink-0`}>{renderIcon(a.icon)}</span>
                        <span className="text-[13px] font-semibold text-[#0F172A]">{a.type}</span>
                      </div>
                    </td>
                    <td className="max-lg:mt-1 max-lg:text-slate-500 max-lg:col-span-full max-lg:row-start-2 py-[12px] px-[12px] text-[12.5px] text-[#0F172A] tabular-nums">
                      {a.record}
                    </td>
                    <td className="max-lg:row-start-4 max-lg:col-start-1 py-[12px] px-[12px] text-[12.5px] text-[#475569]">
                      {a.owner}
                    </td>
                    <td className="max-lg:justify-self-end max-lg:self-start max-lg:col-start-2 max-lg:row-start-1 py-[12px] px-[12px] whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-[10px] py-[3px] rounded-full text-[11px] font-semibold ${a.sevCls}`}
                      >
                        {a.severity}
                      </span>
                    </td>
                    <td className="max-lg:row-start-4 max-lg:col-start-2 max-lg:justify-self-end py-[12px] pl-[12px] pr-[20px] text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={a.onAction}
                        className={`max-lg:flex max-lg:after:absolute max-lg:after:inset-0 text-[13px] font-semibold hover:underline ${
                          a.ctaPrimary ? 'text-[#1D4ED8]' : 'text-[#0F172A]'
                        }`}
                      >
                        {a.cta}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* OperationalSummary (2 columns) */}
      <section className="bg-white border border-[#E2E8F0] rounded-[12px] px-[22px] pt-[16px] pb-[18px] space-y-[14px]">
        <div className="space-y-[2px]">
          <h2 className="text-[15px] font-bold text-[#0F172A]">Operational Summary</h2>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-[44px] gap-y-5">
          {/* Queue & Throughput */}
          <div className="space-y-[11px]">
            <h3 className="text-[13px] font-semibold text-[#0F172A]">Queue &amp; Throughput</h3>
            <div className="grid grid-cols-[132px_1fr_92px] items-center gap-[12px]">
              <span className="text-[12.5px] text-[#475569]">Avg Items / Slot</span>
              <div className="h-[8px] rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2563EB]"
                  style={{
                    width: `${itemsPerSlot !== null ? Math.min(100, Math.round((itemsPerSlot / 4) * 100)) : 0}%`,
                  }}
                />
              </div>
              <span className="text-[12.5px] font-bold text-[#0F172A] text-right tabular-nums whitespace-nowrap">
                {itemsPerSlot !== null ? `${itemsPerSlot.toFixed(1)} items` : 'No slots'}
              </span>
            </div>
            <div className="grid grid-cols-[132px_1fr_92px] items-center gap-[12px]">
              <span className="text-[12.5px] text-[#475569]">Reuse vs Recycle</span>
              <div className="h-[8px] rounded-full bg-[#E2E8F0] overflow-hidden flex gap-[2px]">
                {hasFinalized && (
                  <>
                    <div
                      className="h-full rounded-l-full bg-[#2563EB]"
                      style={{ width: `${reusePct}%` }}
                    />
                    <div
                      className="h-full rounded-r-full bg-[#F59E0B]"
                      style={{ width: `${recyclePct}%` }}
                    />
                  </>
                )}
              </div>
              <span className="text-[12.5px] font-bold text-[#0F172A] text-right tabular-nums whitespace-nowrap">
                {hasFinalized ? `${reusePct}% / ${recyclePct}%` : 'No data'}
              </span>
            </div>
            <div className="grid grid-cols-[132px_1fr_92px] items-center gap-[12px]">
              <span className="text-[12.5px] text-[#475569]">Active User Strikes</span>
              <div className="h-[8px] rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#EF4444]"
                  style={{ width: `${Math.min(100, activeStrikes * 6)}%` }}
                />
              </div>
              <span className="text-[12.5px] font-bold text-[#0F172A] text-right tabular-nums whitespace-nowrap">
                {activeStrikes} active
              </span>
            </div>
          </div>

          {/* Team & SLA Health */}
          <div className="space-y-[11px]">
            <h3 className="text-[13px] font-semibold text-[#0F172A]">Team &amp; SLA Health</h3>
            <div className="grid grid-cols-[132px_36px_1fr_118px] items-center gap-[10px]">
              <span className="text-[12.5px] text-[#475569] truncate">Collector Attendance</span>
              <span className="text-[12.5px] font-bold text-[#0F172A] tabular-nums">
                {attendancePct !== null ? `${attendancePct}%` : '—'}
              </span>
              <div className="h-[8px] rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#16A34A]"
                  style={{ width: `${attendancePct ?? 0}%` }}
                />
              </div>
              <span className="text-[12px] text-[#64748B] text-right whitespace-nowrap">
                {completedShifts} done this wk
              </span>
            </div>
            <div className="grid grid-cols-[132px_36px_1fr_118px] items-center gap-[10px]">
              <span className="text-[12.5px] text-[#475569] truncate">
                Current policy · Tech {data.settings.normalHours}h / {data.settings.hazardHours}h SLA
              </span>
              <span className="text-[12.5px] font-bold text-[#0F172A] tabular-nums">
                {slaPct !== null ? `${slaPct}%` : '—'}
              </span>
              <div className="h-[8px] rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2563EB]"
                  style={{ width: `${slaPct ?? 0}%` }}
                />
              </div>
              <span className="text-[12px] text-[#64748B] text-right whitespace-nowrap">
                {openTechItems.length > 0 ? `${overdueCount} overdue` : '0 open items'}
              </span>
            </div>
            <div className="grid grid-cols-[132px_36px_1fr_118px] items-center gap-[10px]">
              <span className="text-[12.5px] text-[#475569] truncate">Batch Confirmation</span>
              <span className="text-[12.5px] font-bold text-[#0F172A] tabular-nums">
                {batchRatePct !== null ? `${batchRatePct}%` : '—'}
              </span>
              <div className="h-[8px] rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0D9488]"
                  style={{ width: `${batchRatePct ?? 0}%` }}
                />
              </div>
              <span className="text-[12px] text-[#64748B] text-right whitespace-nowrap">
                {confirmedBatchesCount} / {data.batches.length} verified
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
