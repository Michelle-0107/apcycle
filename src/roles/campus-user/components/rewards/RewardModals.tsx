import type { Redemption, Reward } from '@/types'
import { Gift } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Modal } from '@/shared/components/Modal'
import { QRArt } from '@/shared/components/QRCode'
import { StatusBadge } from '@/shared/components/StatusBadge'

export function RedeemConfirmModal({
  selected,
  balance,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  selected: Reward | null
  balance: number
  pending: boolean
  error: string
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <Modal
      open={!!selected}
      title="Confirm redemption"
      onClose={onClose}
      actions={
        <>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={pending} disabled={pending} onClick={onConfirm}>
            {pending ? 'Redeeming' : 'Confirm redemption'}
          </Button>
        </>
      }
    >
      {selected && (
        <div className="redeem-confirm flex flex-col items-center text-center gap-[10px] [&>svg]:text-[var(--board)] [&>p]:m-0 [&>p]:text-[15px] [&>p]:leading-[1.5] [&>small]:text-[13px] [&>small]:text-[var(--muted)] [&>small]:leading-[1.45] [&_.field-error]:m-0">
          <Gift size={35} />
          <p>
            Redeem <strong>{selected.name}</strong> for{' '}
            <strong>{selected.cost.toLocaleString()} points</strong>?
          </p>
          <dl className="redeem-summary w-full grid grid-cols-2 mt-[6px] mb-0 mx-0 py-3 px-0 border-y border-[var(--border)] [&>div]:flex [&>div]:flex-col [&>div]:gap-[2px] [&>div+div]:border-l [&>div+div]:border-[var(--border)] [&_dt]:text-[13px] [&_dt]:text-[var(--muted)] [&_dd]:m-0 [&_dd]:text-[18px] [&_dd]:font-bold [&_dd]:text-[var(--solder)] [&_dd]:[font-variant-numeric:tabular-nums]">
            <div>
              <dt>Available now</dt>
              <dd>{balance.toLocaleString()}</dd>
            </div>
            <div>
              <dt>After redeeming</dt>
              <dd>{(balance - selected.cost).toLocaleString()}</dd>
            </div>
          </dl>
          <small>
            {selected.fulfillment === 'digital'
              ? `You’ll get a code to show at ${selected.claimLocation.toLowerCase()}.`
              : `You’ll get a code to collect it at the ${selected.claimLocation}.`}{' '}
            Your tier stays the same.
          </small>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  )
}

export function ClaimTicketModal({
  claim,
  onClose,
  onViewRedemptions,
}: {
  claim: Redemption | null
  onClose: () => void
  onViewRedemptions: () => void
}) {
  return (
    <Modal
      open={!!claim}
      title={claim?.fulfillment === 'digital' ? 'Your voucher is ready' : 'Your reward is ready'}
      onClose={onClose}
      actions={
        <>
          <Button variant="secondary" onClick={onViewRedemptions}>
            View my redemptions
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      {claim && (
        <div className="claim-ticket flex flex-col items-center text-center gap-2 [&>p]:m-0 [&>p]:text-[15px] [&>p]:leading-[1.5] [&>p]:text-[var(--text)] [&>p]:max-w-[34ch] [&>small]:text-[13px] [&>small]:text-[var(--muted)]">
          <StatusBadge>{claim.status}</StatusBadge>
          <div className="large-qr w-[200px] h-[200px] p-3 mt-[6px] mb-1 mx-0 border border-[var(--border)] rounded-[14px] shadow-none">
            <QRArt value={claim.claimCode} />
          </div>
          <strong className="claim-code text-[22px] font-extrabold tracking-[0.06em] text-[var(--solder)] [font-variant-numeric:tabular-nums]">
            {claim.claimCode}
          </strong>
          <p>
            <b>{claim.rewardName}</b>
          </p>
          <p>
            {claim.fulfillment === 'digital' ? (
              <>
                Show this code at <b>{claim.claimLocation.toLowerCase()}</b>. The cashier scans it
                and your RM10 is applied.
              </>
            ) : (
              <>
                Bring this code to the <b>{claim.claimLocation}</b> to collect your item.
              </>
            )}
          </p>
          <small>You can find this code any time under My Redemptions.</small>
        </div>
      )}
    </Modal>
  )
}
