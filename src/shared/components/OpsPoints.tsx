import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useId, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Coins, Download, Info, Wallet } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { claimLimit, day, midnight, monday, myt, precise, rm, units } from '@/lib/format'
import { SearchBox } from './SearchBox'
import { CopyIdButton } from './CopyIdButton'
import { Pill } from './Pill'
import { CenteredModal } from './CenteredModal'
import { ConfirmDialog } from './ConfirmDialog'
import { guardNumberKey, openFromRow } from './uiHelpers'
import {
  formatMYTShort,
  formatPts,
  LedgerDetailDrawer,
  type LedgerEntryView,
} from './BatchArtifacts'

function exportCsv(rows: (string | number)[][]) {
  const csv = rows
    .map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = 'my-ops-records.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

const DATE_OPTIONS = [
  { value: 0, label: 'All Time' },
  { value: 1, label: 'Today' },
  { value: 3, label: 'Last 3 Days' },
  { value: 7, label: 'Last 7 Days' },
  { value: 30, label: 'Last 30 Days' },
]

export function OpsPoints() {
  const {
    data: { me, payouts, opsLedger, auditLogs, slots, settings, accounts },
    run,
    pending,
  } = useWorkspace()

  const tech = me.role === 'TECHNICIAN'
  const available = me.opsPointsBalance
  const stakePts = me.depositStakePts ?? 0
  const claimCap = claimLimit(stakePts)

  const [tab, setTab] = useState<'Ledger' | 'Attendance'>('Ledger')
  const [search, setSearch] = useState('')
  const [dateDays, setDateDays] = useState(0)
  const [typeFilter, setTypeFilter] = useState<'All' | 'Earned' | 'Deducted'>('All')
  const [redeemInput, setRedeemInput] = useState('')
  const [redeemModalOpen, setRedeemModalOpen] = useState(false)
  const [payoutIntent, setPayoutIntent] = useState<{ amount: number; idempotencyKey: string } | null>(null)
  const confirmAmount = payoutIntent?.amount ?? null
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntryView | null>(null)
  const redeemInputId = useId()

  const LEDGER_LABELS: Record<string, string> = {
    STAKE_TOP_UP: 'Stake Top-Up',
    SHIFT_REWARD: 'Shift Reward',
    NO_SHOW_PENALTY: 'NO_SHOW',
    WEEKLY_MISS: 'WEEKLY_MISS',
    STAKE_RESET: 'Stake Reset',
    TECH_DISPOSITION: 'Tech Disposition',
    PAYOUT: 'Payout (PAY)',
  }

  const ledgerEntries = useMemo<LedgerEntryView[]>(() => {
    const sortedLedger = [...opsLedger].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    const runningUnits = {
      STAFF_OPS_POINTS: units(available),
      DEPOSIT_STAKE_PTS: units(stakePts),
    }
    return sortedLedger.map((l) => {
      const payout = payouts.find((p) => p.id === l.ref)
      const isStake = l.dimension === 'DEPOSIT_STAKE_PTS'
      const deduction = l.debitAccount === l.dimension
      const deltaUnits = deduction ? -units(l.amount) : units(l.amount)
      const afterUnits = runningUnits[l.dimension]
      const beforeUnits = afterUnits - deltaUnits
      runningUnits[l.dimension] = beforeUnits
      return {
        id: l.id,
        eventLabel: l.type === 'PAYOUT' && l.ref ? l.ref : (LEDGER_LABELS[l.type] ?? l.type),
        info: `${l.debitAccount} → ${l.creditAccount}${payout ? ` · ${rm(payout.amount)} · ${payout.status}` : ''}`,
        refId: l.ref ?? l.id.slice(0, 8),
        at: l.at,
        delta: deltaUnits / 100,
        beforeBalance: beforeUnits / 100,
        afterBalance: afterUnits / 100,
        status: payout ? payout.status : isStake ? 'STAKE' : 'POSTED',
        actor: l.userId,
        isPayout: Boolean(payout),
        debitAccount: l.debitAccount,
        creditAccount: l.creditAccount,
      }
    })
  }, [opsLedger, payouts, available, stakePts])

  const mySlots = useMemo(() => slots.filter((s) => s.collectorId === me.id), [slots, me.id])
  const availableNumber = Number(available || 0)
    .toFixed(2)
    .replace(/\.00$/, '')

  // Distinct spendable Ops Points totals in integer hundredths (excluding deposit stake)
  const totalEarnedUnits = useMemo(
    () =>
      opsLedger.reduce((sum, l) => {
        if (l.dimension !== 'STAFF_OPS_POINTS') return sum
        return l.creditAccount === 'STAFF_OPS_POINTS' ? sum + units(l.amount) : sum
      }, 0),
    [opsLedger],
  )
  const totalRedeemedUnits = useMemo(
    () => payouts.reduce((sum, p) => (p.userId === me.id ? sum + units(p.amount) : sum), 0),
    [payouts, me.id],
  )

  // 4-week attendance summary bars for Collector Attendance tab (sorted chronologically by MYT week)
  const today = midnight(useAuthoritativeNow())
  const currentWeekMs = monday(today)
  const attendanceWeeks = useMemo(() => {
    if (tech) return []
    const groups = new Map<
      number,
      { weekMs: number; week: string; label: string; completed: number; missed: number; open: number }
    >()
    for (const s of mySlots) {
      const weekMs = monday(Date.parse(s.week))
      if (!Number.isFinite(weekMs) || weekMs > currentWeekMs) continue
      const ymd = new Date(weekMs).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })
      const label = new Date(weekMs).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        timeZone: 'Asia/Kuala_Lumpur',
      })
      const g = groups.get(weekMs) ?? { weekMs, week: ymd, label, completed: 0, missed: 0, open: 0 }
      if (s.missed) g.missed += 1
      else if (s.status === 'COMPLETED') g.completed += 1
      else g.open += 1
      groups.set(weekMs, g)
    }
    return Array.from(groups.values())
      .sort((a, b) => a.weekMs - b.weekMs)
      .slice(-4)
  }, [mySlots, tech, currentWeekMs])

  const q = search.trim().toLowerCase()
  const matchesDate = (at: string) => {
    if (!dateDays) return true
    const ts = Date.parse(at)
    return ts >= today - (dateDays - 1) * day && ts < today + day
  }

  const scopedLedger = useMemo(
    () =>
      ledgerEntries.filter((r) => {
        if (!matchesDate(r.at)) return false
        if (q && !`${r.id} ${r.refId} ${r.eventLabel} ${r.info}`.toLowerCase().includes(q)) {
          return false
        }
        return true
      }),
    [ledgerEntries, dateDays, q, today],
  )

  const filteredLedger = scopedLedger.filter((r) => {
    if (typeFilter === 'Earned') return r.status !== 'STAKE' && r.delta > 0
    if (typeFilter === 'Deducted') return r.status !== 'STAKE' && r.delta < 0
    return true
  })

  const filteredSlots = mySlots.filter((s) => {
    if (!matchesDate(s.start)) return false
    if (q && !`${s.id} ${s.status}`.toLowerCase().includes(q)) return false
    return true
  })

  const typeCounts = {
    All: scopedLedger.length,
    Earned: scopedLedger.filter((r) => r.status !== 'STAKE' && r.delta > 0).length,
    Deducted: scopedLedger.filter((r) => r.status !== 'STAKE' && r.delta < 0).length,
  }

  const trimmedRedeem = redeemInput.trim()
  const amount = trimmedRedeem === '' ? NaN : Number(trimmedRedeem)
  const canRedeem =
    trimmedRedeem !== '' &&
    precise(amount) &&
    amount > 0 &&
    units(amount) <= units(available)
  const hasFilters = q !== '' || dateDays !== 0 || typeFilter !== 'All'

  const resetFilters = () => {
    setSearch('')
    setDateDays(0)
    setTypeFilter('All')
  }

  const remainingAfterRedeem = canRedeem
    ? Math.max(0, units(available) - units(amount)) / 100
    : available
  const redeemError =
    trimmedRedeem !== '' && !canRedeem
      ? `Enter an amount between 0.01 and ${available.toFixed(2)} pts (up to 2 decimal places).`
      : null

  const redeemInputField = (
    <div className="relative flex-1 min-w-[148px]">
      <input
        id={redeemInputId}
        data-autofocus=""
        aria-label="Points to redeem"
        inputMode="decimal"
        onWheel={(e) => e.currentTarget.blur()}
        onKeyDown={guardNumberKey}
        type="number"
        step="0.01"
        min="0.01"
        max={available > 0 ? available.toFixed(2) : undefined}
        disabled={available <= 0}
        value={redeemInput}
        onChange={(e) => setRedeemInput(e.target.value)}
        placeholder={available <= 0 ? 'No balance available' : 'e.g. 50.00'}
        className="w-full h-10 pl-3 pr-16 rounded-lg border border-slate-200/90 bg-white text-[14px] font-medium text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-[#1D4ED8] disabled:bg-slate-50 disabled:text-slate-500"
      />
      <button
        type="button"
        disabled={available <= 0}
        onClick={() => setRedeemInput(available.toFixed(2))}
        className="absolute right-2 top-1/2 -translate-y-1/2 h-6 px-2.5 rounded-md bg-blue-50 hover:bg-blue-100 text-[#1D4ED8] text-[11.5px] font-semibold transition-colors disabled:opacity-40"
      >
        Max
      </button>
    </div>
  )

  return (
    <div className="space-y-4">
      {me.status === 'DEACTIVATED' && (
        <div className="rounded-lg bg-slate-100 border border-slate-300 px-4 py-3 flex items-start gap-2.5 text-[13px] text-slate-700">
          <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <p className="leading-snug">
            <strong>Operational access paused — your account is deactivated.</strong> Historical
            payout records and redemption of any remaining eligible balance remain available here.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Ops Points &amp; Payouts
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {!settings ? null : tech ? (
            <Pill tone="slate">
              Rates: Repair +{settings.tech[0]} · Reuse +{settings.tech[1]} · Recycle +
              {settings.tech[2]}
            </Pill>
          ) : (
            <span title="Non-redeemable virtual deposit stake" className="inline-flex">
              <Pill tone={stakePts >= 75 ? 'slate' : stakePts >= 25 ? 'amber' : 'red'}>
                Deposit Stake: {stakePts}/75 pts ·{' '}
                {claimCap === 0 ? 'Locked' : `${claimCap} slot${claimCap === 1 ? '' : 's'}/wk`}
              </Pill>
            </span>
          )}
          <Pill tone="emerald" icon={Coins}>
            1 pt = RM 1.00
          </Pill>
        </div>
      </div>

      {/* Balance Breakdown Metric Cards (Total Earned, Total Redeemed, Available Balance, Deposit Stake) */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${tech ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
        <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[#64748B]">Available Balance</span>
            <Pill tone={available > 0 ? 'emerald' : 'slate'} className="h-5 px-2 text-[11px]">
              {available > 0 ? 'Ready' : 'Empty'}
            </Pill>
          </div>
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-[24px] leading-none font-extrabold tracking-tight text-[#0F172A]">
              {availableNumber}
              <span className="ml-1 text-[13px] font-semibold text-[#64748B]">pts</span>
            </span>
            <span className="text-[12.5px] font-semibold text-emerald-700">= {rm(available)}</span>
          </div>
          <button
            type="button"
            disabled={available <= 0}
            onClick={() => setRedeemModalOpen(true)}
            className="mt-1 h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13px] font-semibold transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5"
          >
            <Wallet className="w-3.5 h-3.5" />
            {available <= 0 ? 'No Balance' : 'Redeem Payout'}
          </button>
        </div>

        <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-4 flex flex-col justify-between gap-2">
          <span className="text-[12px] font-semibold text-[#64748B]">Total Earned</span>
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-[24px] leading-none font-extrabold tracking-tight text-[#0F172A]">
              {(totalEarnedUnits / 100).toFixed(2).replace(/\.00$/, '')}
              <span className="ml-1 text-[13px] font-semibold text-[#64748B]">pts</span>
            </span>
            <span className="text-[12.5px] font-semibold text-emerald-700">
              = {rm(totalEarnedUnits / 100)}
            </span>
          </div>
          <span className="text-[11.5px] text-[#64748B]">
            Recorded spendable Ops credits (excl. stake)
          </span>
        </div>

        <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-4 flex flex-col justify-between gap-2">
          <span className="text-[12px] font-semibold text-[#64748B]">Total Redeemed</span>
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-[24px] leading-none font-extrabold tracking-tight text-[#0F172A]">
              {(totalRedeemedUnits / 100).toFixed(2).replace(/\.00$/, '')}
              <span className="ml-1 text-[13px] font-semibold text-[#64748B]">pts</span>
            </span>
            <span className="text-[12.5px] font-semibold text-slate-600">
              = {rm(totalRedeemedUnits / 100)}
            </span>
          </div>
          <span className="text-[11.5px] text-[#64748B]">
            Disbursed cash payouts (instant, status PAID)
          </span>
        </div>

        {!tech && (
          <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#64748B]">Deposit Stake</span>
              <Pill
                tone={stakePts >= 75 ? 'slate' : stakePts >= 25 ? 'amber' : 'red'}
                className="h-5 px-2 text-[11px]"
              >
                {claimCap === 0 ? 'Locked' : `${claimCap}/wk cap`}
              </Pill>
            </div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-[24px] leading-none font-extrabold tracking-tight text-[#0F172A]">
                {stakePts}
                <span className="ml-1 text-[13px] font-semibold text-[#64748B]">/ 75 pts</span>
              </span>
            </div>
            <span className="text-[11.5px] text-[#64748B]">
              Non-redeemable virtual claim stake
            </span>
          </div>
        )}
      </div>

      {/* Collector Tabs (Ledger vs Attendance) */}
      {!tech && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-lg">
            {(['Ledger', 'Attendance'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold transition-colors ${
                  tab === t
                    ? 'bg-white text-[#1D4ED8] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              exportCsv(
                tab === 'Ledger'
                  ? [
                      ['Entry ID', 'Event', 'Record', 'Time (MYT)', 'Delta', 'Balance'],
                      ...filteredLedger.map((r) => [
                        r.id,
                        r.eventLabel,
                        r.refId,
                        myt(r.at),
                        r.delta,
                        r.afterBalance,
                      ]),
                    ]
                  : [
                      ['Slot ID', 'Start (MYT)', 'Status', 'Missed'],
                      ...filteredSlots.map((s) => [s.id, myt(s.start), s.status, s.missed ? 'Yes' : 'No']),
                    ],
              )
            }
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-semibold text-[#334155]"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      )}

      {/* Attendance 4-Week Stacked Bar Chart (Collector) */}
      {!tech && tab === 'Attendance' && attendanceWeeks.length > 0 && (
        <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14.5px] font-bold text-[#0F172A]">4-Week Shift Compliance</h2>
              <p className="text-[12px] text-[#64748B]">
                Completed, scheduled, and missed booth shifts at Atrium Booth A
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11.5px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Completed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" /> Scheduled
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-500" /> Missed
              </span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-4 items-end h-[132px] pt-2">
            {attendanceWeeks.map((w) => {
              const total = Math.max(1, w.completed + w.open + w.missed)
              return (
                <div key={w.week} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full max-w-[56px] h-[96px] rounded-md bg-slate-100 overflow-hidden flex flex-col justify-end">
                    {w.missed > 0 && (
                      <div
                        className="w-full bg-red-500"
                        style={{ height: `${(w.missed / total) * 100}%` }}
                        title={`${w.missed} missed`}
                      />
                    )}
                    {w.open > 0 && (
                      <div
                        className="w-full bg-blue-500"
                        style={{ height: `${(w.open / total) * 100}%` }}
                        title={`${w.open} scheduled`}
                      />
                    )}
                    {w.completed > 0 && (
                      <div
                        className="w-full bg-emerald-500"
                        style={{ height: `${(w.completed / total) * 100}%` }}
                        title={`${w.completed} completed`}
                      />
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                    {w.label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Main Ledger / Attendance Table */}
      <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
        <div className="px-3.5 sm:px-5 py-3.5 border-b border-slate-100 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder={
                tab === 'Attendance'
                  ? 'Search slot ID or status'
                  : 'Search entry ID, record, or event'
              }
              className="w-full sm:flex-1 sm:min-w-[220px] sm:max-w-[360px]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative">
                <select
                  aria-label="Filter by date range"
                  value={dateDays}
                  onChange={(e) => setDateDays(Number(e.target.value))}
                  className={`appearance-none h-9 rounded-lg border pl-3 pr-8 text-[12px] font-medium focus:outline-none focus:ring-2 focus:ring-blue-700/20 ${
                    dateDays !== 0
                      ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                      : 'border-slate-200/90 bg-white text-[#334155]'
                  }`}
                >
                  {DATE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {tech && (
                <button
                  type="button"
                  onClick={() =>
                    exportCsv([
                      ['Entry ID', 'Event', 'Record', 'Time (MYT)', 'Delta', 'Balance'],
                      ...filteredLedger.map((r) => [
                        r.id,
                        r.eventLabel,
                        r.refId,
                        myt(r.at),
                        r.delta,
                        r.afterBalance,
                      ]),
                    ])
                  }
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-semibold text-[#334155]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">CSV</span>
                </button>
              )}
            </div>
          </div>

          {tab === 'Ledger' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-lg">
                {(['All', 'Earned', 'Deducted'] as const).map((t) => {
                  const active = typeFilter === t
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-semibold transition-all ${
                        active
                          ? 'bg-blue-50/80 text-[#1D4ED8] ring-1 ring-blue-200'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      <span>{t}</span>
                      <span
                        className={`px-1.5 rounded-full text-[11px] font-bold tabular-nums leading-tight ${
                          active ? 'bg-blue-100 text-[#1D4ED8]' : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {typeCounts[t]}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-3 text-[12px]">
                <span className="text-[#64748B] tabular-nums">
                  Showing {filteredLedger.length} of {ledgerEntries.length} entries
                </span>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[#1D4ED8] hover:underline font-semibold"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {tab === 'Ledger' ? (
          <>
            <div className="md:hidden p-3 space-y-2 bg-[#F2F4F5]">
              {filteredLedger.length === 0 ? (
                <div className="bg-white rounded-lg border border-slate-200/90 py-10 text-center text-[12px] text-slate-500">
                  No entries match your filters
                </div>
              ) : (
                filteredLedger.map((row) => {
                  const isPos = row.delta > 0
                  return (
                    <div
                      key={`${row.id}-${row.at}`}
                      onClick={(e) => openFromRow(e, () => setSelectedEntry(row))}
                      className="group cursor-pointer w-full text-left bg-white rounded-lg border border-slate-200/90 hover:border-blue-300 px-3.5 py-3 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          data-row-action
                          className="text-[13.5px] font-bold text-[#0F172A] capitalize truncate"
                        >
                          {row.eventLabel}
                        </button>
                        <span
                          className={`shrink-0 text-right font-bold tabular-nums ${
                            isPos ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isPos ? '+' : ''}
                          {formatPts(row.delta)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#64748B] tabular-nums">
                        <span>{row.id}</span>
                        <CopyIdButton value={row.id} label="Entry ID" />
                        <span>·</span>
                        <span className="font-semibold text-[#1D4ED8]">{row.refId}</span>
                      </div>
                      <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[12px] tabular-nums">
                        <span className="text-[#64748B]">
                          Balance <strong className="text-[#0F172A]">{formatPts(row.afterBalance)}</strong>
                        </span>
                        <span className="text-slate-500">{formatMYTShort(row.at)}</span>
                        <ChevronRight className="w-4 h-4 text-slate-500" />
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="ap-ledger w-full text-left border-collapse min-w-[660px]">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-2.5">Event</th>
                    <th className="px-4 py-2.5 w-[176px]">Linked Record</th>
                    <th className="px-4 py-2.5 w-[150px]">Time (MYT)</th>
                    <th className="px-4 py-2.5 w-[124px] text-right">Delta</th>
                    <th className="px-4 py-2.5 w-[120px] text-right">Balance</th>
                    <th className="px-4 py-2.5 w-[44px]" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13.5px]">
                  {filteredLedger.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-[13.5px] text-slate-500">
                        No transactions match your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredLedger.map((row) => {
                      const isPos = row.delta > 0
                      return (
                        <tr
                          key={`${row.id}-${row.at}`}
                          onClick={(e) => openFromRow(e, () => setSelectedEntry(row))}
                          className="hover:bg-blue-50/40 cursor-pointer transition-colors group"
                        >
                          <td className="px-5 py-3 align-middle">
                            <button
                              type="button"
                              data-row-action
                              className="text-left font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] capitalize transition-colors"
                            >
                              {row.eventLabel}
                            </button>
                            {row.info && (
                              <p className="text-[12px] text-slate-500 mt-0.5 break-words">
                                {row.info}
                              </p>
                            )}
                            <div className="flex items-center gap-1 mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
                              <span>{row.id}</span>
                              <CopyIdButton value={row.id} label="Entry ID" />
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="inline-flex items-center gap-1">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#334155] text-[12px] font-semibold tabular-nums">
                                {row.refId}
                              </span>
                              <CopyIdButton value={row.refId} label="Record ID" />
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle text-[12px] text-[#64748B] whitespace-nowrap tabular-nums">
                            {formatMYTShort(row.at)}
                          </td>
                          <td className="px-4 py-3 align-middle text-right whitespace-nowrap">
                            <span
                              className={`font-bold tabular-nums ${
                                isPos ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {isPos ? '+' : ''}
                              {formatPts(row.delta)}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-middle text-right font-semibold text-[#0F172A] whitespace-nowrap tabular-nums">
                            {formatPts(row.afterBalance)}
                          </td>
                          <td className="px-4 py-3 align-middle text-right text-slate-400 group-hover:text-[#1D4ED8]">
                            <ChevronRight className="w-4 h-4 ml-auto" />
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[520px]">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-2.5">Slot ID</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Shift Start (MYT)</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {filteredSlots.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-slate-500">
                      No shifts recorded in this range.
                    </td>
                  </tr>
                ) : (
                  filteredSlots.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3 font-semibold tabular-nums">{s.id}</td>
                      <td className="px-4 py-3 text-slate-600">Atrium Booth A</td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums">{myt(s.start)}</td>
                      <td className="px-4 py-3">
                        <Pill value={s.missed ? 'MISSED' : s.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {redeemModalOpen && (
        <CenteredModal
          title="Redeem Payout"
          subtitle="Convert earned Ops Points to cash (1 pt = RM 1.00)"
          maxWidthCls="sm:max-w-[440px]"
          onRequestClose={() => setRedeemModalOpen(false)}
          footer={
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setRedeemModalOpen(false)}
                className="h-10 px-4 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-[13.5px] font-semibold text-[#334155] transition-colors w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canRedeem || pending}
                onClick={() => {
                  setRedeemModalOpen(false)
                  setPayoutIntent({ amount, idempotencyKey: crypto.randomUUID() })
                }}
                className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold transition-colors whitespace-nowrap tabular-nums w-full sm:w-auto"
              >
                {canRedeem ? `Redeem ${rm(amount)}` : 'Redeem'}
              </button>
            </div>
          }
        >
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-3.5 py-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11.5px] font-semibold text-[#64748B]">Available to Redeem</div>
              <div className="text-[18px] font-extrabold text-emerald-700 tabular-nums leading-snug mt-0.5">
                {formatPts(available)}
              </div>
            </div>
            {tech ? (
              <div className="text-right">
                <div className="text-[11.5px] font-semibold text-[#64748B]">Conversion Rate</div>
                <div className="text-[12.5px] font-semibold text-[#334155] tabular-nums mt-0.5">
                  1 pt = RM 1.00
                </div>
              </div>
            ) : (
              <div className="text-right">
                <div className="text-[11.5px] font-semibold text-[#64748B]">Deposit Stake</div>
                <div className="text-[12.5px] font-semibold text-[#334155] tabular-nums mt-0.5">
                  {stakePts} / 75 pts · Locked
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor={redeemInputId} className="block text-[12.5px] font-semibold text-[#0F172A]">
              Points to redeem
            </label>
            {redeemInputField}
            {redeemError ? (
              <p className="text-[12px] text-red-700">{redeemError}</p>
            ) : (
              <p className="text-[12px] text-slate-500">
                {!settings ? 'Payout access only.' : tech
                  ? `Rates: Repair +${settings.tech[0]} · Reuse +${settings.tech[1]} · Recycle +${settings.tech[2]}`
                  : 'Virtual deposit stake cannot be redeemed.'}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-white divide-y divide-slate-100 text-[12.5px]">
            <div className="px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[#64748B]">Payout amount</span>
              <span className="font-bold text-[#0F172A] tabular-nums">
                {canRedeem ? rm(amount) : 'RM 0.00'}
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[#64748B]">Remaining balance</span>
              <span className="font-semibold text-[#334155] tabular-nums">
                {formatPts(remainingAfterRedeem)}
              </span>
            </div>
          </div>

          <p className="text-[12px] text-slate-500">
            Instant disbursement to your registered staff payout account.
          </p>
        </CenteredModal>
      )}

      {payoutIntent && confirmAmount !== null && (
        <ConfirmDialog
          title="Confirm Payout Redemption"
          tone="emerald"
          icon={Coins}
          description={`Redeem ${confirmAmount.toFixed(2)} earned Ops Points for ${rm(confirmAmount)}? This deducts immediately from your available balance.`}
          cancelLabel="Cancel"
          confirmLabel={`Confirm ${rm(confirmAmount)}`}
          confirmDisabled={pending}
          onCancel={() => setPayoutIntent(null)}
          onConfirm={async () => {
            const ok = await run(
              () => api.staff.payout(payoutIntent),
              `Payout of ${rm(confirmAmount)} processed`,
            )
            if (ok) {
              setRedeemInput('')
              setPayoutIntent(null)
            }
          }}
        />
      )}

      {selectedEntry && (
        <LedgerDetailDrawer
          entry={selectedEntry}
          auditLogs={auditLogs}
          accounts={accounts}
          onClose={() => setSelectedEntry(null)}
        />
      )}
    </div>
  )
}
