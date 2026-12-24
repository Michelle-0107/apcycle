import { type Item } from '@/types'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { Pill } from '@/shared/components/Pill'
export function ItemLine({ item: i }: { item: Item }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-3">
      <img
        alt={i.model}
        src={i.photo}
        className="h-12 w-16 rounded-lg bg-slate-100 object-contain"
      />
      <span className="grid gap-1">
        <strong className="break-all">{i.model}</strong>
        <CopyIdButton id={i.id} />
      </span>
      <Pill value={i.isHazardous ? 'Fireproof Box' : 'Normal Box'} />
    </span>
  )
}
