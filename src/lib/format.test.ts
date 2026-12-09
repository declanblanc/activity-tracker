import { describe, expect, it } from 'vitest'
import {
  formatAmount,
  formatDuration,
  formatElapsed,
  formatSlice,
  formatSpan,
} from './format.ts'
import { dayWindow, monthWindow, weekWindow, yearWindow } from './time.ts'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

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
    // Goals are set at round hours, and "4h 0m a day" is not how anyone says it.
    expect(formatDuration(4 * HOUR)).toBe('4h')
    expect(formatDuration(HOUR)).toBe('1h')
  })

  it('still says 0m for nothing at all', () => {
    expect(formatDuration(0)).toBe('0m')
  })
})

describe('formatAmount', () => {
  it('writes a duration as a duration', () => {
    expect(formatAmount('duration', 125 * 60 * 1000)).toBe('2h 5m')
  })

  it('writes a count as a number of days, singular when it is one', () => {
    expect(formatAmount('count', 1)).toBe('1 day')
    expect(formatAmount('count', 5)).toBe('5 days')
    expect(formatAmount('count', 0)).toBe('0 days')
  })

  it('drops the unit when the number sits beside its own label', () => {
    // "3 of 5 this week", not "3 days of 5 days this week".
    expect(formatAmount('count', 3, true)).toBe('3')
  })
})

describe('formatSpan', () => {
  // Suite TZ is America/Los_Angeles.
  const now = new Date('2026-12-08T15:00:00-08:00').getTime()
  const at = (iso: string) => new Date(iso).getTime()
  // `formatRange` spaces its dash with thin spaces, which is the platform's business.
  const range = (text: string) => text.replace(/\s/g, ' ')

  it('names today and yesterday by name, and other days by date', () => {
    expect(formatSpan(dayWindow(now), 'day', now)).toBe('Today')
    expect(formatSpan(dayWindow(at('2026-12-07T09:00:00-08:00')), 'day', now)).toBe('Yesterday')
    expect(formatSpan(dayWindow(at('2026-12-04T09:00:00-08:00')), 'day', now)).toBe('Fri, Dec 4')
  })

  it('adds the year only to a day or week from another year', () => {
    expect(formatSpan(dayWindow(at('2025-12-04T09:00:00-08:00')), 'day', now)).toBe(
      'Thu, Dec 4, 2025',
    )
    expect(range(formatSpan(weekWindow(now), 'week', now))).toBe('Dec 6 – 12')
    expect(range(formatSpan(weekWindow(at('2025-12-30T09:00:00-08:00')), 'week', now))).toBe(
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
    const start = new Date('2026-12-01T00:00:00-08:00').getTime()
    const end = new Date('2026-12-06T00:00:00-08:00').getTime()
    expect(formatSlice({ start, end }, 'week').replace(/\s/g, ' ')).toBe('Dec 1 – 5')
  })

  it('names a month without its year', () => {
    expect(formatSlice(monthWindow(new Date('2026-03-15T12:00:00-07:00').getTime()), 'month')).toBe(
      'March',
    )
  })
})
