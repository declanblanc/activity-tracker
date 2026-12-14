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

/** One line: the figure, then a caption. `short` drops "this session" so it fits beside a compact card's name. */
export function TimerReadout({
  startedAt,
  todayTotal,
  short = false,
  className = '',
}: {
  startedAt?: number
  todayTotal: number
  short?: boolean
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

  return (
    <p className={`flex min-w-0 items-baseline gap-2 tabular-nums ${className}`}>
      <span className="text-base leading-5 font-semibold text-ink">{figure}</span>
      <span className={`truncate text-xs ${captionColor}`}>{caption}</span>
    </p>
  )
}
