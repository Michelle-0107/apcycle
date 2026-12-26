import type { QueueSubscription, RealtimeScope } from './contract'

export interface RealtimeInvalidation {
  topic: RealtimeScope['topic']
  formId?: string
}

const listeners = new Set<(event: RealtimeInvalidation) => void>()
const CHANNEL_NAME = 'apcycle.realtime.v3'

let sharedChannel: BroadcastChannel | null = null

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel !== 'function') return null
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CHANNEL_NAME)
      sharedChannel.onmessage = (msg: MessageEvent<RealtimeInvalidation>) => {
        if (msg?.data && typeof msg.data.topic === 'string') {
          for (const listener of listeners) listener(msg.data)
        }
      }
    } catch {
      sharedChannel = null
    }
  }
  return sharedChannel
}

export function publishMockInvalidation(events: RealtimeInvalidation[]) {
  const channel = getChannel()
  for (const event of events) {
    for (const listener of listeners) listener(event)
    try {
      channel?.postMessage(event)
    } catch {
      // ignore closed/unavailable channel
    }
  }
}

function matchesScope(scope: RealtimeScope, event: RealtimeInvalidation): boolean {
  if (scope.topic === 'pending-photo') {
    return (
      (event.topic === 'pending-photo' && (!event.formId || event.formId === scope.formId)) ||
      event.topic === 'dashboard'
    )
  }
  return event.topic === scope.topic || event.topic === 'dashboard'
}

export function createMockSubscription(scope: RealtimeScope): QueueSubscription {
  return (refresh, disconnected, connected) => {
    getChannel()
    const onEvent = (event: RealtimeInvalidation) => {
      if (matchesScope(scope, event)) refresh()
    }
    listeners.add(onEvent)

    const onWindowSync = () => refresh()
    const onOffline = () => disconnected()
    const onOnline = () => connected()

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onWindowSync)
      window.addEventListener('apcycle-clock', onWindowSync)
      window.addEventListener('apcycle-demo', onWindowSync)
      window.addEventListener('offline', onOffline)
      window.addEventListener('online', onOnline)
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      disconnected()
    } else {
      connected()
    }

    return () => {
      listeners.delete(onEvent)
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onWindowSync)
        window.removeEventListener('apcycle-clock', onWindowSync)
        window.removeEventListener('apcycle-demo', onWindowSync)
        window.removeEventListener('offline', onOffline)
        window.removeEventListener('online', onOnline)
      }
    }
  }
}
