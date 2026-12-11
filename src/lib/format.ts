import type { Measure, Period } from '../data/types.ts'
import { dayWindow, type Span, type TimeWindow } from './time.ts'

const MINUTE = 60 * 1000

export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60].map((part) =>
    String(part).padStart(2, '0'),
  )
  const hours = Math.floor(seconds / 3600)
  return hours > 0 ? `${hours}:${parts.join(':')}` : parts.join(':')
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / MINUTE))
  const hours = Math.floor(minutes / 60)
  if (hours === 0) return `${minutes}m`
  return minutes % 60 === 0 ? `${hours}h` : `${hours}h ${minutes % 60}m`
}

export function formatAmount(measure: Measure, amount: number, bare = false): string {
  if (measure === 'duration') return formatDuration(amount)
  const days = Math.max(0, Math.round(amount))
  if (bare) return String(days)
  return days === 1 ? '1 day' : `${days} days`
}

/** `'numeric'` hour, not `'2-digit'`: keeps lines short enough for a 375px row. */
export function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function thisPeriod(scale: Period): string {
  return { day: 'Today', week: 'This week', month: 'This month' }[scale]
}

export function formatSpan(window: TimeWindow, span: Span, now: number): string {
  const today = dayWindow(now)
  if (span === 'day' && window.start === today.start) return 'Today'
  if (span === 'day' && window.start === dayWindow(today.start - 1).start) return 'Yesterday'
  if (span === 'month') {
    return new Date(window.start).toLocaleDateString([], { month: 'long', year: 'numeric' })
  }
  if (span === 'year') return String(new Date(window.start).getFullYear())
  const thisYear = new Date(window.start).getFullYear() === new Date(now).getFullYear()
  return formatSlice(window, span, thisYear ? undefined : 'numeric')
}

export function formatSlice(window: TimeWindow, span: Span, year?: 'numeric'): string {
  if (span === 'month') return new Date(window.start).toLocaleDateString([], { month: 'long' })
  if (span === 'week') {
    // `end` is the next week's midnight.
    return new Intl.DateTimeFormat([], { month: 'short', day: 'numeric', year }).formatRange(
      window.start,
      window.end - 1,
    )
  }
  return new Date(window.start).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year,
  })
}
