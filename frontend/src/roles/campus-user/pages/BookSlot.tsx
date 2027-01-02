import { DialogSummaryCard, DialogSummaryRow } from '@/shared/components/DialogSummaryCard'
import { shiftWindow } from '@/shared/components/referenceLabels'
import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  History,
  LockKeyhole,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react'
import { api } from '@/services'
import { ApiError } from '@/services/contract'
import { useWorkspace } from '@/state/AppContext'
import { beforeBookingCutoff, day, hour, midnight, myt } from '@/lib/format'
import { categories, type Category, type Device, type SizeTier } from '@/types'
import { SIZE_TIER_OPTIONS } from '@/shared/components/DeviceFields'
import { Pill } from '@/shared/components/Pill'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { OverlaySheet } from '@/shared/components/OverlaySheet'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { BoundedSelect } from '@/shared/components/BoundedSelect'

interface DeclaredDraft {
  category: Category | ''
  sizeTier: SizeTier | ''
  model: string
}

const emptyDraft = (): DeclaredDraft => ({ category: '', sizeTier: '', model: '' })

export function BookSlot({go}: {go: (page: string) => void}) {
  const {
    data,
    run,
    pending,
  } = useWorkspace()

  const { slots, me, bookings, tickets } = data
  const liveTicket = tickets.find(t => ['WAITING','CALLED','SKIPPED','SERVING'].includes(t.status))
  const [dateFilter, setDateFilter] = useState('All dates')
  const [periodFilter, setPeriodFilter] = useState<'All' | 'Morning' | 'Afternoon'>('All')
  const [slotId, setSlotId] = useState('')
  const [drafts, setDrafts] = useState<DeclaredDraft[]>(() => [emptyDraft()])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [ownershipAccepted, setOwnershipAccepted] = useState(false)
  const [changeSlotConfirmOpen, setChangeSlotConfirmOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<{ id: string; expectedLate: boolean } | null>(null)
  const [cutoffChangedNotice, setCutoffChangedNotice] = useState(false)
  const [rescheduleId, setRescheduleId] = useState<string | null>(null)
  const [rescheduleSlotId, setRescheduleSlotId] = useState('')
  const now = useAuthoritativeNow()

  const active = me.status === 'ACTIVE' && me.verified
  const future = slots.filter((x) => Date.parse(x.start) > now)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const released = future.filter((x) => now >= Date.parse(x.week) - day)
  const windows = released.length ? released : future.slice(0, 6)
  const dateLabel = (s: string) => myt(s).slice(0, -7).replace(',', '')
  const dateOptions = ['All dates', ...Array.from(new Set(windows.map((x) => dateLabel(x.start))))]
  const activeDate = dateOptions.includes(dateFilter) ? dateFilter : 'All dates'

  const visible = windows.filter(
    (x) =>
      (activeDate === 'All dates' || dateLabel(x.start) === activeDate) &&
      (periodFilter === 'All' ||
        periodFilter === (myt(x.start).endsWith('09:00') ? 'Morning' : 'Afternoon')),
  )

  const selectedSlot = slots.find((x) => x.id === slotId)
  const activeBookings = bookings.filter((b) => b.status === 'CONFIRMED')
  const pastBookings = bookings.filter((b) => b.status !== 'CONFIRMED')
  const validItems = drafts.every(
    (d): d is Device => d.model.trim().length > 0 && d.category !== '' && d.sizeTier !== '',
  )
  const canBook = (slot: typeof selectedSlot) => Boolean(active && !activeBookings.length && !liveTicket &&
    slot && slot.status === 'CLAIMED' && (slot.availablePlaces ?? 0) > 0 &&
    now >= Date.parse(slot.week) - day && beforeBookingCutoff(now, slot.start))
  const canConfirm = canBook(selectedSlot) && validItems && ownershipAccepted && drafts.length >= 1 && drafts.length <= 5
  const selectedBookableSlot = selectedSlot && canBook(selectedSlot) ? selectedSlot : undefined
  const activeSelectedSlot = selectedBookableSlot ?? (confirmOpen ? selectedSlot : undefined)
  const hasStep2Input =
    ownershipAccepted ||
    drafts.length > 1 ||
    drafts.some(
      (d) => d.model.trim().length > 0 || d.category !== '' || d.sizeTier !== '',
    )
  const categoryOptions = categories.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))
  const mobileDateOptions = dateOptions.map((d) => ({ value: d, label: d }))
  const mobilePeriodOptions = [
    { value: 'All', label: 'All sessions' },
    { value: 'Morning', label: 'Morning' },
    { value: 'Afternoon', label: 'Afternoon' },
  ]

  const handleChangeSlotClick = () => {
    if (hasStep2Input) {
      setChangeSlotConfirmOpen(true)
    } else {
      setSlotId('')
    }
  }

  const updateDraft = (idx: number, patch: Partial<DeclaredDraft>) => {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)))
  }

  return (
    <div className="max-w-[980px] space-y-5">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
            Book Slot
          </h1>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 sm:gap-2 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 text-[12.5px] font-semibold text-[#334155] hover:bg-slate-50"
          >
            <History aria-hidden="true" className="size-4 shrink-0" />
            <span>Booking History</span>
            {pastBookings.length > 0 && (
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-xs tabular-nums">
                ({pastBookings.length})
              </span>
            )}
          </button>
        </div>
        <div className="mt-1.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1 sm:gap-2 text-[12.5px] text-[#64748B]">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <MapPin className="w-3.5 h-3.5 shrink-0 text-[#1D4ED8]" />
            <strong className="text-[#0F172A]">Atrium Booth A · Level 3 Atrium</strong>
          </span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span>Mon, Wed &amp; Fri · 09:00–11:00 &amp; 15:00–17:00 MYT</span>
        </div>
      </div>

      {/* Active Booking Hero Cards */}
      {activeBookings.map((b) => {
        const s = slots.find((x) => x.id === b.slotId)
        const beforeCutoff = Boolean(s && beforeBookingCutoff(now, s.start))
        const canReschedule = Boolean(active && !liveTicket && b.visitor === me.id && beforeCutoff)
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
                  <Pill tone="blue" value={b.status} />
                  {!beforeCutoff && (
                    <Pill tone="amber">Past 23:59 MYT Cutoff</Pill>
                  )}
                </div>
                <div className="text-[20px] font-extrabold text-[#0F172A] mt-1 tabular-nums">
                  {b.id} · Ticket {b.number}{' '}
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
                    if (liveTicket) return go('Live Queue')
                    if (b.visitor !== me.id || !s) return
                    setCutoffChangedNotice(false)
                    setCancelTarget({
                      id: b.id,
                      expectedLate: !beforeCutoff,
                    })
                  }}
                  className="h-9 px-3.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-[#B91C1C] text-[12.5px] font-semibold transition-colors"
                >
                  {liveTicket ? 'View Live Queue' : beforeCutoff ? 'Cancel Booking (0 strikes)' : 'Cancel (+1 Strike)'}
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
                  <span className="text-slate-400">({CATEGORY_LABELS[d.category]})</span>
                </span>
              ))}
            </div>
          </section>
        )
      })}

      {/* Step 1: Slot Selection or Locked Selected Slot Summary */}
      <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-4 sm:p-5 space-y-4">
        {activeSelectedSlot ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-bold text-[#0F172A]">1. Selected Slot</h2>
                <Pill tone="emerald">Selected</Pill>
              </div>
              <span className="text-[12px] font-medium text-[#64748B] tabular-nums">
                {activeSelectedSlot.availablePlaces ?? 0}/5 spots left
              </span>
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50/50 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <strong className="text-[14px] font-bold text-[#0F172A]">
                    {dateLabel(activeSelectedSlot.start)}
                  </strong>
                  <span className="text-[14px] font-extrabold text-[#1D4ED8] tabular-nums">
                    {myt(activeSelectedSlot.start).slice(-5)}–{myt(Date.parse(activeSelectedSlot.start) + 2 * hour).slice(-5)} MYT
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleChangeSlotClick}
                className="h-10 sm:h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#0F172A] text-[12.5px] font-semibold transition-colors w-full sm:w-auto shrink-0"
              >
                Change Slot
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold text-[#0F172A]">1. Select Available Slot</h2>
              </div>
              <Pill tone="slate">None selected</Pill>
            </div>

            {/* Mobile compact dropdown filters (< md) */}
            <div className="grid grid-cols-2 gap-2.5 md:hidden">
              <div className="min-w-0">
                <label
                  htmlFor="book-slot-mobile-date"
                  className="block text-[11.5px] font-semibold text-[#475569] mb-1"
                >
                  Date
                </label>
                <BoundedSelect
                  id="book-slot-mobile-date"
                  listboxLabel="Filter by Date"
                  value={activeDate}
                  options={mobileDateOptions}
                  onChange={(v) => setDateFilter(v)}
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="book-slot-mobile-session"
                  className="block text-[11.5px] font-semibold text-[#475569] mb-1"
                >
                  Session
                </label>
                <BoundedSelect
                  id="book-slot-mobile-session"
                  listboxLabel="Filter by Session"
                  value={periodFilter}
                  options={mobilePeriodOptions}
                  onChange={(v) => setPeriodFilter(v as 'All' | 'Morning' | 'Afternoon')}
                />
              </div>
            </div>

            {/* Desktop pill-tab filter strips (>= md) */}
            <div className="hidden md:flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
                {dateOptions.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDateFilter(d)}
                    className={`px-3 py-1 rounded-md text-[12px] font-semibold transition-colors ${
                      activeDate === d ? 'bg-white text-[#1D4ED8] shadow-sm' : 'text-[#64748B]'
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
                  const bookable = canBook(x)
                  const selected = bookable && x.id === slotId
                  const today = midnight(Date.parse(x.start)) === midnight(now)
                  const awaitingLock = now < Date.parse(x.week) - day
                  const closed = tempClosed || (!awaitingLock && (x.status !== 'CLAIMED' || !beforeBookingCutoff(now, x.start)))
                  const statusLabel = tempClosed && !today ? 'Temporarily Closed'
                    : closed ? 'Booking closed'
                    : awaitingLock ? 'Awaiting roster lock'
                    : free === 0 ? 'Full' : bookable ? 'Bookable' : 'Ineligible'
                  return (
                    <button
                      key={x.id}
                      type="button"
                      disabled={!bookable}
                      onClick={() => setSlotId(x.id)}
                      className={`grid min-h-[112px] sm:min-h-[124px] gap-2 rounded-xl border p-3.5 sm:p-4 text-left text-[12px] transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                        selected
                          ? 'border-[#1D4ED8] bg-blue-50/70 ring-1 ring-[#1D4ED8]'
                          : 'border-slate-200 bg-white enabled:hover:border-blue-400'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <strong className="text-[#0F172A]">{dateLabel(x.start)}</strong>
                        <Pill tone={bookable ? 'emerald' : !closed && free === 0 ? 'red' : 'slate'}>
                          {statusLabel}
                        </Pill>
                      </span>
                      <strong className="text-[15.5px] font-extrabold text-[#0F172A] tabular-nums">
                        {myt(x.start).slice(-5)}–{myt(Date.parse(x.start) + 2 * hour).slice(-5)} MYT
                      </strong>
                      <span className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <span
                          className={`block h-full rounded-full ${closed ? 'bg-slate-300' : free > 0 ? 'bg-emerald-500' : 'bg-red-500'}`}
                          style={{ width: `${(free || 5) * 20}%` }}
                        />
                      </span>
                      <span className="flex items-center justify-between gap-2 text-slate-500 tabular-nums">
                        <span className="min-w-0">
                          {today
                            ? tempClosed
                              ? 'Temporarily Closed · Walk in and scan the Booth QR at an open booth.'
                              : 'Walk-ins only today · Scan the Booth QR when open.'
                            : closed ? 'Unavailable for booking' : `${free}/5 spots left`}
                        </span>
                        <span className={`shrink-0 ${selected ? 'font-bold text-[#1D4ED8]' : ''}`}>
                          {bookable ? (selected ? 'Selected ✓' : 'Select') : <LockKeyhole className="w-3.5 h-3.5" />}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}
      </section>

      {/* Step 2: Declare 1-5 E-Waste Items (shown only after a bookable slot is selected) */}
      {activeSelectedSlot && (
        <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                2. Declare Your E-Waste Items
              </h2>
            </div>
            <button
              type="button"
              disabled={drafts.length >= 5}
              onClick={() => setDrafts((prev) => [...prev, emptyDraft()])}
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
                  <div className="min-w-0">
                    <label
                      htmlFor={`book-slot-model-${i}`}
                      className="block text-[12px] font-semibold text-[#334155] mb-1"
                    >
                      Brand / Model <span className="text-red-500">*</span>
                    </label>
                    <input
                      id={`book-slot-model-${i}`}
                      required
                      type="text"
                      value={d.model}
                      onChange={(e) => updateDraft(i, { model: e.target.value })}
                      placeholder="e.g. HP Pavilion 14"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13px]"
                    />
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor={`book-slot-category-${i}`}
                      className="block text-[12px] font-semibold text-[#334155] mb-1"
                    >
                      Category <span className="text-red-500">*</span>
                    </label>
                    <BoundedSelect
                      id={`book-slot-category-${i}`}
                      listboxLabel={`Item #${i + 1} Category`}
                      value={d.category}
                      placeholder="Choose category..."
                      options={categoryOptions}
                      onChange={(v) => updateDraft(i, { category: v as Category })}
                    />
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor={`book-slot-size-${i}`}
                      className="block text-[12px] font-semibold text-[#334155] mb-1"
                    >
                      Size Tier <span className="text-red-500">*</span>
                    </label>
                    <BoundedSelect
                      id={`book-slot-size-${i}`}
                      listboxLabel={`Item #${i + 1} Size Tier`}
                      value={d.sizeTier}
                      placeholder="Choose size tier..."
                      options={SIZE_TIER_OPTIONS}
                      onChange={(v) => updateDraft(i, { sizeTier: v as SizeTier })}
                    />
                  </div>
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
              I confirm ownership transfers permanently to the APU E-Waste Initiative upon drop-off (non-returnable).
            </span>
          </label>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
            <span className="text-[12px] text-[#64748B]">
              Free cancellation until 23:59 MYT the night before your slot.
            </span>
            <button
              type="button"
              disabled={!canConfirm || pending}
              onClick={() => setConfirmOpen(true)}
              className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 w-full sm:w-auto"
            >
              <CalendarDays className="w-4 h-4" />
              Review &amp; Confirm Booking
            </button>
          </div>
        </section>
      )}

      {historyOpen && (
        <OverlaySheet dismissOnBackdrop title="Booking History" onRequestClose={() => setHistoryOpen(false)}>
          {pastBookings.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No past bookings yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {pastBookings.map((b) => {
                const slot = slots.find((s) => s.id === b.slotId)
                return (
                  <article key={b.id} className="space-y-1.5 py-4 first:pt-0 text-[13px] text-slate-600">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-slate-900 [overflow-wrap:anywhere]">{b.id}</strong>
                      <Pill value={b.status}>{b.status === 'NO_SHOW' ? 'No-Show' : undefined}</Pill>
                    </div>
                    <div className="tabular-nums">
                      {slot
                        ? `${myt(slot.start)}–${myt(Date.parse(slot.start) + 2 * hour).slice(-5)} MYT`
                        : 'Slot time unavailable'}
                    </div>
                    <div>Ticket {b.number} · {b.items.length} {b.items.length === 1 ? 'item' : 'items'}</div>
                  </article>
                )
              })}
            </div>
          )}
        </OverlaySheet>
      )}

      {changeSlotConfirmOpen && selectedBookableSlot && (
        <ConfirmDialog
          title="Change selected slot?"
          tone="amber"
          icon={CalendarDays}
          description="Changing the time slot will clear the items and selections you have entered so far. Continue?"
          cancelLabel="Keep Current Slot"
          confirmLabel="Clear & Change Slot"
          onCancel={() => setChangeSlotConfirmOpen(false)}
          onConfirm={() => {
            setChangeSlotConfirmOpen(false)
            setDrafts([emptyDraft()])
            setOwnershipAccepted(false)
            setSlotId('')
          }}
        >
          <DialogSummaryCard title={selectedBookableSlot.id} metadata={shiftWindow(selectedBookableSlot.start)}>
            {drafts.map((d, i) => <DialogSummaryRow key={i} label={d.model.trim() || 'Unfinished item'} />)}
          </DialogSummaryCard>
        </ConfirmDialog>
      )}

      {confirmOpen && selectedSlot && (
        <ConfirmDialog
          title="Confirm Priority Booking"
          tone="primary"
          icon={CheckCircle2}
          description="Reserve this slot for the declared items?"
          cancelLabel="Back to edit"
          confirmLabel="Confirm Booking"
          confirmDisabled={pending || !canConfirm}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={async () => {
            if (!canConfirm) return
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
              setDrafts([emptyDraft()])
              setOwnershipAccepted(false)
              window.scrollTo({ top: 0 })
            }
          }}
        >
          <DialogSummaryCard title="Atrium Booth A" metadata={shiftWindow(selectedSlot.start)}
            count={<>{drafts.length} item{drafts.length === 1 ? '' : 's'}</>}>
            {drafts.map((d, i) => <DialogSummaryRow key={i} label={d.model.trim()} />)}
          </DialogSummaryCard>
        </ConfirmDialog>
      )}

      {cancelTarget && (() => {
        const target = activeBookings.find(b => b.id === cancelTarget.id && b.visitor === me.id)
        const liveSlot = slots.find(x => x.id === target?.slotId)
        if (!target || !liveSlot || !active || liveTicket) return null
        const actualLate = !beforeBookingCutoff(now, liveSlot.start)
        const flippedToLate = actualLate && !cancelTarget.expectedLate
        return (
          <ConfirmDialog
            title={actualLate ? 'Late Cancellation Warning (+1 Strike)' : 'Cancel Booking?'}
            tone="danger"
            description={
              actualLate && (flippedToLate || cutoffChangedNotice)
                ? `The 23:59 MYT cutoff just passed while this dialog was open. Cancelling this booking now carries +1 Strike (Late Cancellation). Please review and confirm the updated penalty.`
                : actualLate
                  ? `It is past 23:59 MYT the night before your slot. Cancelling this booking now will add +1 Strike (Late Cancellation) to your account.`
                  : `Cancel this priority booking without receiving a strike?`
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
              const ok = await run(
                async () => {
                  try {
                    await api.campus.cancel({ id: cancelTarget.id, expectedLate: actualLate })
                  } catch (e) {
                    if (e instanceof ApiError && e.code === 'CUTOFF_CHANGED') {
                      setCutoffChangedNotice(true)
                    }
                    throw e
                  }
                },
                actualLate
                  ? `Booking ${cancelTarget.id} cancelled (+1 Strike)`
                  : `Booking ${cancelTarget.id} cancelled (0 strikes)`,
              )
              if (ok) {
                setCutoffChangedNotice(false)
                setCancelTarget(null)
              }
            }}
          >
            <DialogSummaryCard
              title={target.id}
              count={<>{target.items.length} item{target.items.length === 1 ? '' : 's'}</>}
              metadata={<>Ticket {target.number} · {shiftWindow(liveSlot.start)} · Atrium Booth A</>}
            >
              {target.items.map(d => <DialogSummaryRow key={d.id} label={d.model} reference={d.id} />)}
            </DialogSummaryCard>
          </ConfirmDialog>
        )
      })()}

      {rescheduleId && (() => {
        const current = bookings.find((b) => b.id === rescheduleId)
        const currentSlot = current ? slots.find((x) => x.id === current.slotId) : undefined
        const sourceOpen = Boolean(active && !liveTicket && current?.visitor === me.id && current.status === 'CONFIRMED' && currentSlot && beforeBookingCutoff(now, currentSlot.start))
        const options = sourceOpen
          ? slots.filter(
              (x) =>
                currentSlot &&
                Date.parse(x.week) === Date.parse(currentSlot.week) &&
                x.id !== currentSlot.id &&
                x.status === 'CLAIMED' &&
                beforeBookingCutoff(now, x.start) &&
                (x.availablePlaces ?? 0) > 0,
            )
          : []
        return (
          <CenteredModal
            dismissOnBackdrop={false}
            title="Reschedule Slot"
            subtitle={`Move ${rescheduleId} to another available slot in the same week (0 strikes).`}
            onRequestClose={() => setRescheduleId(null)}
          >
            <div className="space-y-4">
              {current && currentSlot && (
                <div className="text-sm">
                  <strong>Current slot · Ticket {current.number}</strong>
                  <div>{shiftWindow(currentSlot.start)} · {current.items.length} item{current.items.length === 1 ? '' : 's'}</div>
                </div>
              )}
              {!sourceOpen ? (
                <p className="text-sm font-medium text-[#B91C1C]">
                  The 23:59 MYT cutoff for this booking has passed. Rescheduling is no longer available.
                </p>
              ) : options.length === 0 ? (
                <p className="text-sm text-slate-600">
                  No other slots are available that week.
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
                  className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-slate-200 text-[13px] font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!options.some(s => s.id === rescheduleSlotId) || pending}
                  onClick={async () => {
                    if (!options.some(s => s.id === rescheduleSlotId)) return
                    const ok = await run(
                      () => api.campus.reschedule({ id: rescheduleId, slotId: rescheduleSlotId }),
                      'Booking rescheduled',
                    )
                    if (ok) {
                      setRescheduleId(null)
                      setRescheduleSlotId('')
                    }
                  }}
                  className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13px] font-semibold"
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
