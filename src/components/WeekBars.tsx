import { fadeStrength, GAP, SQUARE } from '../lib/heatStrip.ts'

/**
 * One bar per heat-grid column, oldest first, so a timer card lines up with a habit card beside it.
 * Fills the height it is given, never less than `minHeight`, so a taller card gets taller bars.
 * Older bars fade like the heat grid's columns: the fill fades, not the bar, so the current week's outline stays solid.
 */
export function WeekBars({
  color,
  totals,
  weeks,
  minHeight,
  running = false,
  className = '',
}: {
  color: string
  totals: number[]
  weeks: number
  minHeight: number
  running?: boolean
  className?: string
}) {
  const shown = totals.slice(-weeks)
  const peak = Math.max(0, ...shown)
  // Same re-tint as an empty heat square, which the running tint would otherwise hide.
  const empty = running
    ? `color-mix(in oklab, ${color} 8%, var(--color-raised))`
    : 'var(--color-raised)'

  return (
    <div
      aria-hidden="true"
      className={`flex flex-1 items-end justify-between ${className}`}
      style={{ minHeight, gap: GAP }}
    >
      {shown.map((total, index) => {
        const filled = total > 0 && peak > 0
        const strength = (fadeStrength(index, shown.length) * 100).toFixed(1)
        return (
          <div
            key={shown.length - index}
            className="shrink-0 rounded-[3px]"
            style={{
              width: SQUARE,
              height: filled ? `max(4px, ${((total / peak) * 100).toFixed(1)}%)` : 3,
              backgroundColor: `color-mix(in oklab, ${filled ? color : empty} ${strength}%, transparent)`,
              outline: index === shown.length - 1 ? '2px solid var(--color-ink-muted)' : undefined,
              outlineOffset: 1,
            }}
          />
        )
      })}
    </div>
  )
}
