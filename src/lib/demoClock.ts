import { day, hour, monday } from './format'

const CLOCK_KEY = 'apcycle.demoClock'
export const DEMO_MODE_KEY = 'apcycle.demoMode'
const nativeNow = Date.now.bind(Date)

export function isDemoModeEnabled(): boolean {
  try {
    return localStorage.getItem(DEMO_MODE_KEY) === 'true'
  } catch {
    return false
  }
}

export interface DemoClockState {
  enabled: boolean
  baseMs: number
  startedAt: number
}

type Listener = () => void
const listeners = new Set<Listener>()
let installed = false

function readState(): DemoClockState {
  try {
    const raw = localStorage.getItem(CLOCK_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoClockState>
      if (
        typeof parsed.enabled === 'boolean' &&
        typeof parsed.baseMs === 'number' &&
        Number.isFinite(parsed.baseMs) &&
        typeof parsed.startedAt === 'number' &&
        Number.isFinite(parsed.startedAt)
      ) {
        return { enabled: parsed.enabled, baseMs: parsed.baseMs, startedAt: parsed.startedAt }
      }
    }
  } catch {
    // ignore storage errors
  }
  return { enabled: false, baseMs: nativeNow(), startedAt: nativeNow() }
}

function writeState(next: DemoClockState) {
  try {
    localStorage.setItem(CLOCK_KEY, JSON.stringify(next))
  } catch {
    // ignore storage errors
  }
  listeners.forEach((fn) => fn())
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('apcycle-clock'))
}

export function getRealNow() {
  return nativeNow()
}

export function getDemoClockState(): DemoClockState {
  return readState()
}

export function getVirtualNow(): number {
  const s = readState()
  if (!s.enabled) return nativeNow()
  return Math.round(s.baseMs + (nativeNow() - s.startedAt))
}

export function installDemoClock() {
  if (installed) return
  installed = true
  Date.now = () => getVirtualNow()
}

export function subscribeDemoClock(fn: Listener) {
  listeners.add(fn)
  const onStorage = (e: StorageEvent) => {
    if (e.key === CLOCK_KEY) fn()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', onStorage)
  }
}

export function setDemoEnabled(enabled: boolean) {
  const current = getVirtualNow()
  writeState({
    enabled,
    baseMs: enabled ? current : nativeNow(),
    startedAt: nativeNow(),
  })
}

export function advanceDemoClock(deltaMs: number) {
  const current = getVirtualNow()
  writeState({
    enabled: true,
    baseMs: current + deltaMs,
    startedAt: nativeNow(),
  })
}

export function setDemoTime(ms: number) {
  writeState({
    enabled: true,
    baseMs: ms,
    startedAt: nativeNow(),
  })
}

/**
 * Returns the next upcoming shift opening (Mon/Wed/Fri 09:00 or 15:00 MYT)
 * relative to a given slot start timestamp or the current virtual clock.
 */
export function getNextShiftOpenMs(slotStarts: string[] = []): number {
  const now = getVirtualNow()
  const futureSlots = slotStarts
    .map((s) => Date.parse(s))
    .filter((ms) => Number.isFinite(ms) && ms + 2 * hour > now)
    .sort((a, b) => a - b)
  if (futureSlots.length > 0) return futureSlots[0]

  const wk = monday(now)
  const offsets = [9, 15, 57, 63, 105, 111].map((h) => h * hour)
  for (let w = 0; w < 3; w++) {
    for (const off of offsets) {
      const candidate = wk + w * 7 * day + off
      if (candidate > now) return candidate
    }
  }
  return wk + 7 * day + 9 * hour
}

/**
 * Returns the Sunday 00:00 MYT roster lock timestamp for the upcoming week.
 */
export function getUpcomingSundayLockMs(): number {
  const now = getVirtualNow()
  const thisWeekMon = monday(now)
  const upcomingSun = thisWeekMon + 6 * day // Sunday 00:00 MYT before next Monday
  return now < upcomingSun ? upcomingSun : upcomingSun + 7 * day
}
