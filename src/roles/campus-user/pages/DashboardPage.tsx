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
    <div className="welcome-stack flex flex-col gap-4 mb-[25px] max-[767px]:gap-[14px] max-[767px]:mb-[18px]">
      <div className="welcome-row campus-welcome mb-0 max-[767px]:contents max-[767px]:text-left">
        <div className="welcome-greeting max-[767px]:order-1 max-[767px]:text-left"><h2 className="mt-1 max-[767px]:text-[22px] max-[767px]:mb-1 max-[767px]:text-left">{greeting}, Michelle 👋</h2></div>
        {!inQueue && <div className="welcome-actions flex gap-[10px] items-center flex-wrap max-[767px]:order-3 max-[767px]:grid max-[767px]:grid-cols-2 max-[767px]:gap-[10px] max-[767px]:w-full max-[380px]:grid-cols-1 max-[767px]:[&_.button]:w-full max-[767px]:[&_.button]:h-11 max-[767px]:[&_.button]:px-3 max-[767px]:[&_.button]:text-[14px]"><Button variant="secondary" className="qr-entry hover:border-[var(--board)]" icon={<QrCode size={17} />} onClick={showQr}>Show my QR</Button><Button icon={<Users size={17} />} onClick={startJoin}>Join the queue</Button></div>}
      </div>
      {inQueue && <div className="queue-banner w-full flex flex-col border border-[#BFDBFE] rounded-[10px] text-[14px] overflow-hidden max-[767px]:order-2 max-[767px]:mt-0 max-[767px]:mx-0 max-[767px]:mb-[14px]">
        <button className="queue-banner-main w-full min-h-[48px] m-0 py-3 px-4 flex items-center gap-[10px] border-0 bg-transparent text-left max-[767px]:py-[10px] max-[767px]:px-[13px] max-[767px]:items-start" onClick={() => navigate('My QR')}>
          <span className="live-dot w-2 h-2 rounded-full bg-[#31a443] shadow-[0_0_0_5px_rgba(49,164,67,0.13)] animate-[pulse-live_1.8s_infinite] flex-none max-[767px]:mt-[5px]" />
          <span className="flex flex-col gap-[3px] min-w-0">
            <span className="queue-banner-line1 flex items-baseline gap-2 flex-wrap [&_strong]:text-[18px] [&_strong]:font-bold [&_strong]:text-[var(--solder)] [&>span:not(.live-dot)]:text-[15px] [&>span:not(.live-dot)]:font-medium [&>span:not(.live-dot)]:text-[var(--muted)] max-[767px]:flex-row max-[767px]:flex-wrap max-[767px]:items-baseline max-[767px]:gap-x-2 max-[767px]:gap-y-[5px]"><strong>You’re #3 in the queue</strong><span>at Booth A, Block E</span></span>
            <small className="text-[var(--muted)] text-[14px] font-medium">About 6–8 min · 2 ahead of you</small>
          </span>
          <span className="queue-link ml-auto flex items-center gap-[3px] text-[14px] font-semibold whitespace-nowrap max-[767px]:self-center">View queue <ChevronRight size={16} /></span>
        </button>
        <div className="queue-banner-actions flex gap-[10px] py-3 px-4 border-t border-[#BFDBFE] bg-[#EFF6FF] max-[767px]:flex-col max-[767px]:py-[10px] max-[767px]:px-[13px] [&_.button]:flex-1 [&_.button]:w-full [&_.button]:h-[52px] [&_.button]:min-h-[52px] [&_.button]:text-[clamp(14px,3.8vw,16px)] [&_.button]:font-bold [&_.button]:rounded-[10px]"><Button variant="secondary" className="qr-entry hover:border-[var(--board)]" icon={<QrCode size={17} />} onClick={showQr}>Show my QR</Button><Button variant="danger" icon={<Users size={17} />} onClick={startLeave}>Leave queue</Button></div>
      </div>}
    </div>

    <section
      className="tier-strip relative overflow-hidden border-0 rounded-[var(--r-panel)] text-[#fff] mb-5 py-[22px] px-6 grid grid-cols-[auto_minmax(0,1.4fr)_auto_auto] items-center gap-y-5 gap-x-7 max-[1100px]:grid-cols-[auto_minmax(0,1fr)] max-[560px]:grid-cols-1 max-[560px]:p-[18px] max-[767px]:mb-[14px] before:content-[''] before:absolute before:inset-0 before:pointer-events-none before:opacity-50 before:[background-image:radial-gradient(rgba(255,255,255,0.12)_1px,transparent_1px)] before:[background-size:18px_18px] before:[mask-image:linear-gradient(90deg,transparent_35%,#000)] after:content-[''] after:absolute after:right-[-80px] after:top-[-100px] after:w-[320px] after:h-[320px] after:rounded-full after:[background:radial-gradient(circle,rgba(96,165,250,0.25),transparent_65%)] after:pointer-events-none [&>*]:relative [&>*]:z-[1]"
      aria-label="Your reward tier"
    >
      <div className="tier-strip-top">
        <span className={`tier-medal tier-medal--${tier.name.toLowerCase()} m-0 w-14 h-14 rounded-full grid place-items-center bg-[rgba(255,255,255,0.1)] text-[#E2E8F0] shadow-[0_0_0_1px_rgba(255,255,255,0.2)] border-0 [&_svg]:w-[26px] [&_svg]:h-[26px]`}><Medal size={26} /></span>
        <div className="tier-strip-main">
          <p className="m-0 mb-[10px] text-[16px] flex items-center flex-wrap gap-x-3 gap-y-2 !text-[#fff]">
            <span className="tier-headline">You’re a <strong className={`font-bold ${tier.name === 'Silver' ? 'inline-block py-[1px] px-[10px] rounded-full bg-[rgba(255,255,255,0.12)] border border-[rgba(255,255,255,0.22)] !text-[#fff]' : `tier-word tier-word--${tier.name.toLowerCase()} !text-[#fff]`}`}>{tier.name}</strong> recycler</span>
            <span className="tier-gain m-0 py-[2px] px-[10px] rounded-full text-[14px] font-semibold leading-[1.5] bg-[rgba(59,130,246,0.2)] text-[#BFDBFE] border border-[rgba(96,165,250,0.3)]">+60 points this month</span>
          </p>
          <div className="tier-strip-progress flex items-center gap-[14px]">
            <div className="tier-bar relative flex-1 min-w-0 flex items-center [&>.progress]:flex-1 [&>.progress]:h-2 [&>.progress]:rounded-full [&>.progress]:!bg-[rgba(255,255,255,0.15)] [&_.progress>span]:!bg-[linear-gradient(90deg,#94A3B8_0%,#CBD5E1_35%,#F59E0B_100%)] [&_.progress>span]:rounded-full">
              <ProgressBar value={tier.progress} />
              {tier.next && <span className="tier-bar-goal absolute right-[-4px] top-1/2 -translate-y-1/2 w-5 h-5 rounded-full grid place-items-center !bg-[#1E293B] !text-[#FBBF24] border !border-[rgba(251,191,36,0.5)] shadow-[0_0_0_2px_#fff,0_0_0_3px_#FDE68A]" title={`${tier.next} at ${tier.nextAt?.toLocaleString()} points`}><Crown size={11} /></span>}
            </div>
            <span className="ml-[10px] text-[14px] whitespace-nowrap text-[#CBD5E1] [&_b]:text-[#fff]"><b>{data.user.lifetimePoints.toLocaleString()}</b>{tier.nextAt ? ` / ${tier.nextAt.toLocaleString()} points` : ' points'}</span>
          </div>
          <small className="block mt-2 text-[14px] font-medium text-[#CBD5E1]">{tier.next ? <>{tier.remaining.toLocaleString()} points to <b className={`font-bold tier-word tier-word--${tier.next.toLowerCase()} ${tier.next === 'Gold' ? '!text-[#FBBF24]' : ''}`}>{tier.next}</b>, about {Math.max(1, Math.ceil(tier.remaining / 60))} more items.</> : 'You’ve reached the top tier. Thank you!'}</small>
        </div>
      </div>
        <div className="tier-strip-footer [&>.button]:bg-[rgba(255,255,255,0.1)] [&>.button]:text-[#fff] [&>.button]:border [&>.button]:border-[rgba(255,255,255,0.2)] [&>.button]:shadow-none [&>.button]:hover:bg-[rgba(255,255,255,0.2)]">
          <div className="tier-strip-badges pl-7 border-l border-[rgba(255,255,255,0.12)] max-[1100px]:col-start-2 max-[1100px]:pl-0 max-[1100px]:border-l-0 max-[560px]:col-auto">
            <p className="m-0 mb-2 text-[14px] text-[#CBD5E1]">Badges earned</p>
            <div className="flex gap-2">
              <span className="earned badge--leaf w-10 h-10 rounded-full grid place-items-center bg-[rgba(16,185,129,0.2)] text-[#6EE7B7] [&_svg]:w-4 [&_svg]:h-4" title="First drop-off"><Leaf /></span>
              <span className="earned badge--recycle w-10 h-10 rounded-full grid place-items-center bg-[rgba(14,165,233,0.2)] text-[#7DD3FC] [&_svg]:w-4 [&_svg]:h-4" title="10 items recycled"><Recycle /></span>
              <span className="earned badge--energy w-10 h-10 rounded-full grid place-items-center bg-[rgba(245,158,11,0.2)] text-[#FCD34D] [&_svg]:w-4 [&_svg]:h-4" title="Fast handover"><Zap /></span>
              <span className="w-10 h-10 rounded-full grid place-items-center bg-transparent border-[1.5px] border-dashed border-[rgba(255,255,255,0.25)] text-[#94A3B8] [&_svg]:w-4 [&_svg]:h-4" title="Reach Gold to unlock"><Crown /></span>
            </div>
          </div>
          <Button variant="secondary" onClick={() => navigate('Rewards')}>See rewards</Button>
        </div>
    </section>

    <div className="stats-grid stats-grid--three stats-bento grid-cols-3 max-[767px]:grid-cols-2 max-[767px]:gap-[10px] max-[767px]:mb-[14px] [&>.stat-card]:min-w-0 [&>.stat-card:nth-child(1)_small]:text-[#047857] [&>.stat-card:nth-child(2)_small]:text-[#1D4ED8] [&>.stat-card:nth-child(3)_small]:text-[#15803D] max-[767px]:[&>.stat-card:nth-child(2)]:order-[-1] max-[767px]:[&>.stat-card:nth-child(2)]:col-span-full max-[767px]:[&>.stat-card:nth-child(2)]:flex max-[767px]:[&>.stat-card:nth-child(2)]:flex-row max-[767px]:[&>.stat-card:nth-child(2)]:items-center max-[767px]:[&>.stat-card:nth-child(2)]:gap-[14px] max-[767px]:[&>.stat-card:nth-child(2)]:py-3 max-[767px]:[&>.stat-card:nth-child(2)]:px-4 max-[767px]:[&>.stat-card:nth-child(2)_.stat-icon]:w-10 max-[767px]:[&>.stat-card:nth-child(2)_.stat-icon]:h-10 max-[767px]:[&>.stat-card:nth-child(2)_.stat-icon]:flex-none max-[767px]:[&>.stat-card:nth-child(2)_.stat-icon]:m-0 max-[767px]:[&>.stat-card:nth-child(2)>div:last-child]:flex-1 max-[767px]:[&>.stat-card:nth-child(2)>div:last-child]:min-w-0 max-[767px]:[&>.stat-card:nth-child(2)>div:last-child]:grid max-[767px]:[&>.stat-card:nth-child(2)>div:last-child]:grid-cols-[minmax(0,1fr)_auto] max-[767px]:[&>.stat-card:nth-child(2)>div:last-child]:gap-x-2 max-[767px]:[&>.stat-card:nth-child(2)>div:last-child]:gap-y-[2px] max-[767px]:[&>.stat-card:nth-child(2)>div:last-child]:items-center max-[767px]:[&>.stat-card:nth-child(2)_strong]:col-start-1 max-[767px]:[&>.stat-card:nth-child(2)_strong]:row-start-1 max-[767px]:[&>.stat-card:nth-child(2)_strong]:text-[24px] max-[767px]:[&>.stat-card:nth-child(2)_strong]:font-bold max-[767px]:[&>.stat-card:nth-child(2)_strong]:leading-[1.15] max-[767px]:[&>.stat-card:nth-child(2)_strong]:m-0 max-[767px]:[&>.stat-card:nth-child(2)_small]:col-start-2 max-[767px]:[&>.stat-card:nth-child(2)_small]:row-start-1 max-[767px]:[&>.stat-card:nth-child(2)_small]:self-center max-[767px]:[&>.stat-card:nth-child(2)_small]:m-0 max-[767px]:[&>.stat-card:nth-child(2)_small]:py-[3px] max-[767px]:[&>.stat-card:nth-child(2)_small]:px-[10px] max-[767px]:[&>.stat-card:nth-child(2)_small]:rounded-full max-[767px]:[&>.stat-card:nth-child(2)_small]:bg-[#DBEAFE] max-[767px]:[&>.stat-card:nth-child(2)_small]:text-[13px] max-[767px]:[&>.stat-card:nth-child(2)_small]:font-semibold max-[767px]:[&>.stat-card:nth-child(2)_small]:whitespace-nowrap max-[767px]:[&>.stat-card:nth-child(2)_span]:col-span-full max-[767px]:[&>.stat-card:nth-child(2)_span]:row-start-2 max-[767px]:[&>.stat-card:nth-child(2)_span]:text-[14px] max-[767px]:[&>.stat-card:nth-child(2)_span]:text-[#64748B] max-[767px]:[&>.stat-card:nth-child(2)_span]:m-0 max-[767px]:[&>.stat-card:not(:nth-child(2))]:flex max-[767px]:[&>.stat-card:not(:nth-child(2))]:flex-row max-[767px]:[&>.stat-card:not(:nth-child(2))]:flex-nowrap max-[767px]:[&>.stat-card:not(:nth-child(2))]:items-center max-[767px]:[&>.stat-card:not(:nth-child(2))]:justify-start max-[767px]:[&>.stat-card:not(:nth-child(2))]:gap-[10px] max-[767px]:[&>.stat-card:not(:nth-child(2))]:p-3 max-[767px]:[&>.stat-card:not(:nth-child(2))]:text-left max-[767px]:[&>.stat-card:not(:nth-child(2))_.stat-icon]:flex-[0_0_40px] max-[767px]:[&>.stat-card:not(:nth-child(2))_.stat-icon]:w-10 max-[767px]:[&>.stat-card:not(:nth-child(2))_.stat-icon]:h-10 max-[767px]:[&>.stat-card:not(:nth-child(2))_.stat-icon]:m-0 max-[767px]:[&>.stat-card:not(:nth-child(2))_.stat-icon_svg]:w-5 max-[767px]:[&>.stat-card:not(:nth-child(2))_.stat-icon_svg]:h-5 max-[767px]:[&>.stat-card:not(:nth-child(2))>div:last-child]:flex max-[767px]:[&>.stat-card:not(:nth-child(2))>div:last-child]:flex-col max-[767px]:[&>.stat-card:not(:nth-child(2))>div:last-child]:items-start max-[767px]:[&>.stat-card:not(:nth-child(2))>div:last-child]:flex-1 max-[767px]:[&>.stat-card:not(:nth-child(2))>div:last-child]:min-w-0 max-[767px]:[&>.stat-card:not(:nth-child(2))>div:last-child]:gap-[2px] max-[767px]:[&>.stat-card:not(:nth-child(2))_strong]:text-[20px] max-[767px]:[&>.stat-card:not(:nth-child(2))_strong]:font-bold max-[767px]:[&>.stat-card:not(:nth-child(2))_strong]:leading-[1.15] max-[767px]:[&>.stat-card:not(:nth-child(2))_strong]:m-0 max-[767px]:[&>.stat-card:not(:nth-child(2))_span]:text-[14px] max-[767px]:[&>.stat-card:not(:nth-child(2))_span]:text-[#64748B] max-[767px]:[&>.stat-card:not(:nth-child(2))_span]:m-0 max-[767px]:[&>.stat-card:not(:nth-child(2))_small]:text-[13px] max-[767px]:[&>.stat-card:not(:nth-child(2))_small]:font-medium max-[767px]:[&>.stat-card:not(:nth-child(2))_small]:mt-[2px] max-[767px]:[&>.stat-card:not(:nth-child(2))_small]:mb-0 max-[767px]:[&>.stat-card:not(:nth-child(2))_small]:whitespace-nowrap max-[767px]:[&>.stat-card:not(:nth-child(2))_small]:overflow-hidden max-[767px]:[&>.stat-card:not(:nth-child(2))_small]:text-ellipsis max-[767px]:[&>.stat-card:not(:nth-child(2))_small]:max-w-full">
      <StatCard icon={<PackageCheck />} value="14 items" label="Total handed in" trend="3 still being checked" tone="items" />
      <StatCard icon={<Recycle />} value="8.6 kg" label="E-waste kept from landfill" trend="+1.3 kg this month" tone="waste" />
      <StatCard icon={<Leaf />} value="12.4 kg" label="CO₂ saved" trend="Like planting 1 tree" tone="carbon" />
    </div>

    <div className="campus-dashboard-grid grid grid-cols-1 gap-[17px] items-start max-[767px]:gap-3">
      <Card className="recent-list-card overflow-hidden">
        <div className="section-heading flex items-center justify-between gap-3 max-[767px]:py-[14px] max-[767px]:px-4 max-[767px]:items-center max-[767px]:[&>div:first-child]:min-w-0 max-[767px]:[&_p]:hidden max-[767px]:[&_.button]:flex-none max-[767px]:[&_.button]:h-8 max-[767px]:[&_.button]:px-[6px]"><div><h3 className="m-0">Recent items</h3></div><Button variant="ghost" size="sm" onClick={() => navigate('My Items')}>View all <ChevronRight size={16} /></Button></div>
        <div className="recent-list !pt-0 [&>button]:w-full [&>button]:min-h-[62px] [&>button]:py-[9px] [&>button]:px-[18px] [&>button]:border-0 [&>button]:border-t [&>button]:border-[#F1F5F9] [&>button]:first:border-t-0 [&>button]:!bg-[#fff] [&>button]:hover:!bg-[#F8FAFC] [&>button]:grid [&>button]:items-center [&>button]:grid-cols-[auto_1fr_auto_auto] [&>button]:gap-3 [&>button]:text-left [&>button]:text-[var(--text)] [&>button>span:nth-child(2)]:flex [&>button>span:nth-child(2)]:flex-col [&>button>span:nth-child(2)]:gap-1 [&_strong]:text-[14px] [&_small]:text-[13px] [&_small]:text-[var(--muted)] [&_small]:whitespace-nowrap [&_small]:overflow-hidden [&_small]:text-ellipsis [&>button>svg]:text-[#a3aaa6] [&_.item-icon]:w-[39px] [&_.item-icon]:h-[39px] [&_.item-icon]:grid [&_.item-icon]:place-items-center [&_.item-icon]:rounded-[10px] [&_.item-icon]:flex-none [&_.item-icon--good]:!bg-[#DCFCE7] [&_.item-icon--good]:!text-[#16A34A] [&_.item-icon--danger]:!bg-[#FEE2E2] [&_.item-icon--danger]:!text-[#DC2626] [&_.item-icon--progress]:!bg-[#DBEAFE] [&_.item-icon--progress]:!text-[#2563EB] max-[767px]:[&>button]:grid-cols-[auto_minmax(0,1fr)_auto] max-[767px]:[&>button]:py-3 max-[767px]:[&>button]:px-4 max-[767px]:[&>button]:min-h-[64px] max-[767px]:[&>button>svg]:hidden max-[767px]:[&_.status]:col-start-3 max-[767px]:[&_.status]:text-[12px] max-[767px]:[&_.status]:py-[3px] max-[767px]:[&_.status]:px-2 max-[767px]:[&_strong]:overflow-hidden max-[767px]:[&_strong]:text-ellipsis max-[767px]:[&_strong]:whitespace-nowrap max-[767px]:[&_.item-id]:hidden">{campusItems.map((item) => <button key={item.id} className={`row--${itemTone(item.status)}`} onClick={() => (openItem ? openItem(item.id) : navigate('My Items'))}><ItemIcon category={item.category} status={item.status} /><span><strong>{item.name}</strong><small><span className="item-id">{item.id} · </span>{item.date}</small></span><StatusBadge>{item.status}</StatusBadge><ChevronRight size={17} /></button>)}</div>
      </Card>
    </div>
  </>
}
