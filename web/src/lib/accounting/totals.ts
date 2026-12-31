import { isOpen, type Entry } from '../../data/types.ts'
import type { TimeWindow } from '../time.ts'

type ClippedInterval = {
  activityId: string
  start: number
  end: number
}

/** Future time is never counted: the end is clamped to `now`, to zero length if wholly in the future. */
function effectiveWindow(window: TimeWindow, now: number): TimeWindow {
  return {
    start: window.start,
    end: Math.max(window.start, Math.min(window.end, now)),
  }
}

/** Open entries end at `now` explicitly: the `endedAt` sentinel is only hidden by the clamp. */
function clip(entries: Entry[], window: TimeWindow, now: number): ClippedInterval[] {
  const bounds = effectiveWindow(window, now)
  const clipped: ClippedInterval[] = []

  for (const entry of entries) {
    const start = Math.max(entry.startedAt, bounds.start)
    const end = Math.min(isOpen(entry) ? now : entry.endedAt, bounds.end)
    if (end > start) clipped.push({ activityId: entry.activityId, start, end })
  }

  return clipped
}

export function perActivityTotals(
  entries: Entry[],
  window: TimeWindow,
  now: number,
): Map<string, number> {
  return sumByActivity(clip(entries, window, now))
}

/** One total per window. `windows` are contiguous and oldest first, so each entry visits only the ones it touches. */
export function totalsByWindow(entries: Entry[], windows: TimeWindow[], now: number): number[] {
  const totals = windows.map(() => 0)
  if (windows.length === 0) return totals

  const range = { start: windows[0].start, end: windows[windows.length - 1].end }
  for (const { start, end } of clip(entries, range, now)) {
    for (let index = windowAt(windows, start); index < windows.length; index += 1) {
      const window = windows[index]
      if (window.start >= end) break
      totals[index] += Math.min(end, window.end) - Math.max(start, window.start)
    }
  }
  return totals
}

/** Index of the window holding `at`, by binary search. */
function windowAt(windows: TimeWindow[], at: number): number {
  let low = 0
  let high = windows.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (windows[middle].end <= at) low = middle + 1
    else high = middle
  }
  return low
}

function sumByActivity(clipped: ClippedInterval[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const interval of clipped) {
    const previous = totals.get(interval.activityId) ?? 0
    totals.set(interval.activityId, previous + interval.end - interval.start)
  }
  return totals
}
