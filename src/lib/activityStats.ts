import type { Activity, Completion, DateKey, Entry, Period } from '../data/types.ts'
import { streaks, targetAt } from './accounting/goals.ts'
import { dayAmounts, periodAmounts } from './days.ts'
import { dayWindowsIn, trailingWindows, type TimeWindow } from './time.ts'

/**
 * One read of a year of entries, one pass for every strip, streak and total. Ceiling: a streak
 * longer than a year reads as a year, and a timed "total" is a year's. Upgrade: a per-day rollup table keyed `[activityId+day]`.
 */
export const HISTORY_WEEKS = 53

const STREAK_PERIODS: Record<Period, number> = {
  day: HISTORY_WEEKS * 7,
  week: HISTORY_WEEKS,
  month: 12,
}

export type ActivityStats = {
  gridAmounts: Map<DateKey, number>
  trackedDays: Map<DateKey, number>
  /** Scored amount per `horizon` week, oldest first: what a timer card's bars draw. */
  weekTotals: number[]
  thisPeriod: number
  streak: number
  longest: number
  total: number
}

export function summariseActivity(
  activity: Activity,
  entries: Entry[],
  completions: Completion[],
  horizon: TimeWindow[],
  now: number,
): ActivityStats {
  const days = horizon.flatMap((week) => dayWindowsIn(week))
  const { amounts, checkOffs, tracked } = dayAmounts(activity, entries, completions, days, now)

  const period = activity.targetPeriod ?? 'day'
  const target = targetAt(activity, period) ?? 1
  const scored = periodAmounts(amounts, trailingWindows(now, period, STREAK_PERIODS[period]))
  const { current, longest } = streaks(scored, target, now)

  // `trailingWindows` ends with `periodWindow(now, period)`.
  const thisPeriod = scored[scored.length - 1].total

  // A count activity's amounts are all 1, so this is its day count.
  const total = [...amounts.values()].reduce((sum, amount) => sum + amount, 0)

  return {
    gridAmounts: checkOffs,
    trackedDays: tracked,
    weekTotals: periodAmounts(amounts, horizon).map((week) => week.total),
    thisPeriod,
    streak: current,
    longest,
    total,
  }
}
