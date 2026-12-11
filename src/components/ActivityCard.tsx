import { Play, Square } from 'lucide-react'
import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import type { Activity, DateKey } from '../data/types.ts'
import { targetAt } from '../lib/accounting/goals.ts'
import { formatAmount } from '../lib/format.ts'
import { GAP, SQUARE, weeksThatFit } from '../lib/heatStrip.ts'
import { formatKey, shiftKey } from '../lib/time.ts'
import { HeatGrid } from './HeatGrid.tsx'
import { TimerReadout } from './TimerReading.tsx'

export const CARD_MAX_WEEKS = 26

function useFittingWeeks(max: number) {
  const [weeks, setWeeks] = useState(max)
  const observer = useRef<ResizeObserver | null>(null)

  // Callback ref, not an effect: the strip remounts when the card toggles compact, and an effect would not re-observe it.
  const strip = useCallback(
    (element: HTMLDivElement | null) => {
      observer.current?.disconnect()
      if (!element) return

      const measure = () => setWeeks(Math.min(max, weeksThatFit(element.clientWidth)))
      measure()

      observer.current = new ResizeObserver(measure)
      observer.current.observe(element)
    },
    [max],
  )

  return [strip, weeks] as const
}

const COMPACT_DAYS = 7

function WeekStrip({
  color,
  amounts,
  today,
  onToggleDay,
}: {
  color: string
  amounts: Map<DateKey, number>
  today: DateKey
  onToggleDay?: (day: DateKey) => void
}) {
  const days = Array.from({ length: COMPACT_DAYS }, (_, index) =>
    shiftKey(today, index - (COMPACT_DAYS - 1)),
  )

  return (
    <div
      className="mt-2 flex"
      style={{ '--activity': color, gap: `${GAP}px` } as CSSProperties}
    >
      {days.map((day) => {
        const done = (amounts.get(day) ?? 0) > 0
        const shared = {
          className: 'heat-square',
          style: { width: SQUARE, height: SQUARE } as CSSProperties,
          'data-credit': done ? 'full' : 'none',
          'data-today': day === today,
          title: formatKey(day),
        }
        const label = `${formatKey(day)} — ${done ? 'completed' : 'not completed'}`

        if (!onToggleDay) return <div key={day} {...shared} aria-label={label} />

        return (
          <button
            key={day}
            type="button"
            {...shared}
            aria-label={label}
            aria-pressed={done}
            onClick={() => onToggleDay(day)}
          />
        )
      })}
    </div>
  )
}

type Shared = {
  activity: Activity
  onOpen: () => void
}

const roundAction = (compact: boolean) =>
  `focus-ring ${compact ? 'size-9' : 'size-11'} shrink-0 rounded-full transition-transform duration-100 active:scale-90`

const streakLabel = (length: number, unit: 'day' | 'week') =>
  length > 0 ? `${length} ${unit} streak` : 'No streak yet'

function goalSummary(
  activity: Activity,
  thisPeriod: number,
  streak: number,
  total: number,
): string {
  const weekly = targetAt(activity, 'week')
  if (weekly !== null) {
    const done = formatAmount(activity.measure, thisPeriod, true)
    const goal = formatAmount(activity.measure, weekly, true)
    return `${done} of ${goal} this week · ${streakLabel(streak, 'week')}`
  }
  return `${streakLabel(streak, 'day')} · ${formatAmount(activity.measure, total)} total`
}

function CardShell({
  activity,
  onOpen,
  summary,
  running = false,
  compact = false,
  action,
  children,
}: Shared & {
  summary: ReactNode
  running?: boolean
  compact?: boolean
  action: ReactNode
  children?: ReactNode
}) {
  return (
    // `panel` and `activity-tint` both set the background, so the tint goes on the inner wrapper.
    <div className={`panel h-full ${activity.archived ? 'opacity-50' : ''}`}>
      <div
        style={{ '--activity': activity.color } as CSSProperties}
        className={`flex h-full flex-col rounded-2xl ${compact ? 'p-2.5' : 'p-4'} ${running ? 'activity-tint activity-rail' : ''}`}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onOpen}
            className="focus-ring group flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
          >
            <span
              aria-hidden
              className={`flex ${compact ? 'size-6' : 'size-8'} shrink-0 items-center justify-center rounded-full text-sm ${
                running ? 'activity-live' : ''
              }`}
              style={{ backgroundColor: activity.color }}
            >
              {activity.icon}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold text-ink transition-colors group-hover:text-accent-ink">
                {activity.name}
                {running && <span className="sr-only"> — timer running</span>}
              </span>
              {/* `ink-muted` on any tint is under 4.5:1, so a running card lifts this line. */}
              <span
                className={`block truncate text-xs tabular-nums ${
                  running ? 'text-ink-soft' : 'text-ink-muted'
                }`}
              >
                {activity.archived ? 'Archived' : summary}
              </span>
            </span>
          </button>

          {!activity.archived && action}
        </div>

        {children}
      </div>
    </div>
  )
}

export function CountCard({
  amounts,
  today,
  thisWeek,
  streak,
  total,
  running = false,
  compact = false,
  onToggleToday,
  onToggleDay,
  onStop,
  ...shared
}: Shared & {
  amounts: Map<DateKey, number>
  today: DateKey
  thisWeek: number
  streak: number
  total: number
  running?: boolean
  compact?: boolean
  onToggleToday: () => void
  onToggleDay: (day: DateKey) => void
  onStop: () => void
}) {
  const { activity } = shared
  const doneToday = (amounts.get(today) ?? 0) > 0
  const [strip, weeks] = useFittingWeeks(CARD_MAX_WEEKS)
  const round = roundAction(compact)

  return (
    <CardShell
      {...shared}
      running={running}
      compact={compact}
      summary={goalSummary(activity, thisWeek, streak, total)}
      action={
        running ? (
          // Filled: a ghost button has nothing to read against on the tint.
          <button
            type="button"
            onClick={onStop}
            aria-label={`Stop ${activity.name}`}
            className={`${round} grid place-items-center`}
            style={{ backgroundColor: activity.color, color: 'var(--color-slate-950)' }}
          >
            <Square className="size-4 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleToday}
            aria-pressed={doneToday}
            aria-label={
              doneToday ? `Un-log ${activity.name} for today` : `Log ${activity.name} for today`
            }
            className={`${round} grid place-items-center text-lg font-semibold`}
            style={{
              backgroundColor: doneToday ? activity.color : 'transparent',
              boxShadow: doneToday ? 'none' : `inset 0 0 0 2px ${activity.color}`,
              color: doneToday ? 'var(--color-slate-950)' : activity.color,
            }}
          >
            {doneToday ? '✓' : '+'}
          </button>
        )
      }
    >
      {compact ? (
        <WeekStrip
          color={activity.color}
          amounts={amounts}
          today={today}
          onToggleDay={activity.archived ? undefined : onToggleDay}
        />
      ) : (
        <div className="mt-3" ref={strip}>
          <HeatGrid
            color={activity.color}
            amounts={amounts}
            today={today}
            weeks={weeks}
            // Days only: a duration target is milliseconds, which no column of squares can score.
            weeklyTarget={
              activity.measure === 'count' ? (targetAt(activity, 'week') ?? undefined) : undefined
            }
            onDayActivate={activity.archived ? undefined : onToggleDay}
          />
        </div>
      )}
    </CardShell>
  )
}

export function DurationCard({
  thisWeek,
  streak,
  total,
  startedAt,
  todayTotal,
  compact = false,
  onStart,
  onStop,
  ...shared
}: Shared & {
  thisWeek: number
  streak: number
  total: number
  startedAt?: number
  todayTotal: number
  compact?: boolean
  onStart: () => void
  onStop: () => void
}) {
  const { activity } = shared
  const running = startedAt !== undefined

  return (
    <CardShell
      {...shared}
      running={running}
      compact={compact}
      summary={goalSummary(activity, thisWeek, streak, total)}
      action={
        <button
          type="button"
          onClick={running ? onStop : onStart}
          aria-pressed={running}
          aria-label={`${running ? 'Stop' : 'Start'} ${activity.name}`}
          className={`${roundAction(compact)} grid place-items-center`}
          style={{
            backgroundColor: running ? activity.color : 'transparent',
            boxShadow: running ? 'none' : `inset 0 0 0 2px ${activity.color}`,
            color: running ? 'var(--color-slate-950)' : activity.color,
          }}
        >
          {running ? (
            <Square className="size-4 fill-current" />
          ) : (
            <Play className="size-4 translate-x-px fill-current" />
          )}
        </button>
      }
    >
      <TimerReadout startedAt={startedAt} todayTotal={todayTotal} compact={compact} />
    </CardShell>
  )
}
