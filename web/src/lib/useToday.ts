import { useEffect, useState } from 'react'
import { parseKey, shiftKey, todayKey } from './time.ts'

/** Resamples on a timer and on visibility/focus, since a sleeping device misses the timer. */
export function useToday() {
  const [today, setToday] = useState(todayKey)

  useEffect(() => {
    const resample = () => setToday(todayKey())

    // Local midnight (DST-safe); the extra second avoids re-reading the same day on an early fire.
    const msUntilTomorrow = parseKey(shiftKey(today, 1)).getTime() - Date.now() + 1000
    const timer = setTimeout(resample, msUntilTomorrow)

    document.addEventListener('visibilitychange', resample)
    window.addEventListener('focus', resample)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resample)
      window.removeEventListener('focus', resample)
    }
  }, [today])

  return today
}
