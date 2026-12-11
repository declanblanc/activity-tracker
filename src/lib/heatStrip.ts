import type { DateKey } from '../data/types.ts'
import { shiftKey, weekdayOf } from './time.ts'

export const SQUARE = 13
export const GAP = 3

/** The last column has no trailing gap, hence `+ GAP`. */
export const weeksThatFit = (width: number) =>
  Math.max(1, Math.floor((width + GAP) / (SQUARE + GAP)))

/**
 * Column-major: index `column * 7 + row`. Columns start on `WEEK_STARTS_ON`, matching `weekWindow`.
 * Days after `endKey` come back `null`.
 */
export function weekGrid(endKey: DateKey, weeks: number): (DateKey | null)[] {
  const lastColumnStart = shiftKey(endKey, -weekdayOf(endKey))
  const firstColumnStart = shiftKey(lastColumnStart, -(weeks - 1) * 7)

  const cells: (DateKey | null)[] = []
  for (let column = 0; column < weeks; column++) {
    for (let row = 0; row < 7; row++) {
      const key = shiftKey(firstColumnStart, column * 7 + row)
      cells.push(key > endKey ? null : key)
    }
  }
  return cells
}
