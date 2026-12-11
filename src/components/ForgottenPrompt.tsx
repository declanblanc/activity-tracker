import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import Button from './ui/Button.tsx'
import { getActivities } from '../data/activities.ts'
import { getOpenEntries, stopActivity } from '../data/entries.ts'
import { getPref, setPref } from '../data/prefs.ts'
import type { Entry } from '../data/types.ts'
import { formatDuration } from '../lib/format.ts'
import { fromDateTimeInput, toDateTimeInput } from '../lib/time.ts'

const FORGOTTEN_AFTER = 14 * 60 * 60 * 1000

const SNOOZE_FOR = 6 * 60 * 60 * 1000

/** Measured against when the app opened, not a live clock: a prompt appearing mid-session would interrupt tracking. */
export default function ForgottenPrompt() {
  const openedAt = useRef(Date.now()).current
  const openEntries = useLiveQuery(() => getOpenEntries(), [])
  const activities = useLiveQuery(() => getActivities(true), [])
  const [snoozedUntil, setSnoozedUntil] = useState(() => getPref('forgottenPromptSnoozedUntil'))

  if (!openEntries || !activities || snoozedUntil > openedAt) return null

  const stale = openEntries.filter((entry) => openedAt - entry.startedAt > FORGOTTEN_AFTER)
  if (stale.length === 0) return null

  const nameOf = (entry: Entry) =>
    activities.find((activity) => activity.id === entry.activityId)?.name ?? 'An activity'

  const snooze = () => {
    const until = Date.now() + SNOOZE_FOR
    setPref('forgottenPromptSnoozedUntil', until)
    setSnoozedUntil(until)
  }

  return (
    // Escape closes without snoozing: dismissing is not an answer, so the prompt returns next open.
    <dialog
      ref={showModal}
      className="h-full max-h-none w-full max-w-none bg-transparent p-4 backdrop:bg-canvas/80"
    >
      <div className="flex h-full items-end md:items-center md:justify-center">
        <div className="panel w-full rounded-2xl p-4 md:max-w-md">
          <h2 className="text-lg font-semibold text-ink">Still running</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {stale.length === 1 ? 'This timer has' : 'These timers have'} been on for over 14
            hours. Did you forget to turn {stale.length === 1 ? 'it' : 'them'} off?
          </p>

          <ul className="mt-4 flex flex-col gap-3">
            {stale.map((entry) => (
              <StaleEntry key={entry.id} entry={entry} name={nameOf(entry)} openedAt={openedAt} />
            ))}
          </ul>

          <Button className="mt-4 w-full" onClick={snooze}>
            Keep {stale.length === 1 ? 'it' : 'them all'} running
          </Button>
        </div>
      </div>
    </dialog>
  )
}

/** Ref callback: the dialog only mounts once the queries find something stale, and `showModal` throws if already open. */
function showModal(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal()
}

function StaleEntry({
  entry,
  name,
  openedAt,
}: {
  entry: Entry
  name: string
  openedAt: number
}) {
  const [endsAt, setEndsAt] = useState(() => toDateTimeInput(openedAt))
  const [error, setError] = useState<string | null>(null)

  const stop = () => {
    const at = fromDateTimeInput(endsAt)
    // NaN from a cleared field fails this comparison too.
    if (!(at > entry.startedAt)) {
      setError('Pick a time after the timer started.')
      return
    }
    void stopActivity(entry.activityId, at)
  }

  return (
    <li className="rounded-xl bg-canvas p-3">
      <p className="font-medium text-ink">{name}</p>
      <p className="text-xs text-ink-muted">
        Running {formatDuration(openedAt - entry.startedAt)}, since{' '}
        {new Date(entry.startedAt).toLocaleString([], {
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })}
      </p>

      <div className="mt-2 flex gap-2">
        <label className="flex flex-1 flex-col gap-1 text-xs text-ink-muted">
          Stopped at
          <input
            type="datetime-local"
            value={endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
            className="rounded-lg bg-surface px-2 py-2 text-sm text-ink"
          />
        </label>
        <Button variant="primary" className="mt-auto" onClick={stop}>
          Stop
        </Button>
      </div>

      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </li>
  )
}
