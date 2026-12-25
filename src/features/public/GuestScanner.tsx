import { useState, useEffect } from 'react'
import { api } from '@/services'
import { Panel, Action, form, str } from '@/shared/components/Controls'
import { CodeInput } from '@/shared/components/CodeInput'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { booths, type PublicBooth } from './booths'
import { GuestScannerSkeleton } from './skeletons'
export function Scanner({
  onJoin,
  onHome,
}: {
  onJoin: (booth: PublicBooth) => void
  onHome: () => void
}) {
  const [error, fail] = useState(''),
    [busy, set] = useState(false)
  const previewSkeleton = useSkeletonPreview()
  useEffect(() => {
    api.guest
      .ticket()
      .then((t) => {
        if (!t) return
        if (['COMPLETED', 'LEFT'].includes(t.status)) return
        if (['EVICTED', 'NO_SHOW'].includes(t.status)) {
          const cooldownActive = Boolean(
            t.cooldownUntil && Date.parse(t.cooldownUntil) > Date.now(),
          )
          if (!cooldownActive) return
        }
        onJoin(booths[0])
      })
      .catch((e) => fail(e.message))
  }, [onJoin])
  if (previewSkeleton) return <GuestScannerSkeleton />
  return (
    <main className="mx-auto w-full max-w-lg grow p-6">
      <Panel title="Join as a guest">
        <form
          className={form}
          onSubmit={async (e) => {
            e.preventDefault()
            set(true)
            try {
              await api.guest.join({ code: str(new FormData(e.currentTarget), 'code') })
              onJoin(booths[0])
            } catch (e) {
              fail((e as Error).message)
            } finally {
              set(false)
            }
          }}
        >
          <p>Scan the rotating code at Atrium Booth A. Guest visits earn no Eco-Points.</p>
          <CodeInput label="Four-character booth code" />
          {error && <span role="alert">{error}</span>}
          <Action type="submit" disabled={busy}>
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
