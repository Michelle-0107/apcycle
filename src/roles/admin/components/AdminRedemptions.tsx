import { useAppState } from '../../../state/AppContext'
import { formatDate } from '../../../lib/format'
import { Gift } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { Avatar } from '../../../shared/components/Avatar'

export function AdminRedemptions({ notify }: { notify: (message: string) => void }) {
  const { data, claim, pending } = useAppState()
  const list = [...data.redemptions].sort((x, y) => y.createdAt.localeCompare(x.createdAt))
  return <Card className="redemption-queue"><div className="admin-card-head"><div><h3>Recent redemptions</h3><p>Redemptions are confirmed instantly. Students show their code at the counter to claim.</p></div></div>
    {list.map((r) => <div key={r.id}><Avatar name={data.user.name} /><p><strong>{data.user.name}</strong><span>{r.rewardName} · {r.cost.toLocaleString()} points</span><small>{r.claimCode} · Redeemed {formatDate(r.createdAt)}</small></p><StatusBadge>{r.status}</StatusBadge><div>{r.status === 'Ready for Pickup' && <Button size="sm" variant="secondary" disabled={pending} onClick={async () => { await claim(r.id); notify(`${r.claimCode} marked as claimed`) }}>Mark claimed</Button>}</div></div>)}
    {!list.length && <div className="empty-state"><Gift size={28} /><strong>No redemptions yet</strong><span>New redemptions from students appear here instantly.</span></div>}
  </Card>
}
