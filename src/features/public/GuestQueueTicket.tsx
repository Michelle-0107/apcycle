import { useState, useEffect } from 'react'
import { api } from '@/services'
import { type Ticket } from '@/types'
import { Panel, Action } from '@/shared/components/Controls'
import { Pill } from '@/shared/components/Pill'
import type { PublicBooth } from './booths'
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
    [error, fail] = useState('')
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
    window.addEventListener('storage', load)
    return () => {
      clearInterval(t)
      window.removeEventListener('storage', load)
    }
  }, [])
  return (
    <main className="mx-auto w-full max-w-lg grow p-6">
      <Panel title={booth.name}>
        <div className="grid justify-items-center gap-5">
          {error ||
            (ticket === undefined ? (
              'Loading…'
            ) : !ticket ? (
              'Your visit has ended.'
            ) : ticket.status === 'REMOVED' ? (
              <>
                Your number was skipped. Wait five minutes before joining again.
                <Action onClick={onRegister}>Register with APU email</Action>
              </>
            ) : (
              <>
                <strong className="text-5xl">{ticket.number}</strong>
                <Pill value={ticket.status} />
                {ticket.status === 'WAITING' ? (
                  <Action
                    secondary
                    onClick={() =>
                      api.guest
                        .leave()
                        .then(onLeave)
                        .catch((e) => fail(e.message))
                    }
                  >
                    Leave queue
                  </Action>
                ) : (
                  'Please approach the counter.'
                )}
              </>
            ))}
          <Action onClick={!ticket || ticket.status === 'REMOVED' ? onLeave : onHome}>
            Back to home
          </Action>
        </div>
      </Panel>
    </main>
  )
}
