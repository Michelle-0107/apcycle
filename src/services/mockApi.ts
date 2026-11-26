/**
 * Mock service layer backed by localStorage.
 *
 * Every function is async and returns plain data, matching what an HTTP client
 * would do. To connect a real backend, keep these signatures and swap the bodies
 * for fetch calls (e.g. GET /me/state, POST /rewards/:id/redeem).
 */
import type { AppData, AppNotification, PointsEntry, Redemption } from '../data/types'
import { createSeedData, SCHEMA_VERSION } from '../data/seed'

const STORAGE_KEY = 'apcycle.demo.state'
const LATENCY_MS = 300

export type ApiErrorCode = 'NOT_FOUND' | 'OUT_OF_STOCK' | 'INSUFFICIENT_POINTS'

export class ApiError extends Error {
  code: ApiErrorCode
  constructor(code: ApiErrorCode, message: string) {
    super(message)
    this.code = code
    this.name = 'ApiError'
  }
}

const wait = (ms = LATENCY_MS) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

function write(data: AppData) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)) } catch { /* storage full or blocked: keep working in memory */ }
}

function read(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppData
      if (parsed && parsed.schemaVersion === SCHEMA_VERSION) return parsed
    }
  } catch { /* corrupted value: fall through to a fresh seed */ }
  const seed = createSeedData()
  write(seed)
  return seed
}

/** Next sequential ID such as RDM-00482, based on the highest existing one. */
function nextId(prefix: string, existing: { id: string }[]) {
  const max = existing.reduce((m, { id }) => {
    const n = Number(id.replace(`${prefix}-`, ''))
    return Number.isFinite(n) && n > m ? n : m
  }, 0)
  return `${prefix}-${String(max + 1).padStart(5, '0')}`
}

/** Synchronous read for the first render, so the UI never flashes empty. */
export function getSnapshot(): AppData {
  return clone(read())
}

export async function fetchState(): Promise<AppData> {
  await wait(120)
  return clone(read())
}

export async function redeemReward(rewardId: string): Promise<{ data: AppData; redemption: Redemption }> {
  await wait()
  const data = read()
  const reward = data.rewards.find((r) => r.id === rewardId)
  if (!reward) throw new ApiError('NOT_FOUND', 'This reward is no longer available.')
  if (reward.stock <= 0) throw new ApiError('OUT_OF_STOCK', `${reward.name} is out of stock.`)
  if (data.user.availablePoints < reward.cost) {
    throw new ApiError('INSUFFICIENT_POINTS', `You need ${(reward.cost - data.user.availablePoints).toLocaleString()} more points for ${reward.name}.`)
  }

  const createdAt = new Date().toISOString()
  const id = nextId('RDM', data.redemptions)
  const redemption: Redemption = {
    id,
    userId: data.user.id,
    rewardId: reward.id,
    rewardName: reward.name,
    cost: reward.cost,
    fulfillment: reward.fulfillment,
    claimLocation: reward.claimLocation,
    claimCode: id,
    // No approval step: the reward is ready the moment it is redeemed.
    status: reward.fulfillment === 'digital' ? 'Ready to Use' : 'Ready for Pickup',
    createdAt,
  }
  const entry: PointsEntry = {
    id: nextId('PTS', data.pointsHistory),
    userId: data.user.id,
    kind: 'redeem',
    delta: -reward.cost,
    description: `Redeemed ${reward.name}`,
    createdAt,
    referenceId: redemption.id,
  }
  const notification: AppNotification = {
    id: nextId('NTF', data.notifications),
    userId: data.user.id,
    type: 'rewards',
    severity: 'info',
    title: reward.fulfillment === 'digital' ? 'Your voucher is ready to use' : 'Your reward is ready for pickup',
    body: reward.fulfillment === 'digital'
      ? `Show code ${redemption.claimCode} at ${reward.claimLocation.toLowerCase()} to use your ${reward.name}.`
      : `Collect your ${reward.name} at the ${reward.claimLocation} with code ${redemption.claimCode}.`,
    createdAt,
    read: false,
  }

  // Lifetime points are deliberately untouched: spending never lowers a tier.
  data.user.availablePoints -= reward.cost
  reward.stock -= 1
  data.redemptions.unshift(redemption)
  data.pointsHistory.unshift(entry)
  data.notifications.unshift(notification)
  write(data)
  return { data: clone(data), redemption: clone(redemption) }
}

export async function markNotificationRead(id: string): Promise<AppData> {
  await wait(80)
  const data = read()
  const n = data.notifications.find((x) => x.id === id)
  if (n) n.read = true
  write(data)
  return clone(data)
}

export async function markAllNotificationsRead(): Promise<AppData> {
  await wait(80)
  const data = read()
  data.notifications.forEach((n) => { n.read = true })
  write(data)
  return clone(data)
}

/** Staff side: called after scanning or typing the code at the counter or cafeteria. */
export async function claimRedemption(id: string): Promise<AppData> {
  await wait()
  const data = read()
  const r = data.redemptions.find((x) => x.id === id || x.claimCode === id)
  if (!r) throw new ApiError('NOT_FOUND', 'No reward matches this code.')
  if (r.status !== 'Claimed') { r.status = 'Claimed'; r.claimedAt = new Date().toISOString() }
  write(data)
  return clone(data)
}

/** Demo only: restore the seed state. A real backend would not expose this. */
export async function resetDemoData(): Promise<AppData> {
  await wait(150)
  const seed = createSeedData()
  write(seed)
  return clone(seed)
}

/** Keeps several open tabs in sync while teammates test. */
export function subscribe(onChange: (data: AppData) => void): () => void {
  const handler = (event: StorageEvent) => { if (event.key === STORAGE_KEY) onChange(getSnapshot()) }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}
