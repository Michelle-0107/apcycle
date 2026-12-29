import type { OpsLedgerEntry } from '@/types'
import { units } from './format'

export function ledgerBalances(entries: readonly OpsLedgerEntry[], earned: number, stake: number) {
  const running = { STAFF_OPS_POINTS: units(earned), COLLECTOR_DEPOSIT_STAKE: units(stake) }
  // Stable sort preserves the source's posting order for simultaneous transactions.
  return [...entries].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).map((entry) => {
    const { dimension, debitAccount, amount } = entry
    const delta = debitAccount === dimension ? -units(amount) : units(amount)
    const after = running[dimension]
    const before = after - delta
    running[dimension] = before
    return { entry, delta: delta / 100, beforeBalance: before / 100, afterBalance: after / 100 }
  })
}
