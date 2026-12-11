import { describe, expect, it } from 'vitest'
import { NOT_DELETED, completionId, type Completion, type Entry } from '../data/types.ts'
import { HISTORY_WEEKS, summariseActivity } from './activityStats.ts'
import { activity, local } from './testing.ts'
import { HOUR, trailingWindows } from './time.ts'

function completion(day: string, done = true): Completion {
  return { id: completionId('a', day), activityId: 'a', day, done, updatedAt: 0 }
}

function entry(startedAt: number, endedAt: number): Entry {
  const at = { createdAt: 0, updatedAt: 0, deletedAt: NOT_DELETED }
  return { id: `a-${startedAt}`, activityId: 'a', startedAt, endedAt, ...at }
}

describe('summariseActivity', () => {
  const now = local('2026-08-03T23:00:00-07:00')
  const horizon = trailingWindows(now, 'week', HISTORY_WEEKS)
  const checked = [completion('2026-08-02'), completion('2026-08-03')]

  it('scores a daily habit by its check-offs', () => {
    const stats = summariseActivity(activity({ measure: 'count' }), [], checked, horizon, now)
    expect(stats.gridAmounts.get('2026-08-03')).toBe(1)
    expect(stats.thisPeriod).toBe(1)
    expect(stats.streak).toBe(2)
    expect(stats.longest).toBe(2)
    expect(stats.total).toBe(2)
  })

  it('scores at the target period', () => {
    const weekly = activity({ measure: 'count', targetAmount: 2, targetPeriod: 'week' })
    const stats = summariseActivity(weekly, [], checked, horizon, now)
    expect(stats.thisPeriod).toBe(2)
    expect(stats.streak).toBe(1)
  })

  it('scores a timer by tracked time and fills the grid from check-offs', () => {
    const start = local('2026-08-03T09:00:00-07:00')
    const tracked = [entry(start, start + 2 * HOUR)]
    const monthly = activity({ measure: 'duration', targetPeriod: 'month' })
    const stats = summariseActivity(monthly, tracked, [completion('2026-08-02')], horizon, now)
    expect(stats.gridAmounts.get('2026-08-02')).toBe(1)
    expect(stats.gridAmounts.get('2026-08-03')).toBe(1)
    expect(stats.trackedDays.get('2026-08-03')).toBe(2 * HOUR)
    expect(stats.trackedDays.get('2026-08-02')).toBe(0)
    expect(stats.thisPeriod).toBe(2 * HOUR)
    expect(stats.total).toBe(2 * HOUR)
  })
})
