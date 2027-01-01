import { describe, expect, it } from 'vitest'
import spec from '../../../spec/scoring.json'
import { OPEN_ENTRY_END, type Activity } from '../data/types.ts'
import { activity, completion, entry, local } from '../testing.ts'
import { HISTORY_WEEKS, summariseActivity } from './activityStats.ts'
import { trailingWindows } from './time.ts'

// The iOS app runs the same cases. Fix a failure in the code, or change the rule in both apps.
describe('shared scoring cases', () => {
  it('runs in the time zone the cases are written for', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(spec.timeZone)
  })

  it.each(spec.cases)('$name', (scenario) => {
    const now = local(scenario.now)
    const scored = activity({ createdAt: now, ...(scenario.activity as Partial<Activity>) })
    const { thisPeriod, streak, longest, total } = summariseActivity(
      scored,
      (scenario.entries as [string, string | null][]).map(([start, end], index) =>
        entry({
          id: `entry-${index}`,
          startedAt: local(start),
          endedAt: end === null ? OPEN_ENTRY_END : local(end),
        }),
      ),
      scenario.checkOffs.map((day) => completion({ activityId: scored.id, day })),
      trailingWindows(now, 'week', HISTORY_WEEKS),
      now,
    )
    expect({ thisPeriod, streak, longest, total }).toEqual(scenario.expected)
  })
})
