import { httpApi, watchQueue } from './httpApi'
import { createScopeSubscription, getDemoSeedExports, initRuntime, runtimeApi, runtimeMode } from './runtime'

const rawDataMode = import.meta.env.VITE_DATA_MODE as string | undefined
if (
  rawDataMode !== undefined &&
  rawDataMode !== '' &&
  rawDataMode !== 'mock' &&
  rawDataMode !== 'api'
) {
  throw new Error(`Invalid VITE_DATA_MODE "${String(rawDataMode)}". Expected "mock" or "api".`)
}

export { watchQueue, initRuntime, createScopeSubscription as subscribeScope, getDemoSeedExports }
export type {
  QueueSubscription,
  QueueTicket,
  GuestQueueTicket,
  RealtimeScope,
  Evidence,
  Challenge,
} from './contract'

export const mockMode =
  rawDataMode === undefined || rawDataMode === '' ? runtimeMode === 'mock' : rawDataMode === 'mock'
export const api = mockMode ? runtimeApi : httpApi
