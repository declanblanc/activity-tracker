import { describe, expect, it } from 'vitest'
import { NOT_DELETED, OPEN_ENTRY_END, type Entry } from '../../data/types.ts'
import { local } from '../../testing.ts'
import { dayWindow, HOUR } from '../time.ts'
import { perActivityTotals } from './totals.ts'

function entry(activityId: string, startedAt: number, endedAt: number): Entry {
  return {
    id: `${activityId}-${startedAt}`,
    activityId,
    startedAt,
    endedAt,
    createdAt: startedAt,
    updatedAt: startedAt,
    deletedAt: NOT_DELETED,
  }
}

describe('perActivityTotals', () => {
  it('sums one activity’s intervals inside the window', () => {
    const day = dayWindow(local('2026-07-30T12:00:00-07:00'))
    const entries = [
      entry('work', local('2026-07-30T09:00:00-07:00'), local('2026-07-30T11:00:00-07:00')),
      entry('work', local('2026-07-30T13:00:00-07:00'), local('2026-07-30T13:30:00-07:00')),
    ]

    expect(perActivityTotals(entries, day, local('2026-07-31T00:00:00-07:00'))).toEqual(
      new Map([['work', 2.5 * HOUR]]),
    )
  })

  it('counts only the portion of a midnight-crossing interval inside each day', () => {
    const sleep = entry(
      'sleep',
      local('2026-07-29T23:00:00-07:00'),
      local('2026-07-30T07:00:00-07:00'),
    )
    const now = local('2026-08-01T00:00:00-07:00')

    const wednesday = perActivityTotals([sleep], dayWindow(sleep.startedAt), now)
    const thursday = perActivityTotals([sleep], dayWindow(sleep.endedAt), now)

    expect(wednesday.get('sleep')).toBe(HOUR)
    expect(thursday.get('sleep')).toBe(7 * HOUR)
  })

  it('finds an entry that started before the window and ended inside it', () => {
    const sleep = entry(
      'sleep',
      local('2026-07-29T23:00:00-07:00'),
      local('2026-07-30T07:00:00-07:00'),
    )
    const thursday = dayWindow(local('2026-07-30T12:00:00-07:00'))

    expect(sleep.startedAt).toBeLessThan(thursday.start)
    expect(perActivityTotals([sleep], thursday, local('2026-08-01T00:00:00-07:00'))).toEqual(
      new Map([['sleep', 7 * HOUR]]),
    )
  })

  it('counts an open entry up to now, not to the end of the window', () => {
    const open = entry('work', local('2026-07-31T09:00:00-07:00'), OPEN_ENTRY_END)
    const day = dayWindow(open.startedAt)

    expect(perActivityTotals([open], day, local('2026-07-31T11:30:00-07:00'))).toEqual(
      new Map([['work', 2.5 * HOUR]]),
    )
  })

  it('clamps an open entry that is still running past the end of the window', () => {
    const open = entry('work', local('2026-07-30T22:00:00-07:00'), OPEN_ENTRY_END)
    const wednesday = dayWindow(open.startedAt)

    expect(perActivityTotals([open], wednesday, local('2026-07-31T14:00:00-07:00'))).toEqual(
      new Map([['work', 2 * HOUR]]),
    )
  })

  it('ignores an entry that does not touch the window', () => {
    const yesterday = entry(
      'work',
      local('2026-07-29T09:00:00-07:00'),
      local('2026-07-29T17:00:00-07:00'),
    )
    const today = dayWindow(local('2026-07-31T12:00:00-07:00'))

    expect(perActivityTotals([yesterday], today, local('2026-07-31T23:00:00-07:00'))).toEqual(
      new Map(),
    )
  })

  it('lets overlapping activities each count the shared time in full', () => {
    const day = dayWindow(local('2026-07-30T12:00:00-07:00'))
    const entries = [
      entry('work', local('2026-07-30T09:00:00-07:00'), local('2026-07-30T12:00:00-07:00')),
      entry('deep', local('2026-07-30T10:00:00-07:00'), local('2026-07-30T12:00:00-07:00')),
    ]
    const now = local('2026-07-31T00:00:00-07:00')

    expect(perActivityTotals(entries, day, now)).toEqual(
      new Map([
        ['work', 3 * HOUR],
        ['deep', 2 * HOUR],
      ]),
    )
  })

  it('does not depend on the order entries arrive in', () => {
    const day = dayWindow(local('2026-07-30T12:00:00-07:00'))
    const at = (hour: string) => local(`2026-07-30T${hour}:00-07:00`)
    const entries = [
      entry('b', at('16:00'), at('17:00')),
      entry('a', at('09:00'), at('12:00')),
      entry('b', at('11:00'), at('14:00')),
    ]
    const now = local('2026-07-31T00:00:00-07:00')
    const expected = new Map([
      ['a', 3 * HOUR],
      ['b', 4 * HOUR],
    ])

    expect(perActivityTotals(entries, day, now)).toEqual(expected)
    expect(perActivityTotals([...entries].reverse(), day, now)).toEqual(expected)
  })

  it('counts real elapsed time across the spring-forward gap', () => {
    const day = dayWindow(local('2026-03-08T12:00:00-08:00'))
    // 01:00 PST to 04:00 PDT is two hours; 02:00 never happens.
    const across = entry(
      'work',
      local('2026-03-08T01:00:00-08:00'),
      local('2026-03-08T04:00:00-07:00'),
    )

    expect(perActivityTotals([across], day, local('2026-03-20T00:00:00-07:00'))).toEqual(
      new Map([['work', 2 * HOUR]]),
    )
  })

  it('counts nothing in a window that has not started', () => {
    const now = local('2026-07-31T09:00:00-07:00')
    const tomorrow = dayWindow(local('2026-08-01T12:00:00-07:00'))
    const open = entry('work', dayWindow(now).start, OPEN_ENTRY_END)

    expect(perActivityTotals([open], tomorrow, now)).toEqual(new Map())
  })
})
