import { loadDb } from '@/data/mockDb'
import { formatDemoMytInput, installDemoClock, parseDemoMytInput, subscribeDemoClock } from '@/lib/demoClock'
import type { ExportRecord } from '@/roles/admin/components/reportUtils'
import { RPT_DEMO_EXPORTS } from '@/roles/admin/components/reportDemoFixtures'
import type { ApcycleApi, QueueSubscription, RealtimeScope } from './contract'
import { reseedDemoAt } from '@/data/demoScenarios'
import { mockApi, mockJump } from './mockApi'
import { createMockSubscription } from './realtimeBus'

export const mockClockTools = {
  formatDemoMytInput, parseDemoMytInput, subscribeDemoClock, mockJump, reseedDemoAt,
}

export const runtimeMode: 'mock' | 'api' = 'mock'
export const runtimeApi: ApcycleApi = mockApi

export function initRuntime(): void {
  installDemoClock()
}

export function createScopeSubscription(scope: RealtimeScope): QueueSubscription {
  return createMockSubscription(scope)
}

export function getDemoSeedExports(): ExportRecord[] {
  return RPT_DEMO_EXPORTS.map((row) => ({ ...row }))
}

export { DemoControl } from '@/shared/components/DemoControl'
export { isDemoModeEnabled as isDemoMode } from '@/lib/demoClock'
export const demoPasskeyHint = 'Demo passkey: APCycle-Demo-2026'
export function demoAccounts() {
  return loadDb(Date.now())
    .accounts.filter(
      (a) => a.status !== 'INVITED' && ['C01', 'C02', 'T01', 'T02', 'A01', 'TP068419'].includes(a.id),
    )
    .map(({ id, name, accountCode }) => ({ id, name, accountCode }))
}
