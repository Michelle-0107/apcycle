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
import { QRCodeSVG } from 'qrcode.react'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { hour, myt } from '@/lib/format'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { APCycleLogo } from '@/shared/components/uiHelpers'

export function LiveBooth({ go }: { go: (s: string) => void }) {
  const {
    data: { tickets, code, slots, bookings },
    run,
    pending,
  } = useWorkspace()

  const [now, setNow] = useState(Date.now())
  const [qrOpen, setQrOpen] = useState(false)
  const [walkInOpen, setWalkInOpen] = useState(false)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [])

  const openSlot = slots.find((x) => x.status === 'OPEN')
  const current = tickets.find((t) => t.status === 'CALLED' || t.status === 'SERVING')
  const waiting = tickets.filter((t) => t.status === 'WAITING')
  const paused = Boolean(current && current.status === 'CALLED' && current.deadline === null)

  const skipLeftSec = current
    ? Math.max(
        0,
        Math.ceil((current.deadline === null ? current.remaining : current.deadline - now) / 1000),
      )
    : 0

  const shiftLeftMs = openSlot ? Math.max(0, Date.parse(openSlot.start) + 2 * hour - now) : 0
  const fmtHMS = (ms: number) => {
    const total = Math.max(0, Math.floor(ms / 1000))
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  const summaryOf = (bookingId?: string) =>
    bookings.find((b) => b.id === bookingId)?.items.map((d) => d.category).join(', ') ?? 'Walk-in'

  const skipLimitOf = (visitor: string, bookingId?: string) =>
    bookingId ? 3 : visitor.startsWith('G-') ? 1 : 2

  const currentBooking = current?.bookingId
    ? bookings.find((b) => b.id === current.bookingId)
    : undefined
  const declaredTotal = currentBooking?.items.length ?? 0
  const declaredResolved = currentBooking?.items.filter((x) => Boolean(x.result)).length ?? 0

  const isLive = Boolean(code || current)
  const headerTone = !isLive ? 'slate' : paused ? 'amber' : 'emerald'

  return (
    <div className="space-y-4">
      {/* Page Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
              Live Booth &amp; Queue
            </h1>
            <Pill tone={headerTone}>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  !isLive
                    ? 'bg-slate-400'
                    : paused
                      ? 'bg-amber-500'
                      : 'bg-emerald-500 ap-pulse-dot'
                }`}
              />
              {!isLive ? 'Closed' : paused ? 'Paused' : 'Live'}
            </Pill>
          </div>
          {openSlot && (
            <p className="text-[12.5px] font-medium text-[#64748B] tabular-nums">
              {openSlot.id} · Atrium Booth A · {myt(openSlot.start).slice(-5)}–
              {myt(Date.parse(openSlot.start) + 2 * hour).slice(-5)} MYT ·{' '}
              {paused ? `Paused (${fmtHMS(shiftLeftMs)} left)` : `${fmtHMS(shiftLeftMs)} left`}
            </p>
          )}
        </div>

        {isLive && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {code && (
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="flex-1 sm:flex-initial h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-[#334155] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <QrCode className="w-3.5 h-3.5 text-[#1D4ED8]" />
                Show Booth Code
              </button>
            )}
            {current?.status === 'CALLED' && (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(
                    () =>
                      paused
                        ? api.collector.resume({ id: current.id })
                        : api.collector.pause({ id: current.id }),
                    paused ? 'Booth resumed' : 'Booth paused',
                  )
                }
                className={`flex-1 sm:flex-initial h-9 px-3 rounded-lg border text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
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

      {/* Booth Closed Empty State */}
      {!isLive ? (
        <div className="w-full bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] px-6 py-12 text-center">
          <div className="max-w-[460px] mx-auto space-y-4">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-[17px] font-extrabold text-[#0F172A]">
                No Active Booth Shift Right Now
              </h2>
              <p className="text-[13px] text-[#64748B]">
                Confirm opening and open a scheduled shift in Duty Schedule to launch the live queue
                and rotating check-in code.
              </p>
            </div>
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
                <strong>Booth paused.</strong> Skip countdown is frozen at {skipLeftSec}s. Any
                unsaved intake form draft is preserved.
              </span>
            </div>
          )}

          {/* Now Calling Hero Card */}
          <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5">
            {current ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                      {current.status === 'CALLED' ? 'Now Calling' : 'Now Serving'}
                    </span>
                    <Pill tone={current.bookingId ? 'blue' : 'slate'}>
                      {current.bookingId ? 'Priority' : 'Normal'}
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
                      {current.visitor.startsWith('G-') ? 'Anonymous Guest' : current.visitor}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span>{summaryOf(current.bookingId)}</span>
                    <span className="text-slate-300">·</span>
                    <span className="tabular-nums">
                      Skips: {current.skips}/{skipLimitOf(current.visitor, current.bookingId)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                        className="flex-1 sm:flex-initial h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        Start Counter Collection
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={paused || skipLeftSec > 0 || pending}
                        onClick={() =>
                          run(
                            () => api.collector.skip({ id: current.id }),
                            `${current.number} skipped (${current.skips + 1}/${skipLimitOf(current.visitor, current.bookingId)})`,
                          )
                        }
                        className="h-10 px-3.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed text-amber-800 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap tabular-nums"
                      >
                        {skipLeftSec > 0 ? `Skip (${skipLeftSec}s)` : 'Skip Visitor'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => go('Counter Collection')}
                      className="h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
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
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => api.collector.call({ id: waiting[0].id }),
                      `Calling ${waiting[0].number}`,
                    )
                  }
                  className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  Call Next · {waiting[0].number}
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
                    You can start a Direct Walk-In Collection by scanning a Personal Profile QR,
                    entering an APU ID, or logging a Guest drop-off.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWalkInOpen(true)}
                  className="h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  Start Direct Walk-In
                </button>
              </div>
            )}
          </div>

          {/* Up Next Queue Table */}
          <div className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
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
                No visitors waiting in queue.
              </div>
            ) : (
              <>
                <div className="md:hidden p-3 space-y-2 bg-[#F2F4F5]">
                  {waiting.map((t, i) => (
                    <div
                      key={t.id}
                      className="bg-white rounded-lg border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] font-bold text-slate-400 tabular-nums">
                            #{i + 1}
                          </span>
                          <strong className="text-[15px] font-extrabold text-[#0F172A] tabular-nums">
                            {t.number}
                          </strong>
                          <Pill tone={t.bookingId ? 'blue' : 'slate'}>
                            {t.bookingId ? 'Priority' : 'Normal'}
                          </Pill>
                        </div>
                        <div className="text-[12.5px] text-slate-600 truncate">
                          {t.visitor.startsWith('G-') ? 'Guest' : t.visitor} ·{' '}
                          {summaryOf(t.bookingId)}
                        </div>
                      </div>
                      <span className="text-[12px] font-semibold text-slate-600 tabular-nums shrink-0">
                        {t.skips}/{skipLimitOf(t.visitor, t.bookingId)} skips
                      </span>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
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
                              {t.bookingId ? 'Priority' : 'Normal'}
                            </Pill>
                          </td>
                          <td className="px-4 py-3 text-slate-700 tabular-nums">
                            {t.visitor.startsWith('G-') ? 'Guest' : t.visitor}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{summaryOf(t.bookingId)}</td>
                          <td className="px-4 py-3 text-center font-semibold text-slate-700 tabular-nums">
                            {t.skips} / {skipLimitOf(t.visitor, t.bookingId)}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <Pill tone="slate">Waiting</Pill>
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
          subtitle={openSlot ? `${openSlot.id} · Atrium Booth A` : 'Atrium Booth A'}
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
          <div className="text-center space-y-4">
            <div className="flex justify-center">
              <Pill tone="emerald" icon={RefreshCw}>
                Rotating Live Code
              </Pill>
            </div>
            <div className="relative mx-auto w-[216px] p-3 rounded-xl border border-slate-200 bg-white shadow-sm flex items-center justify-center">
              <QRCodeSVG value={code} size={192} marginSize={2} />
              <div className="absolute inset-0 grid place-items-center pointer-events-none">
                <div className="p-1 rounded-lg bg-white shadow-sm">
                  <APCycleLogo size={26} />
                </div>
              </div>
            </div>
            <div className="bg-[#F2F4F5] border border-slate-200 rounded-lg py-3 px-4 flex items-center justify-center gap-2">
              <span className="text-[28px] font-extrabold tracking-[0.18em] text-[#0F172A] tabular-nums leading-none pl-[0.18em]">
                {code}
              </span>
              <CopyIdButton value={code} label="Check-in code" />
            </div>
            <p className="text-[12px] text-[#64748B] leading-relaxed">
              Walk-in visitors scan this QR or enter the 4-character code to join the Normal queue.
            </p>
          </div>
        </CenteredModal>
      )}

      {/* DirectWalkInModal */}
      {walkInOpen && (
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
  const cleanId = id.trim().toUpperCase()

  return (
    <ConfirmDialog
      title="Start Direct Walk-In Collection"
      description="Only available while the queue has 0 waiting visitors."
      icon={UserCheck}
      tone="primary"
      cancelLabel="Cancel"
      confirmLabel="Start Collection"
      confirmDisabled={pending || (!guest && !cleanId)}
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
            APU ID / Profile QR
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
          <div className="space-y-2">
            <label className="block">
              <span className="block text-[12px] font-semibold text-[#334155] mb-1">
                APU ID (TPxxxxxx) or Personal QR payload
              </span>
              <input
                type="text"
                placeholder="TP068419"
                value={id}
                onChange={(e) => setId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13.5px] font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-[#1D4ED8]"
              />
            </label>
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
