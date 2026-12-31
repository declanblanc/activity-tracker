import { arrayMove } from '@dnd-kit/sortable'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowUpDown, LayoutGrid, Plus, Rows3, SettingsIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import ActivityForm from '../components/ActivityForm.tsx'
import { blankDraft, draftFrom, toInput, type Draft } from '../components/activityDraft.ts'
import { CountCard, DurationCard } from '../components/ActivityCard.tsx'
import ActivityGrid from '../components/ActivityGrid.tsx'
import ActivitySheet from '../components/ActivitySheet.tsx'
import Button, { IconButton, IconLink } from '../components/ui/Button.tsx'
import EmptyState from '../components/ui/EmptyState.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import Toast, { type ToastAction } from '../components/ui/Toast.tsx'
import {
  getActivities,
  reorderActivities,
  restoreActivity,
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
import { displayMode, type Activity, type DateKey } from '../data/types.ts'
import { HISTORY_WEEKS, summariseActivity, type ActivityStats } from '../lib/activityStats.ts'
import { perActivityTotals } from '../lib/accounting/totals.ts'
import { isChecked } from '../lib/days.ts'
import { formatCardStat, formatDuration } from '../lib/format.ts'
import { nextColor } from '../lib/palette.ts'
import { dayWindow, formatKey, trailingWindows } from '../lib/time.ts'
import { useNow } from '../lib/useNow.ts'
import { useToday } from '../lib/useToday.ts'

const TOAST_FOR = 6000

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
  const entries = useLiveQuery(() => getEntriesInRange(readStart), [readStart])

  const [draft, setDraft] = useState<{ draft: Draft; id?: string } | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState(false)
  const [compact, setCompact] = useState(() => getPref('compactActivities'))
  const reorderToggle = useRef<HTMLButtonElement>(null)
  const dragged = useRef(false)

  // Any click ends reorder mode except one that finishes a drag, or one on the toggle, which flips the mode itself.
  useEffect(() => {
    if (!editing) return
    const reset = () => {
      dragged.current = false
    }
    const exit = (event: MouseEvent) => {
      if (dragged.current || reorderToggle.current?.contains(event.target as Node)) return
      setEditing(false)
    }
    document.addEventListener('pointerdown', reset, true)
    document.addEventListener('click', exit, true)
    return () => {
      document.removeEventListener('pointerdown', reset, true)
      document.removeEventListener('click', exit, true)
    }
  }, [editing])
  const [toast, setToast] = useState<{
    message: string
    until: number
    action?: ToastAction
  } | null>(null)

  if (!activities || !openEntries || !entries || !completions) return null

  const visible = showArchived ? activities : activities.filter((activity) => !activity.archived)
  const archivedCount = activities.filter((activity) => activity.archived).length
  const startedAtByActivity = new Map(
    openEntries.map((entry) => [entry.activityId, entry.startedAt]),
  )

  const dayTotals = perActivityTotals(entries, day, now)

  const summarise = (activity: Activity) =>
    summariseActivity(activity, entries, completions, horizon, now)

  const showToast = (message: string, action?: ToastAction) =>
    setToast({ message, until: Date.now() + TOAST_FOR, action })

  const reportDiscarded = (activityId: string) => {
    const name = activities.find((activity) => activity.id === activityId)?.name ?? 'That timer'
    showToast(`${name} ran under ${MIN_TRACKED_MS / 1000} seconds, so it was not logged.`)
  }

  const stop = async (activityId: string) => {
    const { discarded } = await stopActivity(activityId)
    if (discarded) reportDiscarded(activityId)
  }

  const remove = async (activity: Activity) => {
    await softDeleteActivity(activity.id)
    setOpenId(null)
    showToast(`Deleted “${activity.name}”`, {
      label: 'Undo',
      onAction: () => {
        void restoreActivity(activity.id)
        setToast(null)
      },
    })
  }

  /**
   * Returns the reason a day was left alone, or `undefined` when written. Tracked time checks a day off outright,
   * so a `done: false` row there is inert: the tap is answered with the reason instead.
   * The sheet is a top-layer `<dialog>`, so a docked toast fired from inside it would paint underneath.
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

    // Reads `gridAmounts`, not the completions row: flipping the stored row makes the first tap on a timer-credited day do nothing.
    void setCompletion(activity.id, dayKey, !isChecked(stats.gridAmounts, dayKey))
    return undefined
  }

  const toggleDayFromCard = (activity: Activity, stats: ActivityStats, dayKey: DateKey) => {
    const refused = toggleDay(activity, stats, dayKey)
    if (!refused) return
    showToast(refused, { label: 'Show time', onAction: () => setOpenId(activity.id) })
  }

  // Hidden archived activities keep their slots.
  const persistOrder = (visibleOrder: string[]) => {
    const shown = new Set(visibleOrder)
    let next = 0
    const order = activities.map((activity) =>
      shown.has(activity.id) ? visibleOrder[next++] : activity.id,
    )
    return reorderActivities(order)
  }

  const move = (index: number, by: number) =>
    persistOrder(arrayMove(visible.map((activity) => activity.id), index, index + by))

  const addActivity = () => setDraft({ draft: blankDraft(nextColor(activities.length)) })

  const openActivity = activities.find((activity) => activity.id === openId)
  const openIndex = visible.findIndex((activity) => activity.id === openId)

  // The Reorder toggle vanishes at one card, so switch reorder mode off or that card stays a drag handle.
  const reordering = editing && visible.length > 1

  const renderCard = (activity: Activity): ReactNode => {
    const stats = summarise(activity)
    const startedAt = startedAtByActivity.get(activity.id)
    const shared = {
      activity,
      stat: formatCardStat(activity, stats.thisPeriod, stats.streak, now),
      onOpen: () => setOpenId(activity.id),
    }

    return displayMode(activity) === 'habit' ? (
      <CountCard
        {...shared}
        // The check-offs, not the scored amounts: time-scored amounts are milliseconds.
        amounts={stats.gridAmounts}
        today={today}
        running={startedAt !== undefined}
        compact={compact}
        onToggleDay={(dayKey) => toggleDayFromCard(activity, stats, dayKey)}
        onToggleToday={() => toggleDayFromCard(activity, stats, today)}
        onStop={() => void stop(activity.id)}
      />
    ) : (
      <DurationCard
        {...shared}
        startedAt={startedAt}
        todayTotal={dayTotals.get(activity.id) ?? 0}
        weekTotals={stats.weekTotals}
        compact={compact}
        onStart={() => void startActivity(activity.id)}
        onStop={() => void stop(activity.id)}
      />
    )
  }

  const renderSheet = (activity: Activity): ReactNode => {
    const stats = summarise(activity)
    return (
      <ActivitySheet
        activity={activity}
        amounts={stats.gridAmounts}
        today={today}
        thisPeriod={stats.thisPeriod}
        streak={stats.streak}
        longest={stats.longest}
        total={stats.total}
        startedAt={startedAtByActivity.get(activity.id)}
        todayTotal={dayTotals.get(activity.id) ?? 0}
        timedActivities={visible}
        now={now}
        onDayActivate={(dayKey) => toggleDay(activity, stats, dayKey)}
        onStart={() => void startActivity(activity.id)}
        onStop={() => void stop(activity.id)}
        onEdit={() => setDraft({ draft: draftFrom(activity), id: activity.id })}
        onArchive={() => {
          void saveActivity({ ...activity, archived: !activity.archived })
          setOpenId(null)
        }}
        onMoveEarlier={openIndex > 0 ? () => void move(openIndex, -1) : undefined}
        onMoveLater={
          openIndex >= 0 && openIndex < visible.length - 1
            ? () => void move(openIndex, 1)
            : undefined
        }
        onDelete={() => void remove(activity)}
        onClose={() => setOpenId(null)}
      />
    )
  }

  return (
    <section className="screen-pad mx-auto w-full max-w-3xl lg:max-w-5xl xl:max-w-6xl">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold text-ink">Activities</h1>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {visible.length > 0 && (
            <IconButton
              label="Compact"
              aria-pressed={compact}
              onClick={() => {
                const next = !compact
                setPref('compactActivities', next)
                setCompact(next)
              }}
            >
              <Rows3 className="size-5" aria-hidden />
            </IconButton>
          )}
          {visible.length > 1 && (
            <IconButton
              ref={reorderToggle}
              label="Reorder"
              aria-pressed={editing}
              onClick={() => setEditing((on) => !on)}
            >
              <ArrowUpDown className="size-5" aria-hidden />
            </IconButton>
          )}
          <IconLink to="/settings" label="Settings">
            <SettingsIcon className="size-5" aria-hidden />
          </IconLink>
          <IconButton
            label="Add activity"
            variant="primary"
            onClick={addActivity}
            className="max-md:hidden"
          >
            <Plus className="size-5" aria-hidden />
          </IconButton>
        </div>
      </header>

      {activities.length === 0 && (
        <EmptyState
          icon={<LayoutGrid className="size-8" />}
          action={
            <Button variant="primary" onClick={addActivity}>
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
          onDragStart={() => {
            dragged.current = true
          }}
          renderCard={renderCard}
        />
      )}

      {archivedCount > 0 && (
        <Button
          variant="ghost"
          aria-pressed={showArchived}
          onClick={() => setShowArchived((on) => !on)}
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
        label={openActivity?.name ?? 'Activity'}
        className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto sm:mr-0 sm:ml-auto sm:w-[30rem]"
      >
        {openActivity && renderSheet(openActivity)}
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
