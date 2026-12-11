import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowUpDown, LayoutGrid, Plus, Rows3, SettingsIcon } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import ActivityForm from '../components/ActivityForm.tsx'
import { blankDraft, draftFrom, toInput, type Draft } from '../components/activityDraft.ts'
import { CountCard, DurationCard } from '../components/ActivityCard.tsx'
import ActivitySheet from '../components/ActivitySheet.tsx'
import Button, { IconLink } from '../components/ui/Button.tsx'
import EmptyState from '../components/ui/EmptyState.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import Toast from '../components/ui/Toast.tsx'
import {
  getActivities,
  reorderActivities,
  saveActivity,
  softDeleteActivity,
} from '../data/activities.ts'
import { getCompletions, setCompletion } from '../data/completions.ts'
import {
  getEntriesInRange,
  getOpenEntries,
  MIN_TRACKED_MS,
  startActivity,
  stopActivity,
} from '../data/entries.ts'
import { getPref, setPref } from '../data/prefs.ts'
import {
  OPEN_ENTRY_END,
  displayMode,
  type Activity,
  type Completion,
  type DateKey,
  type Entry,
  type Period,
} from '../data/types.ts'
import { streaks, targetAt } from '../lib/accounting/goals.ts'
import { periodTotals } from '../lib/accounting/totals.ts'
import { completionAmounts, dayAmounts, periodAmounts, trackedByDay } from '../lib/days.ts'
import { formatDuration } from '../lib/format.ts'
import { nextColor } from '../lib/palette.ts'
import { dayWindow, dayWindowsIn, formatKey, periodWindow, trailingWindows } from '../lib/time.ts'
import { useNow } from '../lib/useNow.ts'
import { useToday } from '../lib/useToday.ts'

const TOAST_FOR = 6000

/**
 * ponytail: one read of a year of entries, one pass for every strip, streak and total. Ceiling: a streak
 * longer than a year reads as a year, and a timed "total" is a year's. Upgrade: a per-day rollup table keyed `[activityId+day]`.
 */
const HISTORY_WEEKS = 53

const STREAK_PERIODS: Record<Period, number> = {
  day: HISTORY_WEEKS * 7,
  week: HISTORY_WEEKS,
  month: 12,
}

export default function Activities() {
  const today = useToday()
  const now = useNow(30_000)
  const activities = useLiveQuery(() => getActivities(true), [])
  const openEntries = useLiveQuery(() => getOpenEntries(), [])
  const completions = useLiveQuery(() => getCompletions(), [])

  const day = dayWindow(now)
  const horizon = trailingWindows(now, 'week', HISTORY_WEEKS)
  const readStart = Math.min(
    horizon[0].start,
    day.start,
    ...(openEntries ?? []).map((entry) => entry.startedAt),
  )
  const entries = useLiveQuery(
    // `OPEN_ENTRY_END` as the upper bound so open entries (whose `endedAt` is the sentinel) fall inside the range.
    () => getEntriesInRange(readStart, OPEN_ENTRY_END),
    [readStart],
  )

  const [draft, setDraft] = useState<{ draft: Draft; id?: string } | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState(false)
  const [compact, setCompact] = useState(() => getPref('compactActivities'))
  const [toast, setToast] = useState<{
    message: string
    until: number
    action?: { label: string; onAction: () => void }
  } | null>(null)

  if (!activities || !openEntries || !entries || !completions) return null

  const visible = showArchived ? activities : activities.filter((activity) => !activity.archived)
  const archivedCount = activities.filter((activity) => activity.archived).length
  const startedAtByActivity = new Map(
    openEntries.map((entry) => [entry.activityId, entry.startedAt]),
  )

  const dayTotals = periodTotals(entries, day, now)

  const summarise = (activity: Activity) =>
    summariseActivity(activity, entries, completions, horizon, now)

  const reportDiscarded = (activityId: string) => {
    const name = activities.find((activity) => activity.id === activityId)?.name ?? 'That timer'
    setToast({
      message: `${name} ran under ${MIN_TRACKED_MS / 1000} seconds, so it was not logged.`,
      until: Date.now() + TOAST_FOR,
    })
  }

  const stop = async (activityId: string) => {
    const { discarded } = await stopActivity(activityId)
    if (discarded) reportDiscarded(activityId)
  }

  const remove = async (activity: Activity) => {
    await softDeleteActivity(activity.id)
    setOpenId(null)
    setToast({
      message: `Deleted “${activity.name}”`,
      until: Date.now() + TOAST_FOR,
      action: {
        label: 'Undo',
        onAction: () => {
          void saveActivity({ ...activity, archived: activity.archived })
          setToast(null)
        },
      },
    })
  }

  /**
   * Returns the reason a day was left alone, or `undefined` when written. Tracked time checks a day off outright,
   * so a `done: false` row there is inert: the tap is answered with the reason instead.
   * The sheet is a top-layer `<dialog>`, so a docked toast fired from inside it would paint underneath.
   * Set, not toggle: callers pass the state on screen.
   */
  const toggleDay = (
    activity: Activity,
    stats: ActivityStats,
    dayKey: DateKey,
  ): string | undefined => {
    const tracked = stats.trackedDays.get(dayKey) ?? 0
    if (tracked > 0) {
      const when = dayKey === today ? 'Today' : formatKey(dayKey)
      return (
        `${when} is checked off because ${formatDuration(tracked)} of “${activity.name}” ` +
        'is tracked on it. Delete that time to clear the day.'
      )
    }

    void setCompletion(activity.id, dayKey, !checked(stats, dayKey))
    return undefined
  }

  const toggleDayFromCard = (activity: Activity, stats: ActivityStats, dayKey: DateKey) => {
    const refused = toggleDay(activity, stats, dayKey)
    if (!refused) return
    setToast({
      message: refused,
      until: Date.now() + TOAST_FOR,
      action: { label: 'Show time', onAction: () => setOpenId(activity.id) },
    })
  }

  const move = (index: number, by: number) => {
    const reordered = [...visible]
    const [moved] = reordered.splice(index, 1)
    reordered.splice(index + by, 0, moved)

    const visibleIds = new Set(visible.map((activity) => activity.id))
    let next = 0
    const order = activities.map((activity) =>
      visibleIds.has(activity.id) ? reordered[next++].id : activity.id,
    )
    return reorderActivities(order)
  }

  const addActivity = () => setDraft({ draft: blankDraft(nextColor(activities.length)) })

  const openActivity = activities.find((activity) => activity.id === openId)
  const openIndex = visible.findIndex((activity) => activity.id === openId)

  // The Reorder toggle vanishes at one card, so switch reorder mode off or that card stays a drag handle.
  const reordering = editing && visible.length > 1

  const renderCard = (activity: Activity): ReactNode => {
    const stats = summarise(activity)
    const startedAt = startedAtByActivity.get(activity.id)
    const shared = { activity, onOpen: () => setOpenId(activity.id) }

    return displayMode(activity) === 'habit' ? (
      <CountCard
        {...shared}
        // The check-offs, not the scored amounts: time-scored amounts are milliseconds.
        amounts={stats.gridAmounts}
        today={today}
        running={startedAt !== undefined}
        compact={compact}
        onToggleDay={(dayKey) => toggleDayFromCard(activity, stats, dayKey)}
        thisWeek={stats.thisWeek}
        streak={stats.streak}
        total={stats.total}
        onToggleToday={() => toggleDayFromCard(activity, stats, today)}
        onStop={() => void stop(activity.id)}
      />
    ) : (
      <DurationCard
        {...shared}
        thisWeek={stats.thisWeek}
        streak={stats.streak}
        total={stats.total}
        startedAt={startedAt}
        todayTotal={dayTotals.perActivity.get(activity.id) ?? 0}
        compact={compact}
        onStart={() => void startActivity(activity.id)}
        onStop={() => void stop(activity.id)}
      />
    )
  }

  const persistOrder = (visibleOrder: string[]) => {
    const shown = new Set(visibleOrder)
    let next = 0
    const order = activities.map((activity) =>
      shown.has(activity.id) ? visibleOrder[next++] : activity.id,
    )
    return reorderActivities(order)
  }

  return (
    <section className="screen-pad mx-auto w-full max-w-3xl lg:max-w-5xl xl:max-w-6xl">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold text-ink">Activities</h1>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {visible.length > 0 && (
            <Button
              variant="ghost"
              aria-pressed={compact}
              onClick={() => {
                setCompact((on) => {
                  setPref('compactActivities', !on)
                  return !on
                })
              }}
            >
              <Rows3 className="size-4" aria-hidden />
              <span className="sr-only sm:not-sr-only">{compact ? 'Expand' : 'Compact'}</span>
            </Button>
          )}
          {visible.length > 1 && (
            <Button
              variant="ghost"
              aria-pressed={editing}
              onClick={() => setEditing((on) => !on)}
            >
              <ArrowUpDown className="size-4" aria-hidden />
              <span className="sr-only sm:not-sr-only">{editing ? 'Done' : 'Reorder'}</span>
            </Button>
          )}
          <Button variant="primary" onClick={addActivity} className="max-md:hidden">
            <Plus className="size-4" aria-hidden />
            Add activity
          </Button>
          <IconLink to="/settings" label="Settings">
            <SettingsIcon className="size-5" aria-hidden />
          </IconLink>
        </div>
      </header>

      {activities.length === 0 && (
        <EmptyState
          icon={<LayoutGrid className="size-8" />}
          action={
            <Button
              variant="primary"
              onClick={addActivity}
            >
              Add your first activity
            </Button>
          }
        >
          Nothing to track yet. An activity is either something you check off each day, or a timer
          you flip on and off.
        </EmptyState>
      )}

      {visible.length > 0 && (
        <ActivityGrid
          activities={visible}
          editing={reordering}
          compact={compact}
          onReorder={persistOrder}
          renderCard={renderCard}
        />
      )}

      {archivedCount > 0 && (
        <Button
          variant="ghost"
          aria-pressed={showArchived}
          onClick={() => setShowArchived(!showArchived)}
          className="mt-4 w-full"
        >
          {showArchived ? 'Hide archived' : `Show archived (${archivedCount})`}
        </Button>
      )}

      {activities.length > 0 && !reordering && (
        <>
          <div aria-hidden className="h-20 md:hidden" />
          <button
            type="button"
            aria-label="Add activity"
            onClick={addActivity}
            className="fab focus-ring inline-flex size-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg shadow-black/30 hover:bg-accent-hover md:hidden"
          >
            <Plus className="size-6" aria-hidden />
          </button>
        </>
      )}

      {toast && toast.until > now && (
        <Toast message={toast.message} action={toast.action} onDismiss={() => setToast(null)} />
      )}

      <Modal
        open={openActivity !== undefined}
        onClose={() => setOpenId(null)}
        label={openActivity ? openActivity.name : 'Activity'}
        className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto sm:mr-0 sm:ml-auto sm:w-[30rem]"
      >
        {openActivity &&
          (() => {
            const stats = summarise(openActivity)
            const startedAt = startedAtByActivity.get(openActivity.id)
            return (
              <ActivitySheet
                activity={openActivity}
                amounts={stats.gridAmounts}
                today={today}
                thisPeriod={stats.thisPeriod}
                streak={stats.streak}
                longest={stats.longest}
                startedAt={startedAt}
                todayTotal={dayTotals.perActivity.get(openActivity.id) ?? 0}
                timedActivities={visible}
                now={now}
                onDayActivate={(dayKey) => toggleDay(openActivity, stats, dayKey)}
                onStart={() => void startActivity(openActivity.id)}
                onStop={() => void stop(openActivity.id)}
                onEdit={() =>
                  setDraft({ draft: draftFrom(openActivity), id: openActivity.id })
                }
                onArchive={() => {
                  void saveActivity({
                    ...openActivity,
                    archived: !openActivity.archived,
                  })
                  setOpenId(null)
                }}
                onMoveEarlier={openIndex > 0 ? () => void move(openIndex, -1) : undefined}
                onMoveLater={
                  openIndex >= 0 && openIndex < visible.length - 1
                    ? () => void move(openIndex, 1)
                    : undefined
                }
                onDelete={() => void remove(openActivity)}
                onClose={() => setOpenId(null)}
              />
            )
          })()}
      </Modal>

      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        label={draft?.id ? 'Edit activity' : 'New activity'}
        className="m-auto max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        {draft && (
          <ActivityForm
            initial={draft.draft}
            submitLabel={draft.id ? 'Save' : 'Add activity'}
            onSubmit={async (next) => {
              await saveActivity(toInput(next, draft.id))
              setDraft(null)
            }}
            onCancel={() => setDraft(null)}
          />
        )}
      </Modal>
    </section>
  )
}

type ActivityStats = {
  amounts: Map<DateKey, number>
  gridAmounts: Map<DateKey, number>
  trackedDays: Map<DateKey, number>
  thisPeriod: number
  thisWeek: number
  streak: number
  longest: number
  total: number
}

function summariseActivity(
  activity: Activity,
  entries: Entry[],
  completions: Completion[],
  horizon: { start: number; end: number }[],
  now: number,
): ActivityStats {
  const days = horizon.flatMap((week) => dayWindowsIn(week))
  const amounts = dayAmounts(activity, entries, completions, days, now)

  const gridAmounts =
    activity.measure === 'count'
      ? amounts
      : completionAmounts(activity.id, entries, completions, days, now)
  const trackedDays = trackedByDay(activity.id, entries, days, now)

  const period = activity.targetPeriod ?? 'day'
  const target = targetAt(activity, period) ?? 1
  const scored = periodAmounts(amounts, trailingWindows(now, period, STREAK_PERIODS[period]))
  const { current, longest } = streaks(scored, target, now)

  const thisPeriod = periodAmounts(amounts, [periodWindow(now, period)])[0].total
  const thisWeek = periodAmounts(amounts, [periodWindow(now, 'week')])[0].total

  const total =
    activity.measure === 'count'
      ? amounts.size
      : [...amounts.values()].reduce((sum, amount) => sum + amount, 0)

  return {
    amounts,
    gridAmounts,
    trackedDays,
    thisPeriod,
    thisWeek,
    streak: current,
    longest,
    total,
  }
}

/** Reads `gridAmounts`, not the completions row: flipping the stored row makes the first tap on a timer-credited day do nothing. */
const checked = (stats: ActivityStats, day: DateKey) => (stats.gridAmounts.get(day) ?? 0) > 0

function ActivityGrid({
  activities,
  editing,
  compact,
  onReorder,
  renderCard,
}: {
  activities: Activity[]
  editing: boolean
  compact: boolean
  onReorder: (orderedIds: string[]) => void
  renderCard: (activity: Activity) => ReactNode
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = activities.map((activity) => activity.id)

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = ids.indexOf(active.id as string)
    const to = ids.indexOf(over.id as string)
    if (from !== -1 && to !== -1) onReorder(arrayMove(ids, from, to))
  }

  const minColumn = compact ? '15rem' : '20rem'

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <div
          className={`mt-3 grid ${compact ? 'gap-2' : 'gap-4'}`}
          style={{
            gridTemplateColumns: `repeat(auto-fill, minmax(min(${minColumn}, 100%), 1fr))`,
          }}
        >
          {activities.map((activity) => (
            <SortableCard key={activity.id} id={activity.id} editing={editing}>
              {renderCard(activity)}
            </SortableCard>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}

function SortableCard({
  id,
  editing,
  children,
}: {
  id: string
  editing: boolean
  children: ReactNode
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: !editing,
  })
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
  }

  if (!editing) {
    return (
      <div ref={setNodeRef} style={style} className="h-full">
        {children}
      </div>
    )
  }

  return (
    <div ref={setNodeRef} style={style} className="h-full">
      <div
        {...attributes}
        {...listeners}
        // `touch-none` so a touch-drag reorders the card instead of scrolling the page.
        className={`focus-ring h-full touch-none rounded-2xl ${
          isDragging ? 'cursor-grabbing opacity-80 shadow-lg shadow-black/40' : 'cursor-grab'
        }`}
      >
        <div className="pointer-events-none h-full" inert>
          {children}
        </div>
      </div>
    </div>
  )
}
