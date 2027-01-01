import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { campusEmail, isAccountCode } from '@/lib/accountIdentity'
import { acceptsCheckIn } from '@/lib/timeDisplay'
import { authoritativeNow } from '@/lib/authoritativeClock'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  QrCode,
  RefreshCw,
  UserCheck,
  UserPlus,
} from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { hour, myt } from '@/lib/format'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { QrCodeDisplay } from '@/shared/components/QrCodeDisplay'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'

export function LiveBooth({ go }: { go: (s: string) => void }) {
  const {
    data: { tickets, code: issuedCode, slots, bookings, booth, me },
    run, refresh,
    pending,
  } = useWorkspace()

  const now = useAuthoritativeNow(250)
  const [qrOpen, setQrOpen] = useState(false)
  const [walkInOpen, setWalkInOpen] = useState(false)

  const openOrPausedSlot = slots.find((x) => x.status === 'OPEN' || x.status === 'PAUSED')
  const isMyActiveSlot = Boolean(openOrPausedSlot && openOrPausedSlot.collectorId === me.id)
  const activeSlot = isMyActiveSlot ? openOrPausedSlot : undefined
  const otherActiveSlot = !isMyActiveSlot ? openOrPausedSlot : undefined
  const current = isMyActiveSlot
    ? tickets.find((t) => t.status === 'CALLED' || t.status === 'SERVING')
    : undefined
  const waiting = isMyActiveSlot
    ? tickets.filter((t) => t.status === 'WAITING' || t.status === 'SKIPPED')
    : []
  const paused = activeSlot?.status === 'PAUSED'

  const skipLeftSec = current
    ? Math.max(
        0,
        Math.ceil((current.deadline === null ? current.remaining : current.deadline - now) / 1000),
      )
    : 0

  const fmtHMS = (ms: number) => {
    const total = Math.max(0, Math.floor(ms / 1000))
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  const summaryOf = (bookingId?: string) => {
    const items = bookings.find(b => b.id === bookingId)?.items
    return items ? items.length + ' · ' + items.map(d => CATEGORY_LABELS[d.category]).join(', ') : 'Walk-in'
  }
  const skipLimitOf = (type: 'PRIORITY' | 'NORMAL_GUEST' | 'NORMAL_REGISTERED') =>
    type === 'PRIORITY' ? 3 : type === 'NORMAL_GUEST' ? 1 : 2

  const currentBooking = current?.bookingId
    ? bookings.find((b) => b.id === current.bookingId)
    : undefined
  const declaredTotal = currentBooking?.items.length ?? 0
  const declaredResolved = currentBooking?.items.filter((x) => x.status !== 'PENDING').length ?? 0
  const expiry = Date.parse(booth?.codeExpiresAt ?? '')
  const checkIn = acceptsCheckIn(booth, now) && booth?.slotId === activeSlot?.id && activeSlot?.collectorId === me.id
  const code = checkIn && now < expiry ? issuedCode : ''
  const rotateLeftSec = Math.max(0, Math.ceil((expiry - now) / 1000))
  useEffect(() => {
    if (!issuedCode || !Number.isFinite(expiry)) return
    const timer = setTimeout(() => void refresh(), Math.max(0, expiry - authoritativeNow()) + 30)
    return () => clearTimeout(timer)
  }, [expiry, issuedCode, refresh])

  const isLive = Boolean(activeSlot && (activeSlot.status === 'OPEN' || activeSlot.status === 'PAUSED'))
  const headerTone = otherActiveSlot
    ? otherActiveSlot.status === 'PAUSED'
      ? 'amber'
      : 'blue'
    : !isLive
      ? 'slate'
      : paused
        ? 'amber'
        : 'emerald'

  return (
    <div className="space-y-4">
      {/* Page Header Row */}
      <div className="flex max-lg:flex-col lg:items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex max-lg:justify-between items-center gap-2">
            <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
              Live Booth &amp; Queue
            </h1>
            <Pill tone={headerTone}>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  otherActiveSlot
                    ? otherActiveSlot.status === 'PAUSED'
                      ? 'bg-amber-500'
                      : 'bg-blue-500'
                    : !isLive
                      ? 'bg-slate-400'
                      : paused
                        ? 'bg-amber-500'
                        : 'bg-emerald-500 ap-pulse-dot'
                }`}
              />
              {otherActiveSlot
                ? otherActiveSlot.status === 'PAUSED'
                  ? 'Paused (Read-only)'
                  : 'Live (Read-only)'
                : !isLive
                  ? 'Closed'
                  : paused
                    ? 'Paused'
                    : 'Live'}
            </Pill>
          </div>
          {(activeSlot ?? otherActiveSlot) && (() => {
            const shownSlot = activeSlot ?? otherActiveSlot!
            const slotPaused = shownSlot.status === 'PAUSED'
            const leftMs = Math.max(0, Date.parse(shownSlot.start) + 2 * hour - now)
            return (
              <p className="text-[12.5px] font-medium text-[#64748B] tabular-nums">
                {shownSlot.id} · Atrium Booth A · {myt(shownSlot.start).slice(-5)}–
                {myt(Date.parse(shownSlot.start) + 2 * hour).slice(-5)} MYT ·{' '}
                {slotPaused ? `Paused (${fmtHMS(leftMs)} left)` : `${fmtHMS(leftMs)} left`} ·{' '}
                2-hour auto-cutoff
                {otherActiveSlot &&
                  ` · Operated by ${otherActiveSlot.collectorName ?? 'another collector'}`}
              </p>
            )
          })()}
        </div>

        {isLive && (
          <div className="grid w-full grid-cols-2 gap-2.5 lg:flex lg:w-auto lg:shrink-0 max-lg:[&>button:only-child]:col-span-2 max-lg:[&>button:only-child]:justify-self-start">
            {code && (
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="min-w-0 h-11 px-1 sm:px-3 max-sm:text-xs max-sm:[&>svg]:hidden rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-[#334155] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <QrCode className="w-3.5 h-3.5 text-[#1D4ED8]" />
                Show Booth Code
              </button>
            )}
            {activeSlot && (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(
                    () =>
                      paused
                        ? api.collector.resume({ id: activeSlot.id })
                        : api.collector.pause({ id: activeSlot.id }),
                    paused ? 'Booth resumed' : 'Booth paused',
                  )
                }
                className={`min-w-0 h-11 px-1 sm:px-3 max-sm:text-xs max-sm:[&>svg]:hidden rounded-lg border text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  paused
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                }`}
              >
                {paused ? 'Resume Booth' : 'Pause Booth'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Booth Closed / Other Collector Active State */}
      {!isLive ? (
        <div className="w-full bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] px-6 py-12 text-center">
          <div className="max-w-[480px] mx-auto space-y-4">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
              otherActiveSlot ? 'bg-blue-50 text-[#1D4ED8]' : 'bg-slate-100 text-slate-500'
            }`}>
              <Calendar className="w-5 h-5" />
            </div>
            {otherActiveSlot ? (
              <div className="space-y-1.5">
                <h2 className="text-[17px] font-extrabold text-[#0F172A]">
                  Booth Shift Operated by Another Collector (Read-Only)
                </h2>
                <p className="text-[13px] text-[#64748B]">
                  Slot <strong className="text-[#0F172A] tabular-nums">{otherActiveSlot.id}</strong>{' '}
                  is currently{' '}
                  <strong>{otherActiveSlot.status === 'PAUSED' ? 'paused' : 'live'}</strong> under{' '}
                  <strong className="text-[#0F172A]">
                    {otherActiveSlot.collectorName ?? 'another collector'}
                  </strong>
                  . Only the assigned collector can pause, resume, call, skip or start
                  a Direct Walk-In.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <h2 className="text-[17px] font-extrabold text-[#0F172A]">
                  No Active Booth Shift Right Now
                </h2>
                <p className="text-[13px] text-[#64748B]">
                  In Duty Schedule, confirm opening, then open your shift to start the live queue
                  and rotating check-in code.
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => go('Duty Schedule')}
              className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              Go to Duty Schedule
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <>
          {paused && (
            <div
              role="status"
              className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-[13px] text-amber-900 flex items-center gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
              <span>
                <strong>Booth paused.</strong> Skip timer paused at {skipLeftSec}s. Your
                unsaved intake draft is preserved.
              </span>
            </div>
          )}

          {/* Now Calling Hero Card */}
          <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5">
            {current ? (
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                      {current.status === 'CALLED' ? 'Now Calling' : 'Now Serving'}
                    </span>
                    <Pill tone={current.bookingId ? 'blue' : 'slate'}>
                      {current.visitorType === 'PRIORITY' ? 'Priority' : 'Normal'}
                    </Pill>
                    {currentBooking && (
                      <Pill
                        tone={declaredResolved === declaredTotal ? 'emerald' : 'blue'}
                        icon={declaredResolved === declaredTotal ? CheckCircle2 : Clock}
                      >
                        Declared: {declaredResolved} / {declaredTotal} resolved
                      </Pill>
                    )}
                  </div>
                  <div className="text-[32px] font-extrabold leading-none tracking-tight text-[#0F172A] tabular-nums">
                    {current.number}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[#475569]">
                    <span className="font-semibold text-[#0F172A] tabular-nums">
                      {current.visitorType === 'NORMAL_GUEST' ? 'Anonymous Guest' : current.visitorAccountCode ?? 'Campus User'}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span>{summaryOf(current.bookingId)}</span>
                    <span className="text-slate-300">·</span>
                    <span className="tabular-nums">
                      Skips: {current.skips}/{skipLimitOf(current.visitorType)}
                    </span>
                  </div>
                </div>

                <div className="grid w-full grid-cols-2 gap-2.5 lg:flex lg:w-auto lg:shrink-0 max-lg:[&>button:only-child]:col-span-2">
                  {current.status === 'CALLED' ? (
                    <>
                      <button
                        type="button"
                        disabled={paused || pending}
                        onClick={async () => {
                          if (await run(() => api.collector.serve({ id: current.id }), 'Visitor serving started')) {
                            go('Counter Collection')
                          }
                        }}
                        className="min-w-0 h-11 px-1 sm:px-4 max-sm:text-xs rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        Start Counter<span className="max-sm:sr-only"> Collection</span>
                        <ChevronRight className="max-sm:hidden size-4" />
                      </button>
                      <button
                        type="button"
                        disabled={paused || skipLeftSec > 0 || pending}
                        onClick={() =>
                          run(
                            () => api.collector.skip({ id: current.id }),
                            `${current.number} skipped (${current.skips + 1}/${skipLimitOf(current.visitorType)})`,
                          )
                        }
                        className="min-w-0 h-11 px-1 sm:px-4 max-sm:text-xs rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed text-amber-800 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap tabular-nums"
                      >
                        {skipLeftSec > 0 ? `Skip (${skipLeftSec}s)` : 'Skip Visitor'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => go('Counter Collection')}
                      className="h-11 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      Continue Collection
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : waiting.length > 0 ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Counter Ready
                  </div>
                  <div className="text-[18px] font-extrabold text-[#0F172A] tabular-nums">
                    Next in queue: {waiting[0].number}
                  </div>
                  <p className="text-[13px] text-[#64748B]">
                    {waiting.length} visitor{waiting.length === 1 ? '' : 's'} waiting. Calling locks
                    Skip for 60 seconds.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={paused || pending}
                  onClick={() =>
                    run(
                      () => api.collector.call({ id: waiting[0].id }),
                      `Calling ${waiting[0].ticketCode || waiting[0].number}`,
                    )
                  }
                  className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  Call Next · {waiting[0].ticketCode || waiting[0].number}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                    Empty Queue
                  </div>
                  <div className="text-[17px] font-extrabold text-[#0F172A]">
                    No visitors currently waiting
                  </div>
                  <p className="text-[13px] text-[#64748B]">
                    Use an Account Code or official APU email, or choose Guest Drop-Off.
                    Direct Walk-In allows a 5-item cap override.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!checkIn || pending}
                  onClick={() => setWalkInOpen(true)}
                  className="h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  Start Direct Walk-In
                </button>
              </div>
            )}
          </div>

          {/* Up Next Queue Table */}
          <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-[14.5px] font-bold text-[#0F172A]">Up Next</h2>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11.5px] font-bold tabular-nums">
                  {waiting.length}
                </span>
              </div>
              <span className="text-[12px] text-[#64748B]">
                Skip limits: Priority 3 · Registered 2 · Guest 1
              </span>
            </div>

            {waiting.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-slate-500">
                No visitors waiting.
              </div>
            ) : (
              <>
                <div className="lg:hidden divide-y divide-slate-100">
                  {waiting.map((t, i) => (
                    <div
                      key={t.id}
                      className="px-4 sm:px-5 py-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[12px] font-bold text-slate-400 tabular-nums shrink-0">
                            #{i + 1}
                          </span>
                          <strong className="text-[15px] font-extrabold text-[#0F172A] tabular-nums shrink-0">
                            {t.number}
                          </strong>
                          <Pill tone={t.bookingId ? 'blue' : 'slate'}>
                            {t.visitorType === 'PRIORITY' ? 'Priority' : 'Normal'}
                          </Pill>
                        </div>
                        <Pill tone={t.status === 'SKIPPED' ? 'amber' : 'slate'}>
                          {t.status === 'SKIPPED' ? 'Skipped' : 'Waiting'}
                        </Pill>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-[12.5px]">
                        <span className="text-slate-600 truncate min-w-0 tabular-nums">
                          {t.visitorType === 'NORMAL_GUEST' ? 'Guest' : t.visitorAccountCode ?? 'Campus User'} ·{' '}
                          {summaryOf(t.bookingId)}
                        </span>
                        <span className="text-[12px] font-semibold text-slate-600 tabular-nums shrink-0 whitespace-nowrap">
                          {t.skips}/{skipLimitOf(t.visitorType)} skips
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="px-5 py-2.5 w-12">#</th>
                        <th className="px-4 py-2.5">Ticket</th>
                        <th className="px-4 py-2.5">Queue Tier</th>
                        <th className="px-4 py-2.5">Visitor</th>
                        <th className="px-4 py-2.5">Declared Summary</th>
                        <th className="px-4 py-2.5 text-center">Skips Used</th>
                        <th className="px-5 py-2.5 text-right">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[13.5px]">
                      {waiting.map((t, i) => (
                        <tr key={t.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3 text-slate-500 tabular-nums">{i + 1}</td>
                          <td className="px-4 py-3 font-bold text-[#0F172A] tabular-nums">
                            {t.number}
                          </td>
                          <td className="px-4 py-3">
                            <Pill tone={t.bookingId ? 'blue' : 'slate'}>
                              {t.visitorType === 'PRIORITY' ? 'Priority' : 'Normal'}
                            </Pill>
                          </td>
                          <td className="px-4 py-3 text-slate-700 tabular-nums">
                            {t.visitorType === 'NORMAL_GUEST' ? 'Guest' : t.visitorAccountCode ?? 'Campus User'}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{summaryOf(t.bookingId)}</td>
                          <td className="px-4 py-3 text-center font-semibold text-slate-700 tabular-nums">
                            {t.skips} / {skipLimitOf(t.visitorType)}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <Pill tone={t.status === 'SKIPPED' ? 'amber' : 'slate'}>
                              {t.status === 'SKIPPED' ? 'Skipped' : 'Waiting'}
                            </Pill>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* BoothCheckInModal */}
      {qrOpen && code && (
        <CenteredModal
          title="Booth Check-In QR"
          subtitle={activeSlot ? `${activeSlot.id} · Atrium Booth A` : 'Atrium Booth A'}
          maxWidthCls="sm:max-w-[400px]"
          onRequestClose={() => setQrOpen(false)}
          footer={
            <button
              type="button"
              onClick={() => setQrOpen(false)}
              className="w-full h-10 rounded-lg border border-slate-200 hover:bg-slate-50 text-[13.5px] font-semibold text-[#334155]"
            >
              Close
            </button>
          }
        >
          <div className="flex flex-col items-center gap-4 text-center">
            <Pill tone="emerald" icon={RefreshCw}>
              Rotating 45s Code · refreshes in {rotateLeftSec}s
            </Pill>
            <QrCodeDisplay
              value={code}
              code={code}
              size={220}
              label="Atrium Booth A Check-In"
              sublabel="Scan or enter this 4-char code to join the Normal queue."
            />
            <CopyIdButton value={code} label="Check-in code" />
          </div>
        </CenteredModal>
      )}

      {/* DirectWalkInModal */}
      {walkInOpen && checkIn && !current && !waiting.length && (
        <DirectWalkInModal
          pending={pending}
          onClose={() => setWalkInOpen(false)}
          onStart={async (visitor, override) => {
            const ok = await run(
              () => api.collector.direct({ visitor, override }),
              'Direct walk-in session started',
            )
            if (ok) {
              setWalkInOpen(false)
              go('Counter Collection')
            }
          }}
        />
      )}
    </div>
  )
}

function DirectWalkInModal({
  pending,
  onClose,
  onStart,
}: {
  pending: boolean
  onClose: () => void
  onStart: (visitor: string, override: boolean) => void
}) {
  const [mode, setMode] = useState<'lookup' | 'guest'>('lookup')
  const [id, setId] = useState('')
  const [override, setOverride] = useState(false)
  const guest = mode === 'guest'
  const cleanId = isAccountCode(id) ? id.trim().toUpperCase() : id.trim().toLowerCase()
  const hasTyped = id.trim().length > 0
  const isValidIdentity = isAccountCode(cleanId) || campusEmail(cleanId)
  const showInvalidError = !guest && hasTyped && !isValidIdentity

  return (
    <ConfirmDialog
      title="Start Direct Walk-In Collection"
      description="Available only when the queue is empty."
      icon={UserCheck}
      tone="primary"
      cancelLabel="Cancel"
      confirmLabel="Start Collection"
      confirmDisabled={pending || (!guest && !isValidIdentity)}
      onCancel={onClose}
      onConfirm={() => onStart(guest ? '' : cleanId, override)}
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100">
          <button
            type="button"
            aria-pressed={!guest}
            onClick={() => setMode('lookup')}
            className={`py-2 px-2 rounded-md text-[12px] font-semibold transition-all ${
              !guest
                ? 'bg-blue-50/80 text-[#1D4ED8] ring-1 ring-blue-200'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Campus User
          </button>
          <button
            type="button"
            aria-pressed={guest}
            onClick={() => setMode('guest')}
            className={`py-2 px-2 rounded-md text-[12px] font-semibold transition-all ${
              guest
                ? 'bg-blue-50/80 text-[#1D4ED8] ring-1 ring-blue-200'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Guest Drop-Off
          </button>
        </div>

        {!guest && (
          <div className="space-y-1.5">
            <label className="block">
              <span className="block text-[12px] font-semibold text-[#334155] mb-1">
                Account Code or APU Email
              </span>
              <input
                type="text"
                placeholder="ACC-2026-000001 or APU email"
                value={id}
                aria-invalid={showInvalidError}
                aria-describedby="direct-walkin-hint"
                onChange={(e) => setId(e.target.value)}
                className={`w-full h-10 px-3 rounded-lg border bg-white text-[13.5px] font-semibold tabular-nums focus:outline-none focus:ring-2 ${
                  showInvalidError
                    ? 'border-red-400 focus:ring-red-500/20 focus:border-red-500'
                    : 'border-slate-300 focus:ring-blue-700/20 focus:border-[#1D4ED8]'
                }`}
              />
            </label>
            {showInvalidError ? (
              <p id="direct-walkin-hint" role="alert" className="m-0 text-[12px] font-medium text-[#B91C1C]">
                Use Account Code (ACC-YYYY-XXXXXX) or official APU email
              </p>
            ) : (
              <p id="direct-walkin-hint" className="m-0 text-[11.5px] text-[#64748B]">
                Enter an Account Code (ACC-YYYY-XXXXXX) or official APU email (@mail.apu.edu.my / @apu.edu.my).
              </p>
            )}
          </div>
        )}

        <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/60 cursor-pointer text-[12.5px] text-[#334155]">
          <input
            type="checkbox"
            checked={override}
            onChange={(e) => setOverride(e.target.checked)}
            className="w-4 h-4 mt-0.5 shrink-0"
          />
          <span>
            <strong className="text-[#0F172A]">5-Item Cap Override</strong> — Allow logging more
            than 5 items for this direct walk-in session.
          </span>
        </label>
      </div>
    </ConfirmDialog>
  )
}
