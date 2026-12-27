import { useEffect, useState } from 'react'
import { authoritativeNow, subscribeClock } from '@/lib/authoritativeClock'

export function useAuthoritativeNow(intervalMs = 1000) {
  const [now, setNow] = useState(authoritativeNow)
  useEffect(() => {
    const sync = () => setNow(authoritativeNow())
    sync()
    const stop = subscribeClock(sync)
    const timer = window.setInterval(sync, intervalMs)
    return () => {
      stop()
      window.clearInterval(timer)
    }
  }, [intervalMs])
  return now
}
