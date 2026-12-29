import { watchQueue } from './httpApi'
import {
  createScopeSubscription,
  getDemoSeedExports,
  initRuntime,
  runtimeApi,
  runtimeMode,
} from './runtime'

export { mockClockTools, DemoControl, demoAccounts, demoPasskeyHint, isDemoMode } from './runtime'
export { watchQueue, initRuntime, createScopeSubscription as subscribeScope, getDemoSeedExports }
export type {
  QueueSubscription,
  QueueTicket,
  GuestQueueTicket,
  RealtimeScope,
  Evidence,
  Challenge,
} from './contract'

export const mockMode = runtimeMode === 'mock'
export const api = runtimeApi
