import { formatDuration, formatElapsed } from '../lib/format.ts'
import { useNow } from '../lib/useNow.ts'

/** Owns the once-a-second tick, so the screen does not re-render every card each second. */
export function TimerReading({
  startedAt,
  todayTotal,
}: {
  startedAt?: number
  /** Arrives on the screen's slower tick, so a running timer can read up to 30s behind ("0m today" in the first half-minute). Pass the screen's `now` down if that grates. */
  todayTotal: number
}) {
  const now = useNow(1000)

  if (startedAt !== undefined) {
    return `${formatElapsed(now - startedAt)} · ${formatDuration(todayTotal)} today`
  }
  return todayTotal > 0 ? `${formatDuration(todayTotal)} today` : 'Not started today'
}

/**
 * The figure, then a caption. `short` drops "this session" so it fits beside a compact card's name;
 * `wrap` sets both at caption size, centred, wrapping only when a running timer needs it, for the narrow rail.
 */
export function TimerReadout({
  startedAt,
  todayTotal,
  short = false,
  wrap = false,
  className = '',
}: {
  startedAt?: number
  todayTotal: number
  short?: boolean
  wrap?: boolean
  className?: string
}) {
  const now = useNow(1000)
  const running = startedAt !== undefined
  const today = `${formatDuration(todayTotal)} today`

  const [figure, caption] = running
    ? [formatElapsed(now - startedAt), short ? today : `this session · ${today}`]
    : [formatDuration(todayTotal), 'today']

  // `ink-muted` on a tint is under 4.5:1.
  const captionColor = running ? 'text-ink-soft' : 'text-ink-muted'

  if (wrap) {
    return (
      // A span: the rail sets it inside the name's button, where a <p> is invalid.
      <span
        className={`flex min-w-0 flex-wrap items-baseline justify-center gap-x-1.5 tabular-nums ${className}`}
      >
        <span className="text-xs font-semibold text-ink">{figure}</span>
        <span className={`text-xs ${captionColor}`}>{caption}</span>
      </span>
    )
  }

  return (
    <p className={`flex min-w-0 items-baseline gap-2 tabular-nums ${className}`}>
      <span className="text-base leading-5 font-semibold text-ink">{figure}</span>
      <span className={`truncate text-xs ${captionColor}`}>{caption}</span>
    </p>
  )
}
