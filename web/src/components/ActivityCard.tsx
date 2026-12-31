import { Play, Plus, Square } from 'lucide-react'
import {
  useCallback,
  useLayoutEffect,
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
import { captionInk } from './captionInk.ts'
import { popFill } from './fillPop.ts'
import { TimerReadout } from './TimerReading.tsx'
import { WeekBars } from './WeekBars.tsx'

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
      className="flex shrink-0"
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
  /** Goal progress or streak, under the name. Compact cards leave it out. */
  stat?: string
  onOpen: () => void
}

type Badge = 'log' | 'start' | 'stop'

const BADGE_GLYPH: Record<Badge, ReactNode> = {
  log: <Plus className="size-3" strokeWidth={3.5} />,
  start: <Play className="size-2 translate-x-px fill-current" />,
  stop: <Square className="size-2 fill-current" />,
}

/**
 * The icon is the today toggle: an empty ring with the action as a badge, filled once logged or while running.
 * The face is 40px (36px compact); the negative margin lets its 44px target overhang without taking space.
 */
function ToggleIcon({
  activity,
  compact,
  filled,
  pressed,
  running = false,
  badge,
  label,
  onClick,
}: {
  activity: Activity
  compact: boolean
  filled: boolean
  pressed?: boolean
  running?: boolean
  badge?: Badge
  label: string
  onClick: () => void
}) {
  const solid = filled || activity.archived
  const faceRef = useRef<HTMLSpanElement>(null)
  const ringRef = useRef<HTMLSpanElement>(null)
  // The fill of a tap's pop, held solid until the write lands and the face is solid underneath.
  const held = useRef<Animation | null>(null)

  // A layout effect, so the hold lets go in the same frame the solid face first paints.
  useLayoutEffect(() => {
    if (!solid) return
    held.current?.effect?.updateTiming({ fill: 'none' })
    held.current = null
  }, [solid])

  // On the tap, not when the face turns solid: waiting for the write puts a visible lag before the pop.
  const pop = () => {
    if (solid || !faceRef.current || !ringRef.current) return
    // A second tap before the write lands would otherwise orphan the first hold, leaving the face solid for good.
    held.current?.cancel()
    held.current = null
    const fill = popFill(faceRef.current, ringRef.current, activity.color)
    if (!fill) return
    held.current = fill
    // A write that never lands must not leave the face looking done.
    setTimeout(() => {
      if (held.current !== fill) return
      fill.cancel()
      held.current = null
    }, 1000)
  }

  const face = (
    <span
      ref={faceRef}
      aria-hidden
      className={`flex ${compact ? 'size-9 text-base' : 'size-10 text-lg'} shrink-0 items-center justify-center rounded-full ${
        running ? 'activity-live' : ''
      }`}
      style={
        solid
          ? { backgroundColor: activity.color }
          : { boxShadow: `inset 0 0 0 2px ${activity.color}` }
      }
    >
      {activity.icon}
    </span>
  )

  if (activity.archived) return face

  return (
    <button
      type="button"
      onClick={() => {
        pop()
        onClick()
      }}
      aria-label={label}
      aria-pressed={pressed}
      className={`focus-ring relative grid size-11 shrink-0 place-items-center rounded-full transition-transform duration-100 active:scale-90 ${
        compact ? '-m-1' : '-m-0.5'
      }`}
    >
      {face}
      <span
        ref={ringRef}
        aria-hidden
        className={`pointer-events-none absolute ${compact ? 'inset-1' : 'inset-0.5'} rounded-full border-3 opacity-0`}
        style={{ borderColor: activity.color }}
      />
      {badge && (
        <span
          aria-hidden
          className={`absolute grid size-4 place-items-center rounded-full text-slate-950 ${
            compact ? 'right-px bottom-px' : '-right-px -bottom-px'
          }`}
          style={{
            backgroundColor: activity.color,
            // A ring in the card's own fill, so the badge reads as cut out of the face.
            boxShadow: '0 0 0 2px var(--card-fill, var(--color-surface))',
          }}
        >
          {BADGE_GLYPH[badge]}
        </span>
      )}
    </button>
  )
}

function CardShell({
  activity,
  stat,
  onOpen,
  running = false,
  compact = false,
  toggle,
  leading,
  detail,
  children,
}: Shared & {
  running?: boolean
  compact?: boolean
  toggle: ReactNode
  /** Compact cards only: the week strip or timer, at the start of the row. */
  leading?: ReactNode
  /** Under the name: a timer card's reading. */
  detail?: ReactNode
  /** The grid or bars. Compact cards leave it out. */
  children?: ReactNode
}) {
  const tint = { '--activity': activity.color } as CSSProperties
  const name = (
    <span
      className={`block truncate font-bold text-ink transition-colors group-hover:text-accent-ink ${
        compact ? 'text-base' : 'text-[15px] leading-5'
      }`}
    >
      {activity.name}
      {running && <span className="sr-only"> — timer running</span>}
    </span>
  )
  const archived = activity.archived && (
    <span className="block truncate text-xs text-ink-muted">Archived</span>
  )

  return (
    // `panel` and `activity-tint` both set the background, so the tint goes on the inner wrapper.
    <div className={`panel h-full ${activity.archived ? 'opacity-50' : ''}`}>
      <div
        style={tint}
        className={`flex h-full rounded-2xl ${compact ? 'items-center gap-3 p-2.5' : 'gap-3 p-3'} ${
          running ? 'activity-tint activity-rail' : ''
        }`}
      >
        {/* The rail sits right of the grid and last in the DOM, so tab order follows the layout. */}
        {compact ? (
          <>
            {leading}
            <button
              type="button"
              onClick={onOpen}
              className="focus-ring group min-w-0 flex-1 rounded-lg text-right"
            >
              {name}
              {archived}
            </button>
            {toggle}
          </>
        ) : (
          <>
            <div className="flex min-w-0 flex-1 flex-col justify-end">{children}</div>
            <div className="flex w-21 shrink-0 flex-col items-center justify-center gap-1.5">
              {toggle}
              <div className="flex w-full min-w-0 flex-col gap-0.5 text-center">
                <button
                  type="button"
                  onClick={onOpen}
                  className="focus-ring group w-full min-w-0 rounded-lg text-center"
                >
                  {name}
                  {archived}
                </button>
                {detail}
                {stat && <p className={`text-xs tabular-nums ${captionInk(running)}`}>{stat}</p>}
              </div>
            </div>
          </>
        )}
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
  const onDay = activity.archived ? undefined : onToggleDay

  const toggle = running ? (
    <ToggleIcon
      activity={activity}
      compact={compact}
      filled
      running
      badge="stop"
      label={`Stop ${activity.name}`}
      onClick={onStop}
    />
  ) : (
    <ToggleIcon
      activity={activity}
      compact={compact}
      filled={doneToday}
      pressed={doneToday}
      badge={doneToday ? undefined : 'log'}
      label={doneToday ? `Un-log ${activity.name} for today` : `Log ${activity.name} for today`}
      onClick={onToggleToday}
    />
  )

  return (
    <CardShell
      {...shared}
      running={running}
      compact={compact}
      toggle={toggle}
      leading={
        compact && (
          <WeekStrip
            color={activity.color}
            amounts={amounts}
            createdAt={activity.createdAt}
            today={today}
            onToggleDay={onDay}
          />
        )
      }
    >
      {!compact && (
        <div ref={strip}>
          <HeatGrid
            color={activity.color}
            amounts={amounts}
            createdAt={activity.createdAt}
            today={today}
            weeks={weeks}
            fillWidth
            fadeHistory
            // Days only: a duration target is milliseconds, which no column of squares can score.
            weeklyTarget={
              activity.measure === 'count' ? (targetAt(activity, 'week') ?? undefined) : undefined
            }
            onDayActivate={onDay}
          />
        </div>
      )}
    </CardShell>
  )
}

export function DurationCard({
  startedAt,
  todayTotal,
  weekTotals,
  compact = false,
  onStart,
  onStop,
  ...shared
}: Shared & {
  startedAt?: number
  todayTotal: number
  /** One per heat-grid week, oldest first. */
  weekTotals: number[]
  compact?: boolean
  onStart: () => void
  onStop: () => void
}) {
  const { activity } = shared
  const running = startedAt !== undefined
  const [strip, weeks] = useFittingWeeks(HISTORY_WEEKS)

  return (
    <CardShell
      {...shared}
      running={running}
      compact={compact}
      toggle={
        <ToggleIcon
          activity={activity}
          compact={compact}
          filled={running}
          running={running}
          badge={running ? 'stop' : 'start'}
          label={`${running ? 'Stop' : 'Start'} ${activity.name}`}
          onClick={running ? onStop : onStart}
        />
      }
      leading={compact && <TimerReadout startedAt={startedAt} todayTotal={todayTotal} />}
      detail={!compact && <TimerReadout startedAt={startedAt} todayTotal={todayTotal} wrap />}
    >
      {!compact && (
        <div className="flex flex-1 flex-col" ref={strip}>
          <WeekBars color={activity.color} totals={weekTotals} weeks={weeks} />
        </div>
      )}
    </CardShell>
  )
}
