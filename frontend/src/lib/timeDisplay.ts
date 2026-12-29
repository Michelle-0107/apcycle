import type { Account, BoothStatus, DigitalVoucher } from '@/types'

export function activeStrikeIds(account: Account, now: number) {
  const paused = account.strikesPaused || account.status === 'SUSPENDED'
  if (!paused && account.strikesExpireAt && now >= Date.parse(account.strikesExpireAt)) {
    return new Set<string>()
  }
  const active = new Set(account.strikes.filter(s => s.active).map(s => s.id))
  // Older responses only identify the size of the current rolling window.
  const missing = Math.max(0, (account.strikeCount ?? 0) - active.size)
  const recent = account.strikes.filter(s => s.active === undefined)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  for (const strike of recent.slice(0, missing)) active.add(strike.id)
  return active
}

export function acceptsCheckIn(booth: BoothStatus | null | undefined, now: number) {
  return booth?.status === 'OPEN' && booth.checkInOpen && now < Date.parse(booth.checkInUntil ?? '')
}

export function voucherStatus(voucher: DigitalVoucher, now: number) {
  return voucher.status === 'ACTIVE' && now < Date.parse(voucher.expiresAt) ? 'ACTIVE' : 'EXPIRED'
}
