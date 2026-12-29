import { booths, type PublicBooth } from './booths'
import { PublicFooter, PublicTopbar } from './PublicChrome'
import { LandingPage } from './LandingPage'
import { Scanner } from './GuestScanner'
import { LiveQueueBanner } from '@/shared/components/LiveQueueBanner'
import { QueueTicket, type useGuestTicket } from './GuestQueueTicket'
import {
  GuestQueueTicketSkeleton,
  GuestScannerSkeleton,
  LandingPageSkeleton,
} from './skeletons'

export type PublicView = 'landing' | 'scanner' | 'ticket'

export function PublicPages({
  view,
  observation,
  booth,
  loading = false,
  onHome,
  onLogin,
  onCreateAccount,
  onScanner,
  onJoin,
  onLeave,
}: {
  view: PublicView
  observation: ReturnType<typeof useGuestTicket>
  booth: PublicBooth | null
  loading?: boolean
  onHome: () => void
  onLogin: () => void
  onCreateAccount: () => void
  onScanner: () => void
  onJoin: (b: PublicBooth) => void
  onLeave: () => void
}) {
  return (
    <div className="public-site text-[#202830] bg-[#F2F6FB] min-h-[100dvh] flex flex-col">
      <PublicTopbar landing={view === 'landing'} onHome={onHome} onLogin={onLogin} />
      <LiveQueueBanner ticket={observation.ticket} roleLabel="guest"
        onOpenQueue={view === 'ticket' ? undefined : () => onJoin(booths[0])} />
      {(observation.offline || (observation.error && view !== 'ticket')) &&
        <p role="status">{observation.error || 'Queue connection lost. Checking for updates.'}</p>}
      {loading ? (
        view === 'scanner' ? (
          <GuestScannerSkeleton />
        ) : view === 'ticket' ? (
          <GuestQueueTicketSkeleton />
        ) : (
          <LandingPageSkeleton />
        )
      ) : view === 'scanner' ? (
        <Scanner observation={observation} onJoin={onJoin} onHome={onHome} />
      ) : view === 'ticket' && booth ? (
        <QueueTicket observation={observation} onRegister={onCreateAccount} booth={booth} onLeave={onLeave} onHome={onHome} />
      ) : (
        <LandingPage onLogin={onLogin} onCreateAccount={onCreateAccount} onJoinQueue={observation.ticket ? () => onJoin(booths[0]) : onScanner} />
      )}
      <PublicFooter />
    </div>
  )
}
