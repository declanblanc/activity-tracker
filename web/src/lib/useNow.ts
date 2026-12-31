import { useEffect, useState } from 'react'

/** Elapsed time is derived from the clock, never accumulated; `visibilitychange` skips the wait for a tick hidden tabs throttle. */
export function useNow(every = 1000): number {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = setInterval(tick, every)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [every])

  return now
}
