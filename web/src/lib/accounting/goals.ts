import type { Activity, Period } from '../../data/types.ts'
import type { TimeWindow } from '../time.ts'

/** Scored only at its own period; never pro-rated. */
export function targetAt(activity: Activity, period: Period): number | null {
  if (!activity.targetAmount || activity.targetPeriod !== period) return null
  return activity.targetAmount
}

export type ScoredPeriod = {
  /** Not clamped to `now`, so `window.end > now` marks it in progress. */
  window: TimeWindow
  total: number
}

/**
 * Periods are contiguous, oldest-first, at the target's own size.
 * An in-progress period is skipped unless it already met its target, then it counts immediately.
 */
export function streaks(
  periods: ScoredPeriod[],
  targetIn: (window: TimeWindow) => number,
  now: number,
): { current: number; longest: number } {
  let current = 0
  let longest = 0

  for (const period of periods) {
    const met = period.total >= targetIn(period.window)
    if (period.window.end > now) {
      if (met) {
        current += 1
        longest = Math.max(longest, current)
      }
      break
    }
    current = met ? current + 1 : 0
    longest = Math.max(longest, current)
  }

  return { current, longest }
}
