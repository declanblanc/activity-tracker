import { isOpen, type Entry } from '../../data/types.ts'
import type { TimeWindow } from '../time.ts'

type ClippedInterval = {
  activityId: string
  start: number
  end: number
}

export type PeriodTotals = {
  /** Not clamped to `now`, so `window.end > now` still marks an in-progress period. */
  window: TimeWindow
  length: number
  perActivity: Map<string, number>
  tracked: number
  untracked: number
}

/** Future hours are not untracked: the end is clamped to `now`, to zero length if wholly in the future. */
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

export function trackedWallClock(entries: Entry[], window: TimeWindow, now: number): number {
  return unionLength(clip(entries, window, now))
}

export function untracked(entries: Entry[], window: TimeWindow, now: number): number {
  const bounds = effectiveWindow(window, now)
  return bounds.end - bounds.start - trackedWallClock(entries, window, now)
}

export function periodTotals(entries: Entry[], window: TimeWindow, now: number): PeriodTotals {
  const bounds = effectiveWindow(window, now)
  const clipped = clip(entries, window, now)
  const tracked = unionLength(clipped)
  const length = bounds.end - bounds.start

  return {
    window,
    length,
    perActivity: sumByActivity(clipped),
    tracked,
    untracked: length - tracked,
  }
}

export function bucketTotals(
  entries: Entry[],
  buckets: TimeWindow[],
  now: number,
): PeriodTotals[] {
  return buckets.map((bucket) => periodTotals(entries, bucket, now))
}

function sumByActivity(clipped: ClippedInterval[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const interval of clipped) {
    const previous = totals.get(interval.activityId) ?? 0
    totals.set(interval.activityId, previous + interval.end - interval.start)
  }
  return totals
}

/** Touching intervals merge here (wall-clock union), unlike same-activity storage merging, which needs strict overlap. */
function unionLength(clipped: ClippedInterval[]): number {
  const byStart = [...clipped].sort((a, b) => a.start - b.start)
  let union = 0
  let runStart = 0
  let runEnd = 0

  for (const interval of byStart) {
    if (interval.start > runEnd) {
      union += runEnd - runStart
      runStart = interval.start
      runEnd = interval.end
    } else {
      runEnd = Math.max(runEnd, interval.end)
    }
  }

  return union + runEnd - runStart
}
