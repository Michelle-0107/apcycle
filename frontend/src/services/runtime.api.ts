import type { ExportRecord } from '@/roles/admin/components/reportUtils'
import type { ApcycleApi, QueueSubscription, RealtimeScope } from './contract'
import { createSseSubscription, httpApi } from './httpApi'

export const mockClockTools = undefined
export const runtimeMode: 'mock' | 'api' = 'api'
export const runtimeApi: ApcycleApi = httpApi

export function initRuntime(): void {
  // Production API builds never install virtual clock overrides.
}

export function createScopeSubscription(scope: RealtimeScope): QueueSubscription {
  return createSseSubscription(scope)
}

export function getDemoSeedExports(): ExportRecord[] {
  return []
}

export const DemoControl = () => null
export const isDemoMode = () => false
export const demoPasskeyHint = undefined
export const demoAccounts = () => []
