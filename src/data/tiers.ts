import type { TierName } from '@/types'

export const TIERS: { name: TierName; min: number }[] = [
  { name: 'Bronze', min: 0 },
  { name: 'Silver', min: 1000 },
  { name: 'Gold', min: 1500 },
  { name: 'Champion', min: 2500 },
]

export interface TierInfo {
  name: TierName
  next: TierName | null
  /** Lifetime points needed for the next tier, or null at the top tier. */
  nextAt: number | null
  remaining: number
  /** 0 to 100, measured as lifetime points / next threshold. */
  progress: number
}

/** Tier is always derived from lifetime points, never from the spendable balance. */
export function getTier(lifetimePoints: number): TierInfo {
  let index = 0
  TIERS.forEach((tier, i) => { if (lifetimePoints >= tier.min) index = i })
  const current = TIERS[index]
  const next = TIERS[index + 1] ?? null
  if (!next) return { name: current.name, next: null, nextAt: null, remaining: 0, progress: 100 }
  return {
    name: current.name,
    next: next.name,
    nextAt: next.min,
    remaining: next.min - lifetimePoints,
    progress: Math.min(100, Math.round((lifetimePoints / next.min) * 100)),
  }
}
