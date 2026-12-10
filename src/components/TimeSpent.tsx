import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { getEntriesForActivity } from '../data/entries.ts'
import { isOpen, type Activity, type Entry } from '../data/types.ts'
import { perActivityTotals } from '../lib/accounting/totals.ts'
import { formatDuration, formatSlice, formatSpan, formatTime } from '../lib/format.ts'
import {
  dateKey,
  FINER,
  parseKey,
  slicesOf,
  spanWindow,
  stepSpan,
  todayKey,
  type Span,
  type TimeWindow,
} from '../lib/time.ts'
import EntryForm from './EntryForm.tsx'
import { blankDraft, draftFrom, type Draft } from './entryDraft.ts'
import Button, { IconButton } from './ui/Button.tsx'

const SPANS: { value: Span; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]

/** Where a stretch added to a past day starts by default: the middle of it, not its last hour. */
const PAST_DAY_DEFAULT_END = 13 * 60 * 60 * 1000

/**
 * How much time went into one activity over a day, a week, a month or a year — and, on the day
 * scale, the stretches that made it up, which is where they get corrected.
 *
 * One span at a time: a dropdown picks the scale, arrows step through history, and the label opens
 * a date picker for a jump. Above a day, the span is cut into the next scale down (a year into
 * months, a month into weeks, a week into days), each a row with a bar, and tapping a row opens it.
 * So any day ever is a few taps away without the list ever holding more than a month of rows.
 *
 * Reads its own entries, one span's worth, rather than slicing the dashboard's year: that year is
 * exactly the bound this replaced. A stretch that crosses midnight is clipped to each day it
 * touches, so a day's total counts only the part of it that fell on that day.
 *
 * Scale, position and any half-typed correction are component state: the sheet unmounts when it
 * closes, which is what puts the view back on today next time.
 */
export default function TimeSpent({
  activity,
  timedActivities,
  now,
}: {
  activity: Activity
  /** Every activity an entry can be moved to, for the entry form's picker. */
  timedActivities: Activity[]
  now: number
}) {
  const [span, setSpan] = useState<Span>('day')
  const [at, setAt] = useState(now)
  const [draft, setDraft] = useState<Draft | null>(null)

  const shown = spanWindow(at, span)
  const entries = useLiveQuery(
    () => getEntriesForActivity(activity.id, shown.start, shown.end),
    [activity.id, shown.start, shown.end],
  )

  const total = (part: TimeWindow) =>
    entries ? (perActivityTotals(entries, part, now).get(activity.id) ?? 0) : 0
  const isCurrent = shown.start <= now && now < shown.end

  const open = (next: Span, nextAt: number) => {
    setSpan(next)
    setAt(nextAt)
    setDraft(null)
  }

  const addTime = () => {
    // The hour just gone when looking at today; the middle of the day when looking back at one.
    const end = span === 'day' && !isCurrent ? shown.start + PAST_DAY_DEFAULT_END : now
    setDraft({ ...blankDraft(end), activityId: activity.id })
  }

  return (
    <section className="mt-6" aria-label="Time spent">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="flex-1 text-sm font-medium text-ink-muted">Time spent</h3>
        <label className="sr-only" htmlFor={`span-${activity.id}`}>
          Period
        </label>
        <select
          id={`span-${activity.id}`}
          value={span}
          onChange={(event) => open(event.target.value as Span, at)}
          className="focus-ring min-h-9 rounded-lg bg-raised px-2 text-xs text-ink"
        >
          {SPANS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {!activity.archived && (
          <Button variant="quiet" className="min-h-9 px-3 text-xs" onClick={addTime}>
            <Plus className="size-3.5" aria-hidden />
            Add time
          </Button>
        )}
      </div>

      <SpanStepper
        label={formatSpan(shown, span, now)}
        total={entries ? formatDuration(total(shown)) : ''}
        at={at}
        onStep={(direction) => open(span, stepSpan(at, span, direction))}
        // No stepping into a span that has not started: it could only ever read 0m.
        canStepForward={shown.end <= now}
        onPick={(picked) => open(span, picked)}
      />

      {/* Only a new entry belongs up here. An edit belongs under the row it corrects. */}
      {draft && !draft.id && (
        <EntryForm
          className="panel mt-3 p-4"
          draft={draft}
          activities={timedActivities}
          onChange={setDraft}
          onClose={() => setDraft(null)}
        />
      )}

      {entries &&
        (span === 'day' ? (
          <DayEntries
            day={shown}
            entries={entries}
            now={now}
            draft={draft}
            timedActivities={timedActivities}
            onDraft={setDraft}
          />
        ) : (
          <Slices
            span={span}
            whole={shown}
            now={now}
            total={total}
            onOpen={(slice) => open(FINER[span] ?? 'day', slice.start)}
          />
        ))}
    </section>
  )
}

/**
 * The span's name and total between two arrows. The name is also the date picker, for the jump the
 * arrows would take a hundred taps to make.
 */
function SpanStepper({
  label,
  total,
  at,
  onStep,
  canStepForward,
  onPick,
}: {
  label: string
  total: string
  at: number
  onStep: (direction: -1 | 1) => void
  canStepForward: boolean
  onPick: (at: number) => void
}) {
  const picker = useRef<HTMLInputElement>(null)

  const openPicker = () => {
    const input = picker.current
    if (!input) return
    // `showPicker` is the only way to open a date input from a different control. Where it is
    // missing or refused, focusing the input still lets a keyboard type a date into it.
    try {
      input.showPicker()
    } catch {
      input.focus()
    }
  }

  return (
    <div className="flex items-center gap-1 rounded-xl bg-raised p-1">
      <IconButton label="Previous" onClick={() => onStep(-1)}>
        <ChevronLeft className="size-5" />
      </IconButton>
      <div className="relative min-w-0 flex-1">
        <button
          type="button"
          onClick={openPicker}
          aria-label={`${label}, ${total}. Choose a date`}
          className="focus-ring flex w-full flex-col items-center rounded-lg px-2 py-1 hover:bg-raised-hover"
        >
          <span className="flex max-w-full items-center gap-1.5 text-sm text-ink-soft">
            <span className="truncate">{label}</span>
            <CalendarDays aria-hidden className="size-3.5 shrink-0 text-ink-muted" />
          </span>
          <span className="text-xl font-bold text-ink tabular-nums">{total || ' '}</span>
        </button>
        {/* Under the button rather than hidden, so the native picker opens anchored to it. */}
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden
          value={dateKey(at)}
          max={todayKey()}
          onChange={(event) => {
            if (event.target.value) onPick(parseKey(event.target.value).getTime())
          }}
          className="pointer-events-none absolute inset-0 -z-10 opacity-0"
        />
      </div>
      <IconButton label="Next" onClick={() => onStep(1)} disabled={!canStepForward}>
        <ChevronRight className="size-5" />
      </IconButton>
    </div>
  )
}

/**
 * The span cut one scale finer, a row each, with a bar against the biggest row in view.
 *
 * An empty row is still a row, `0m` with an empty track: a quiet week is the thing to see. A row
 * that has not started yet is not, since it could only be empty.
 */
function Slices({
  span,
  whole,
  now,
  total,
  onOpen,
}: {
  span: Span
  whole: TimeWindow
  now: number
  total: (slice: TimeWindow) => number
  onOpen: (slice: TimeWindow) => void
}) {
  const finer = FINER[span] ?? 'day'
  const rows = slicesOf(whole, span)
    .filter((slice) => slice.start <= now)
    .map((slice) => ({ slice, amount: total(slice) }))
    .reverse()
  const most = Math.max(0, ...rows.map((row) => row.amount))

  return (
    <ul className="mt-3 flex flex-col gap-1.5">
      {rows.map(({ slice, amount }) => {
        const current = slice.start <= now && now < slice.end
        return (
          <li key={slice.start}>
            <button
              type="button"
              onClick={() => onOpen(slice)}
              aria-current={current ? 'date' : undefined}
              className="focus-ring panel group flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-raised"
            >
              <span
                className={`w-24 shrink-0 truncate text-sm ${
                  current ? 'font-medium text-ink' : 'text-ink-soft'
                }`}
              >
                {formatSlice(slice, finer)}
              </span>
              {/* The number beside it says the same, so the bar is not announced twice. */}
              <span aria-hidden className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-recess">
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${most > 0 ? (amount / most) * 100 : 0}%`,
                    backgroundColor: 'var(--activity)',
                  }}
                />
              </span>
              <span className="w-16 shrink-0 text-right text-sm text-ink-soft tabular-nums">
                {formatDuration(amount)}
              </span>
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 text-ink-subtle group-hover:text-ink-muted"
              />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** One day's stretches, newest first, each opening the form that corrects it. */
function DayEntries({
  day,
  entries,
  now,
  draft,
  timedActivities,
  onDraft,
}: {
  day: TimeWindow
  entries: Entry[]
  now: number
  draft: Draft | null
  timedActivities: Activity[]
  onDraft: (draft: Draft | null) => void
}) {
  if (entries.length === 0 && !draft) {
    return (
      <p className="mt-3 text-sm text-ink-muted">
        Nothing tracked {day.end > now ? 'yet today' : 'on this day'}.
      </p>
    )
  }

  return (
    <ul className="mt-3 flex flex-col gap-1.5">
      {[...entries].reverse().map((entry) => (
        <EntryRow
          key={entry.id}
          entry={entry}
          day={day}
          now={now}
          // A second tap on the open row closes it again, the way the chevron says it should.
          onEdit={() => onDraft(draft?.id === entry.id ? null : draftFrom(entry))}
          form={
            draft?.id === entry.id ? (
              <EntryForm
                className="panel p-4"
                draft={draft}
                activities={timedActivities}
                onChange={onDraft}
                onClose={() => onDraft(null)}
              />
            ) : undefined
          }
        />
      ))}
    </ul>
  )
}

/**
 * One stretch as a row: when it ran, how much of it fell on this day, and its note.
 *
 * The duration is the day's share, so the rows add up to the total above them. A stretch that ran
 * over midnight says so by putting a weekday on the end that lies outside the day.
 */
function EntryRow({
  entry,
  day,
  now,
  onEdit,
  form,
}: {
  entry: Entry
  day: TimeWindow
  now: number
  onEdit: () => void
  /** This row's edit form, when it is the row being edited. */
  form?: ReactNode
}) {
  const running = isOpen(entry)
  const editing = form !== undefined
  const end = running ? now : entry.endedAt
  const share = Math.min(end, day.end) - Math.max(entry.startedAt, day.start)

  return (
    <li className="flex flex-col gap-1.5">
      {/* Nearly the whole row is the tap target: on a phone a row of small action buttons is
          harder to hit than the row itself, and editing is what almost every row does. */}
      <button
        type="button"
        onClick={onEdit}
        aria-expanded={editing}
        className={`focus-ring panel group flex min-w-0 items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-raised ${
          editing ? 'bg-raised' : ''
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-ink tabular-nums">
            {wallClock(entry.startedAt, day)} –{' '}
            {running ? <span className="text-accent-ink">now</span> : wallClock(entry.endedAt, day)}
          </span>
          {entry.note && (
            <span className="mt-0.5 block truncate text-xs text-ink-soft">{entry.note}</span>
          )}
        </span>
        <span className="shrink-0 text-sm text-ink-soft tabular-nums">
          {formatDuration(Math.max(0, share))}
        </span>
        <ChevronRight
          aria-hidden
          className={`size-4 shrink-0 text-ink-subtle transition-transform group-hover:text-ink-muted ${
            editing ? 'rotate-90' : ''
          }`}
        />
      </button>

      {form}
    </li>
  )
}

/** A time of day, with its weekday when it falls outside the day being shown. */
function wallClock(at: number, day: TimeWindow): string {
  if (at >= day.start && at <= day.end) return formatTime(at)
  return `${new Date(at).toLocaleDateString([], { weekday: 'short' })} ${formatTime(at)}`
}
