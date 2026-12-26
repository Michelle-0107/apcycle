import { useState, useEffect } from 'react'
import type { useGuestTicket } from './GuestQueueTicket'
import { api } from '@/services'
import { Panel, Action, form, str } from '@/shared/components/Controls'
import { CodeInput } from '@/shared/components/CodeInput'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { booths, type PublicBooth } from './booths'
import { GuestScannerSkeleton } from './skeletons'
export function Scanner({
  observation,
  onJoin,
  onHome,
}: {
  observation: ReturnType<typeof useGuestTicket>
  onJoin: (booth: PublicBooth) => void
  onHome: () => void
}) {
  const [error, fail] = useState(''),
    [busy, set] = useState(false)
  const previewSkeleton = useSkeletonPreview()
  const {ticket, booth} = observation
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (ticket && !['COMPLETED','LEFT'].includes(ticket.status) &&
        (!['NO_SHOW','EVICTED'].includes(ticket.status) || Date.parse(ticket.cooldownUntil ?? '') > now))
      onJoin(booths[0])
  }, [ticket, onJoin, now])
  const open = booth?.checkInOpen && booth.status === 'OPEN' && now < Date.parse(booth.checkInUntil ?? '')
  if (previewSkeleton) return <GuestScannerSkeleton />
  return (
    <main className="mx-auto w-full max-w-lg grow p-6">
      <Panel title="Join as a guest">
        <form
          className={form}
          onSubmit={async (e) => {
            e.preventDefault()
            if (!open) return
            set(true)
            try {
              observation.update(await api.guest.join({ code: str(new FormData(e.currentTarget), 'code') }))
              onJoin(booths[0])
            } catch (e) {
              fail((e as Error).message)
            } finally {
              set(false)
            }
          }}
        >
          <p>Scan the rotating code at Atrium Booth A. Guest visits earn no Eco-Points.</p>
          {open ? <CodeInput label="Four-character booth code" /> : <p>{booth?.status === 'PAUSED' ? 'Check-in paused.' : 'Check-in closed.'}</p>}
          {error && <span role="alert">{error}</span>}
          <Action type="submit" disabled={busy || !open}>
            Join queue
          </Action>
          <Action secondary onClick={onHome}>
            Back to home
          </Action>
        </form>
      </Panel>
    </main>
  )
}
