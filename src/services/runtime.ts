import { installDemoClock } from '@/lib/demoClock'
import type { ExportRecord } from '@/roles/admin/components/reportUtils'
import { RPT_DEMO_EXPORTS } from '@/roles/admin/components/reportDemoFixtures'
import type { ApcycleApi, QueueSubscription, RealtimeScope } from './contract'
import { mockApi } from './mockApi'
import { createMockSubscription } from './realtimeBus'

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
