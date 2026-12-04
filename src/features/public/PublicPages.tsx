import type { PublicBooth } from './booths'
import { PublicFooter, PublicTopbar } from './PublicChrome'
import { LandingPage } from './LandingPage'
import { Scanner } from './GuestScanner'
import { QueueTicket } from './GuestQueueTicket'

export type PublicView = 'landing' | 'scanner' | 'ticket'

export function PublicPages({
  view,
  booth,
  onHome,
  onLogin,
  onCreateAccount,
  onScanner,
  onJoin,
  onLeave,
}: {
  view: PublicView
  booth: PublicBooth | null
  onHome: () => void
  onLogin: () => void
  onCreateAccount: () => void
  onScanner: () => void
  onJoin: (b: PublicBooth) => void
  onLeave: () => void
}) {
  return (
    <div className="public-site text-[#202830] bg-[#F2F6FB] min-h-[100dvh] flex flex-col">
      <PublicTopbar
        landing={view === 'landing'}
        onHome={onHome}
        onLogin={onLogin}
      />
      {view === 'scanner' ? (
        <Scanner onJoin={onJoin} onHome={onHome} />
      ) : view === 'ticket' && booth ? (
        <QueueTicket booth={booth} onLeave={onLeave} onHome={onHome} />
      ) : (
        <LandingPage onLogin={onLogin} onCreateAccount={onCreateAccount} onJoinQueue={onScanner} />
      )}
      <PublicFooter />
    </div>
  )
}
