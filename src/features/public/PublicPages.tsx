import type { PublicBooth } from './booths'
import { PublicFooter, PublicTopbar } from './PublicChrome'
import { Landing } from './LandingSection'
import { Scanner } from './GuestScanner'
import { QueueTicket } from './GuestQueueTicket'

export type PublicView = 'landing' | 'scanner' | 'ticket'

export { PublicFooter } from './PublicChrome'

export function PublicPages({
  view,
  booth,
  onHome,
  onLogin,
  onScanner,
  onJoin,
  onLeave,
}: {
  view: PublicView
  booth: PublicBooth | null
  onHome: () => void
  onLogin: () => void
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
        onJoin={onScanner}
      />
      {view === 'scanner' ? (
        <Scanner onJoin={onJoin} onHome={onHome} />
      ) : view === 'ticket' && booth ? (
        <QueueTicket booth={booth} onLeave={onLeave} onHome={onHome} />
      ) : (
        <Landing />
      )}
      <PublicFooter />
    </div>
  )
}
