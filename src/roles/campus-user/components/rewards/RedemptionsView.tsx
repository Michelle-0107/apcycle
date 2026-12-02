import type { PointsEntry, Redemption } from '@/types'
import { formatDate, formatPoints } from '@/lib/format'
import { Gift, Leaf, QrCode } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'

export function RedemptionsView({
  redemptions,
  mobile,
  onShowClaim,
}: {
  redemptions: Redemption[]
  mobile: boolean
  onShowClaim: (redemption: Redemption) => void
}) {
  return (
    <Card className="activity-card max-[767px]:max-w-full max-[767px]:overflow-hidden">
      {redemptions.length ? (
        mobile ? (
          <ul className="redemption-list list-none m-0 p-0">
            {redemptions.map((r) => (
              <li
                key={r.id}
                className={`grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 items-center py-[14px] px-4 border-b border-[#EEF2F7] last:border-b-0 ${r.status !== 'Claimed' ? 'clickable cursor-pointer active:bg-[#F8FAFC]' : ''}`}
                role={r.status !== 'Claimed' ? 'button' : undefined}
                tabIndex={r.status !== 'Claimed' ? 0 : undefined}
                onClick={() => {
                  if (r.status !== 'Claimed') onShowClaim(r)
                }}
                onKeyDown={(e) => {
                  if (r.status !== 'Claimed' && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    onShowClaim(r)
                  }
                }}
              >
                <div className="rl-main min-w-0 flex flex-col gap-1">
                  <strong className="text-[14px] text-[#0F172A] overflow-hidden text-ellipsis whitespace-nowrap">
                    {r.rewardName}
                  </strong>
                  <small className="text-[12px] text-[#64748B]">
                    {r.claimCode} · {formatDate(r.createdAt)}
                  </small>
                </div>
                <div className="rl-side flex flex-col items-end gap-1 [&>*:last-child]:text-[11px] [&>*:last-child]:py-[2px] [&>*:last-child]:px-2 [&>*:last-child]:whitespace-nowrap">
                  <span className="rl-cost text-[14px] font-bold text-[#0F172A] whitespace-nowrap">
                    -{r.cost.toLocaleString()} pts
                  </span>
                  <StatusBadge>{r.status}</StatusBadge>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="table-wrap">
            <table className="redemptions-table w-full table-fixed [&_th:nth-child(1)]:w-[32%] [&_td:nth-child(1)]:w-[32%] [&_th:nth-child(2)]:w-[18%] [&_td:nth-child(2)]:w-[18%] [&_th:nth-child(3)]:w-[14%] [&_td:nth-child(3)]:w-[14%] [&_th:nth-child(4)]:w-[20%] [&_td:nth-child(4)]:w-[20%] [&_th:nth-child(5)]:w-[16%] [&_td:nth-child(5)]:w-[16%] [&_th:nth-child(5)]:text-right [&_td:nth-child(5)]:text-right">
              <thead>
                <tr>
                  <th>Reward</th>
                  <th>Redeemed</th>
                  <th>Points</th>
                  <th>Status</th>
                  <th className="col-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {redemptions.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.rewardName}</strong>
                      <small>{r.claimCode}</small>
                    </td>
                    <td>{formatDate(r.createdAt)}</td>
                    <td>{r.cost.toLocaleString()}</td>
                    <td>
                      <StatusBadge>{r.status}</StatusBadge>
                    </td>
                    <td className="redemption-action text-right whitespace-nowrap [&>*]:ml-auto">
                      {r.status !== 'Claimed' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<QrCode size={15} />}
                          onClick={() => onShowClaim(r)}
                        >
                          Show code
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="empty-state">
          <Gift size={28} />
          <strong>No redemptions yet</strong>
          <span>Rewards you redeem will show up here.</span>
        </div>
      )}
    </Card>
  )
}

export function PointsHistoryView({ entries }: { entries: PointsEntry[] }) {
  return (
    <Card className="points-history mt-5 overflow-hidden [&>div]:min-h-[65px] [&>div]:py-[10px] [&>div]:px-[17px] [&>div]:flex [&>div]:items-center [&>div]:gap-[13px] [&>div]:border-b [&>div]:border-[var(--border)] [&>div:last-child]:border-b-0 [&>div>span]:min-w-[46px] [&>div>span]:font-bold [&>div>span]:text-[14px] [&_.positive]:text-[var(--primary)] [&_.negative]:text-[var(--danger)] [&_p]:flex [&_p]:flex-1 [&_p]:flex-col [&_p]:gap-1 [&_p]:m-0 [&_strong]:text-[14px] [&_small]:text-[var(--muted)] [&_small]:text-[13px] [&_svg]:text-[#aab0ac]">
      {entries.map((entry) => (
        <div key={entry.id}>
          <span className={entry.delta >= 0 ? 'positive' : 'negative'}>
            {formatPoints(entry.delta)}
          </span>
          <p>
            <strong>{entry.description}</strong>
            <small>{formatDate(entry.createdAt)}</small>
          </p>
          <Leaf size={18} />
        </div>
      ))}
    </Card>
  )
}
