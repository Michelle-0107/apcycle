import { DialogSummaryCard, DialogSummaryRow } from './DialogSummaryCard'
import { LEDGER_LABELS, ledgerReference, humanizeUiEnums, formatEventLabel } from './formatLabels'
import { BoundedSelect } from './BoundedSelect'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useId, useMemo, useState } from 'react'
import { ChevronRight, Coins, Download, Info, Wallet } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { ledgerBalances } from '@/lib/opsLedger'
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
  const available = me.opsPointsBalance ?? 0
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
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const redeemInputId = useId()

  const ledgerEntries = useMemo<LedgerEntryView[]>(() => {
    return ledgerBalances(opsLedger, available, stakePts).map(({ entry: l, ...balances }) => {
      const payout = payouts.find((p) => p.id === l.ref)
      const isStake = l.dimension === 'COLLECTOR_DEPOSIT_STAKE'
      const refId = ledgerReference(l, me.accountCode)
      return {
        id: l.id,
        eventLabel: LEDGER_LABELS[l.type],
        info: `${humanizeUiEnums(l.debitAccount)} → ${humanizeUiEnums(l.creditAccount)}${payout ? ` · ${rm(payout.amount)} · ${payout.status === 'PAID' ? 'Paid' : payout.status}` : ''}`,
        refId,
        at: l.at,
        ...balances,
        status: payout ? payout.status : isStake ? 'STAKE' : 'POSTED',
        actor: l.userId,
        isPayout: Boolean(payout),
        debitAccount: humanizeUiEnums(l.debitAccount),
        creditAccount: humanizeUiEnums(l.creditAccount),
      }
    })
  }, [opsLedger, payouts, available, stakePts, me.accountCode])

  const selectedEntry = ledgerEntries.find(row => row.id === selectedId)
  // Audit joins use the original reference, even when the drawer shows an account code or MYT week.
  const auditRef = opsLedger.find(row => row.id === selectedId)?.ref

  const mySlots = useMemo(() => slots.filter((s) => s.collectorId === me.id), [slots, me.id])
  const availableNumber = Number(available || 0)
    .toFixed(2)
    .replace(/\.00$/, '')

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
        if (q && !`${r.refId} ${r.eventLabel} ${r.info}`.toLowerCase().includes(q)) {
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
    <div className="max-lg:pb-14 space-y-4">
      {me.status === 'DEACTIVATED' && (
        <div className="rounded-lg bg-slate-100 border border-slate-300 px-4 py-3 flex items-start gap-2.5 text-[13px] text-slate-700">
          <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <p className="leading-snug">
            <strong>Operational access paused — your account is deactivated.</strong> Historical
            payout records and redemption of any remaining eligible balance remain available here.
          </p>
        </div>
      )}

      <div className="max-lg:grid max-lg:grid-cols-[1fr_auto] max-lg:gap-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Ops Points &amp; Payouts
        </h1>
        <div className="max-lg:contents flex flex-wrap items-center gap-2">
          {settings && <div className="max-lg:row-start-2 max-lg:col-span-full lg:contents">{tech ? (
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
          )}</div>}
          <Pill tone="emerald" icon={Coins}>
            1 pt = RM 1.00
          </Pill>
        </div>
      </div>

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
                      ['Event', 'Record', 'Time (MYT)', 'Delta', 'Balance'],
                      ...filteredLedger.map((r) => [
                        r.eventLabel,
                        r.refId,
                        myt(r.at),
                        r.delta,
                        r.afterBalance,
                      ]),
                    ]
                  : [
                      ['Slot ID', 'Start (MYT)', 'Status', 'Missed'],
                      ...filteredSlots.map((s) => [s.id, myt(s.start), formatEventLabel(s.status), s.missed ? 'Yes' : 'No']),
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
      <div className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:shadow-none max-lg:space-y-2.5 bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
        <div className="max-lg:p-0 max-lg:border-0 px-3.5 sm:px-5 py-3.5 border-b border-slate-100 space-y-2.5">
          <div className={`${tab === 'Attendance' ? 'max-lg:pr-14' : ''} flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5`}>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder={
                tab === 'Attendance'
                  ? 'Search slot ID or status'
                  : 'Search record or event'
              }
              className="max-lg:[&_input]:bg-white max-lg:[&_input]:rounded-xl max-lg:[&_input]:h-10 w-full sm:flex-1 sm:min-w-[220px] sm:max-w-[360px]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <BoundedSelect
                ariaLabel="Filter by date range"
                value={String(dateDays)}
                onChange={(value) => setDateDays(Number(value))}
                options={DATE_OPTIONS.map((o) => ({ value: String(o.value), label: o.label }))}
                minMenuWidth={165}
                compact
                triggerClassName="max-lg:flex-1 max-lg:h-10 max-lg:rounded-xl font-medium bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
              />
              {tech && (
                <button
                  type="button"
                  onClick={() =>
                    exportCsv([
                      ['Event', 'Record', 'Time (MYT)', 'Points', 'Balance'],
                      ...filteredLedger.map((r) => [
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
                  <span>CSV</span>
                </button>
              )}
            </div>
          </div>

          {tab === 'Ledger' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="max-lg:grid max-lg:grid-cols-3 max-lg:w-full max-lg:bg-slate-200/70 max-lg:rounded-xl inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-lg">
                {(['All', 'Earned', 'Deducted'] as const).map((t) => {
                  const active = typeFilter === t
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={`max-lg:whitespace-nowrap max-lg:text-[12px] max-lg:px-1.5 max-lg:justify-center max-lg:rounded-lg max-lg:gap-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-semibold transition-all ${
                        active
                          ? 'max-lg:bg-white max-lg:shadow-sm max-lg:ring-0 bg-blue-50/80 text-[#1D4ED8] ring-1 ring-blue-200'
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

              <div className="max-lg:w-full max-lg:justify-between max-lg:font-medium flex items-center gap-3 text-[12px]">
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
            <div className="lg:overflow-x-auto">
              <table className="max-lg:block max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:text-[13px] ap-ledger w-full text-left border-collapse min-w-[660px]">
                <thead className="max-lg:sr-only">
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-2.5">Event</th>
                    <th className="px-4 py-2.5 w-[176px]">Linked Record</th>
                    <th className="px-4 py-2.5 w-[150px]">Time (MYT)</th>
                    <th className="px-4 py-2.5 w-[124px] text-right">Points</th>
                    <th className="px-4 py-2.5 w-[120px] text-right">Balance</th>
                    <th className="px-4 py-2.5 w-[44px]" />
                  </tr>
                </thead>
                <tbody className="max-lg:block max-lg:space-y-2.5 lg:divide-y divide-slate-100 text-[13.5px]">
                  {filteredLedger.length === 0 ? (
                    <tr className="max-lg:block max-lg:text-center max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere]">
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
                          onClick={(e) => openFromRow(e, () => setSelectedId(row.id))}
                          className="max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-4 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere] hover:bg-blue-50/40 cursor-pointer transition-colors group"
                        >
                          <td className="max-lg:row-start-1 max-lg:col-start-1 px-5 py-3 align-middle">
                            <button
                              type="button"
                              data-row-action
                              className="text-left font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] capitalize transition-colors"
                            >
                              {row.eventLabel}
                            </button>
                            {row.info && (
                              <p className="max-lg:hidden text-[12px] text-slate-500 mt-0.5 break-words">
                                {row.info}
                              </p>
                            )}
                          </td>
                          <td className="max-lg:row-start-2 max-lg:col-span-full max-lg:mt-1 px-4 py-3 align-middle">
                            <div className="inline-flex items-center gap-1">
                              <span className="max-lg:bg-transparent max-lg:px-0 max-lg:text-blue-700 px-2 py-0.5 rounded-md bg-slate-100 text-[#334155] text-[12px] font-semibold tabular-nums">
                                {row.refId}
                              </span>
                              <span className="hidden lg:contents"><CopyIdButton value={row.refId} label="Record ID" /></span>
                            </div>
                          </td>
                          <td className="max-lg:row-start-3 max-lg:col-span-full px-4 py-3 align-middle text-[12px] text-[#64748B] whitespace-nowrap tabular-nums">
                            {formatMYTShort(row.at)}
                          </td>
                          <td className="max-lg:row-start-1 max-lg:col-start-2 max-lg:self-start max-lg:justify-self-end px-4 py-3 align-middle text-right whitespace-nowrap">
                            <span
                              className={`font-bold tabular-nums ${
                                isPos ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {isPos ? '+' : ''}
                              {formatPts(row.delta)}
                            </span>
                          </td>
                          <td className="max-lg:row-start-5 max-lg:col-start-1 max-lg:text-left px-4 py-3 align-middle text-right font-semibold text-[#0F172A] whitespace-nowrap tabular-nums">
                            <span className="lg:hidden font-medium text-slate-500">Balance </span>{formatPts(row.afterBalance)}
                          </td>
                          <td className="max-lg:row-start-5 max-lg:col-start-2 max-lg:justify-self-end max-lg:whitespace-nowrap max-lg:flex max-lg:items-center max-lg:font-semibold max-lg:text-blue-700 px-4 py-3 align-middle text-right text-slate-400 group-hover:text-[#1D4ED8]">
                            <span className="lg:hidden">Details</span><ChevronRight className="w-4 h-4 ml-auto" />
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
        ) : (
          <div className="lg:overflow-x-auto">
            <table className="max-lg:block max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:text-[13px] w-full text-left border-collapse min-w-[520px]">
              <thead className="max-lg:sr-only">
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-2.5">Slot ID</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Shift Start (MYT)</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="max-lg:block max-lg:space-y-2.5 lg:divide-y divide-slate-100 text-[13.5px]">
                {filteredSlots.length === 0 ? (
                  <tr className="max-lg:block max-lg:text-center max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere]">
                    <td colSpan={4} className="py-12 text-center text-slate-500">
                      No shifts recorded in this range.
                    </td>
                  </tr>
                ) : (
                  filteredSlots.map((s) => (
                    <tr key={s.id} className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere] max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-3 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 hover:bg-slate-50/60">
                      <td className="max-lg:row-start-1 max-lg:col-start-1 px-5 py-3 font-semibold tabular-nums">{s.id}</td>
                      <td className="max-lg:row-start-2 max-lg:col-span-full max-lg:mt-1 px-4 py-3 text-slate-600">Atrium Booth A</td>
                      <td className="max-lg:row-start-4 max-lg:col-span-full px-4 py-3 text-slate-600 tabular-nums">{myt(s.start)}</td>
                      <td className="max-lg:row-start-1 max-lg:col-start-2 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-lg:[&>span]:px-1.5 px-4 py-3">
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
          dismissOnBackdrop={false}
          title="Redeem Payout"
          subtitle="Convert earned Ops Points to cash (1 pt = RM 1.00)"
          maxWidthCls="sm:max-w-[440px]"
          onRequestClose={() => setRedeemModalOpen(false)}
          footer={
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setRedeemModalOpen(false)}
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#334155] transition-colors w-full sm:w-auto"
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
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13px] font-semibold transition-colors tabular-nums w-full sm:w-auto"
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
          description="This payout deducts points immediately from your available balance."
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
        >
          <DialogSummaryCard title="Payout">
            <DialogSummaryRow label="Earned Ops Points" value={confirmAmount.toFixed(2)} />
            <DialogSummaryRow label="Cash amount" value={rm(confirmAmount)} />
          </DialogSummaryCard>
        </ConfirmDialog>
      )}

      {selectedEntry && (
        <LedgerDetailDrawer
          key={selectedEntry.id}
          entry={{ ...selectedEntry, id: selectedEntry.refId }}
          auditLogs={auditLogs.filter(log => auditRef && log.ref === auditRef).map(log => ({
            ...log,
            ref: selectedEntry.refId,
            detail: log.detail.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, 'Staff'),
          }))}
          accounts={accounts}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}
