import type { PublicBooth } from './booths'
import { PublicFooter, PublicTopbar } from './PublicChrome'
import { LandingPage } from './LandingPage'
import { Scanner } from './GuestScanner'
import { QueueTicket } from './GuestQueueTicket'
import {
  GuestQueueTicketSkeleton,
  GuestScannerSkeleton,
  LandingPageSkeleton,
} from './skeletons'

export type PublicView = 'landing' | 'scanner' | 'ticket'

export function PublicPages({
  view,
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
      {loading ? (
        view === 'scanner' ? (
          <GuestScannerSkeleton />
        ) : view === 'ticket' ? (
          <GuestQueueTicketSkeleton />
        ) : (
          <LandingPageSkeleton />
        )
      ) : view === 'scanner' ? (
        <Scanner onJoin={onJoin} onHome={onHome} />
      ) : view === 'ticket' && booth ? (
        <QueueTicket onRegister={onCreateAccount} booth={booth} onLeave={onLeave} onHome={onHome} />
      ) : (
        <LandingPage onLogin={onLogin} onCreateAccount={onCreateAccount} onJoinQueue={onScanner} />
      )}
      <PublicFooter />
    </div>
  )
}
