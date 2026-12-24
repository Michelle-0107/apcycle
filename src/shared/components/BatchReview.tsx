import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { myt, units, kg } from '@/lib/format'
import { keys, type RecyclingBatch } from '@/types'
import { Panel, List, Action } from '@/shared/components/Controls'
import { OverlaySheet } from '@/shared/components/OverlaySheet'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { Pill } from '@/shared/components/Pill'
import { ItemLine } from '@/shared/components/ItemLine'
export function BatchReview({ batch: b, close }: { batch: RecyclingBatch; close: () => void }) {
  const { data, ask } = useWorkspace(),
    items = data.items.filter((i) => b.items.includes(i.id))
  const recyclerName =
    b.recyclerSnapshot?.name ||
    data.settings.recyclers.find((r) => r.id === b.recyclerId)?.name ||
    b.recyclerId
  return (
    <OverlaySheet close={close} title={b.id}>
      <Pill value={b.status} />
      <strong>
        {recyclerName} · {b.recyclerId}
      </strong>
      <List>
        {items.map((i) => (
          <div key={i.id}>
            <ItemLine item={i} />
            {kg(i.actualWeightKg!)}
          </div>
        ))}
      </List>
      <Panel title="Material recovery">
        {keys.map((k) => (
          <div className="flex justify-between py-1 capitalize" key={k}>
            {k.slice(0, -2)}
            <b>{kg(items.reduce((n, i) => n + units(i.materials![k]), 0) / 100)}</b>
          </div>
        ))}
        {items.map(
          (i) =>
            i.materials?.otherNote && (
              <p key={i.id}>
                {i.id} · {i.materials.otherNote}
              </p>
            ),
        )}
      </Panel>
      <img
        className="max-h-72 w-full rounded-xl object-contain"
        alt="Handover evidence"
        src={b.handoverPhoto}
      />
      <Panel title="Electronic receipt">
        <CopyIdButton id={b.receipt.id} />
        <p>
          {myt(b.receipt.createdAt)} MYT · {b.techId}
        </p>
        <Pill value={b.receipt.stamp} />
      </Panel>
      {data.me.role === 'ADMIN' && b.status === 'PENDING_ADMIN' && (
        <Action
          disabled={data.me.id === b.techId}
          onClick={() =>
            ask(
              'Confirm Recycle',
              'Finalize all items in ' + b.id + '? This cannot be undone.',
              async () => {
                await api.admin.confirm({ id: b.id })
                close()
              },
            )
          }
        >
          Confirm Recycle
        </Action>
      )}
    </OverlaySheet>
  )
}
