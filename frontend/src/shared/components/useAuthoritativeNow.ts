import { useEffect, useState } from 'react'
import { authoritativeNow, subscribeClock } from '@/lib/authoritativeClock'

export function useAuthoritativeNow(intervalMs = 1000, deadline = Infinity) {
  const [now, setNow] = useState(authoritativeNow)
  useEffect(() => {
    let timer: number
    const sync = () => {
      window.clearTimeout(timer)
      const time = authoritativeNow()
      setNow(time)
      const delay = deadline > time ? Math.min(intervalMs, deadline - time) : intervalMs
      timer = window.setTimeout(sync, delay)
    }
    sync()
    const stop = subscribeClock(sync)
    return () => {
      stop()
      window.clearTimeout(timer)
    }
  }, [intervalMs, deadline])
  return now
}
