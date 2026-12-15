import { describe, expect, it, test } from 'vitest'
import { columnTotals, fadeStrength, weekGrid, weeksThatFit } from './heatStrip.ts'
import { parseKey, shiftKey } from './time.ts'

// Columns are 13px wide with a 3px gap between them, so n weeks measure 16n - 3.
const widthOf = (weeks: number) => weeks * 16 - 3

test('fades the oldest three quarters of the columns', () => {
  const strengths = Array.from({ length: 12 }, (_, column) => fadeStrength(column, 12))
  expect(strengths[0]).toBeCloseTo(0.1)
  expect(strengths.slice(0, 9).every((strength, i) => i === 0 || strength > strengths[i - 1])).toBe(true)
  expect(strengths[8]).toBeLessThan(1)
  expect(strengths.slice(9)).toEqual([1, 1, 1])
})

test('keeps filled squares at half strength or more', () => {
  expect(fadeStrength(0, 12, true)).toBe(0.5)
  expect(fadeStrength(8, 12, true)).toBe(fadeStrength(8, 12))
  expect(fadeStrength(11, 12, true)).toBe(1)
})

test('fills the width with whole columns', () => {
  expect(weeksThatFit(widthOf(10))).toBe(10)
  expect(weeksThatFit(widthOf(26))).toBe(26)
})

// One pixel short of the next column must not claim it.
test('never claims a column it cannot fully show', () => {
  expect(weeksThatFit(widthOf(11) - 1)).toBe(10)
  expect(weeksThatFit(widthOf(10) + 15)).toBe(10)
  expect(weeksThatFit(widthOf(11))).toBe(11)
})

test('always renders at least one column', () => {
  expect(weeksThatFit(0)).toBe(1)
  expect(weeksThatFit(5)).toBe(1)
})

describe('weekGrid', () => {
  // 2026-08-03 is a Monday.
  const grid = weekGrid('2026-08-03', 4)

  it('returns seven rows per week', () => {
    expect(grid).toHaveLength(28)
  })

  it('starts every column on a Sunday, so each row is one weekday', () => {
    for (let column = 0; column < 4; column++) {
      const first = grid[column * 7]
      expect(first).not.toBeNull()
      expect(parseKey(first!).getDay()).toBe(0)
    }
  })

  it('places the end date in the final column', () => {
    expect(grid.slice(21)).toContain('2026-08-03')
  })

  it('blanks the days after the end date instead of making them clickable', () => {
    expect(grid.slice(21)).toEqual(['2026-08-02', '2026-08-03', null, null, null, null, null])
  })

  it('runs continuously from the first cell to the end date', () => {
    expect(grid[0]).toBe('2026-07-12')
    for (let i = 1; i < 23; i++) {
      expect(grid[i]).toBe(shiftKey(grid[i - 1]!, 1))
    }
  })

  it('spans a DST transition without gaps or repeats', () => {
    const yearGrid = weekGrid('2026-12-31', 53).filter((key) => key !== null)
    expect(new Set(yearGrid).size).toBe(yearGrid.length)
  })
})

describe('columnTotals', () => {
  const grid = weekGrid('2026-08-03', 3)

  it('sums each week column, skipping blank cells and missing days', () => {
    const amounts = new Map([
      ['2026-07-19', 1],
      ['2026-07-25', 2],
      ['2026-07-26', 1],
      ['2026-08-02', 1],
      ['2026-08-03', 1],
      // After the end date, so not in the grid.
      ['2026-08-04', 1],
    ])
    expect(columnTotals(grid, amounts)).toEqual([3, 1, 2])
  })

  it('gives one zero per column with nothing logged', () => {
    expect(columnTotals(grid, new Map())).toEqual([0, 0, 0])
  })
})
