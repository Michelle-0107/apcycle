import { type ISODateString, type Item, type Settings, type Settlement } from '@/types'

export const formatDate = (iso: ISODateString) =>
  new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

export const formatPoints = (n: number) =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString()}`

export function timeAgo(iso: ISODateString, now = Date.now()) {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return formatDate(iso)
}

export const units = (kg: number) => Math.round(kg * 100)
export const kg = (n: number) => n.toFixed(2) + ' kg'
export const rm = (n: number) => 'RM ' + n.toFixed(2)
export const myt = (date: string | number) =>
  new Date(date).toLocaleString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
export const hour = 3600000,
  day = 24 * hour
export const iso = (ms: number) => new Date(ms).toISOString()
export const midnight = (ms: number) => Math.floor((ms + 8 * hour) / day) * day - 8 * hour
export const monday = (ms: number) =>
  midnight(ms) - ((new Date(ms + 8 * hour).getUTCDay() + 6) % 7) * day

export const beforeBookingCutoff = (now: number, start: string) =>
  now < midnight(Date.parse(start)) - 60_000
export const claimLimit = (stake: number) => Math.min(3, Math.floor(stake / 25))
export const precise = (n: number) =>
  Number.isFinite(n) && n >= 0 && Number.isSafeInteger(units(n)) && units(n) / 100 === n

export function settlement(
  i: Pick<Item, 'actualWeightKg' | 'outcome' | 'donorUserId' | 'slaDueAt'>,
  s: Settings,
  at: string,
): Settlement {
  const done = !!i.outcome
  const onTime = !!i.slaDueAt && at <= i.slaDueAt
  const direct = i.outcome === 'DIRECT_REUSE',
    repaired = i.outcome === 'REPAIRED_TO_REUSE'
  const rate = direct ? s.eco.directReuse : repaired ? s.eco.repairedToReuse : s.eco.recycled
  const points =
    done && i.donorUserId !== null ? Math.max(1, Math.round(i.actualWeightKg! * rate)) : 0
  return {
    slaEvaluated: done,
    slaOutcome: done ? (onTime ? 'ON_TIME' : 'OVERDUE') : null,
    disposedAt: done ? at : null,
    settledEcoPoints: points,
    settledRewardPoints: points,
    settledOpsPoints: done && onTime ? s.tech[direct ? 1 : repaired ? 0 : 2] : 0,
  }
}
