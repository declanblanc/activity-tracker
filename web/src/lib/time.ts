import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  format,
  parse,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from 'date-fns'
import type { DateKey, Period } from '../data/types.ts'

export const MINUTE = 60 * 1000
export const HOUR = 60 * MINUTE

/** Half-open `[start, end)` in epoch ms. */
export type TimeWindow = {
  start: number
  end: number
}

/** The single week start, so `weekWindow` and `weekGrid` cannot disagree. */
export const WEEK_STARTS_ON = 0

/** The end is the next day's start, not `start + 24h`: DST days are 23 or 25 hours. */
export function dayWindow(at: number): TimeWindow {
  const dayStart = startOfDay(at)
  return {
    start: dayStart.getTime(),
    end: addDays(dayStart, 1).getTime(),
  }
}

export function weekWindow(at: number): TimeWindow {
  const weekStart = startOfWeek(at, { weekStartsOn: WEEK_STARTS_ON })
  return {
    start: weekStart.getTime(),
    end: addWeeks(weekStart, 1).getTime(),
  }
}

export function monthWindow(at: number): TimeWindow {
  const monthStart = startOfMonth(at)
  return {
    start: monthStart.getTime(),
    end: addMonths(monthStart, 1).getTime(),
  }
}

const WINDOW: Record<Period, (at: number) => TimeWindow> = {
  day: dayWindow,
  week: weekWindow,
  month: monthWindow,
}

export function periodWindow(at: number, period: Period): TimeWindow {
  return WINDOW[period](at)
}

/** A reading scale only: a year is never a goal period. */
export type Span = Period | 'year'

export function yearWindow(at: number): TimeWindow {
  const yearStart = startOfYear(at)
  return {
    start: yearStart.getTime(),
    end: addYears(yearStart, 1).getTime(),
  }
}

export function spanWindow(at: number, span: Span): TimeWindow {
  return span === 'year' ? yearWindow(at) : periodWindow(at, span)
}

export const FINER: Record<Span, Span | undefined> = {
  year: 'month',
  month: 'week',
  week: 'day',
  day: undefined,
}

/** Pieces are clipped to `window`, so a month's weeks add up to the month. */
export function slicesOf(window: TimeWindow, span: Span): TimeWindow[] {
  const finer = FINER[span]
  if (!finer) return []
  const slices: TimeWindow[] = []
  for (let at = window.start; at < window.end; ) {
    const slice = spanWindow(at, finer)
    slices.push({ start: Math.max(slice.start, window.start), end: Math.min(slice.end, window.end) })
    at = slice.end
  }
  return slices
}

export function stepSpan(at: number, span: Span, direction: -1 | 1): number {
  const window = spanWindow(at, span)
  return direction < 0 ? spanWindow(window.start - 1, span).start : window.end
}

export function trailingWindows(at: number, period: Period, count: number): TimeWindow[] {
  const windows = [periodWindow(at, period)]
  while (windows.length < count) {
    windows.unshift(periodWindow(windows[0].start - 1, period))
  }
  return windows
}

/** Every period the range touches, oldest first. */
export function periodWindowsIn(range: TimeWindow, period: Period): TimeWindow[] {
  const windows = [periodWindow(range.start, period)]
  while (windows[windows.length - 1].end < range.end) {
    windows.push(periodWindow(windows[windows.length - 1].end, period))
  }
  return windows
}

export const dayWindowsIn = (range: TimeWindow) => periodWindowsIn(range, 'day')

export const daysIn = (window: TimeWindow) => differenceInCalendarDays(window.end, window.start)

/** Local calendar parts, never `toISOString()`: UTC would fill in the wrong day in the evening. */
export function dateKey(date: Date | number): DateKey {
  return format(date, 'yyyy-MM-dd')
}

/** Nothing earlier is scored, so a mistyped year cannot stretch an entry over centuries of days. */
export const FIRST_SCORED_DAY: DateKey = '2000-01-01'

export function todayKey(): DateKey {
  return dateKey(new Date())
}

/** Local midnight; `new Date('2026-08-03')` would parse as UTC. */
export function parseKey(key: DateKey): Date {
  return startOfDay(parse(key, 'yyyy-MM-dd', new Date()))
}

/** Steps the date field, not `86_400_000` ms, which skips or repeats a day at DST. */
export function shiftKey(key: DateKey, days: number): DateKey {
  return dateKey(addDays(parseKey(key), days))
}

export function weekStartKey(key: DateKey): DateKey {
  return dateKey(weekWindow(parseKey(key).getTime()).start)
}

export function formatKey(key: DateKey): string {
  return parseKey(key).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function toDateTimeInput(at: number): string {
  return format(at, "yyyy-MM-dd'T'HH:mm")
}

/** `toDateTimeInput` with a space for the `T`, for reading rather than for an input. */
export function formatTimestamp(at: number): string {
  return format(at, 'yyyy-MM-dd HH:mm')
}

/** An incomplete input yields `NaN`, so range checks against it are false. */
export function fromDateTimeInput(value: string): number {
  return new Date(value).getTime()
}
