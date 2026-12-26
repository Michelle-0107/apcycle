import { useEffect, useState } from 'react'
import { Calendar, CheckCircle2, ChevronDown, ChevronRight, Clock, ShieldAlert } from 'lucide-react'
import { useStaffWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { claimLimit, day, hour, iso, monday, myt } from '@/lib/format'
import type { Slot } from '@/types'
import { Pill } from '@/shared/components/Pill'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'

export function DutySchedule({ go }: { go: (s: string) => void }) {
  const {
    data: { slots, me },
    run,
    pending,
  } = useStaffWorkspace()
  const [nextWeek, setNextWeek] = useState(false)
  const [filter, setFilter] = useState<'All' | 'Mine' | 'Available'>('All')
  const [dropSlot, setDropSlot] = useState<Slot | null>(null)
  const [dropReason, setDropReason] = useState('')

  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const sync = () => setNow(Date.now())
    const timer = setInterval(sync, 1000)
    window.addEventListener('apcycle-clock', sync)
    return () => {
      clearInterval(timer)
      window.removeEventListener('apcycle-clock', sync)
    }
  }, [])

  const stakePts = me.depositStakePts ?? 0
  const weekStart = monday(now) + (nextWeek ? 7 * day : 0)
  const locked = now >= weekStart - day
  const weekSlots = slots.filter((x) => x.week === iso(weekStart))
  const mySlots = weekSlots.filter(
    (x) => x.collectorId === me.id && x.status !== 'TEMPORARILY_CLOSED',
  )
  const myCompletedCount = mySlots.filter((x) => x.status === 'COMPLETED').length
  const availableSlots = weekSlots.filter((x) => x.status === 'UNCLAIMED')
  const cap = claimLimit(stakePts)

  const shown =
    filter === 'All' ? weekSlots : filter === 'Mine' ? mySlots : availableSlots

  const fmtDate = (ms: number) =>
    new Date(ms).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Kuala_Lumpur',
    })

  const fmtRange = (startIso: string) => {
    const t = Date.parse(startIso)
    const dayStr = new Date(t).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Kuala_Lumpur',
    })
    return `${dayStr} · ${myt(t).slice(-5)}–${myt(t + 2 * hour).slice(-5)}`
  }

  const stakeTone =
    stakePts >= 75
      ? 'emerald'
      : stakePts >= 25
        ? 'amber'
        : 'red'

  const statusMeta = (s: Slot) => {
    const isMine = s.collectorId === me.id
    if (s.status === 'OPEN') return { label: 'Live Now', tone: 'emerald' as const }
    if (s.status === 'PAUSED') return { label: 'Paused', tone: 'amber' as const }
    if (s.status === 'CONFIRMED') return { label: 'Opening Confirmed', tone: 'blue' as const }
    if (s.status === 'PENDING_DROP') return { label: 'Drop Pending', tone: 'amber' as const }
    if (s.status === 'TEMPORARILY_CLOSED') return { label: 'Closed', tone: 'red' as const }
    if (s.status === 'COMPLETED') return { label: 'Completed', tone: 'slate' as const }
    if (s.status === 'CLAIMED') {
      return isMine
        ? { label: 'Claimed (You)', tone: 'blue' as const }
        : { label: 'Staffed', tone: 'slate' as const }
    }
    return { label: 'Available', tone: 'emerald' as const }
  }

  const renderAction = (s: Slot) => {
    const isMine = s.collectorId === me.id
    const diff = Date.parse(s.start) - now
    if (s.status === 'UNCLAIMED') {
      const disabled = pending || locked || mySlots.length >= cap
      return (
        <button
          type="button"
          disabled={disabled}
          onClick={() => run(() => api.collector.claim({ id: s.id }), `Claimed slot ${s.id}`)}
          className="h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[12px] font-semibold transition-colors whitespace-nowrap"
        >
          Claim Slot
        </button>
      )
    }
    if (isMine && s.status === 'CLAIMED' && !locked) {
      return (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setDropSlot(s)
            setDropReason('')
          }}
          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#334155] text-[12px] font-semibold transition-colors whitespace-nowrap"
        >
          Request Drop
        </button>
      )
    }
    if (isMine && s.status === 'CLAIMED' && diff <= 2 * hour && diff > hour / 2) {
      return (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(() => api.collector.confirmOpening({ id: s.id }), 'Opening attendance confirmed')
          }
          className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[12px] font-semibold transition-colors whitespace-nowrap"
        >
          Confirm Opening
        </button>
      )
    }
    if (isMine && (s.status === 'CONFIRMED' || (s.status === 'CLAIMED' && s.emergencyReady))) {
      const withinOpenWindow = diff <= 0 && diff > -hour / 4
      return (
        <button
          type="button"
          disabled={pending || !withinOpenWindow}
          onClick={async () => {
            const ok = await run(() => api.collector.open({ id: s.id }), 'Booth is now live')
            if (ok) go('Live Booth & Queue')
          }}
          className="h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[12px] font-semibold transition-colors whitespace-nowrap"
        >
          {s.emergencyReady ? 'Open Backup Booth' : 'Open Booth'}
        </button>
      )
    }
    if (isMine && (s.status === 'OPEN' || s.status === 'PAUSED')) {
      return (
        <button
          type="button"
          onClick={() => go('Live Booth & Queue')}
          className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-semibold transition-colors whitespace-nowrap"
        >
          {s.status === 'PAUSED' ? 'Resume in Console' : 'Enter Queue Console'}
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )
    }
    return <span className="text-slate-400">—</span>
  }

  const tabs: { key: 'All' | 'Mine' | 'Available'; count: number }[] = [
    { key: 'All', count: weekSlots.length },
    { key: 'Mine', count: mySlots.length },
    { key: 'Available', count: availableSlots.length },
  ]

  return (
    <div className="space-y-4">
      {/* Header + Inline Metric Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
            Duty Schedule
          </h1>
          <p className="text-[12.5px] text-[#64748B]">
            Atrium Booth A · Monday, Wednesday &amp; Friday · All times in MYT
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[12.5px] bg-white border border-slate-200/90 rounded-lg px-3.5 py-2 shadow-[0_1px_2px_rgba(15,30,54,0.03)] tabular-nums">
          <span className="text-[#475569]">
            Claimed:{' '}
            <strong className="text-[#0F172A]">
              {mySlots.length} / {cap} slots
            </strong>
          </span>
          <span className="text-slate-200 hidden sm:inline">|</span>
          <span className="inline-flex items-center gap-1.5 text-[#475569]">
            Stake:
            <Pill tone={stakeTone}>{stakePts} / 75 pts</Pill>
          </span>
          <span className="text-slate-200 hidden sm:inline">|</span>
          <Pill
            tone={myCompletedCount >= 1 ? 'emerald' : mySlots.length >= 1 ? 'blue' : 'amber'}
            icon={myCompletedCount >= 1 ? CheckCircle2 : Clock}
          >
            {myCompletedCount >= 1
              ? `Completed: ${myCompletedCount} this wk`
              : mySlots.length >= 1
                ? '0 completed · Evaluated Sun 23:59'
                : 'None claimed · Evaluated Sun 23:59'}
          </Pill>
        </div>
      </div>

      {locked && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-900 flex items-center gap-2">
          <Clock className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            <strong>Weekly roster locked (Sunday 00:00 MYT).</strong> Claims and drop requests for
            this week are closed.
          </span>
        </div>
      )}

      {stakePts < 25 && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-[12.5px] text-red-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-[#B91C1C]" />
          <span>
            Deposit stake is below 25 pts. New slot claims are paused until Admin resets your stake
            to 75 pts.
          </span>
        </div>
      )}

      <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
        {/* Toolbar */}
        <div className="px-3.5 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Select week"
                value={nextWeek ? '1' : '0'}
                onChange={(e) => {
                  setNextWeek(e.target.value === '1')
                  setFilter('All')
                }}
                className="appearance-none h-9 pl-8 pr-8 rounded-lg border border-slate-200/90 bg-[#F8FAFC] text-[12.5px] font-semibold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-[#1D4ED8]"
              >
                <option value="0">
                  This Week · {fmtDate(monday(now))}–{fmtDate(monday(now) + 6 * day)}
                </option>
                <option value="1">
                  Next Week · {fmtDate(monday(now) + 7 * day)}–{fmtDate(monday(now) + 13 * day)}
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-lg">
              {tabs.map((t) => {
                const active = filter === t.key
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setFilter(t.key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-semibold transition-all ${
                      active
                        ? 'bg-blue-50/80 text-[#1D4ED8] ring-1 ring-blue-200'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {t.key}
                    <span
                      className={`px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                        active ? 'bg-blue-100 text-[#1D4ED8]' : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {t.count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <span className="text-[12px] text-[#64748B] tabular-nums">
            Showing {shown.length} of {weekSlots.length} slots
          </span>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden p-3 space-y-2.5 bg-[#F2F4F5]">
          {shown.length === 0 ? (
            <div className="bg-white rounded-lg border border-slate-200/90 py-10 text-center text-[13px] text-slate-500">
              No slots match the selected filter.
            </div>
          ) : (
            shown.map((s) => {
              const meta = statusMeta(s)
              const isLive = s.status === 'OPEN' || s.status === 'PAUSED'
              const isMine = s.collectorId === me.id
              return (
                <div
                  key={s.id}
                  className={`bg-white rounded-lg border p-3.5 space-y-2.5 ${
                    isLive
                      ? 'border-blue-300 shadow-[inset_3px_0_0_#1D4ED8]'
                      : 'border-slate-200/90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[13.5px] font-bold text-[#0F172A] tabular-nums">
                        {fmtRange(s.start)}
                      </div>
                      <div className="text-[12px] text-[#64748B] tabular-nums mt-0.5">
                        {s.id} · Atrium Booth A
                      </div>
                    </div>
                    <Pill tone={meta.tone}>{meta.label}</Pill>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[12px]">
                    <span className="text-slate-600">
                      {s.collectorName ?? 'Unassigned'}
                      {isMine ? ' (You)' : ''}
                    </span>
                    {renderAction(s)}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[660px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-2.5">Slot Window</th>
                <th className="px-4 py-2.5">Booth</th>
                <th className="px-4 py-2.5">Assigned Collector</th>
                <th className="px-4 py-2.5">Lock Cutoff</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13.5px]">
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    No slots match the selected filter.
                  </td>
                </tr>
              ) : (
                shown.map((s) => {
                  const meta = statusMeta(s)
                  const isLive = s.status === 'OPEN' || s.status === 'PAUSED'
                  const isMine = s.collectorId === me.id
                  return (
                    <tr
                      key={s.id}
                      className={`transition-colors ${
                        isLive
                          ? 'bg-blue-50/35 shadow-[inset_3px_0_0_#1D4ED8]'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="px-5 py-3.5 align-middle">
                        <div className="font-bold text-[#0F172A] tabular-nums">
                          {fmtRange(s.start)}
                        </div>
                        <div className="text-[12px] text-[#64748B] tabular-nums">{s.id}</div>
                      </td>
                      <td className="px-4 py-3.5 align-middle text-slate-600">Atrium Booth A</td>
                      <td className="px-4 py-3.5 align-middle text-slate-700">
                        {s.collectorName ? (
                          <span className="font-medium text-[#0F172A]">
                            {s.collectorName}
                            {isMine && (
                              <span className="ml-1.5 text-[11.5px] font-semibold text-[#1D4ED8]">
                                (You)
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-middle text-[12.5px] text-slate-500 tabular-nums">
                        {locked ? 'Locked' : 'Sat 23:59 MYT'}
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <Pill tone={meta.tone}>{meta.label}</Pill>
                      </td>
                      <td className="px-5 py-3.5 align-middle text-right">{renderAction(s)}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dropSlot && (
        <ConfirmDialog
          title="Request Shift Drop?"
          tone="amber"
          icon={ShieldAlert}
          description={`Submit a drop request for ${fmtRange(dropSlot.start)} (${dropSlot.id})? Available Mon–Sat before Sunday 00:00 MYT lock.`}
          cancelLabel="Keep Shift"
          confirmLabel="Submit Drop Request"
          confirmDisabled={pending || !dropReason.trim()}
          onCancel={() => {
            setDropSlot(null)
            setDropReason('')
          }}
          onConfirm={async () => {
            const ok = await run(
              () => api.collector.drop({ id: dropSlot.id, reason: dropReason.trim() }),
              `Drop request submitted for ${dropSlot.id}`,
            )
            if (ok) {
              setDropSlot(null)
              setDropReason('')
            }
          }}
        >
          <label className="block space-y-1 text-left">
            <span className="text-[12px] font-semibold text-[#334155]">
              Mandatory Reason <span className="text-red-500">*</span>
            </span>
            <textarea
              required
              rows={3}
              value={dropReason}
              onChange={(e) => setDropReason(e.target.value)}
              placeholder="Explain why you need to drop this duty slot..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </label>
        </ConfirmDialog>
      )}
    </div>
  )
}
