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
import { HISTORY_WEEKS } from '../lib/activityStats.ts'
import { isChecked, trackedSince } from '../lib/days.ts'
import { GAP, SQUARE, weeksThatFit } from '../lib/heatStrip.ts'
import { shiftKey } from '../lib/time.ts'
import { DaySquare, HeatGrid } from './HeatGrid.tsx'
import { TimerReadout } from './TimerReading.tsx'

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

const STRIP_SQUARE: CSSProperties = { width: SQUARE, height: SQUARE }

function WeekStrip({
  color,
  amounts,
  createdAt,
  today,
  onToggleDay,
}: {
  color: string
  amounts: Map<DateKey, number>
  createdAt: number
  today: DateKey
  onToggleDay?: (day: DateKey) => void
}) {
  const days = Array.from({ length: COMPACT_DAYS }, (_, index) =>
    shiftKey(today, index - (COMPACT_DAYS - 1)),
  )
  const since = trackedSince(createdAt, amounts)

  return (
    <div
      className="mt-2 flex"
      style={{ '--activity': color, gap: `${GAP}px` } as CSSProperties}
    >
      {days.map((day) => (
        <DaySquare
          key={day}
          day={day}
          today={today}
          done={isChecked(amounts, day)}
          untracked={day < since}
          style={STRIP_SQUARE}
          onActivate={onToggleDay}
        />
      ))}
    </div>
  )
}

type Shared = {
  activity: Activity
  onOpen: () => void
}

const roundAction = (compact: boolean) =>
  `focus-ring ${compact ? 'size-9' : 'size-11'} shrink-0 rounded-full transition-transform duration-100 active:scale-90`

const toggleStyle = (color: string, on: boolean): CSSProperties => ({
  backgroundColor: on ? color : 'transparent',
  boxShadow: on ? 'none' : `inset 0 0 0 2px ${color}`,
  color: on ? 'var(--color-slate-950)' : color,
})

function CardShell({
  activity,
  onOpen,
  running = false,
  compact = false,
  action,
  children,
}: Shared & {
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
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpen}
            className="focus-ring group flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
          >
            <span
              aria-hidden
              className={`flex ${compact ? 'size-7 text-sm' : 'size-10 text-lg'} shrink-0 items-center justify-center rounded-full ${
                running ? 'activity-live' : ''
              }`}
              style={{ backgroundColor: activity.color }}
            >
              {activity.icon}
            </span>
            <span className="min-w-0">
              <span
                className={`block truncate font-bold text-ink transition-colors group-hover:text-accent-ink ${
                  compact ? 'text-base' : 'text-xl'
                }`}
              >
                {activity.name}
                {running && <span className="sr-only"> — timer running</span>}
              </span>
              {activity.archived && (
                <span className="block truncate text-xs text-ink-muted">Archived</span>
              )}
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
  running = false,
  compact = false,
  onToggleToday,
  onToggleDay,
  onStop,
  ...shared
}: Shared & {
  amounts: Map<DateKey, number>
  today: DateKey
  running?: boolean
  compact?: boolean
  onToggleToday: () => void
  onToggleDay: (day: DateKey) => void
  onStop: () => void
}) {
  const { activity } = shared
  const doneToday = isChecked(amounts, today)
  const [strip, weeks] = useFittingWeeks(HISTORY_WEEKS)
  const round = roundAction(compact)

  return (
    <CardShell
      {...shared}
      running={running}
      compact={compact}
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
            style={toggleStyle(activity.color, doneToday)}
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
          createdAt={activity.createdAt}
          today={today}
          onToggleDay={activity.archived ? undefined : onToggleDay}
        />
      ) : (
        <div className="mt-3" ref={strip}>
          <HeatGrid
            color={activity.color}
            amounts={amounts}
            createdAt={activity.createdAt}
            today={today}
            weeks={weeks}
            fillWidth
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
  startedAt,
  todayTotal,
  compact = false,
  onStart,
  onStop,
  ...shared
}: Shared & {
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
      action={
        <button
          type="button"
          onClick={running ? onStop : onStart}
          aria-pressed={running}
          aria-label={`${running ? 'Stop' : 'Start'} ${activity.name}`}
          className={`${roundAction(compact)} grid place-items-center`}
          style={toggleStyle(activity.color, running)}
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
