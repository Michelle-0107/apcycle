import { useState, useEffect } from 'react'
import { Clock, UserPlus, Sparkles } from 'lucide-react'
import { api } from '@/services'
import { type Ticket } from '@/types'
import { Panel, Action } from '@/shared/components/Controls'
import { Pill } from '@/shared/components/Pill'
import { LiveQueueBanner } from '@/shared/components/LiveQueueBanner'
import type { PublicBooth } from './booths'

function formatCountdown(ms: number) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function QueueTicket({
  booth,
  onLeave,
  onHome,
  onRegister,
}: {
  booth: PublicBooth
  onLeave: () => void
  onHome: () => void
  onRegister: () => void
}) {
  const [ticket, set] = useState<Ticket | null>(),
    [error, fail] = useState(''),
    [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const load = () =>
      api.guest
        .ticket()
        .then((t) => {
          set(t)
          fail('')
        })
        .catch((e) => fail(e.message))
    void load()
    const t = setInterval(load, 3000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    window.addEventListener('storage', load)
    return () => {
      clearInterval(t)
      clearInterval(tick)
      window.removeEventListener('storage', load)
    }
  }, [])

  const isEvicted = ticket?.status === 'EVICTED' || ticket?.status === 'NO_SHOW'
  const cooldownMs =
    isEvicted && ticket?.cooldownUntil ? Math.max(0, Date.parse(ticket.cooldownUntil) - now) : 0
  const inCooldown = isEvicted && cooldownMs > 0

  return (
    <main className="mx-auto w-full max-w-lg grow p-6 space-y-4">
      <LiveQueueBanner ticket={ticket} roleLabel="guest" />

      <Panel title={booth.name}>
        <div className="grid justify-items-center gap-5">
          {error ? (
            <p role="alert" className="text-sm font-medium text-[#B91C1C]">
              {error}
            </p>
          ) : ticket === undefined ? (
            'Loading…'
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
                    {formatCountdown(cooldownMs)}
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
                  {ticket.number}
                </strong>
              </div>
              <Pill value={ticket.status} />
              <div className="text-xs text-slate-500 text-center">
                Skips: <strong>{ticket.skips}/1</strong> · Anonymous guest visits earn 0 Eco-Points
              </div>
              {ticket.status === 'WAITING' || ticket.status === 'SKIPPED' ? (
                <Action
                  secondary
                  onClick={() =>
                    api.guest
                      .leave()
                      .then(onLeave)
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
    </main>
  )
}
