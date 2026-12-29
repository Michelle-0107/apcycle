import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { TONE_CLASSES, type Tone } from './uiHelpers'

export type { Tone }
export { TONE_CLASSES }

function inferTone(value: string): Tone {
  if (/Full|Closed|CLOSED|REJECT|Fireproof|BANNED|SUSPENDED|Overdue|Hazardous/i.test(value)) {
    return 'red'
  }
  if (/Bookable|ACTIVE|CONFIRMED|REUSED|RECYCLED|OPEN$|PAID|COMPLETED|COLLECTED/i.test(value)) {
    return 'emerald'
  }
  if (/PENDING|AWAITING|REQUESTED|TEMPORARILY|HANDOVER_SUBMITTED/i.test(value)) {
    return 'amber'
  }
  if (/INSPECTING|UNDER_REPAIR|SERVING|CLAIMED|JOINED/i.test(value)) {
    return 'blue'
  }
  return 'slate'
}

const PILL_LABELS: Record<string, string> = {
  HANDOVER_SUBMITTED: 'Awaiting Tech',
}

export function Pill({
  value,
  tone,
  icon: Icon,
  children,
  className = '',
}: {
  value?: string
  tone?: Tone
  icon?: LucideIcon
  children?: ReactNode
  className?: string
}) {
  const resolvedTone = tone ?? (value ? inferTone(value) : 'slate')
  const mappedLabel = value ? PILL_LABELS[value] : undefined
  const label = children ?? mappedLabel ?? (value ? value.toLowerCase().replaceAll('_', ' ') : null)
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 h-6 px-2 rounded-md border text-[12px] font-semibold leading-none whitespace-nowrap tabular-nums ${
        children === undefined && value && !mappedLabel ? 'capitalize ' : ''
      }${TONE_CLASSES[resolvedTone]} ${className}`}
    >
      {Icon && <Icon className="w-3 h-3 shrink-0" />}
      {label}
    </span>
  )
}
