import { useState } from 'react'
import {
  Crown,
  Leaf,
  Medal,
  Trophy,
} from 'lucide-react'
import { Card } from '../../../shared/components/Card'
import { Avatar } from '../../../shared/components/Avatar'
import { PageHeading } from '../../../shared/components/PageHeading'
import { Tabs } from '../../../shared/components/Tabs'

export function LeaderboardScreen() {
  const [period, setPeriod] = useState('This Month')
  const [group, setGroup] = useState('All')
  const people = [['4', 'Irfan Hakim', 'Gold', '1,820', '13.2'], ['5', 'Siti Nur', 'Gold', '1,710', '11.8'], ['6', 'Jason Wong', 'Silver', '1,590', '10.4'], ['12', 'Michelle Lee', 'Silver', '1,240', '8.6'], ['13', 'Arjun Patel', 'Silver', '1,190', '8.1']]
  return <>
    <PageHeading title="Leaderboard" />
    <div className="leader-controls"><Tabs tabs={['This Month', 'All Time']} active={period} onChange={setPeriod} /><select value={group} onChange={(e) => setGroup(e.target.value)}><option>All</option><option>Students</option><option>Staff</option></select></div>
    <div className="podium">
      <Card className="podium-person second"><Avatar name="Nur Aina" /><Medal className="podium-medal" /><strong>Nur Aina</strong><span>2,320 pts</span><i>2</i></Card>
      <Card className="podium-person first"><span className="crown"><Crown /></span><Avatar name="Daniel Tan" /><Medal className="podium-medal" /><strong>Daniel Tan</strong><span>2,680 pts</span><i>1</i></Card>
      <Card className="podium-person third"><Avatar name="Chloe Ong" /><Medal className="podium-medal" /><strong>Chloe Ong</strong><span>2,150 pts</span><i>3</i></Card>
    </div>
    <Card className="rank-table"><div className="rank-head"><span>Rank</span><span>Member</span><span>Tier</span><span>Points</span><span>Recycled</span></div>{people.map(([rank, name, tier, points, kg]) => <div className={name === 'Michelle Lee' ? 'current-user' : ''} key={name}><strong>#{rank}</strong><span><Avatar name={name} small /><b>{name}</b>{name === 'Michelle Lee' && <small>You</small>}</span><span className={`tier-label ${tier.toLowerCase()}`}>{tier === 'Gold' && <Crown size={12} />}{tier}</span><b>{points}</b><span className="rank-recycled"><Leaf size={14} />{kg} kg</span></div>)}</Card>
    <div className="your-rank"><Trophy size={19} /><span>Your rank: <strong>#12</strong></span><small>You’re 90 points away from #11</small></div>
  </>
}
