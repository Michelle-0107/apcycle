import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Coins, Download, Info } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { claimLimit, day, midnight, myt, precise, rm, units } from '@/lib/format'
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
  const paid = payouts.reduce((sum, p) => sum + p.amount, 0)
  const earned = opsLedger
    .filter((l) => ['SHIFT_REWARD', 'TECH_DISPOSITION'].includes(l.type))
    .reduce((n, l) => n + l.amount, 0)

  const [tab, setTab] = useState<'Ledger' | 'Attendance'>('Ledger')
  const [search, setSearch] = useState('')
  const [dateDays, setDateDays] = useState(0)
  const [typeFilter, setTypeFilter] = useState<'All' | 'Earned' | 'Deducted'>('All')
  const [redeemInput, setRedeemInput] = useState('')
  const [redeemModalOpen, setRedeemModalOpen] = useState(false)
  const [confirmAmount, setConfirmAmount] = useState<number | null>(null)
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntryView | null>(null)

  const LEDGER_LABELS: Record<string, string> = {
    STAKE_TOP_UP: 'Stake Top-Up',
    SHIFT_REWARD: 'Shift Reward',
    NO_SHOW_PENALTY: 'NO_SHOW',
    WEEKLY_MISS: 'WEEKLY_MISS',
    STAKE_RESET: 'Stake Reset',
    TECH_DISPOSITION: 'Tech Disposition',
    PAYOUT: 'Payout (PAY)',
  }

  const ledgerEntries = useMemo<(LedgerEntryView & { debitAccount?: string; creditAccount?: string })[]>(() => {
    let running = available
    return opsLedger.map((l, idx) => {
      const payout = payouts.find((p) => p.id === l.ref)
      const isStake = l.type === 'STAKE_TOP_UP' || l.type === 'NO_SHOW_PENALTY' || l.type === 'STAKE_RESET'
      const deduction = ['NO_SHOW_PENALTY', 'WEEKLY_MISS', 'PAYOUT'].includes(l.type)
      const delta = deduction ? -l.amount : l.amount
      const afterBalance = running
      const beforeBalance = isStake ? running : running - delta
      if (!isStake) running = beforeBalance
      return {
        id: payout ? payout.id : `LED-${String(idx + 1).padStart(4, '0')}`,
        eventLabel: l.type === 'PAYOUT' && l.ref ? l.ref : (LEDGER_LABELS[l.type] ?? l.type),
        info: `${l.debitAccount} → ${l.creditAccount}${payout ? ` · ${rm(payout.amount)} · ${payout.status}` : ''}`,
        refId: l.ref ?? l.id.slice(0, 8),
        at: l.at,
        delta,
        beforeBalance,
        afterBalance,
        status: payout ? payout.status : isStake ? 'STAKE' : 'POSTED',
        actor: l.userId,
        isPayout: Boolean(payout),
        debitAccount: l.debitAccount,
        creditAccount: l.creditAccount,
      }
    })
  }, [opsLedger, payouts, available])

  const mySlots = useMemo(() => slots.filter((s) => s.collectorId === me.id), [slots, me.id])

  // 4-week attendance summary bars for Collector Attendance tab
  const attendanceWeeks = useMemo(() => {
    if (tech) return []
    const groups = new Map<string, { week: string; completed: number; missed: number; open: number }>()
    for (const s of mySlots) {
      const key = s.week.slice(0, 10)
      const g = groups.get(key) ?? { week: key, completed: 0, missed: 0, open: 0 }
      if (s.missed) g.missed += 1
      else if (s.status === 'COMPLETED') g.completed += 1
      else g.open += 1
      groups.set(key, g)
    }
    return Array.from(groups.values()).slice(-4)
  }, [mySlots, tech])

  const q = search.trim().toLowerCase()
  const matchesDate = (at: string) => {
    if (!dateDays) return true
    const ts = Date.parse(at)
    const today = midnight(Date.now())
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
    [ledgerEntries, dateDays, q],
  )

  const filteredLedger = scopedLedger.filter((r) => {
    if (typeFilter === 'Earned') return r.delta > 0
    if (typeFilter === 'Deducted') return r.delta < 0
    return true
  })

  const filteredSlots = mySlots.filter((s) => {
    if (!matchesDate(s.start)) return false
    if (q && !`${s.id} ${s.status}`.toLowerCase().includes(q)) return false
    return true
  })

  const typeCounts = {
    All: scopedLedger.length,
    Earned: scopedLedger.filter((r) => r.delta > 0).length,
    Deducted: scopedLedger.filter((r) => r.delta < 0).length,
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

  const redeemFormBody = (
    <div className="space-y-3">
      <div>
        <span className="text-[13.5px] font-bold text-[#0F172A]">Redeem Payout</span>
        <p className="text-[12px] font-medium text-slate-600 mt-0.5">
          {tech
            ? `Rates · Repair +${settings.tech[0]} · Reuse +${settings.tech[1]} · Recycle +${settings.tech[2]}`
            : '1 pt = RM 1.00. Virtual deposit stake cannot be redeemed.'}
        </p>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-[148px]">
          <input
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
            placeholder={
              available <= 0 ? 'No balance available to redeem' : 'Enter points (e.g. 12.50)'
            }
            className="w-full h-10 pl-3 pr-14 rounded-lg border border-slate-200/90 bg-white text-[13.5px] text-[#0F172A] tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-[#1D4ED8] disabled:bg-slate-50 disabled:text-slate-500"
          />
          <button
            type="button"
            disabled={available <= 0}
            onClick={() => setRedeemInput(available.toFixed(2))}
            className="absolute right-2 top-1/2 -translate-y-1/2 h-6 px-2 rounded bg-blue-50 text-[#1D4ED8] text-[12px] font-semibold disabled:opacity-40"
          >
            Max
          </button>
        </div>
        <button
          type="button"
          disabled={!canRedeem || pending}
          onClick={() => {
            setRedeemModalOpen(false)
            setConfirmAmount(amount)
          }}
          className="h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          {canRedeem ? `Redeem ${rm(amount)}` : 'Redeem'}
        </button>
      </div>
      {redeemInput && !canRedeem && (
        <p className="text-[12px] text-red-700">
          Enter an amount between 0.01 and {available.toFixed(2)} pts (up to 2 decimal places).
        </p>
      )}
      <p className="text-[12px] text-slate-500">
        Instant disbursement to registered staff payout account.
      </p>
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
        <Pill tone="emerald" icon={Coins}>
          1 pt = RM 1.00
        </Pill>
      </div>

      {tech ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3 min-w-0">
            <div className="col-span-2 sm:col-span-1 bg-white rounded-lg border border-slate-200/90 p-4 shadow-[0_1px_3px_rgba(15,30,54,0.04)]">
              <div className="text-[12px] font-semibold text-[#64748B]">Available Balance</div>
              <div className="text-[22px] font-bold text-emerald-700 tabular-nums mt-1">
                {formatPts(available)}
              </div>
              <div className="text-[12px] text-slate-500 tabular-nums mt-0.5">{rm(available)}</div>
            </div>
            <div className="bg-white rounded-lg border border-slate-200/90 p-4 shadow-[0_1px_3px_rgba(15,30,54,0.04)]">
              <div className="text-[12px] font-semibold text-[#64748B]">Total Earned</div>
              <div className="text-[20px] font-bold text-[#0F172A] tabular-nums mt-1">
                {formatPts(earned)}
              </div>
            </div>
            <div className="bg-white rounded-lg border border-slate-200/90 p-4 shadow-[0_1px_3px_rgba(15,30,54,0.04)]">
              <div className="text-[12px] font-semibold text-[#64748B]">Total Redeemed</div>
              <div className="text-[20px] font-bold text-[#0F172A] tabular-nums mt-1">
                {rm(paid)}
              </div>
              <div className="text-[12px] text-slate-500 mt-0.5">Disbursed payouts</div>
            </div>
          </div>
          <div className="lg:col-span-5 min-w-0 bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-4">
            {redeemFormBody}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6 text-[13px] flex-1 min-w-0">
            <div>
              <div className="text-[11.5px] font-semibold text-[#64748B]">Redeemable Balance</div>
              <div className="text-[20px] font-extrabold text-emerald-700 tabular-nums">
                {formatPts(available)}{' '}
                <span className="text-[12.5px] font-medium text-slate-500">{rm(available)}</span>
              </div>
            </div>
            <div className="min-w-[180px] flex-1 max-w-[260px]">
              <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#64748B]">
                <span>Virtual Deposit Stake</span>
                <span className="tabular-nums text-[#0F172A]">{stakePts} / 75 pts</span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    stakePts >= 75 ? 'bg-emerald-500' : stakePts >= 25 ? 'bg-amber-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${Math.min(100, Math.round((stakePts / 75) * 100))}%` }}
                />
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Un-redeemable · Weekly cap:{' '}
                <strong className="text-[#0F172A]">
                  {claimCap === 0 ? 'Locked (0)' : `${claimCap} slot${claimCap === 1 ? '' : 's'}`}
                </strong>
              </div>
            </div>
            <div>
              <div className="text-[11.5px] font-semibold text-[#64748B]">Total Redeemed</div>
              <div className="text-[16px] font-bold text-[#0F172A] tabular-nums">{rm(paid)}</div>
            </div>
          </div>
          <button
            type="button"
            disabled={available <= 0}
            onClick={() => setRedeemModalOpen(true)}
            className="h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold transition-colors w-full sm:w-auto"
          >
            {available <= 0 ? 'No Balance to Withdraw' : 'Redeem Payout'}
          </button>
        </div>
      )}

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
                    {w.week.slice(5)}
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
          onRequestClose={() => setRedeemModalOpen(false)}
        >
          {redeemFormBody}
        </CenteredModal>
      )}

      {confirmAmount !== null && (
        <ConfirmDialog
          title="Confirm Payout Redemption"
          tone="emerald"
          icon={Coins}
          description={`Redeem ${confirmAmount.toFixed(2)} earned Ops Points for ${rm(confirmAmount)}? This deducts immediately from your available balance.`}
          cancelLabel="Cancel"
          confirmLabel={`Confirm ${rm(confirmAmount)}`}
          confirmDisabled={pending}
          onCancel={() => setConfirmAmount(null)}
          onConfirm={async () => {
            const ok = await run(
              () => api.staff.payout({ amount: confirmAmount }),
              `Payout of ${rm(confirmAmount)} processed`,
            )
            if (ok) {
              setRedeemInput('')
              setConfirmAmount(null)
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
