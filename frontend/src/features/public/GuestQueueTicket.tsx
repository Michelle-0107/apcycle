import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import type { BoothStatus } from '@/types'
import { useState, useEffect, useRef } from 'react'
import { Clock, UserPlus, Sparkles } from 'lucide-react'
import { authoritativeNow } from '@/lib/authoritativeClock'
import { formatQueueCooldown, queueCooldownMs } from '@/lib/queueCooldown'
import { api, mockMode, watchQueue, subscribeScope, type GuestQueueTicket as GuestQueueTicketData } from '@/services'
import { Panel, Action } from '@/shared/components/Controls'
import { Pill } from '@/shared/components/Pill'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import type { PublicBooth } from './booths'
import { GuestQueueTicketSkeleton } from './skeletons'

export function useGuestTicket(enabled: boolean) {
  const [ticket, set] = useState<GuestQueueTicketData | null>()
  const [error, fail] = useState('')
  const [booth, setBooth] = useState<BoothStatus>()
  const [offline, setOffline] = useState(false)
  const serial = useRef(0)
  const update = (ticket: GuestQueueTicketData | null) => {
    serial.current++
    set(ticket)
    fail('')
  }
  useEffect(() => {
    if (!enabled) {
      set(undefined)
      setBooth(undefined)
      return
    }
    let deadline: number | undefined
    let connected = false
    async function refresh() {
      const n = ++serial.current
      try {
        const next = await api.guest.ticket()
        if (n !== serial.current) return
        const status = next?.booth ?? await api.guest.booth()
        if (n === serial.current) {
          setBooth(status)
          update(next)
          window.clearTimeout(deadline)
          const now = authoritativeNow()
          const due = Math.min(...[next?.cooldownUntil, status.checkInUntil]
            .map((value) => Date.parse(value ?? '')).filter((ms) => ms > now))
          if (connected && !mockMode && Number.isFinite(due)) {
            deadline = window.setTimeout(() => void refresh(), due - now + 30)
          }
        }
      } catch (e) {
        if (n === serial.current) fail((e as Error).message)
      }
    }
    const stop = watchQueue(refresh, e => fail((e as Error).message), subscribeScope({topic: 'guest'}), {
      onStateChange: (online) => {
        connected = online
        if (!online) window.clearTimeout(deadline)
        setOffline(!online)
      },
    })
    return () => { serial.current++; window.clearTimeout(deadline); stop() }
  }, [enabled])
  return {ticket, error, fail, update, offline, booth}
}

export function QueueTicket({
  observation,
  booth,
  onLeave,
  onHome,
  onRegister,
}: {
  observation: ReturnType<typeof useGuestTicket>
  booth: PublicBooth
  onLeave: () => void
  onHome: () => void
  onRegister: () => void
}) {
  const {ticket, error, fail} = observation
  const now = useAuthoritativeNow()
  const [registerPopupOpen, setRegisterPopupOpen] = useState(false)
  const shownEvictionIds = useRef<Set<string>>(new Set())
  const previewSkeleton = useSkeletonPreview()

  const isEvicted = ticket?.status === 'EVICTED' || ticket?.status === 'NO_SHOW'
  const cooldownMs = isEvicted ? queueCooldownMs(ticket?.cooldownUntil, now) : 0
  const inCooldown = cooldownMs !== 0

  useEffect(() => {
    if (!isEvicted || !ticket?.id) return
    const key = `apcycle:guest-evicted:${ticket.id}:${ticket.status}`
    if (shownEvictionIds.current.has(key)) return
    try {
      if (sessionStorage.getItem(key)) {
        shownEvictionIds.current.add(key)
        return
      }
      sessionStorage.setItem(key, '1')
    } catch {
      // ignore storage restrictions
    }
    shownEvictionIds.current.add(key)
    setRegisterPopupOpen(true)
  }, [isEvicted, ticket?.id, ticket?.status])

  const board = ticket?.queueBoard

  return (
    <main className="mx-auto w-full max-w-lg grow p-6 space-y-4">

      <Panel title={booth.name}>
        <div className="grid justify-items-center gap-5">
          {error ? (
            <p role="alert" className="text-sm font-medium text-[#B91C1C]">
              {error}
            </p>
          ) : ticket === undefined || previewSkeleton ? (
            <GuestQueueTicketSkeleton embedded />
          ) : !ticket ? (
            <div className="text-center space-y-2">
              <p className="m-0 text-sm text-slate-600">Your visit has ended.</p>
              <p className="m-0 text-xs text-slate-500">
                Create an APU account next time to book priority slots and earn Eco-Points.
              </p>
            </div>
          ) : isEvicted ? (
            <div className="w-full space-y-4">
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center space-y-2">
                <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-red-100 text-red-700">
                  <Clock className="h-5 w-5" />
                </div>
                <div className="text-sm font-extrabold text-red-900">
                  Guest ticket skipped (1/1)
                </div>
                <p className="m-0 text-xs text-red-800">
                  No strikes apply to anonymous guests.{' '}
                  {inCooldown
                    ? 'A 5-minute browser cooldown is active before you can rejoin.'
                    : 'Your cooldown has ended. You may join the queue again.'}
                </p>
                {inCooldown && (
                  <div className="pt-1 font-mono text-2xl font-extrabold text-red-900 tabular-nums">
                    {cooldownMs === null ? 'Time unavailable' : formatQueueCooldown(cooldownMs)}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-3 text-left">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="h-5 w-5 text-[#1D4ED8] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-extrabold text-[#0F172A]">
                      Upgrade to an APU Campus Account
                    </div>
                    <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                      Skip the walk-in line with <strong>Priority Bookings</strong>, get up to{' '}
                      <strong>3 call attempts</strong>, track every item, and earn{' '}
                      <strong>Eco-Points &amp; digital vouchers</strong>.
                    </p>
                  </div>
                </div>
                <Action onClick={onRegister}>
                  <UserPlus className="h-4 w-4" /> Register with APU Email
                </Action>
              </div>
            </div>
          ) : (
            <>
              <div className="text-center space-y-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Guest Queue Number
                </div>
                <strong className="text-5xl font-extrabold tabular-nums text-[#0F172A]">
                  {ticket.ticketCode || ticket.number}
                </strong>
              </div>
              <Pill value={ticket.status} />
              {board && (
                <div className="w-full space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5">
                      <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">
                        Now Calling
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold text-emerald-950 tabular-nums">
                        {board.nowCalling ?? '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                        Up Next
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold text-[#0F172A] tabular-nums">
                        {board.upNext[0] ?? '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-2.5">
                      <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                        Position
                      </div>
                      <div className="mt-0.5 text-lg font-extrabold text-[#0F172A] tabular-nums">
                        {ticket.status === 'CALLED'
                          ? 'Calling'
                          : ticket.status === 'SERVING'
                            ? 'Serving'
                            : ticket.status === 'SKIPPED'
                              ? 'Skipped'
                              : board.position !== null
                                ? `#${board.position}`
                                : '—'}
                      </div>
                    </div>
                  </div>
                  {board.upNext.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      <span className="font-semibold text-slate-500 mr-1">Queue:</span>
                      {board.upNext.map((code) => (
                        <span
                          key={code}
                          className={`px-2 py-0.5 rounded font-mono font-bold tabular-nums ${
                            code === (ticket.ticketCode || ticket.number)
                              ? 'bg-blue-100 text-[#1D4ED8]'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {code}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="text-xs text-slate-500 text-center">
                Skips: <strong>{ticket.skips}/1</strong> · Anonymous guest visits earn 0 Eco-Points
              </div>
              {ticket.status === 'WAITING' || ticket.status === 'SKIPPED' ? (
                <Action
                  secondary
                  onClick={() =>
                    api.guest
                      .leave()
                      .then(() => { observation.update(null); onLeave() })
                      .catch((e) => fail(e.message))
                  }
                >
                  Leave queue (0 strikes)
                </Action>
              ) : (
                <p className="m-0 text-sm font-semibold text-emerald-700 text-center">
                  Please approach Atrium Booth A counter now.
                </p>
              )}
            </>
          )}
          <Action
            secondary={Boolean(ticket && !isEvicted)}
            onClick={!ticket || (isEvicted && !inCooldown) ? onLeave : onHome}
          >
            {!ticket || (isEvicted && !inCooldown) ? 'Back to home' : 'Home'}
          </Action>
        </div>
      </Panel>

      {registerPopupOpen && (
        <CenteredModal
          title="Guest Ticket Removed (1/1 Skip)"
          subtitle="Create an APU account for Priority slots & Eco-Points"
          onRequestClose={() => setRegisterPopupOpen(false)}
          footer={
            <div className="flex flex-col-reverse sm:grid sm:grid-cols-[auto_minmax(0,1fr)] gap-2">
              <button
                type="button"
                onClick={() => setRegisterPopupOpen(false)}
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#334155]"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegisterPopupOpen(false)
                  onRegister()
                }}
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                Register with APU Email
              </button>
            </div>
          }
        >
          <div className="space-y-2.5 text-[13px] text-slate-700 leading-relaxed">
            <p className="m-0">
              Your anonymous guest ticket was skipped once (1/1 limit) and removed from the queue.{' '}
              <strong>No strikes apply to guests.</strong> {inCooldown
                ? 'A 5-minute browser cooldown is active before you can check in again.'
                : 'Your cooldown has ended. You may join the queue again.'}
            </p>
            <p className="m-0">
              Register with your APU email to book <strong>Priority slots (3 call attempts)</strong>,
              track every donated item, and earn <strong>Eco-Points &amp; digital vouchers</strong>.
            </p>
          </div>
        </CenteredModal>
      )}
    </main>
  )
}
