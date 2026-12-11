import { formatDuration, formatElapsed } from '../lib/format.ts'
import { useNow } from '../lib/useNow.ts'

/** Owns the once-a-second tick, so the screen does not re-render every card each second. */
export function TimerReading({
  startedAt,
  todayTotal,
}: {
  startedAt?: number
  /** ponytail: arrives on the screen's slower tick, so a running timer can read up to 30s behind ("0m today" in the first half-minute). Pass the screen's `now` down if that grates. */
  todayTotal: number
}) {
  const now = useNow(1000)

  if (startedAt !== undefined) {
    return `${formatElapsed(now - startedAt)} · ${formatDuration(todayTotal)} today`
  }
  return todayTotal > 0 ? `${formatDuration(todayTotal)} today` : 'Not started today'
}

export function TimerReadout({
  startedAt,
  todayTotal,
  compact = false,
}: {
  startedAt?: number
  todayTotal: number
  compact?: boolean
}) {
  const now = useNow(1000)
  const running = startedAt !== undefined

  const [figure, caption] = running
    ? [formatElapsed(now - startedAt), `this session · ${formatDuration(todayTotal)} today`]
    : [formatDuration(todayTotal), 'today']

  // `ink-muted` on a tint is under 4.5:1.
  const captionColor = running ? 'text-ink-soft' : 'text-ink-muted'

  if (compact) {
    return (
      <p className="mt-2 flex min-w-0 items-baseline gap-2 tabular-nums">
        <span className="text-base leading-5 font-semibold text-ink">{figure}</span>
        <span className={`truncate text-xs ${captionColor}`}>{caption}</span>
      </p>
    )
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center pt-4 pb-2">
      <p className="text-4xl leading-none font-semibold tracking-tight text-ink tabular-nums">
        {figure}
      </p>
      <p className={`mt-2 truncate text-xs ${captionColor}`}>{caption}</p>
    </div>
  )
}
