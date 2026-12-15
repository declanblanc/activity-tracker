import type { DateKey } from '../data/types.ts'
import { shiftKey, weekStartKey } from './time.ts'

export const SQUARE = 13
export const GAP = 3

/** The last column has no trailing gap, hence `+ GAP`. */
export const weeksThatFit = (width: number) =>
  Math.max(1, Math.floor((width + GAP) / (SQUARE + GAP)))

/** The share of a card's columns that fade, oldest first, and the strength the oldest keeps. */
const FADED_SHARE = 3 / 4
const FADED_STRENGTH = 0.1
const FILLED_STRENGTH = 0.5

/** A card column's colour strength, 0 to 1. The 1.5 power concentrates the fade in the oldest columns. */
export function fadeStrength(column: number, columns: number, filled = false): number {
  const faded = Math.floor(columns * FADED_SHARE)
  if (column >= faded) return 1
  const strength = 1 - (1 - FADED_STRENGTH) * (1 - column / faded) ** 1.5
  return filled ? Math.max(FILLED_STRENGTH, strength) : strength
}

/**
 * Column-major: index `column * 7 + row`. Columns start on `WEEK_STARTS_ON`, matching `weekWindow`.
 * Days after `endKey` come back `null`.
 */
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
