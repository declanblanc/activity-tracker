import { describe, expect, it } from 'vitest'
import {
  formatAmount,
  formatCardStat,
  formatDuration,
  formatElapsed,
  formatSlice,
  formatSpan,
} from './format.ts'
import { activity, local } from '../testing.ts'
import { dayWindow, HOUR, MINUTE, monthWindow, weekWindow, yearWindow } from './time.ts'

describe('formatElapsed', () => {
  it('pads minutes and seconds, and drops the hour field under an hour', () => {
    expect(formatElapsed(9 * 1000)).toBe('00:09')
    expect(formatElapsed(5 * MINUTE + 9 * 1000)).toBe('05:09')
    expect(formatElapsed(2 * HOUR + 5 * MINUTE + 9 * 1000)).toBe('2:05:09')
  })

  it('does not roll the hour field over at 24', () => {
    expect(formatElapsed(26 * HOUR)).toBe('26:00:00')
  })
})

describe('formatDuration', () => {
  it('drops the hour field under an hour', () => {
    expect(formatDuration(45 * MINUTE)).toBe('45m')
    expect(formatDuration(2 * HOUR + 5 * MINUTE)).toBe('2h 5m')
  })

  it('drops the minute field on a whole hour', () => {
    expect(formatDuration(4 * HOUR)).toBe('4h')
    expect(formatDuration(HOUR)).toBe('1h')
  })

  it('still says 0m for nothing at all', () => {
    expect(formatDuration(0)).toBe('0m')
  })
})

describe('formatAmount', () => {
  it('writes a duration as a duration', () => {
    expect(formatAmount('duration', 125 * MINUTE)).toBe('2h 5m')
  })

  it('writes a count as a number of days, singular when it is one', () => {
    expect(formatAmount('count', 1)).toBe('1 day')
    expect(formatAmount('count', 5)).toBe('5 days')
    expect(formatAmount('count', 0)).toBe('0 days')
  })

  it('drops the unit when the number sits beside its own label', () => {
    expect(formatAmount('count', 3, true)).toBe('3')
  })
})

describe('formatSpan', () => {
  const now = local('2026-12-08T15:00:00-08:00')
  // `formatRange` spaces its dash with thin spaces, which is the platform's business.
  const range = (text: string) => text.replace(/\s/g, ' ')

  it('names today and yesterday by name, and other days by date', () => {
    expect(formatSpan(dayWindow(now), 'day', now)).toBe('Today')
    expect(formatSpan(dayWindow(local('2026-12-07T09:00:00-08:00')), 'day', now)).toBe('Yesterday')
    expect(formatSpan(dayWindow(local('2026-12-04T09:00:00-08:00')), 'day', now)).toBe('Fri, Dec 4')
  })

  it('adds the year only to a day or week from another year', () => {
    expect(formatSpan(dayWindow(local('2025-12-04T09:00:00-08:00')), 'day', now)).toBe(
      'Thu, Dec 4, 2025',
    )
    expect(range(formatSpan(weekWindow(now), 'week', now))).toBe('Dec 6 – 12')
    expect(range(formatSpan(weekWindow(local('2025-12-30T09:00:00-08:00')), 'week', now))).toBe(
      'Dec 28, 2025 – Jan 3, 2026',
    )
  })

  it('always gives a month its year, and a year is its number', () => {
    expect(formatSpan(monthWindow(now), 'month', now)).toBe('December 2026')
    expect(formatSpan(yearWindow(now), 'year', now)).toBe('2026')
  })
})

describe('formatSlice', () => {
  it('names a clipped week by the days it kept', () => {
    const start = local('2026-12-01T00:00:00-08:00')
    const end = local('2026-12-06T00:00:00-08:00')
    expect(formatSlice({ start, end }, 'week').replace(/\s/g, ' ')).toBe('Dec 1 – 5')
  })

  it('names a month without its year', () => {
    expect(formatSlice(monthWindow(local('2026-03-15T12:00:00-07:00')), 'month')).toBe('March')
  })
})

describe('formatCardStat', () => {
  const now = local('2026-06-15T09:00:00-07:00')

  it('caps a monthly day count at the month’s length', () => {
    const monthly = activity({ measure: 'count', targetAmount: 31, targetPeriod: 'month' })
    expect(formatCardStat(monthly, 15, 0, now)).toBe('15 of 30 days this month')
  })

  it('reports progress on a weekly goal', () => {
    const weekly = activity({ measure: 'count', targetAmount: 3, targetPeriod: 'week' })
    expect(formatCardStat(weekly, 2, 4, now)).toBe('2 of 3 days this week')
  })

  it('reports a timed goal in time', () => {
    const weekly = activity({ measure: 'duration', targetAmount: 3 * HOUR, targetPeriod: 'week' })
    expect(formatCardStat(weekly, HOUR + 20 * MINUTE, 0, now)).toBe('1h 20m of 3h this week')
  })

  it('falls back to the streak without a weekly or monthly goal', () => {
    expect(formatCardStat(activity({ measure: 'count' }), 1, 12, now)).toBe('12-day streak')
    const daily = activity({ measure: 'count', targetAmount: 1, targetPeriod: 'day' })
    expect(formatCardStat(daily, 1, 3, now)).toBe('3-day streak')
  })

  it('says nothing with no streak to show', () => {
    expect(formatCardStat(activity({ measure: 'count' }), 0, 0, now)).toBeUndefined()
  })
})
