export const QUEUE_COOLDOWN_MS = 300_000
const sampleToleranceMs = 5_000

// Zero means expired or absent. null means the countdown cannot be trusted.
// Keep rejoining blocked until the service reconciles an impossible deadline.
export function queueCooldownMs(until: string | undefined, now: number): number | null {
  if (until === undefined) return 0
  const remaining = Date.parse(until) - now
  if (!Number.isFinite(remaining) || remaining > QUEUE_COOLDOWN_MS + sampleToleranceMs) return null
  return Math.min(QUEUE_COOLDOWN_MS, Math.max(0, remaining))
}

export function formatQueueCooldown(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
