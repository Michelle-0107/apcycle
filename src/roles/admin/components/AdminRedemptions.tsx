import { useAppState } from '@/state/AppContext'
import { formatDate } from '@/lib/format'
import { Gift } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { Avatar } from '@/shared/components/Avatar'

export function AdminRedemptions({ notify }: { notify: (message: string) => void }) {
  const { data, claim, pending } = useAppState()
  const list = [...data.redemptions].sort((x, y) => y.createdAt.localeCompare(x.createdAt))
  return <Card className="mt-4 overflow-hidden [&>div:not(.admin-card-head)]:min-h-[76px] [&>div:not(.admin-card-head)]:py-[11px] [&>div:not(.admin-card-head)]:px-4 [&>div:not(.admin-card-head)]:flex [&>div:not(.admin-card-head)]:items-center [&>div:not(.admin-card-head)]:gap-[11px] [&>div:not(.admin-card-head)]:border-b [&>div:not(.admin-card-head)]:border-[var(--border)] max-[520px]:[&>div:not(.admin-card-head)]:items-start max-[520px]:[&>div:not(.admin-card-head)]:flex-wrap [&>div:not(.admin-card-head)_p]:flex-1 [&>div:not(.admin-card-head)_p]:flex [&>div:not(.admin-card-head)_p]:flex-col [&>div:not(.admin-card-head)_p]:gap-[3px] [&>div:not(.admin-card-head)_p]:m-0 max-[520px]:[&>div:not(.admin-card-head)_p]:min-w-[180px] [&>div:not(.admin-card-head)_strong]:text-[13px] [&>div:not(.admin-card-head)_p_span]:text-[var(--muted)] [&>div:not(.admin-card-head)_p_span]:text-[13px] [&>div:not(.admin-card-head)_small]:text-[#64748B] [&>div:not(.admin-card-head)_small]:text-[13px] [&>div:not(.admin-card-head)>div]:flex [&>div:not(.admin-card-head)>div]:gap-[6px] max-[520px]:[&>div:not(.admin-card-head)>div]:w-full"><div className="admin-card-head min-h-[61px] py-[14px] px-[17px] flex items-center justify-between gap-3 border-b border-[var(--border)] [&_h3]:text-[14px] [&_h3]:m-0 [&_h3]:mb-1 [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0"><div><h3>Recent redemptions</h3><p>Redemptions are confirmed instantly. Students show their code at the counter to claim.</p></div></div>
    {list.map((r) => <div key={r.id}><Avatar name={data.user.name} /><p><strong>{data.user.name}</strong><span>{r.rewardName} · {r.cost.toLocaleString()} points</span><small>{r.claimCode} · Redeemed {formatDate(r.createdAt)}</small></p><StatusBadge>{r.status}</StatusBadge><div>{r.status === 'Ready for Pickup' && <Button size="sm" variant="secondary" disabled={pending} onClick={async () => { await claim(r.id); notify(`${r.claimCode} marked as claimed`) }}>Mark claimed</Button>}</div></div>)}
    {!list.length && <div className="empty-state"><Gift size={28} /><strong>No redemptions yet</strong><span>New redemptions from students appear here instantly.</span></div>}
  </Card>
}
