import type { Dashboard } from '@/types'
import { day, hour, midnight } from './format'

// Only successful HTTP projections supply samples. In mock mode Date.now is virtual.
let anchor: { time: number; received: number } | undefined
const listeners = new Set<() => void>()

export function syncServerTime(iso: string) {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return
  anchor = { time, received: performance.now() }
  for (const notify of listeners) notify()
}

export function authoritativeNow() {
  return anchor ? anchor.time + Math.floor(performance.now() - anchor.received) : Date.now()
}

export function subscribeClock(notify: () => void) {
  listeners.add(notify)
  window.addEventListener('apcycle-clock', notify)
  return () => {
    listeners.delete(notify)
    window.removeEventListener('apcycle-clock', notify)
  }
}

// One wake-up for the next boundary. No recurring dashboard polling while SSE is healthy.
export function nextDashboardDeadline(data: Dashboard, now: number) {
  const tomorrow = midnight(now) + day
  let next = tomorrow
  function include(ms: number) {
    if (ms > now && ms < next) next = ms
  }
  include(tomorrow - 60000)
  include(Date.parse(data.me.strikesExpireAt ?? ''))
  for (const a of data.accounts) include(Date.parse(a.strikesExpireAt ?? ''))
  for (const v of data.vouchers) if (v.status === 'ACTIVE') include(Date.parse(v.expiresAt))
  for (const t of data.tickets) include(Date.parse(t.cooldownUntil ?? ''))
  for (const i of data.items) if (!i.slaEvaluated && i.slaDueAt) include(Date.parse(i.slaDueAt) + 1)
  for (const s of data.slots) {
    const start = Date.parse(s.start)
    if (s.status === 'CLAIMED') include(start - hour / 2)
    if (s.status === 'CLAIMED' || s.status === 'CONFIRMED') include(start + hour / 4)
    if (s.status === 'OPEN' || s.status === 'PAUSED') include(start + 2 * hour)
  }
  return next
}
