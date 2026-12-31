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

function sumByActivity(clipped: ClippedInterval[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const interval of clipped) {
    const previous = totals.get(interval.activityId) ?? 0
    totals.set(interval.activityId, previous + interval.end - interval.start)
  }
  return totals
}
