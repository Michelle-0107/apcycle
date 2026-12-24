import { useEffect, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  LockKeyhole,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react'
import { api } from '@/services'
import { ApiError } from '@/services/contract'
import { useWorkspace } from '@/state/AppContext'
import { beforeBookingCutoff, day, hour, myt } from '@/lib/format'
import { categories, type Category, type Device, type SizeTier } from '@/types'
import { SIZE_TIER_OPTIONS } from '@/shared/components/DeviceFields'
import { Pill } from '@/shared/components/Pill'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'

interface DeclaredDraft {
  category: Category
  sizeTier: SizeTier
  model: string
}

export function BookSlot() {
  const {
    data: { slots, me, bookings },
    run,
    pending,
  } = useWorkspace()

  const [dateFilter, setDateFilter] = useState('All dates')
  const [periodFilter, setPeriodFilter] = useState<'All' | 'Morning' | 'Afternoon'>('All')
  const [slotId, setSlotId] = useState('')
  const [drafts, setDrafts] = useState<DeclaredDraft[]>([
    { category: 'Laptop', sizeTier: 'MEDIUM', model: '' },
  ])
  const [ownershipAccepted, setOwnershipAccepted] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<{ id: string; slotStart: string; expectedLate: boolean } | null>(null)
  const [cutoffChangedNotice, setCutoffChangedNotice] = useState(false)
  const [rescheduleId, setRescheduleId] = useState<string | null>(null)
  const [rescheduleSlotId, setRescheduleSlotId] = useState('')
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
  const active = me.status === 'ACTIVE'
  const future = slots.filter((x) => Date.parse(x.start) > now && now >= Date.parse(x.week) - day)
  const windows = future.length ? future : slots.filter((x) => Date.parse(x.start) > now).slice(0, 6)
  const dateLabel = (s: string) => myt(s).slice(0, -7).replace(',', '')
  const dateOptions = ['All dates', ...Array.from(new Set(windows.map((x) => dateLabel(x.start))))]

  const visible = windows.filter(
    (x) =>
      (dateFilter === 'All dates' || dateLabel(x.start) === dateFilter) &&
      (periodFilter === 'All' ||
        periodFilter === (myt(x.start).endsWith('09:00') ? 'Morning' : 'Afternoon')),
  )

  const selectedSlot = slots.find((x) => x.id === slotId)
  const activeBookings = bookings.filter((b) => b.status === 'CONFIRMED')
  const pastBookings = bookings.filter((b) => b.status !== 'CONFIRMED')
  const validItems = drafts.every((d) => d.model.trim().length > 0)
  const canConfirm = Boolean(active && slotId && validItems && ownershipAccepted)

  const updateDraft = (idx: number, patch: Partial<DeclaredDraft>) => {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)))
  }

  return (
    <div className="max-w-[980px] space-y-5">
      <div>
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Book Slot
        </h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-[#64748B]">
          <MapPin className="w-3.5 h-3.5 text-[#1D4ED8]" />
          <strong className="text-[#0F172A]">Atrium Booth A · Level 3 Atrium</strong>
          <span>·</span>
          <span>Mon, Wed &amp; Fri · 09:00–11:00 &amp; 15:00–17:00 MYT</span>
        </div>
      </div>

      {/* Active Booking Hero Cards */}
      {activeBookings.map((b) => {
        const s = slots.find((x) => x.id === b.slotId)
        const beforeCutoff = Boolean(s && beforeBookingCutoff(now, s.start))
        const canReschedule = Boolean(active && beforeCutoff)
        return (
          <section
            key={b.id}
            className="bg-white rounded-xl border border-blue-200 shadow-[inset_3px_0_0_#1D4ED8,0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                    Active Priority Booking
                  </span>
                  <Pill tone="blue">{b.status}</Pill>
                  {!beforeCutoff && (
                    <Pill tone="amber">Past 23:59 MYT Cutoff</Pill>
                  )}
                </div>
                <div className="text-[20px] font-extrabold text-[#0F172A] mt-1 tabular-nums">
                  {b.number}{' '}
                  {s && (
                    <span className="text-[14px] font-semibold text-[#475569]">
                      · {myt(s.start)}–{myt(Date.parse(s.start) + 2 * hour).slice(-5)} MYT
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pending || !canReschedule}
                  onClick={() => {
                    setRescheduleId(b.id)
                    setRescheduleSlotId('')
                  }}
                  title={beforeCutoff ? 'Move to another slot this week' : 'Reschedule disabled after 23:59 MYT the night before'}
                  className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-[#0F172A] text-[12.5px] font-semibold transition-colors"
                >
                  Reschedule Slot
                </button>
                <button
                  type="button"
                  disabled={pending || !active}
                  onClick={() => {
                    setCutoffChangedNotice(false)
                    setCancelTarget({
                      id: b.id,
                      slotStart: s?.start ?? '',
                      expectedLate: !beforeCutoff,
                    })
                  }}
                  className="h-9 px-3.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-[#B91C1C] text-[12.5px] font-semibold transition-colors"
                >
                  {beforeCutoff ? 'Cancel Booking (0 strikes)' : 'Cancel (+1 Strike)'}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {b.items.map((d) => (
                <span
                  key={d.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-[12px] font-medium text-slate-700 tabular-nums"
                >
                  <strong className="text-[#0F172A]">{d.id}</strong>
                  <span>{d.model}</span>
                  <span className="text-slate-400">({d.category})</span>
                </span>
              ))}
            </div>
          </section>
        )
      })}

      {/* Step 1: Slot Grid */}
      <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-[#0F172A]">1. Select Available Slot</h2>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Choose a bookable window below (no slot is pre-selected by default). Next week’s
              roster unlocks every Sunday.
            </p>
          </div>
          <Pill tone={selectedSlot ? 'blue' : 'slate'}>
            {selectedSlot ? myt(selectedSlot.start) : 'None selected'}
          </Pill>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
            {dateOptions.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDateFilter(d)}
                className={`px-3 py-1 rounded-md text-[12px] font-semibold transition-colors ${
                  dateFilter === d ? 'bg-white text-[#1D4ED8] shadow-sm' : 'text-[#64748B]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
          <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
            {(['All', 'Morning', 'Afternoon'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriodFilter(p)}
                className={`px-3 py-1 rounded-md text-[12px] font-semibold transition-colors ${
                  periodFilter === p ? 'bg-white text-[#1D4ED8] shadow-sm' : 'text-[#64748B]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-slate-500">No matching slots.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visible.map((x) => {
              const free = x.availablePlaces ?? 0
              const tempClosed = x.status === 'TEMPORARILY_CLOSED'
              const bookable =
                active &&
                x.status === 'CLAIMED' &&
                now >= Date.parse(x.week) - day &&
                beforeBookingCutoff(now, x.start) &&
                !bookings.some((b) => b.slotId === x.id && b.status === 'CONFIRMED') &&
                free > 0
              const selected = x.id === slotId
              const statusLabel = tempClosed
                ? 'Temporarily Closed'
                : bookable
                  ? 'Bookable'
                  : free === 0
                    ? 'Full'
                    : 'Closed'
              return (
                <button
                  key={x.id}
                  type="button"
                  disabled={!bookable}
                  onClick={() => setSlotId(x.id)}
                  className={`grid min-h-[124px] gap-2 rounded-xl border p-4 text-left text-[12px] transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? 'border-[#1D4ED8] bg-blue-50/70 ring-1 ring-[#1D4ED8]'
                      : 'border-slate-200 bg-white enabled:hover:border-blue-400'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <strong className="text-[#0F172A]">{dateLabel(x.start)}</strong>
                    <Pill tone={bookable ? 'emerald' : free === 0 ? 'red' : 'slate'}>
                      {statusLabel}
                    </Pill>
                  </span>
                  <strong className="text-[15.5px] font-extrabold text-[#0F172A] tabular-nums">
                    {myt(x.start).slice(-5)}–{myt(Date.parse(x.start) + 2 * hour).slice(-5)} MYT
                  </strong>
                  <span className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <span
                      className={`block h-full rounded-full ${free > 0 ? 'bg-emerald-500' : 'bg-red-500'}`}
                      style={{ width: `${(free || 5) * 20}%` }}
                    />
                  </span>
                  <span className="flex items-center justify-between text-slate-500 tabular-nums">
                    <span>{free}/5 spots left</span>
                    <span className={selected ? 'font-bold text-[#1D4ED8]' : ''}>
                      {bookable ? (selected ? 'Selected ✓' : 'Select') : <LockKeyhole className="w-3.5 h-3.5" />}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Step 2: Declare 1-5 E-Waste Items */}
      <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              2. Declare Your E-Waste Items (1–5)
            </h2>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Each declared device gets a <code className="font-mono">DEC-xxx</code> reference for
              faster verification at the booth.
            </p>
          </div>
          <button
            type="button"
            disabled={drafts.length >= 5}
            onClick={() =>
              setDrafts((prev) => [
                ...prev,
                { category: 'Phone / Tablet', sizeTier: 'SMALL', model: '' },
              ])
            }
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[12.5px] font-semibold text-[#1D4ED8] inline-flex items-center gap-1"
          >
            <Plus className="w-4 h-4" />
            Add Item ({drafts.length}/5)
          </button>
        </div>

        <div className="space-y-3">
          {drafts.map((d, i) => (
            <div
              key={i}
              className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-[13px] font-bold text-[#0F172A]">Item #{i + 1}</strong>
                {drafts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDrafts((prev) => prev.filter((_, idx) => idx !== i))}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#B91C1C] hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-[1.3fr_1fr_0.8fr] gap-3">
                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#334155] mb-1">
                    Brand / Model <span className="text-red-500">*</span>
                  </span>
                  <input
                    required
                    type="text"
                    value={d.model}
                    onChange={(e) => updateDraft(i, { model: e.target.value })}
                    placeholder="e.g. HP Pavilion 14"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13px]"
                  />
                </label>
                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#334155] mb-1">
                    Category
                  </span>
                  <div className="relative">
                    <select
                      value={d.category}
                      onChange={(e) => updateDraft(i, { category: e.target.value as Category })}
                      className="appearance-none w-full h-10 pl-3 pr-8 rounded-lg border border-slate-300 bg-white text-[13px]"
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </label>
                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#334155] mb-1">
                    Size Tier
                  </span>
                  <div className="relative">
                    <select
                      value={d.sizeTier}
                      onChange={(e) => updateDraft(i, { sizeTier: e.target.value as SizeTier })}
                      className="appearance-none w-full h-10 pl-3 pr-8 rounded-lg border border-slate-300 bg-white text-[13px]"
                    >
                      {SIZE_TIER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </label>
              </div>
            </div>
          ))}
        </div>

        <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-blue-200 bg-blue-50/50 cursor-pointer text-[12.5px] text-blue-950">
          <input
            type="checkbox"
            checked={ownershipAccepted}
            onChange={(e) => setOwnershipAccepted(e.target.checked)}
            className="w-4 h-4 mt-0.5 shrink-0"
          />
          <span>
            I confirm these devices are my property or authorized for disposal, and submitting them
            permanently transfers ownership to the APU E-Waste Initiative.
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <span className="text-[12px] text-[#64748B]">
            Free cancellation until 23:59 MYT the night before your slot.
          </span>
          <button
            type="button"
            disabled={!canConfirm || pending}
            onClick={() => setConfirmOpen(true)}
            className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5"
          >
            <CalendarDays className="w-4 h-4" />
            Review &amp; Confirm Booking
          </button>
        </div>
      </section>

      {pastBookings.length > 0 && (
        <details className="bg-white rounded-xl border border-slate-200/90 p-4 text-[13px]">
          <summary className="font-semibold text-[#0F172A] cursor-pointer">
            Booking History ({pastBookings.length})
          </summary>
          <div className="mt-3 divide-y divide-slate-100">
            {pastBookings.map((b) => (
              <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                <span className="tabular-nums">
                  <strong>{b.id}</strong> · {b.number} · {b.items.length} item(s)
                </span>
                <Pill value={b.status} />
              </div>
            ))}
          </div>
        </details>
      )}

      {confirmOpen && selectedSlot && (
        <ConfirmDialog
          title="Confirm Priority Booking"
          tone="primary"
          icon={CheckCircle2}
          description={`Reserve ${myt(selectedSlot.start)}–${myt(Date.parse(selectedSlot.start) + 2 * hour).slice(-5)} MYT at Atrium Booth A with ${drafts.length} declared item${drafts.length === 1 ? '' : 's'}?`}
          cancelLabel="Back to edit"
          confirmLabel="Confirm Booking"
          confirmDisabled={pending}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={async () => {
            const payload: Device[] = drafts.map((d) => ({
              category: d.category,
              sizeTier: d.sizeTier,
              model: d.model.trim(),
            }))
            const ok = await run(
              () => api.campus.book({ slotId, items: payload, ownershipConfirmed: ownershipAccepted }),
              'Priority booking confirmed',
            )
            if (ok) {
              setConfirmOpen(false)
              setSlotId('')
              setDrafts([{ category: 'Laptop', sizeTier: 'MEDIUM', model: '' }])
              setOwnershipAccepted(false)
              window.scrollTo({ top: 0 })
            }
          }}
        />
      )}

      {cancelTarget && (() => {
        const liveSlot = slots.find((x) => x.id === bookings.find((b) => b.id === cancelTarget.id)?.slotId)
        const startIso = liveSlot?.start ?? cancelTarget.slotStart
        const actualLate = startIso ? !beforeBookingCutoff(now, startIso) : cancelTarget.expectedLate
        const flippedToLate = actualLate !== cancelTarget.expectedLate
        return (
          <ConfirmDialog
            title={actualLate ? 'Late Cancellation Warning (+1 Strike)' : 'Cancel Booking?'}
            tone="danger"
            description={
              flippedToLate || cutoffChangedNotice
                ? `The 23:59 MYT cutoff just passed while this dialog was open. Cancelling booking ${cancelTarget.id} now carries +1 Strike (Late Cancellation). Please review and confirm the updated penalty.`
                : actualLate
                  ? `It is past 23:59 MYT the night before your slot. Cancelling booking ${cancelTarget.id} now will add +1 Strike (Late Cancellation) to your account.`
                  : `Cancel priority booking ${cancelTarget.id} without receiving a strike?`
            }
            cancelLabel="Keep Booking"
            confirmLabel={
              flippedToLate
                ? 'Acknowledge +1 Strike'
                : actualLate
                  ? 'Cancel (+1 Strike)'
                  : 'Cancel Booking'
            }
            confirmDisabled={pending}
            onCancel={() => {
              setCutoffChangedNotice(false)
              setCancelTarget(null)
            }}
            onConfirm={async () => {
              if (flippedToLate) {
                setCutoffChangedNotice(true)
                setCancelTarget({ ...cancelTarget, expectedLate: actualLate })
                return
              }
              let cutChanged = false
              const ok = await run(
                async () => {
                  try {
                    await api.campus.cancel({ id: cancelTarget.id, expectedLate: actualLate })
                  } catch (e) {
                    if (e instanceof ApiError && e.code === 'CUTOFF_CHANGED') {
                      cutChanged = true
                      setCutoffChangedNotice(true)
                      setCancelTarget({ ...cancelTarget, expectedLate: true })
                    }
                    throw e
                  }
                },
                actualLate
                  ? `Booking ${cancelTarget.id} cancelled (+1 Strike)`
                  : `Booking ${cancelTarget.id} cancelled (0 strikes)`,
              )
              if (ok && !cutChanged) {
                setCutoffChangedNotice(false)
                setCancelTarget(null)
              }
            }}
          />
        )
      })()}

      {rescheduleId && (() => {
        const current = bookings.find((b) => b.id === rescheduleId)
        const currentSlot = current ? slots.find((x) => x.id === current.slotId) : undefined
        const sourceOpen = Boolean(currentSlot && beforeBookingCutoff(now, currentSlot.start))
        const options = sourceOpen
          ? slots.filter(
              (x) =>
                currentSlot &&
                x.week === currentSlot.week &&
                x.id !== currentSlot.id &&
                x.status === 'CLAIMED' &&
                beforeBookingCutoff(now, x.start) &&
                (x.availablePlaces ?? 0) > 0,
            )
          : []
        return (
          <CenteredModal
            title="Reschedule Slot"
            subtitle={`Move ${rescheduleId} to another available slot in the same week (0 strikes).`}
            onRequestClose={() => setRescheduleId(null)}
          >
            <div className="space-y-4">
              {!sourceOpen ? (
                <p className="text-sm font-medium text-[#B91C1C]">
                  The 23:59 MYT cutoff for this booking has passed. Rescheduling is no longer available.
                </p>
              ) : options.length === 0 ? (
                <p className="text-sm text-slate-600">
                  No other bookable slots are available in the same week.
                </p>
              ) : (
                <div className="space-y-2">
                  {options.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setRescheduleSlotId(s.id)}
                      className={`w-full rounded-lg border px-4 py-3 text-left text-[13px] flex items-center justify-between transition-colors ${
                        rescheduleSlotId === s.id
                          ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8] font-semibold'
                          : 'border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <span className="tabular-nums">
                        {myt(s.start)}–{myt(Date.parse(s.start) + 2 * hour).slice(-5)} MYT
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {s.availablePlaces ?? 0}/5 spots left
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRescheduleId(null)}
                  className="h-9 px-4 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!rescheduleSlotId || pending}
                  onClick={async () => {
                    const ok = await run(
                      () => api.campus.reschedule({ id: rescheduleId, slotId: rescheduleSlotId }),
                      'Booking rescheduled',
                    )
                    if (ok) {
                      setRescheduleId(null)
                      setRescheduleSlotId('')
                    }
                  }}
                  className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-semibold"
                >
                  Confirm Reschedule
                </button>
              </div>
            </div>
          </CenteredModal>
        )
      })()}
    </div>
  )
}
