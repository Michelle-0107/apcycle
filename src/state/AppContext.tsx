import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AppData, Redemption } from '../data/types'
import { getTier, type TierInfo } from '../data/tiers'
import * as api from '../services/mockApi'

interface AppContextValue {
  data: AppData
  tier: TierInfo
  unreadCount: number
  /** True while a write request is in flight. */
  pending: boolean
  redeem: (rewardId: string) => Promise<Redemption>
  markNotificationRead: (id: string) => Promise<void>
  markAllNotificationsRead: () => Promise<void>
  claim: (redemptionId: string) => Promise<void>
  resetDemo: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => api.getSnapshot())
  const [pending, setPending] = useState(false)

  useEffect(() => api.subscribe(setData), [])

  const run = useCallback(async <T,>(request: () => Promise<T>): Promise<T> => {
    setPending(true)
    try { return await request() } finally { setPending(false) }
  }, [])

  const redeem = useCallback((rewardId: string) => run(async () => {
    const result = await api.redeemReward(rewardId)
    setData(result.data)
    return result.redemption
  }), [run])

  const markNotificationRead = useCallback(async (id: string) => { setData(await api.markNotificationRead(id)) }, [])
  const markAllNotificationsRead = useCallback(async () => { setData(await api.markAllNotificationsRead()) }, [])
  const claim = useCallback((redemptionId: string) => run(async () => { setData(await api.claimRedemption(redemptionId)) }), [run])
  const resetDemo = useCallback(() => run(async () => { setData(await api.resetDemoData()) }), [run])

  const value = useMemo<AppContextValue>(() => ({
    data,
    tier: getTier(data.user.lifetimePoints),
    unreadCount: data.notifications.filter((n) => !n.read).length,
    pending,
    redeem,
    markNotificationRead,
    markAllNotificationsRead,
    claim,
    resetDemo,
  }), [data, pending, redeem, markNotificationRead, markAllNotificationsRead, claim, resetDemo])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useAppState must be used inside <AppProvider>')
  return ctx
}
