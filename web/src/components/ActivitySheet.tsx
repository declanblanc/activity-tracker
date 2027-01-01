import { ChevronLeft, ChevronRight, Play, Square, X } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import type { Activity, DateKey } from '../data/types.ts'
import { targetAt } from '../lib/accounting/goals.ts'
import { targetIn } from '../lib/days.ts'
import { formatAmount } from '../lib/format.ts'
import { HOUR, MINUTE, periodWindow } from '../lib/time.ts'
import { HeatGrid } from './HeatGrid.tsx'
import { TimerReading } from './TimerReading.tsx'
import TimeSpent from './TimeSpent.tsx'
import Button, { IconButton } from './ui/Button.tsx'
import Meter from './ui/Meter.tsx'
import Stat from './ui/Stat.tsx'

const SHEET_WEEKS = 53

export default function ActivitySheet({
  activity,
  amounts,
  timedActivities,
  today,
  now,
  thisPeriod,
  streak,
  longest,
  total,
  startedAt,
  todayTotal,
  onDayActivate,
  onStart,
  onStop,
  onEdit,
  onArchive,
  onMoveEarlier,
  onMoveLater,
  onDelete,
  onClose,
}: {
  activity: Activity
  amounts: Map<DateKey, number>
  timedActivities: Activity[]
  today: DateKey
  now: number
  thisPeriod: number
  streak: number
  longest: number
  total: number
  startedAt?: number
  todayTotal: number
  onDayActivate: (day: DateKey) => string | undefined
  onStart: () => void
  onStop: () => void
  onEdit: () => void
  onArchive: () => void
  onMoveEarlier?: () => void
  onMoveLater?: () => void
  onDelete: () => void
  onClose: () => void
}) {
  // Closing the sheet forgets this, like the half-typed entry correction.
  const [dayNote, setDayNote] = useState<string>()
  const activateDay = (day: DateKey) => setDayNote(onDayActivate(day))

  const running = startedAt !== undefined
  const streakPeriod = activity.targetPeriod ?? 'day'
  const streakUnit = (count: number) => (count === 1 ? streakPeriod : `${streakPeriod}s`)
  const counted = activity.measure === 'count'

  const history = (
    <HistoryGrid
      activity={activity}
      amounts={amounts}
      today={today}
      weeklyTarget={counted ? (targetAt(activity, 'week') ?? undefined) : undefined}
      heading={counted ? 'Past year' : 'Checked off'}
      note={dayNote}
      onDayActivate={activateDay}
    />
  )
  const timeSpent = <TimeSpent activity={activity} timedActivities={timedActivities} now={now} />

  return (
    <div
      style={{ '--activity': activity.color } as CSSProperties}
      className="flex min-h-full flex-col bg-surface p-5"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-lg"
          style={{ backgroundColor: activity.color }}
        >
          {activity.icon}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold break-words text-ink">{activity.name}</h2>
          {activity.description && (
            <p className="mt-0.5 text-sm text-ink-muted">{activity.description}</p>
          )}
        </div>
        <IconButton label="Close" onClick={onClose} className="-mt-1 -mr-1 size-9">
          <X className="size-5" />
        </IconButton>
      </div>

      <GoalLine activity={activity} thisPeriod={thisPeriod} now={now} />

      {!activity.archived && (
        <div className="mt-4 flex items-center gap-2">
          <IconButton
            label={`${running ? 'Stop' : 'Start'} ${activity.name}`}
            variant="quiet"
            aria-pressed={running}
            onClick={running ? onStop : onStart}
          >
            {running ? <Square className="size-4" /> : <Play className="size-5" />}
          </IconButton>
          <p className="min-w-0 flex-1 truncate text-sm tabular-nums text-ink-soft">
            <TimerReading startedAt={startedAt} todayTotal={todayTotal} />
          </p>
        </div>
      )}

      <dl className="mt-5 grid grid-cols-3 gap-2">
        <Stat label="Current streak" value={streak} unit={streakUnit(streak)} />
        <Stat label="Longest streak" value={longest} unit={streakUnit(longest)} />
        <TotalStat activity={activity} total={total} />
      </dl>

      {counted ? (
        <>
          {history}
          {timeSpent}
        </>
      ) : (
        <>
          {timeSpent}
          {history}
        </>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-8">
        <Button variant="quiet" onClick={onEdit}>
          Edit
        </Button>

        {/* Earlier/later, not up/down: the dashboard grid auto-fills, so "up" can mean left. */}
        <IconButton
          label={`Move ${activity.name} earlier`}
          variant="quiet"
          onClick={onMoveEarlier}
          disabled={!onMoveEarlier}
        >
          <ChevronLeft className="size-4" />
        </IconButton>
        <IconButton
          label={`Move ${activity.name} later`}
          variant="quiet"
          onClick={onMoveLater}
          disabled={!onMoveLater}
        >
          <ChevronRight className="size-4" />
        </IconButton>

        <Button variant="quiet" onClick={onArchive} className="ml-auto">
          {activity.archived ? 'Unarchive' : 'Archive'}
        </Button>
        {/* The only route to a delete: a labelled button, never a gesture. */}
        <Button variant="danger" onClick={onDelete}>
          Delete
        </Button>
      </div>
    </div>
  )
}

// Whole units only: "544h 41m" does not fit a third of a 375px sheet.
function TotalStat({ activity, total }: { activity: Activity; total: number }) {
  if (activity.measure === 'count') {
    return <Stat label="Total" value={formatAmount('count', total, true)} unit="days" />
  }
  return total >= HOUR ? (
    <Stat label="Total" value={Math.round(total / HOUR)} unit="hours" />
  ) : (
    <Stat label="Total" value={Math.round(total / MINUTE)} unit="min" />
  )
}

function HistoryGrid({
  activity,
  amounts,
  today,
  weeklyTarget,
  heading,
  note,
  onDayActivate,
}: {
  activity: Activity
  amounts: Map<DateKey, number>
  today: DateKey
  weeklyTarget?: number
  heading: string
  note?: string
  onDayActivate: (day: DateKey) => void
}) {
  return (
    <div className="mt-6">
      <h3 className="mb-2 text-sm font-medium text-ink-muted">{heading}</h3>
      <HeatGrid
        color={activity.color}
        amounts={amounts}
        createdAt={activity.createdAt}
        today={today}
        weeks={SHEET_WEEKS}
        weeklyTarget={weeklyTarget}
        onDayActivate={activity.archived ? undefined : onDayActivate}
      />
      {note ? (
        <p role="status" className="mt-2 text-2xs text-ink-soft">
          {note}
        </p>
      ) : (
        <p className="mt-2 text-2xs text-ink-muted">Tap any past day to fill it in or clear it.</p>
      )}
    </div>
  )
}

function GoalLine({ activity, thisPeriod, now }: { activity: Activity; thisPeriod: number; now: number }) {
  if (!activity.targetPeriod) return null
  const target = targetIn(activity, periodWindow(now, activity.targetPeriod))
  if (!target) return null

  if (activity.measure === 'count' && activity.targetPeriod === 'day') {
    return <p className="mt-4 text-sm text-ink-muted">Goal: once a day.</p>
  }

  const goal = formatAmount(activity.measure, target)
  const soFar = formatAmount(activity.measure, thisPeriod)
  const per = `a ${activity.targetPeriod}`
  const left = target - thisPeriod

  return (
    <div className="mt-4">
      <p className="text-sm text-ink-muted">
        Goal: {goal} {per}
        {activity.targetPeriod !== 'day' && ` — ${soFar} so far this ${activity.targetPeriod}`}.
        {left > 0 && ` ${formatAmount(activity.measure, left)} to go!`}
      </p>
      {activity.measure === 'duration' && (
        <Meter fraction={thisPeriod / target} color={activity.color} />
      )}
    </div>
  )
}
