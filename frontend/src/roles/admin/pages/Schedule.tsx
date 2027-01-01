import { DialogSummaryCard, DialogSummaryRow } from '@/shared/components/DialogSummaryCard'
import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { authoritativeNow } from '@/lib/authoritativeClock'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ClipboardCheck, Eye, FileText, Lock, Search, Settings2, Unlock, UserPlus } from 'lucide-react'
import { api } from '@/services'
import { useStaffWorkspace } from '@/state/AppContext'
import { claimLimit, day, hour, iso, monday, myt } from '@/lib/format'
import type { Slot } from '@/types'
import { AdminBadge } from '../components/AdminBadges'
import { AdminDrawer } from '../components/AdminDrawer'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { formatSlotWindow } from '../components/adminMetrics'
import type { AdminNavPayload } from './DashboardPage'

const inspectionStyle = 'border-0 bg-transparent text-slate-500 hover:text-blue-700'
const actions = {
  'Review Drop': [ClipboardCheck, 'border-0 bg-blue-600 text-white hover:bg-blue-700'],
  Reassign: [UserPlus, 'border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'],
  Manage: [Settings2, 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'],
  View: [Eye, inspectionStyle],
  'View Log': [FileText, inspectionStyle],
} as const

function weekLabel(week: string, current: number) {
  const start = Date.parse(week)
  const end = start + 6 * day
  const offset = (start - current) / (7 * day)
  const relative = offset === -1 ? 'Last Week' : offset === 0 ? 'This Week' : offset === 1 ? 'Next Week' : ''
  const format = (date: number, year: boolean) => new Date(date).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
  })
  const crossesYear = new Date(start + 8 * hour).getUTCFullYear() !== new Date(end + 8 * hour).getUTCFullYear()
  return `${relative ? relative + ' · ' : ''}${format(start, crossesYear)}–${format(end, crossesYear || !relative)}`
}

type DrawerState =
  | { kind: 'view-slot'; slot: Slot }
  | { kind: 'review-drop'; slot: Slot }
  | { kind: 'manage-slot'; slot: Slot }
  | { kind: 'closure-log'; slot: Slot }
  | null

export function Schedule({
  initialSlotId,
  go,
}: {
  initialSlotId?: string
  go?: (page: string, payload?: AdminNavPayload) => void
}) {
  const { data, run, pending } = useStaffWorkspace()
  const now = useAuthoritativeNow()
  const current = monday(now)
  const earliest = current - 7 * day
  const [selectedWeek, setSelectedWeek] = useState<string>()
  const weeks = useMemo(() => {
    const starts = new Set(data.slots.map(s => Date.parse(s.week)))
    const linked = data.slots.find(s => s.id === initialSlotId)
    const linkedWeek = linked && Date.parse(linked.week)
    return Array.from(starts)
      .filter(start => start >= earliest || (start === linkedWeek && iso(start) === selectedWeek))
      .sort((a, b) => a - b).map(iso)
  }, [data.slots, earliest, initialSlotId, selectedWeek])
  const [filter, setFilter] = useState<'all' | 'pending' | 'claimed' | 'unclaimed' | 'closed'>('all')
  const [search, setSearch] = useState('')
  const [selection, setDrawer] = useState<DrawerState>(null)
  const [decision, setDecision] = useState<'ASSIGN' | 'RELEASE' | 'REJECT'>('ASSIGN')
  const [replacementId, setReplacementId] = useState('')
  const [reason, setReason] = useState('')
  const [closing, setCloseConfirmSlot] = useState<Slot | null>(null)
  const consumedSlotRef = useRef<string>('')

  const collectors = useMemo(
    () => data.accounts.filter((a) => a.role === 'COLLECTOR' && a.status === 'ACTIVE'),
    [data.accounts],
  )
  const getEligibleCollectors = useCallback(
    (slot: Slot) =>
      collectors.filter((c) => {
        if (c.id === slot.collectorId) return false
        const cap = claimLimit(c.depositStakePts ?? 0)
        if (cap <= 0) return false
        const weekCount = data.slots.filter(
          (y) => Date.parse(y.week) === Date.parse(slot.week) && y.collectorId === c.id && y.status !== 'TEMPORARILY_CLOSED',
        ).length
        return weekCount < cap
      }),
    [collectors, data.slots],
  )
  const resolveReplacementId = (eligible: typeof collectors) =>
    eligible.some((c) => c.id === replacementId) ? replacementId : (eligible[0]?.id ?? '')

  const openSlotDrawer = useCallback(
    (s: Slot) => {
      if (s.status === 'UNCLAIMED') {
        setDrawer({ kind: 'view-slot', slot: s })
        return
      }
      const eligible = getEligibleCollectors(s)
      setReplacementId(eligible[0]?.id ?? '')
      setDecision('ASSIGN')
      setReason('')
      if (s.status === 'PENDING_DROP') setDrawer({ kind: 'review-drop', slot: s })
      else if (s.status === 'TEMPORARILY_CLOSED') setDrawer({ kind: 'closure-log', slot: s })
      else if (s.status === 'CLAIMED' || s.status === 'CONFIRMED') setDrawer({ kind: 'manage-slot', slot: s })
      else setDrawer(null)
    },
    [getEligibleCollectors],
  )

  useEffect(() => {
    if (!initialSlotId || consumedSlotRef.current === initialSlotId) return
    const target = data.slots.find((s) => s.id === initialSlotId)
    if (!target) return
    consumedSlotRef.current = initialSlotId
    setSelectedWeek(iso(Date.parse(target.week)))
    openSlotDrawer(target)
  }, [initialSlotId, data.slots, openSlotDrawer])

  const activeWeek = selectedWeek && weeks.includes(selectedWeek)
    ? selectedWeek
    : weeks.find(w => Date.parse(w) >= current) ?? weeks.at(-1)
  const weekSlots = data.slots.filter((s) => activeWeek && Date.parse(s.week) === Date.parse(activeWeek))
  const locked = activeWeek ? now >= Date.parse(activeWeek) - day : false

  const slot = weekSlots.find(s => s.id === selection?.slot.id)
  const drawer = selection && slot && slot.status === selection.slot.status &&
    slot.collectorId === selection.slot.collectorId &&
    (selection.kind !== 'view-slot' || !locked) &&
    (selection.kind !== 'review-drop' || (!locked && slot.dropReason === selection.slot.dropReason))
    ? { kind: selection.kind, slot } : null
  const closeConfirmSlot = locked && drawer?.kind === 'manage-slot' && closing?.id === drawer.slot.id
    ? drawer.slot : null
  useEffect(() => {
    if (selection && !drawer) setDrawer(null)
    if (closing && !closeConfirmSlot) setCloseConfirmSlot(null)
  }, [selection, drawer, closing, closeConfirmSlot])

  const covered = weekSlots.filter((s) =>
    ['CLAIMED', 'CONFIRMED', 'OPEN', 'PAUSED', 'PENDING_DROP', 'COMPLETED'].includes(s.status),
  ).length
  const claimed = weekSlots.filter((s) =>
    ['CLAIMED', 'CONFIRMED', 'OPEN', 'PAUSED'].includes(s.status),
  ).length
  const unclaimed = weekSlots.filter((s) => s.status === 'UNCLAIMED').length
  const pendingDrops = weekSlots.filter((s) => s.status === 'PENDING_DROP').length
  const closed = weekSlots.filter((s) => s.status === 'TEMPORARILY_CLOSED').length

  const canReassignSlotWindow = (slot: Slot) =>
    now < Date.parse(slot.start) + hour / 4 && (locked || slot.status === 'PENDING_DROP')
  const showReassignment = drawer?.kind === 'closure-log' && canReassignSlotWindow(drawer.slot)
  const getCollectorWeekUsage = (slot: Slot, collectorId: string) =>
    data.slots.filter(
      (y) => Date.parse(y.week) === Date.parse(slot.week) && y.collectorId === collectorId && y.status !== 'TEMPORARILY_CLOSED',
    ).length
  const colName = (id: string | null) =>
    data.accounts.find((a) => a.id === id)?.name ?? 'Unassigned'

  const q = search.trim().toLowerCase()
  const filtered = weekSlots.filter((s) => {
    if (filter === 'pending' && s.status !== 'PENDING_DROP') return false
    if (
      filter === 'claimed' &&
      !['CLAIMED', 'CONFIRMED', 'OPEN', 'PAUSED'].includes(s.status)
    )
      return false
    if (filter === 'unclaimed' && s.status !== 'UNCLAIMED') return false
    if (filter === 'closed' && s.status !== 'TEMPORARILY_CLOSED') return false
    if (q) {
      const win = formatSlotWindow(s.start)
      const hay = `${s.id} ${win.dayDate} ${win.time} ${colName(s.collectorId)} ${s.status}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  return (
    <div className="max-lg:pb-14 space-y-5 max-w-[1156px]">
      <div className="flex items-center justify-between gap-2 lg:gap-3">
        <div>
          <h1 className="max-sm:text-[20px] max-lg:leading-tight text-[24px] sm:text-[30px]/[38px] font-bold text-[#0F172A] tracking-[-0.02em]">
            Schedule Oversight
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-3 max-lg:[&>span]:px-2 max-lg:[&>span]:gap-1 max-lg:[&>span]:text-[11px]">
          {locked ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[12px] font-semibold whitespace-nowrap">
              <Lock className="w-3.5 h-3.5" />
              Roster Locked
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] text-[#15803D] text-[12px] font-semibold whitespace-nowrap">
              <Unlock className="w-3.5 h-3.5" />
              Open Pre-Lock Window
            </span>
          )}
        </div>
      </div>

      <section className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:space-y-2.5 bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
        <div className="max-lg:p-0 max-lg:border-0 px-3.5 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="max-lg:contents flex flex-wrap items-center gap-2.5 min-w-0">
            <BoundedSelect
              ariaLabel="Select week"
              value={activeWeek ?? ''}
              disabled={!weeks.length}
              onChange={setSelectedWeek}
              options={
                weeks.length
                  ? weeks.map((week) => ({ value: week, label: weekLabel(week, current) }))
                  : [{ value: '', label: 'No weeks available' }]
              }
              leadingIcon={<Calendar className="w-3.5 h-3.5" />}
              minMenuWidth={290}
              compact
              triggerClassName="max-lg:w-full max-lg:h-10 max-lg:rounded-xl font-semibold bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
            />
        <div
          role="tablist"
          aria-label="Filter schedule slots by status"
          className="max-lg:w-full max-lg:order-last max-lg:flex-nowrap max-lg:justify-between max-sm:gap-0 inline-flex flex-wrap items-center gap-1 p-1 rounded-[10px] bg-[#F1F5F9] border border-[#E2E8F0]"
        >
          {(
            [
              ['all', 'All', weekSlots.length],
              ['pending', 'Pending Drops', pendingDrops],
              ['claimed', 'Claimed', claimed],
              ['unclaimed', 'Unclaimed', unclaimed],
              ['closed', 'Temp. Closed', closed],
            ] as const
          ).map(([k, lbl, count]) => {
            const active = filter === k
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(k)}
                className={`max-lg:grow max-lg:justify-center max-sm:px-1 max-sm:text-[11.5px] px-2 py-1.5 rounded-[7px] text-[12px] font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#1D4ED8] border border-[#E2E8F0]'
                    : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                }`}
              >
                    <span className="max-sm:sr-only">{lbl}</span>
                    <span aria-hidden="true" className="sm:hidden">
                      {{ all: 'All', pending: 'Drops', claimed: 'Claimed', unclaimed: 'Unclaimed', closed: 'Closed' }[k]}
                    </span>
                <span
                  className={`max-sm:sr-only px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                    active ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
          </div>
        <div className="relative w-full lg:w-[200px] shrink-0 sm:ml-auto">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search slot or collector..."
            className="w-full h-[38px] pl-9 pr-3 rounded-[8px] border border-[#E2E8F0] focus:border-[#1D4ED8] bg-white text-[13px] text-[#0F172A] placeholder:text-[#64748B] outline-none"
          />
        </div>
        </div>
        <div className="text-xs font-medium text-slate-600 tabular-nums lg:px-5 lg:pt-2">
          {covered} / {weekSlots.length} covered
        </div>
        <div className="lg:overflow-x-auto">
          <table className="max-lg:block max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:text-[13px] w-full text-left border-collapse">
            <thead className="max-lg:sr-only">
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-semibold text-[#475569]">
                <th className="py-3.5 pl-6 pr-4">Slot &amp; Time (MYT)</th>
                <th className="py-3.5 px-4">Booth</th>
                <th className="py-3.5 px-4">Assigned Collector</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 pl-4 pr-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="max-lg:block max-lg:space-y-2.5 lg:divide-y divide-[#E2E8F0] text-[13.5px]">
              {filtered.map((s) => {
                const win = formatSlotWindow(s.start)
                const hasSlotAction = locked
                  ? ['CLAIMED', 'CONFIRMED', 'TEMPORARILY_CLOSED'].includes(s.status)
                  : s.status === 'UNCLAIMED'
                const label = s.status === 'PENDING_DROP' && !locked ? 'Review Drop'
                  : !hasSlotAction ? null
                  : s.status === 'TEMPORARILY_CLOSED' ? (canReassignSlotWindow(s) ? 'Reassign' : 'View Log')
                  : s.status === 'UNCLAIMED' ? 'View' : 'Manage'
                const [Icon, style] = label ? actions[label] : []
                return (
                  <tr key={s.id} className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere] max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-4 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 hover:bg-[#F8FAFC] transition">
                    <td className="max-lg:contents py-4 pl-6 pr-4">
                      <div className="max-lg:row-start-1 max-lg:col-start-1 max-lg:self-start font-semibold text-[#0F172A]">
                        {win.dayDate} · {win.period}
                      </div>
                      <div className="max-lg:row-start-2 max-lg:col-span-full text-[12px] text-[#64748B] tabular-nums mt-0.5">
                        {s.id} · {win.time}
                      </div>
                    </td>
                    <td className="max-lg:row-start-3 max-lg:col-span-full max-lg:text-slate-500 py-4 px-4 text-[#334155]">Atrium Booth A</td>
                    <td className="max-lg:row-start-5 max-lg:col-start-1 py-4 px-4">
                      {s.collectorId ? (
                        <button
                          type="button"
                          onClick={() =>
                            go?.('Accounts & Moderation', { accountId: s.collectorId! })
                          }
                          className="font-semibold text-[#1D4ED8] hover:underline"
                        >
                          {colName(s.collectorId)}
                        </button>
                      ) : (
                        <span className="text-[#64748B]">Unassigned</span>
                      )}
                      {s.status === 'PENDING_DROP' && (
                        <div className="text-[12px] font-medium text-[#A16207] mt-0.5">
                          Drop requested{s.dropReason ? ` · ${s.dropReason}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="max-lg:row-start-1 max-lg:col-start-2 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-lg:[&>span]:px-1.5 py-4 px-4">
                      <AdminBadge value={s.status} />
                    </td>
                    <td className="max-lg:row-start-5 max-lg:col-start-2 max-lg:justify-self-end max-lg:whitespace-nowrap py-4 pl-4 pr-6 text-right whitespace-nowrap">
                      {Icon ? (
                        <button
                          type="button"
                          onClick={() => openSlotDrawer(s)}
                          className={`max-lg:px-2 max-lg:text-xs inline-flex h-[36px] items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-semibold transition-colors ${style}`}
                        >
                          <Icon aria-hidden="true" className="size-4" />
                          {label}
                        </button>
                      ) : (
                        <span className="max-lg:hidden text-[12.5px] font-medium text-[#64748B]">Read-only</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Slot inspection, drop review, management and closure log */}
      <AdminDrawer
        open={drawer !== null}
        dismissOnBackdrop={drawer?.kind === 'view-slot' || (drawer?.kind === 'closure-log' && !showReassignment)}
        onClose={() => setDrawer(null)}
        title={
          drawer?.kind === 'review-drop'
            ? 'Review Drop Request'
            : drawer?.kind === 'closure-log'
              ? showReassignment ? 'Emergency Reassignment' : 'Slot Closure Log'
              : drawer?.kind === 'view-slot' ? 'Slot Details' : 'Manage Slot'
        }
        subtitle={
          drawer
            ? `${drawer.slot.id} · ${formatSlotWindow(drawer.slot.start).dayDate} ${formatSlotWindow(drawer.slot.start).time} · Atrium Booth A`
            : undefined
        }
        badge={drawer ? <AdminBadge value={drawer.slot.status} /> : undefined}
        footer={
          drawer?.kind === 'closure-log' || drawer?.kind === 'view-slot' ? (() => {
            const eligible = showReassignment ? getEligibleCollectors(drawer.slot) : []
            const selectedCollectorId = resolveReplacementId(eligible)
            const validChoice = Boolean(selectedCollectorId)
            return (
            <>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
              >
                Close
              </button>
              {showReassignment && <button
                type="button"
                disabled={pending || !validChoice}
                onClick={() =>
                  run(async () => {
                    await api.admin.schedule({
                      id: drawer.slot.id,
                      action: 'ASSIGN',
                      collectorId: selectedCollectorId,
                      reason: reason.trim() || 'Emergency backup reassignment',
                    })
                    setDrawer(null)
                    setReason('')
                  }, 'Backup collector assigned to closed slot')
                }
                className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Reassign Backup
              </button>}
            </>
            )
          })() : drawer?.kind === 'review-drop' ? (() => {
            const eligible = getEligibleCollectors(drawer.slot)
            const inWindow = canReassignSlotWindow(drawer.slot)
            const selectedCollectorId = resolveReplacementId(eligible)
            const validAssign = inWindow && Boolean(selectedCollectorId)
            return (
            <>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  pending ||
                  !inWindow ||
                  (decision === 'ASSIGN' && !validAssign) ||
                  (decision === 'REJECT' && !reason.trim())
                }
                onClick={() => {
                  if (authoritativeNow() >= Date.parse(drawer.slot.week) - day) return
                  if (decision === 'ASSIGN' && (!canReassignSlotWindow(drawer.slot) || !selectedCollectorId)) return
                  void run(async () => {
                    const id = drawer.slot.id
                    await api.admin.schedule(decision === 'ASSIGN'
                      ? {id, action: decision, collectorId: selectedCollectorId, reason: reason.trim() || undefined}
                      : decision === 'RELEASE' ? {id, action: decision}
                      : {id, action: decision, reason: reason.trim()})
                    setDrawer(null)
                    setReason('')
                  }, `Drop request updated (${decision})`)
                }}
                className={`h-[42px] px-5 rounded-[8px] text-white text-[13.5px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed ${
                  decision === 'REJECT'
                    ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                    : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                }`}
              >
                {decision === 'ASSIGN'
                  ? 'Approve & Reassign'
                  : decision === 'RELEASE'
                    ? 'Approve & Release'
                    : 'Reject Request'}
              </button>
            </>
            )
          })() : drawer ? (() => {
            const eligible = getEligibleCollectors(drawer.slot)
            const inWindow = canReassignSlotWindow(drawer.slot)
            const selectedCollectorId = resolveReplacementId(eligible)
            const validAssign = Boolean(selectedCollectorId)
            return (
            <>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending || !locked || !inWindow || !validAssign}
                onClick={() => {
                  if (!canReassignSlotWindow(drawer.slot) || !selectedCollectorId) return
                  void run(async () => {
                    await api.admin.schedule({
                      id: drawer.slot.id,
                      action: 'ASSIGN',
                      collectorId: selectedCollectorId,
                    })
                    setDrawer(null)
                  }, 'Collector assigned to slot')
                }}
                className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save Assignment
              </button>
            </>
            )
          })() : null
        }
      >
        {drawer?.kind === 'review-drop' && (
          <div className="space-y-4">
            <div className="rounded-[10px] bg-[#FEF9C3] border border-[#FACC15] p-4 space-y-1 text-[13px]">
              <div className="font-bold text-[#854D0E]">
                Drop Request by {colName(drawer.slot.collectorId)}
              </div>
              <div className="text-[#92400E]">
                Pre-lock release request submitted for {formatSlotWindow(drawer.slot.start).dayDate}{' '}
                ({formatSlotWindow(drawer.slot.start).time}).
              </div>
            </div>
            <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1">
              <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#64748B]">
                Drop Reason
              </div>
              <div className="text-[13px] font-medium text-[#0F172A] whitespace-pre-wrap [overflow-wrap:anywhere]">
                {drawer.slot.dropReason?.trim() || 'No reason provided.'}
              </div>
            </div>
            <fieldset className="space-y-2.5">
              <legend className="text-[13px] font-bold text-[#0F172A] mb-1">Admin Decision</legend>
              {(
                [
                  ['ASSIGN', 'Approve & Reassign Collector', 'Transfer coverage immediately to another active collector.'],
                  ['RELEASE', 'Approve & Release to Pool', 'Return slot to UNCLAIMED pool for claiming before Sunday lock.'],
                  ['REJECT', 'Reject Request', 'Current collector remains assigned to this slot.'],
                ] as const
              ).map(([val, title, desc]) => (
                <label
                  key={val}
                  className={`flex items-start gap-3 p-3.5 rounded-[10px] border cursor-pointer transition ${
                    decision === val
                      ? val === 'REJECT'
                        ? 'border-[#DC2626] bg-[#FEF2F2]'
                        : 'border-[#2563EB] bg-[#EFF6FF]'
                      : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="drop-dec"
                    checked={decision === val}
                    onChange={() => setDecision(val)}
                    className="mt-1"
                  />
                  <div>
                    <div className="text-[13.5px] font-bold text-[#0F172A]">{title}</div>
                    <div className="text-[12.5px] text-[#64748B] mt-0.5">{desc}</div>
                  </div>
                </label>
              ))}
            </fieldset>
            {decision === 'ASSIGN' && (() => {
              const eligible = getEligibleCollectors(drawer.slot)
              return (
              <div>
                <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
                  Replacement Collector
                </label>
                <BoundedSelect
                  ariaLabel="Replacement Collector"
                  value={resolveReplacementId(eligible)}
                  disabled={eligible.length === 0}
                  onChange={setReplacementId}
                  options={
                    eligible.length === 0
                      ? [{ value: '', label: 'No eligible active collector available' }]
                      : eligible.map((c) => {
                          const cap = claimLimit(c.depositStakePts ?? 0)
                          const used = getCollectorWeekUsage(drawer.slot, c.id)
                          return {
                            value: c.id,
                            label: `${c.name} (${c.depositStakePts ?? 0}/75 stake · ${used}/${cap} wk)`,
                          }
                        })
                  }
                />
              </div>
              )
            })()}
            {decision === 'REJECT' && (
              <div>
                <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
                  Rejection Reason <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Provide reason for rejecting this drop request..."
                  className="w-full rounded-[8px] border border-[#64748B] bg-white px-3 py-2 text-[13px] text-[#0F172A]"
                />
              </div>
            )}
          </div>
        )}

        {drawer?.kind === 'manage-slot' && (
          <div className="space-y-4">
            <dl className="rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] divide-y divide-[#E2E8F0] text-[13px]">
              <div className="px-4 py-3 flex justify-between gap-3">
                <dt className="text-[#64748B]">Booth</dt>
                <dd className="font-semibold text-[#0F172A]">Atrium Booth A</dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-3">
                <dt className="text-[#64748B]">Current Collector</dt>
                <dd className="font-semibold text-[#0F172A]">
                  {colName(drawer.slot.collectorId)}
                </dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-3">
                <dt className="text-[#64748B]">Start Time</dt>
                <dd className="font-semibold text-[#0F172A] tabular-nums">
                  {myt(drawer.slot.start)}
                </dd>
              </div>
            </dl>
            {!locked && (
              <div className="rounded-[10px] bg-[#EFF6FF] border border-[#DBEAFE] p-3.5 text-[12.5px] text-[#1E40AF]">
                Admins can directly assign or close slots after the Sunday 00:00 MYT lock.
              </div>
            )}
            {(() => {
              const eligible = getEligibleCollectors(drawer.slot)
              const inWindow = canReassignSlotWindow(drawer.slot)
              return (
            <div>
              <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
                Assign Collector
              </label>
              <BoundedSelect
                ariaLabel="Assign Collector"
                value={resolveReplacementId(eligible)}
                disabled={!locked || !inWindow || eligible.length === 0}
                onChange={setReplacementId}
                options={
                  eligible.length === 0
                    ? [{ value: '', label: 'No eligible active collector available' }]
                    : eligible.map((c) => {
                        const cap = claimLimit(c.depositStakePts ?? 0)
                        const used = getCollectorWeekUsage(drawer.slot, c.id)
                        return {
                          value: c.id,
                          label: `${c.name} (${c.depositStakePts ?? 0}/75 stake · ${used}/${cap} wk)`,
                        }
                      })
                }
              />
              {locked && !inWindow && (
                <p className="mt-1 text-[12px] text-[#B91C1C]">
                  Reassignment window closed (past T+15 min after slot start).
                </p>
              )}
            </div>
              )
            })()}
            {locked && (
              <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 flex-1">
                  <div className="text-[13px] font-bold text-[#B91C1C]">
                    Zero-Strike Emergency Closure
                  </div>
                  <div className="text-[12px] text-[#991B1B]">
                    Temporarily closes the slot and cancels active bookings with 0 strikes.
                  </div>
                </div>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Mandatory closure reason..."
                  className="w-full h-9 rounded-[8px] border border-[#FCA5A5] bg-white px-3 text-[12.5px] text-[#0F172A]"
                />
                <button
                  type="button"
                  disabled={pending || !reason.trim()}
                  onClick={() => setCloseConfirmSlot(drawer.slot)}
                  className="h-[36px] px-3.5 rounded-[8px] bg-white border border-[#FCA5A5] hover:bg-red-50 disabled:opacity-50 text-[#B91C1C] text-[12.5px] font-semibold"
                >
                  Close Slot
                </button>
              </div>
            )}
          </div>
        )}

        {(drawer?.kind === 'closure-log' || drawer?.kind === 'view-slot') && (
          <div className="space-y-4">
            <dl className="divide-y divide-[#E2E8F0] rounded-[10px] border border-[#E2E8F0] bg-white text-[13.5px]">
              <div className="px-4 py-3 flex justify-between gap-3">
                <dt className="text-[#64748B]">Status</dt>
                <dd>
                  <AdminBadge value={drawer.slot.status} />
                </dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-3">
                <dt className="text-[#64748B]">Slot Window</dt>
                <dd className="font-semibold text-[#0F172A] tabular-nums">
                  {formatSlotWindow(drawer.slot.start).dayDate}{' '}
                  {formatSlotWindow(drawer.slot.start).time}
                </dd>
              </div>
              {drawer.kind === 'view-slot' ? (
                <div className="px-4 py-3 flex justify-between gap-3">
                  <dt className="text-[#64748B]">Assigned Collector</dt>
                  <dd>Unassigned</dd>
                </div>
              ) : <>
              <div className="px-4 py-3 flex justify-between gap-3">
                <dt className="text-[#64748B]">Strike Impact</dt>
                <dd className="font-semibold text-[#15803D]">0 User Strikes Issued</dd>
              </div>
              <div className="px-4 py-3 space-y-1">
                <dt className="text-[#64748B]">Closure Reason</dt>
                <dd className="font-semibold text-[#0F172A] [overflow-wrap:anywhere]">
                  {drawer.slot.missed
                    ? 'Collector no-show'
                    : data.auditLogs.find(
                        (entry) => entry.ref === drawer.slot.id && entry.action === 'BOOTH_EMERGENCY_CLOSED',
                      )?.detail.trim() || (drawer.slot.collectorId ? 'Admin closure' : 'Unclaimed at Sunday Lock')}
                </dd>
              </div>
              </>}
            </dl>
            {showReassignment && (() => {
              const eligible = getEligibleCollectors(drawer.slot)
              return (
            <div className="rounded-[10px] border border-[#DBEAFE] bg-[#EFF6FF] p-4 space-y-3">
              <div className="space-y-0.5">
                <div className="text-[13px] font-bold text-[#1E3A8A]">
                  Emergency Backup Reassignment
                </div>
                <p className="m-0 text-[12px] text-[#1E40AF]">
                  Assign an eligible active collector (stake ≥ 25 pts &amp; under weekly cap) before T+15 min.
                </p>
              </div>
              <div>
                <label className="block text-[12.5px] font-bold text-[#0F172A] mb-1">
                  Backup Collector
                </label>
                <BoundedSelect
                  ariaLabel="Backup Collector"
                  value={resolveReplacementId(eligible)}
                  disabled={eligible.length === 0}
                  onChange={setReplacementId}
                  options={
                    eligible.length === 0
                      ? [{ value: '', label: 'No eligible active collector available' }]
                      : eligible.map((c) => {
                          const cap = claimLimit(c.depositStakePts ?? 0)
                          const used = data.slots.filter(
                            (y) =>
                              Date.parse(y.week) === Date.parse(drawer.slot.week) &&
                              y.collectorId === c.id &&
                              y.status !== 'TEMPORARILY_CLOSED',
                          ).length
                          return {
                            value: c.id,
                            label: `${c.name} (${c.depositStakePts ?? 0}/75 stake · ${used}/${cap} wk)`,
                          }
                        })
                  }
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-bold text-[#0F172A] mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason for emergency reassignment..."
                  className="w-full h-[38px] rounded-[8px] border border-[#93C5FD] bg-white px-3 text-[13px] text-[#0F172A]"
                />
              </div>
            </div>
              )
            })()}
          </div>
        )}
      </AdminDrawer>
      {closeConfirmSlot && (
        <ConfirmDialog
          title="Confirm Emergency Slot Closure"
          tone="danger"
          description="Affected priority bookings will be cancelled and users notified. No strikes or Collector penalties apply."
          cancelLabel="Keep Slot Open"
          confirmLabel="Confirm Emergency Closure"
          confirmDisabled={pending}
          onCancel={() => setCloseConfirmSlot(null)}
          onConfirm={async () => {
            const ok = await run(async () => {
              await api.admin.schedule({
                id: closeConfirmSlot.id,
                action: 'CLOSE',
                reason: reason.trim(),
              })
            }, 'Slot temporarily closed (0 strikes issued)')
            if (ok) {
              setCloseConfirmSlot(null)
              setDrawer(null)
              setReason('')
            }
          }}
        >
          <DialogSummaryCard title={closeConfirmSlot.id}
            metadata={<>{formatSlotWindow(closeConfirmSlot.start).dayDate} {formatSlotWindow(closeConfirmSlot.start).time}</>}>
            <DialogSummaryRow label="Affected bookings" value={data.bookings.filter((b) => b.slotId === closeConfirmSlot.id && b.status === 'CONFIRMED').length} />
            <DialogSummaryRow label="Reason" value={reason.trim()} />
          </DialogSummaryCard>
        </ConfirmDialog>
      )}
    </div>
  )
}
