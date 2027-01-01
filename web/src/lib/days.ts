import type { Activity, Completion, DateKey, Entry } from '../data/types.ts'
import { targetAt, type ScoredPeriod } from './accounting/goals.ts'
import { totalsByWindow } from './accounting/totals.ts'
import { dateKey, daysIn, FIRST_SCORED_DAY, shiftKey, type TimeWindow } from './time.ts'

type DayAmounts = {
  /** What a goal scores: `checkOffs` for a count activity, `tracked` otherwise. */
  amounts: Map<DateKey, number>
  /** 1 on each checked-off day, whatever the measure. */
  checkOffs: Map<DateKey, number>
  /** Milliseconds per day, 0 included for every day in `days`. */
  tracked: Map<DateKey, number>
}

/**
 * Tracked time checks the day off, and a `done: false` row on a tracked day is inert.
 * `days` are contiguous and oldest first. They bound only the time side; completions are used from `FIRST_SCORED_DAY` on.
 */
export function dayAmounts(
  activity: Activity,
  entries: Entry[],
  completions: Completion[],
  days: TimeWindow[],
  now: number,
): DayAmounts {
  const tracked = trackedByDay(activity.id, entries, days, now)
  const checkOffs = completionAmounts(activity.id, completions, tracked)
  return { amounts: activity.measure === 'count' ? checkOffs : tracked, checkOffs, tracked }
}

export const isChecked = (amounts: Map<DateKey, number>, day: DateKey) =>
  (amounts.get(day) ?? 0) > 0

/** The creation day, or the earliest logged day if that is sooner, so backfilled days count as tracked. */
export function trackedSince(createdAt: number, amounts: Map<DateKey, number>): DateKey {
  let since = dateKey(createdAt)
  for (const day of amounts.keys()) if (day < since && isChecked(amounts, day)) since = day
  return since
}

function trackedByDay(
  activityId: string,
  entries: Entry[],
  days: TimeWindow[],
  now: number,
): Map<DateKey, number> {
  const own = entries.filter((entry) => entry.activityId === activityId)
  const totals = totalsByWindow(own, days, now)
  // Keyed by the window's start: `end` is the next day's midnight.
  return new Map(days.map((day, index) => [dateKey(day.start), totals[index]]))
}

function completionAmounts(
  activityId: string,
  completions: Completion[],
  tracked: Map<DateKey, number>,
): Map<DateKey, number> {
  const amounts = new Map<DateKey, number>()

  for (const row of completions) {
    if (row.activityId === activityId && row.done && row.day >= FIRST_SCORED_DAY) amounts.set(row.day, 1)
  }
  for (const [day, time] of tracked) {
    if (time > 0) amounts.set(day, 1)
  }

  return amounts
}

/** The activity's target for one of its own periods. A day count is capped at the period's length, so 31 days can be met in June. */
export function targetIn(activity: Activity, window: TimeWindow): number | null {
  const target = targetAt(activity, activity.targetPeriod ?? 'day')
  if (target === null || activity.measure !== 'count') return target
  return Math.min(target, daysIn(window))
}

/** Every window must be covered by the `days` behind `amounts`, or uncovered days read as misses and break streaks. */
export function periodAmounts(
  amounts: Map<DateKey, number>,
  windows: TimeWindow[],
): ScoredPeriod[] {
  return windows.map((window) => {
    // `end` belongs to the next period.
    const last = dateKey(window.end - 1)
    let total = 0
    for (let day = dateKey(window.start); day <= last; day = shiftKey(day, 1)) {
      total += amounts.get(day) ?? 0
    }
    return { window, total }
  })
}
