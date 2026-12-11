import type { Activity, Completion, DateKey, Entry } from '../data/types.ts'
import type { ScoredPeriod } from './accounting/goals.ts'
import { bucketTotals } from './accounting/totals.ts'
import { dateKey, shiftKey, type TimeWindow } from './time.ts'

/** `days` bounds the duration side only; completions are used whole. */
export function dayAmounts(
  activity: Activity,
  entries: Entry[],
  completions: Completion[],
  days: TimeWindow[],
  now: number,
): Map<DateKey, number> {
  if (activity.measure === 'count') {
    return completionAmounts(activity.id, entries, completions, days, now)
  }

  return trackedByDay(activity.id, entries, days, now)
}

export function trackedByDay(
  activityId: string,
  entries: Entry[],
  days: TimeWindow[],
  now: number,
): Map<DateKey, number> {
  const own = entries.filter((entry) => entry.activityId === activityId)
  return new Map(
    bucketTotals(own, days, now).map((bucket) => [
      // The window's start: `end` is the next day's midnight.
      dateKey(bucket.window.start),
      bucket.perActivity.get(activityId) ?? 0,
    ]),
  )
}

/**
 * Tracked time checks the day off, and a `done: false` row on a tracked day is inert.
 * Only `days` bounds the time side; completions are used whole.
 */
export function completionAmounts(
  activityId: string,
  entries: Entry[],
  completions: Completion[],
  days: TimeWindow[],
  now: number,
): Map<DateKey, number> {
  const amounts = new Map<DateKey, number>()

  for (const row of completions) {
    if (row.activityId === activityId && row.done) amounts.set(row.day, 1)
  }
  for (const [day, tracked] of trackedByDay(activityId, entries, days, now)) {
    if (tracked > 0) amounts.set(day, 1)
  }

  return amounts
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
