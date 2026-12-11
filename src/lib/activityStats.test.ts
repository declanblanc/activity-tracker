import { describe, expect, it } from 'vitest'
import { completionId, type Completion } from '../data/types.ts'
import { HISTORY_WEEKS, summariseActivity } from './activityStats.ts'
import { activity, local } from './testing.ts'
import { trailingWindows } from './time.ts'

function completion(day: string, done = true): Completion {
  return { id: completionId('a', day), activityId: 'a', day, done, updatedAt: 0 }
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
})
