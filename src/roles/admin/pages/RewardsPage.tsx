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
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { Avatar } from '../../../shared/components/Avatar'
import { Modal } from '../../../shared/components/Modal'
import { Tabs } from '../../../shared/components/Tabs'
import { AdminHeading } from '../components/AdminHeading'
import { AdminRedemptions } from '../components/AdminRedemptions'

export function RewardsAdmin({ notify }: { notify: (message: string) => void }) {
  const [tab, setTab] = useState('Point Rules')
  const [confirmReset, setConfirmReset] = useState(false)
  const rules = [['Reusable', '30'], ['Repairable', '20'], ['Recyclable', '10'], ['Not Accepted', '0'], ['Per kg bonus', '5']]
  return <>
    <AdminHeading title="Rewards Management" description="Configure incentives, tiers, catalogue stock, and redemptions." />
    <Tabs tabs={['Point Rules', 'Tiers & Badges', 'Rewards Catalogue', 'Redemptions', 'Leaderboard']} active={tab} onChange={setTab} />
    {tab === 'Point Rules' && <Card className="reward-admin-table"><div className="admin-card-head"><div><h3>Points configuration</h3><p>Changes apply to future assessments only.</p></div><Button onClick={() => notify('Point rules saved')}>Save changes</Button></div>{rules.map(([name, points]) => <div key={name}><span className={`outcome-dot ${name.toLowerCase().replaceAll(' ', '-')}`} /><p><strong>{name}</strong><small>{name === 'Per kg bonus' ? 'Additional points per kilogram' : `Base points for ${name.toLowerCase()} items`}</small></p><label><input type="number" defaultValue={points} /><span>points</span></label></div>)}</Card>}
    {tab === 'Tiers & Badges' && <div className="tier-admin-grid">{[['Bronze', '0', Award], ['Silver', '750', Medal], ['Gold', '1,500', Trophy], ['Champion', '3,000', Crown]].map(([tier, points, icon]) => { const Icon = icon as typeof Award; return <Card key={String(tier)}><span className={String(tier).toLowerCase()}><Icon /></span><h3>{String(tier)}</h3><p>Minimum points</p><strong>{String(points)}</strong><Button size="sm" variant="secondary" icon={<Edit3 />}>Edit tier</Button></Card> })}</div>}
    {tab === 'Rewards Catalogue' && <Card className="admin-data-card"><div className="admin-card-head"><div><h3>Catalogue inventory</h3><p>4 active rewards</p></div><Button size="sm" icon={<Plus />}>Add reward</Button></div><div className="table-wrap"><table><thead><tr><th>Reward</th><th>Cost</th><th>Stock</th><th>Redeemed</th><th>Status</th><th>Actions</th></tr></thead><tbody>{[['APU Eco Tumbler', '500', '18', '42'], ['Recycled Cotton Tote', '350', '24', '31'], ['RM10 Cafeteria Voucher', '800', '8', '56'], ['Bamboo Tech Organizer', '1,500', '5', '12']].map((row) => <tr key={row[0]}><td><strong>{row[0]}</strong></td><td>{row[1]} pts</td><td>{row[2]}</td><td>{row[3]}</td><td><StatusBadge>Active</StatusBadge></td><td><div className="row-actions"><button><Edit3 /> Edit</button><button><ToggleRight /> Stock</button></div></td></tr>)}</tbody></table></div></Card>}
    {tab === 'Redemptions' && <AdminRedemptions notify={notify} />}
    {tab === 'Leaderboard' && <><div className="admin-leaderboard-head"><div><h3>Current monthly standings</h3><p>November 2025 · Resets in 18 days</p></div><Button variant="danger" onClick={() => setConfirmReset(true)}>Reset monthly leaderboard</Button></div><Card className="rank-table">{[['1', 'Daniel Tan', 'Champion', '2,680', '18.2'], ['2', 'Nur Aina', 'Gold', '2,320', '15.8'], ['3', 'Chloe Ong', 'Gold', '2,150', '14.3'], ['12', 'Michelle Lee', 'Silver', '1,240', '8.6']].map(([rank, name, tier, points, kg]) => <div key={name}><strong>#{rank}</strong><span><Avatar name={name} small /><b>{name}</b></span><span className={`tier-label ${tier.toLowerCase()}`}>{tier === 'Gold' && <Crown size={12} />}{tier}</span><b>{points}</b><span className="rank-recycled"><Leaf size={14} />{kg} kg</span></div>)}</Card></>}
    <Modal open={confirmReset} title="Reset monthly leaderboard?" onClose={() => setConfirmReset(false)} actions={<><Button variant="secondary" onClick={() => setConfirmReset(false)}>Cancel</Button><Button variant="danger" onClick={() => { notify('Monthly leaderboard reset'); setConfirmReset(false) }}>Reset leaderboard</Button></>}><div className="deactivate-copy"><AlertTriangle /><p>This archives the current standings and starts all monthly scores at zero. Lifetime points will not be affected.</p></div></Modal>
  </>
}
