import { type SizeTier } from '@/types'

export const SIZE_TIER_SHORT_LABELS: Record<SizeTier, string> = {
  SMALL: 'Small',
  MEDIUM: 'Medium',
  LARGE: 'Large',
}

export const SIZE_TIER_LABELS: Record<SizeTier, string> = {
  SMALL: 'Small · ≤ 10 × 10 cm',
  MEDIUM: 'Medium · ≤ 30 × 30 cm',
  LARGE: 'Large · > 30 × 30 cm',
}

export const SIZE_TIER_OPTIONS: { value: SizeTier; label: string }[] = [
  { value: 'SMALL', label: SIZE_TIER_LABELS.SMALL },
  { value: 'MEDIUM', label: SIZE_TIER_LABELS.MEDIUM },
  { value: 'LARGE', label: SIZE_TIER_LABELS.LARGE },
]
