import { GAP, SQUARE } from '../lib/heatStrip.ts'

/** One bar per heat-grid column, oldest first, so a timer card lines up with a habit card beside it. */
export function WeekBars({
  color,
  totals,
  weeks,
  height,
  running = false,
  className = '',
}: {
  color: string
  totals: number[]
  weeks: number
  height: number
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
      className={`flex items-end justify-between ${className}`}
      style={{ height, gap: GAP }}
    >
      {shown.map((total, index) => {
        const filled = total > 0 && peak > 0
        return (
          <div
            key={shown.length - index}
            className="shrink-0 rounded-[3px]"
            style={{
              width: SQUARE,
              height: filled ? Math.max(4, Math.round((total / peak) * height)) : 3,
              backgroundColor: filled ? color : empty,
              outline: index === shown.length - 1 ? '2px solid var(--color-ink-muted)' : undefined,
              outlineOffset: 1,
            }}
          />
        )
      })}
    </div>
  )
}
