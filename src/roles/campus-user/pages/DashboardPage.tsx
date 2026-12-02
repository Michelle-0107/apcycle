import { useAppState } from '@/state/AppContext'
import {
  ChevronRight,
  Crown,
  Leaf,
  Medal,
  PackageCheck,
  QrCode,
  Recycle,
  Users,
  Zap,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { ProgressBar } from '@/shared/components/ProgressBar'
import { StatCard } from '@/shared/components/StatCard'
import type { CampusPage } from '@/types'
import { campusItems } from '../data'
import { itemTone } from '@/lib/itemTone'
import { ItemIcon } from '@/shared/components/ItemIcon'

export function CampusDashboard({ navigate, inQueue, startJoin, startLeave, showQr, openItem }: { navigate: (page: CampusPage) => void; inQueue: boolean; startJoin: () => void; startLeave: () => void; showQr: () => void; openItem?: (id: string) => void }) {
  const { data, tier } = useAppState()
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return <>
    <div className="welcome-stack">
      <div className="welcome-row campus-welcome">
        <div className="welcome-greeting"><h2>{greeting}, Michelle 👋</h2></div>
        {!inQueue && <div className="welcome-actions"><Button variant="secondary" className="qr-entry hover:border-[var(--board)]" icon={<QrCode size={17} />} onClick={showQr}>Show my QR</Button><Button icon={<Users size={17} />} onClick={startJoin}>Join the queue</Button></div>}
      </div>
      {inQueue && <div className="queue-banner">
        <button className="queue-banner-main" onClick={() => navigate('My QR')}>
          <span className="live-dot" />
          <span className="flex flex-col gap-[3px] min-w-0">
            <span className="queue-banner-line1"><strong>You’re #3 in the queue</strong><span>at Booth A, Block E</span></span>
            <small className="text-[var(--muted)] text-[14px] font-medium">About 6–8 min · 2 ahead of you</small>
          </span>
          <span className="queue-link">View queue <ChevronRight size={16} /></span>
        </button>
        <div className="queue-banner-actions"><Button variant="secondary" className="qr-entry hover:border-[var(--board)]" icon={<QrCode size={17} />} onClick={showQr}>Show my QR</Button><Button variant="danger" icon={<Users size={17} />} onClick={startLeave}>Leave queue</Button></div>
      </div>}
    </div>

    <section className="tier-strip" aria-label="Your reward tier">
      <div className="tier-strip-top">
        <span className={`tier-medal tier-medal--${tier.name.toLowerCase()}`}><Medal size={26} /></span>
        <div className="tier-strip-main">
          <p><span className="tier-headline">You’re a <strong className={`font-bold tier-word tier-word--${tier.name.toLowerCase()}`}>{tier.name}</strong> recycler</span> <span className="tier-gain">+60 points this month</span></p>
          <div className="tier-strip-progress"><div className="tier-bar relative flex-1 min-w-0 flex items-center [&>.progress]:flex-1"><ProgressBar value={tier.progress} />{tier.next && <span className="tier-bar-goal absolute right-[-4px] top-1/2 -translate-y-1/2 w-5 h-5 rounded-full grid place-items-center bg-[#FEF3C7] text-[#B45309] shadow-[0_0_0_2px_#fff,0_0_0_3px_#FDE68A]" title={`${tier.next} at ${tier.nextAt?.toLocaleString()} points`}><Crown size={11} /></span>}</div><span className="ml-[10px]"><b>{data.user.lifetimePoints.toLocaleString()}</b>{tier.nextAt ? ` / ${tier.nextAt.toLocaleString()} points` : ' points'}</span></div>
          <small className="font-medium">{tier.next ? <>{tier.remaining.toLocaleString()} points to <b className={`font-bold tier-word tier-word--${tier.next.toLowerCase()}`}>{tier.next}</b>, about {Math.max(1, Math.ceil(tier.remaining / 60))} more items.</> : 'You’ve reached the top tier. Thank you!'}</small>
        </div>
      </div>
        <div className="tier-strip-footer">
          <div className="tier-strip-badges">
            <p>Badges earned</p>
            <div>
              <span className="earned badge--leaf" title="First drop-off"><Leaf /></span>
              <span className="earned badge--recycle" title="10 items recycled"><Recycle /></span>
              <span className="earned badge--energy" title="Fast handover"><Zap /></span>
              <span title="Reach Gold to unlock"><Crown /></span>
            </div>
          </div>
          <Button variant="secondary" onClick={() => navigate('Rewards')}>See rewards</Button>
        </div>
    </section>

    <div className="stats-grid stats-grid--three stats-bento [&>.stat-card:nth-child(1)_small]:text-[#047857] [&>.stat-card:nth-child(2)_small]:text-[#1D4ED8] [&>.stat-card:nth-child(3)_small]:text-[#15803D]">
      <StatCard icon={<PackageCheck />} value="14 items" label="Total handed in" trend="3 still being checked" tone="items" />
      <StatCard icon={<Recycle />} value="8.6 kg" label="E-waste kept from landfill" trend="+1.3 kg this month" tone="waste" />
      <StatCard icon={<Leaf />} value="12.4 kg" label="CO₂ saved" trend="Like planting 1 tree" tone="carbon" />
    </div>

    <div className="campus-dashboard-grid">
      <Card className="recent-list-card">
        <div className="section-heading"><div><h3 className="m-0">Recent items</h3></div><Button variant="ghost" size="sm" onClick={() => navigate('My Items')}>View all <ChevronRight size={16} /></Button></div>
        <div className="recent-list">{campusItems.map((item) => <button key={item.id} className={`row--${itemTone(item.status)}`} onClick={() => (openItem ? openItem(item.id) : navigate('My Items'))}><ItemIcon category={item.category} status={item.status} /><span><strong>{item.name}</strong><small><span className="item-id">{item.id} · </span>{item.date}</small></span><StatusBadge>{item.status}</StatusBadge><ChevronRight size={17} /></button>)}</div>
      </Card>
    </div>
  </>
}
