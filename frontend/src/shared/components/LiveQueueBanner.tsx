import { AlertTriangle, BellRing, Clock, ArrowRight } from 'lucide-react'
import type { Ticket } from '@/types'

/**
 * Global live queue banner for Campus Users and Anonymous Guests.
 * Live queue events MUST appear here instead of inside the bell NotificationsPage.
 */
export function LiveQueueBanner({
  ticket,
  onOpenQueue,
  roleLabel = 'campus',
}: {
  ticket: Pick<Ticket, 'status' | 'visitorType' | 'number' | 'skips'> | null | undefined
  onOpenQueue?: () => void
  roleLabel?: 'campus' | 'guest'
}) {
  if (!ticket) return null
  if (!['CALLED', 'SKIPPED', 'EVICTED'].includes(ticket.status)) return null

  const isCalled = ticket.status === 'CALLED'
  const isSkipped = ticket.status === 'SKIPPED'
  const isEvicted = ticket.status === 'EVICTED'

  const maxSkips = ticket.visitorType === 'PRIORITY' ? 3 : ticket.visitorType === 'NORMAL_GUEST' ? 1 : 2

  const wrapperCls = isCalled
    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
    : isSkipped
      ? 'border-amber-300 bg-amber-50 text-amber-950'
      : 'border-red-300 bg-red-50 text-red-950'

  const iconBg = isCalled
    ? 'bg-emerald-600 text-white'
    : isSkipped
      ? 'bg-amber-500 text-white'
      : 'bg-red-600 text-white'

  const Icon = isCalled ? BellRing : isSkipped ? Clock : AlertTriangle

  const title = isCalled
    ? `Your number ${ticket.number} is NOW CALLED!`
    : isSkipped
      ? `Ticket ${ticket.number} was skipped (${ticket.skips}/${maxSkips})`
      : `Ticket ${ticket.number} was evicted from the queue`

  const detail = isCalled
    ? 'Please proceed to Atrium Booth A (Level 3 Atrium) immediately before the 60-second timer ends.'
    : isSkipped
      ? roleLabel === 'guest'
        ? 'Please watch the queue closely — guests are removed after 1 skip.'
        : 'You have been placed back in line. Please stay near Atrium Booth A for your next call.'
      : roleLabel === 'guest'
        ? 'A 5-minute browser cooldown applies before joining again. No strikes apply to guests.'
        : 'A 5-minute account cooldown applies before rejoining the normal queue (+1 Strike recorded).'

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`rounded-xl border px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3 ${wrapperCls}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
          <Icon className={`w-4 h-4 ${isCalled ? 'animate-pulse' : ''}`} />
        </span>
        <div className="min-w-0">
          <div className="text-[13.5px] font-extrabold leading-snug">{title}</div>
          <p className="mt-0.5 text-[12.5px] opacity-90 leading-snug">{detail}</p>
        </div>
      </div>

      {onOpenQueue && (
        <button
          type="button"
          onClick={onOpenQueue}
          className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[12.5px] font-bold shrink-0 transition-colors ${
            isCalled
              ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
              : isSkipped
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-red-700 hover:bg-red-800 text-white'
          }`}
        >
          {isEvicted ? 'View Status' : 'Open Live Queue'}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}
