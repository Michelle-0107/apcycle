import { useState } from 'react'
import {
  AlertTriangle,
  Award,
  Crown,
  Edit3,
  Leaf,
  Medal,
  Plus,
  ToggleRight,
  Trophy,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { Avatar } from '@/shared/components/Avatar'
import { Modal } from '@/shared/components/Modal'
import { Tabs } from '@/shared/components/Tabs'
import { PageHeading } from '@/shared/components/PageHeading'
import { AdminRedemptions } from '../components/AdminRedemptions'

export function RewardsAdmin({ notify }: { notify: (message: string) => void }) {
  const [tab, setTab] = useState('Point Rules')
  const [confirmReset, setConfirmReset] = useState(false)
  const rules = [['Reusable', '30'], ['Repairable', '20'], ['Recyclable', '10'], ['Not Accepted', '0'], ['Per kg bonus', '5']]
  const cardHeadCls =
    'admin-card-head min-h-[61px] py-[14px] px-[17px] flex items-center justify-between gap-3 border-b border-[var(--border)] [&_h3]:text-[14px] [&_h3]:m-0 [&_h3]:mb-1 [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0'
  const dotColor: Record<string, string> = {
    reusable: 'bg-[var(--primary)]',
    repairable: 'bg-[var(--warning)]',
    recyclable: 'bg-[var(--accent)]',
    'not-accepted': 'not-accepted bg-[var(--danger)]',
    'per-kg-bonus': 'bg-[var(--info)]',
  }
  const tierIconColor: Record<string, string> = {
    bronze: 'bg-[#f0f2f1]',
    silver: 'text-[#65707a] bg-[#e9edef]',
    gold: 'text-[#334155] bg-[#EEF2F7]',
    champion: 'text-[#1E40AF] bg-[#EEF2F7]',
  }
  const tierBadgeCls: Record<string, string> = {
    gold: 'text-[#B45309] bg-[#FEF3C7] border-[#FDE68A]',
    silver: 'text-[#475569] bg-[#F1F5F9] border-[#CBD5E1]',
    bronze: 'text-[#9A3412] bg-[#FFEDD5] border-[#FED7AA]',
    champion: 'text-[#0369A1] bg-[#E0F2FE] border-[#BAE6FD]',
  }
  return <>
    <PageHeading variant="admin" title="Rewards Management" description="Configure incentives, tiers, catalogue stock, and redemptions." />
    <Tabs tabs={['Point Rules', 'Tiers & Badges', 'Rewards Catalogue', 'Redemptions', 'Leaderboard']} active={tab} onChange={setTab} />
    {tab === 'Point Rules' && <Card className="reward-admin-table mt-4 overflow-hidden [&>div:not(.admin-card-head)]:min-h-[65px] [&>div:not(.admin-card-head)]:py-[10px] [&>div:not(.admin-card-head)]:px-[17px] [&>div:not(.admin-card-head)]:grid [&>div:not(.admin-card-head)]:grid-cols-[auto_minmax(0,1fr)_160px] max-[767px]:[&>div:not(.admin-card-head)]:grid-cols-[auto_minmax(0,1fr)] max-[767px]:[&>div:not(.admin-card-head)]:gap-y-2 max-[767px]:[&>div:not(.admin-card-head)_label]:col-start-2 max-[767px]:[&>div:not(.admin-card-head)_label]:justify-self-start [&>div:not(.admin-card-head)]:items-center [&>div:not(.admin-card-head)]:gap-[11px] [&>div:not(.admin-card-head)]:border-b [&>div:not(.admin-card-head)]:border-[var(--border)] [&_p]:flex [&_p]:flex-col [&_p]:gap-1 [&_p]:m-0 [&_strong]:text-[13px] [&_small]:text-[var(--muted)] [&_small]:text-[13px] [&_label]:h-9 [&_label]:grid [&_label]:grid-cols-[1fr_auto] [&_label]:items-center [&_label]:border [&_label]:border-[var(--border)] [&_label]:rounded-[7px] [&_label]:overflow-hidden [&_label_input]:w-full [&_label_input]:h-full [&_label_input]:px-2 [&_label_input]:border-0 [&_label_input]:text-[13px] [&_label_span]:px-2 [&_label_span]:text-[var(--muted)] [&_label_span]:text-[13px]"><div className={cardHeadCls}><div><h3>Points configuration</h3><p>Changes apply to future assessments only.</p></div><Button onClick={() => notify('Point rules saved')}>Save changes</Button></div>{rules.map(([name, points]) => { const slug = name.toLowerCase().replaceAll(' ', '-'); return <div key={name}><span className={`outcome-dot w-[10px] h-[10px] rounded-full ${dotColor[slug] || 'bg-[var(--muted)]'}`} /><p><strong>{name}</strong><small>{name === 'Per kg bonus' ? 'Additional points per kilogram' : `Base points for ${name.toLowerCase()} items`}</small></p><label><input type="number" defaultValue={points} /><span>points</span></label></div> })}</Card>}
    {tab === 'Tiers & Badges' && <div className="grid grid-cols-4 gap-[14px] mt-4 max-[1050px]:grid-cols-2 max-[520px]:grid-cols-1 [&_.card]:p-5 [&_.card]:text-center [&_h3]:text-[15px] [&_h3]:m-0 [&_h3]:mb-2 [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0 [&_strong]:block [&_strong]:text-[20px] [&_strong]:mt-[3px] [&_strong]:mb-[14px]">{[['Bronze', '0', Award], ['Silver', '750', Medal], ['Gold', '1,500', Trophy], ['Champion', '3,000', Crown]].map(([tier, points, icon]) => { const Icon = icon as typeof Award; return <Card key={String(tier)}><span className={`w-[52px] h-[52px] mx-auto mb-[11px] grid place-items-center rounded-full ${tierIconColor[String(tier).toLowerCase()] || 'bg-[#f0f2f1]'}`}><Icon /></span><h3>{String(tier)}</h3><p>Minimum points</p><strong>{String(points)}</strong><Button size="sm" variant="secondary" icon={<Edit3 />}>Edit tier</Button></Card> })}</div>}
    {tab === 'Rewards Catalogue' && <Card className="overflow-hidden"><div className={cardHeadCls}><div><h3>Catalogue inventory</h3><p>4 active rewards</p></div><Button size="sm" icon={<Plus />}>Add reward</Button></div><div className="table-wrap"><table><thead><tr><th>Reward</th><th>Cost</th><th>Stock</th><th>Redeemed</th><th>Status</th><th>Actions</th></tr></thead><tbody>{[['APU Eco Tumbler', '500', '18', '42'], ['Recycled Cotton Tote', '350', '24', '31'], ['RM10 Cafeteria Voucher', '800', '8', '56'], ['Bamboo Tech Organizer', '1,500', '5', '12']].map((row) => <tr key={row[0]}><td><strong>{row[0]}</strong></td><td>{row[1]} pts</td><td>{row[2]}</td><td>{row[3]}</td><td><StatusBadge>Active</StatusBadge></td><td><div className="flex gap-[5px] [&_button]:min-h-[31px] [&_button]:px-[7px] [&_button]:flex [&_button]:items-center [&_button]:gap-1 [&_button]:border [&_button]:border-[var(--border)] [&_button]:rounded-[6px] [&_button]:text-[#475569] [&_button]:bg-[#fff] [&_button]:text-[13px] [&_svg]:w-3"><button><Edit3 /> Edit</button><button><ToggleRight /> Stock</button></div></td></tr>)}</tbody></table></div></Card>}
    {tab === 'Redemptions' && <AdminRedemptions notify={notify} />}
    {tab === 'Leaderboard' && <><div className="flex items-center justify-between mt-[18px] mb-[11px] max-[520px]:items-stretch max-[520px]:flex-col max-[520px]:gap-[10px] [&_h3]:text-[15px] [&_h3]:m-0 [&_h3]:mb-1 [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0"><div><h3>Current monthly standings</h3><p>November 2025 · Resets in 18 days</p></div><Button variant="danger" onClick={() => setConfirmReset(true)}>Reset monthly leaderboard</Button></div><Card className="rank-table overflow-hidden [font-variant-numeric:proportional-nums] mb-4 [&>div]:grid [&>div]:grid-cols-[64px_minmax(180px,1fr)_110px_110px_110px] max-[767px]:[&>div]:grid-cols-[40px_minmax(0,1fr)_auto] [&>div]:items-center [&>div]:min-h-[58px] [&>div]:px-[18px] max-[767px]:[&>div]:px-4 max-[767px]:[&>div]:gap-2 [&>div]:border-t [&>div]:border-[var(--border)] [&>div:first-child]:border-t-0 [&>div]:text-[13px] [&>div>span:nth-child(2)]:flex [&>div>span:nth-child(2)]:items-center [&>div>span:nth-child(2)]:gap-[9px] max-[767px]:[&>div>span:nth-child(3)]:hidden max-[767px]:[&>div>span:nth-child(5)]:hidden [&>div>b]:text-[15px] [&>div>b]:text-[var(--solder)]">{[['1', 'Daniel Tan', 'Champion', '2,680', '18.2'], ['2', 'Nur Aina', 'Gold', '2,320', '15.8'], ['3', 'Chloe Ong', 'Gold', '2,150', '14.3'], ['12', 'Michelle Lee', 'Silver', '1,240', '8.6']].map(([rank, name, tier, points, kg]) => { const tierKey = tier.toLowerCase(); return <div key={name}><strong>#{rank}</strong><span><Avatar name={name} small /><b>{name}</b></span><span className={`tier-label ${tierKey} inline-flex items-center gap-1 w-fit py-[3px] px-[10px] rounded-full border border-transparent text-[13px] font-semibold [&_svg]:flex-none ${tierBadgeCls[tierKey] || ''}`}>{tier === 'Gold' && <Crown size={12} />}{tier}</span><b>{points}</b><span className="inline-flex items-center gap-[6px] font-semibold text-[var(--text)] [&_svg]:flex-none [&_svg]:text-[#16A34A] [&_svg]:stroke-[#16A34A]"><Leaf size={14} />{kg} kg</span></div> })}</Card></>}
    <Modal open={confirmReset} title="Reset monthly leaderboard?" onClose={() => setConfirmReset(false)} actions={<><Button variant="secondary" onClick={() => setConfirmReset(false)}>Cancel</Button><Button variant="danger" onClick={() => { notify('Monthly leaderboard reset'); setConfirmReset(false) }}>Reset leaderboard</Button></>}><div className="flex gap-3 text-[var(--danger)] [&_svg]:flex-none [&_p]:text-[var(--muted)] [&_p]:text-[14px] [&_p]:leading-[1.6] [&_p]:m-0"><AlertTriangle /><p>This archives the current standings and starts all monthly scores at zero. Lifetime points will not be affected.</p></div></Modal>
  </>
}
