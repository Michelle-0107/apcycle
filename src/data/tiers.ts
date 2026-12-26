import type { TierName } from '@/types'

const TIERS: { name: TierName; min: number }[] = [
  { name: 'Bronze', min: 500 },
  { name: 'Silver', min: 1000 },
  { name: 'Gold', min: 3000 },
]

interface TierInfo {
  name: TierName | null
  next: TierName | null
  /** Lifetime points needed for the next tier, or null at the top tier. */
  nextAt: number | null
  remaining: number
  /** 0 to 100, measured as lifetime points / next threshold. */
  progress: number
}

/** Tier is always derived from lifetime points, never from the spendable balance. */
export function getTier(ecoPoints: number): TierInfo {
  let index = -1
  TIERS.forEach((tier, i) => {
    if (ecoPoints >= tier.min) index = i
  })
  const current = TIERS[index]
  const next = TIERS[index + 1] ?? null
  if (!next) return { name: current.name, next: null, nextAt: null, remaining: 0, progress: 100 }
  return {
    name: current?.name ?? null,
    next: next.name,
    nextAt: next.min,
    remaining: next.min - ecoPoints,
    progress: Math.min(100, Math.round((ecoPoints / next.min) * 100)),
  }
}

/** Pure display label helper unifying pre-Bronze (< 500 pts) naming. */
export function getTierLabel(ecoPoints: number): string {
  return getTier(ecoPoints).name ?? 'Starter'
}
