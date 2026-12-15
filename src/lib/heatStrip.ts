import type { DateKey } from '../data/types.ts'
import { shiftKey, weekStartKey } from './time.ts'

export const SQUARE = 13
export const GAP = 3

/** The last column has no trailing gap, hence `+ GAP`. */
export const weeksThatFit = (width: number) =>
  Math.max(1, Math.floor((width + GAP) / (SQUARE + GAP)))

/**
 * Column-major: index `column * 7 + row`. Columns start on `WEEK_STARTS_ON`, matching `weekWindow`.
 * Days after `endKey` come back `null`.
 */
/** How much of a card's history fades, oldest first, and how much colour the oldest column keeps. */
const FADED_SHARE = 3 / 4
const FADED_STRENGTH = 0.1

/**
 * A card column's colour strength: `FADED_STRENGTH` at the oldest, full past the faded share. The curve is quadratic,
 * so the newer faded columns stay near full and most of the fade lands on the oldest few.
 */
export function fadeStrength(column: number, columns: number): number {
  const faded = Math.floor(columns * FADED_SHARE)
  if (column >= faded) return 1
  const remaining = 1 - column / faded
  return 1 - (1 - FADED_STRENGTH) * remaining * remaining
}

export function weekGrid(endKey: DateKey, weeks: number): (DateKey | null)[] {
  const lastColumnStart = weekStartKey(endKey)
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

/** One sum per `weekGrid` column; blank cells add nothing. */
export function columnTotals(cells: (DateKey | null)[], amounts: Map<DateKey, number>): number[] {
  const totals: number[] = []
  for (let column = 0; column * 7 < cells.length; column++) {
    let total = 0
    for (let row = 0; row < 7; row++) {
      const day = cells[column * 7 + row]
      if (day !== null) total += amounts.get(day) ?? 0
    }
    totals.push(total)
  }
  return totals
}
