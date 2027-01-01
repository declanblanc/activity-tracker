import type { Activity, Completion, DateKey, Entry } from '../data/types.ts'
import { streaks } from './accounting/goals.ts'
import { dayAmounts, periodAmounts, targetIn } from './days.ts'
import {
  dayWindowsIn,
  FIRST_SCORED_DAY,
  parseKey,
  periodWindow,
  periodWindowsIn,
  type TimeWindow,
} from './time.ts'

/** How far back the grid and bars draw. Streaks and totals reach back to `FIRST_SCORED_DAY`. */
export const HISTORY_WEEKS = 53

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
  const period = activity.targetPeriod ?? 'day'
  const history = {
    start: Math.min(
      horizon[0].start,
      Math.max(parseKey(FIRST_SCORED_DAY).getTime(), firstRecord(activity.id, entries, completions)),
    ),
    end: Math.max(horizon[horizon.length - 1].end, periodWindow(now, period).end),
  }
  const days = dayWindowsIn(history)
  const { amounts, checkOffs, tracked } = dayAmounts(activity, entries, completions, days, now)

  const periods = periodWindowsIn({ ...history, end: periodWindow(now, period).end }, period)
  const scored = periodAmounts(amounts, periods)
  const { current, longest } = streaks(scored, (window) => targetIn(activity, window) ?? 1, now)

  // `periods` ends with `periodWindow(now, period)`.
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

function firstRecord(activityId: string, entries: Entry[], completions: Completion[]): number {
  let first = Infinity
  for (const entry of entries) {
    if (entry.activityId === activityId) first = Math.min(first, entry.startedAt)
  }
  let firstDay: DateKey | undefined
  for (const row of completions) {
    if (row.activityId !== activityId || !row.done) continue
    if (firstDay === undefined || row.day < firstDay) firstDay = row.day
  }
  return firstDay === undefined ? first : Math.min(first, parseKey(firstDay).getTime())
}
