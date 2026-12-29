import { queueCooldownMs } from '@/lib/queueCooldown'
import { acceptsCheckIn } from '@/lib/timeDisplay'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useState, useEffect } from 'react'
import { QrCode } from 'lucide-react'
import type { useGuestTicket } from './GuestQueueTicket'
import { api } from '@/services'
import { Panel, Action, form } from '@/shared/components/Controls'
import { QrScannerModal, SegmentedCodeInput } from '@/shared/components/CodeInput'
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
    [busy, set] = useState(false),
    [digits, setDigits] = useState(['', '', '', '']),
    [scanOpen, setScanOpen] = useState(false)
  const previewSkeleton = useSkeletonPreview()
  const {ticket, booth} = observation
  const now = useAuthoritativeNow()
  useEffect(() => {
    if (ticket && !['COMPLETED','LEFT'].includes(ticket.status) &&
        (!['NO_SHOW','EVICTED'].includes(ticket.status) || queueCooldownMs(ticket.cooldownUntil, now) !== 0))
      onJoin(booths[0])
  }, [ticket, onJoin, now])
  const open = acceptsCheckIn(booth, now)
  const joinedCode = digits.join('').toUpperCase()
  const joinWithCode = async (code: string) => {
    if (!open || busy) return
    fail('')
    set(true)
    try {
      observation.update(await api.guest.join({ code }))
      onJoin(booths[0])
    } catch (e) {
      fail((e as Error).message)
    } finally {
      set(false)
    }
  }
  if (previewSkeleton) return <GuestScannerSkeleton />
  return (
    <main className="mx-auto w-full max-w-lg grow p-6">
      <Panel>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="m-0 text-[15px] font-bold text-[#0F172A]">Join as a guest</h2>
            <p className="m-0 mt-1 text-[13px] text-[#64748B]">
              Scan the rotating code at Atrium Booth A. Guest visits earn no Eco-Points.
            </p>
          </div>
          <button
            type="button"
            disabled={!open || busy}
            onClick={() => {
              fail('')
              setScanOpen(true)
            }}
            aria-label="Scan QR code"
            title="Scan QR code"
            className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 active:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed text-[#1D4ED8] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/30 focus-visible:border-[#1D4ED8]"
          >
            <QrCode className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <form
          className={form}
          onSubmit={(e) => {
            e.preventDefault()
            void joinWithCode(joinedCode)
          }}
        >
          {open ? (
            <fieldset className="m-0 border-0 p-0 space-y-2">
              <legend className="text-[12.5px] font-semibold text-[#334155]">
                Four-character booth code
              </legend>
              <SegmentedCodeInput value={digits} onChange={setDigits} required disabled={busy} />
            </fieldset>
          ) : (
            <p className="m-0 text-[13px] text-[#475569]">
              {booth?.status === 'PAUSED' ? 'Check-in paused.' : 'Check-in closed.'}
            </p>
          )}
          {error && (
            <span role="alert" className="text-[12.5px] font-medium text-[#B91C1C]">
              {error}
            </span>
          )}
          <Action type="submit" disabled={busy || !open || joinedCode.length !== 4}>
            Join queue
          </Action>
          <Action secondary onClick={onHome}>
            Back to home
          </Action>
        </form>
        <QrScannerModal
          open={scanOpen && open && !busy}
          onClose={() => setScanOpen(false)}
          onDetected={(code) => {
            setDigits(Array.from({ length: 4 }, (_, idx) => code[idx] ?? ''))
            void joinWithCode(code)
          }}
        />
      </Panel>
    </main>
  )
}
