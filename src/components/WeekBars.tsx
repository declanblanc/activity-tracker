import { fadeStrength, GAP, SQUARE } from '../lib/heatStrip.ts'
import { GRID_HEIGHT } from './HeatGrid.tsx'

/**
 * One bar per heat-grid column, oldest first, so a timer card lines up with a habit card beside it.
 * Fills the card's height, never shorter than the heat grid. Older bars fade like the grid's columns.
 */
export function WeekBars({
  color,
  totals,
  weeks,
}: {
  color: string
  totals: number[]
  weeks: number
}) {
  const shown = totals.slice(-weeks)
  const peak = Math.max(0, ...shown)

  return (
    <div
      aria-hidden="true"
      className="flex flex-1 items-end justify-between"
      style={{ minHeight: GRID_HEIGHT, gap: GAP }}
    >
      {shown.map((total, index) => {
        const strength = (fadeStrength(index, shown.length, total > 0) * 100).toFixed(1)
        const fill = total > 0 ? color : 'var(--square-fill, var(--color-raised))'
        return (
          <div
            key={shown.length - index}
            className="shrink-0 rounded-[3px]"
            style={{
              width: SQUARE,
              height: total > 0 ? `max(4px, ${((total / peak) * 100).toFixed(1)}%)` : 3,
              backgroundColor: `color-mix(in oklab, ${fill} ${strength}%, transparent)`,
              outline: index === shown.length - 1 ? '2px solid var(--color-ink-muted)' : undefined,
              outlineOffset: 1,
            }}
          />
        )
      })}
    </div>
  )
}
