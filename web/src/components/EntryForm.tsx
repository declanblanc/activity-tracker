import { useState } from 'react'
import Button from './ui/Button.tsx'
import { saveEntry, softDeleteEntry } from '../data/entries.ts'
import type { Activity } from '../data/types.ts'
import { FIRST_SCORED_DAY } from '../lib/time.ts'
import { toInput, type Draft } from './entryDraft.ts'

export default function EntryForm({
  draft,
  activities,
  onChange,
  onClose,
  className = '',
}: {
  draft: Draft
  activities: Activity[]
  onChange: (draft: Draft) => void
  onClose: () => void
  className?: string
}) {
  const [error, setError] = useState<string | null>(null)
  const entryId = draft.id
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch })

  const submit = async () => {
    try {
      await saveEntry(toInput(draft))
      onClose()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      className={`flex flex-col gap-3 ${className}`}
    >
      <label className="flex flex-col gap-1 text-sm text-ink-soft">
        Activity
        <select
          value={draft.activityId}
          onChange={(event) => set({ activityId: event.target.value })}
          className="rounded-lg bg-canvas px-3 py-2 text-base text-ink"
        >
          <option value="">Choose an activity…</option>
          {activities.map((activity) => (
            <option key={activity.id} value={activity.id}>
              {activity.name}
              {activity.archived ? ' (archived)' : ''}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm text-ink-soft">
        Start
        <input
          type="datetime-local"
          value={draft.start}
          min={`${FIRST_SCORED_DAY}T00:00`}
          onChange={(event) => set({ start: event.target.value })}
          className="rounded-lg bg-canvas px-3 py-2 text-base text-ink"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm text-ink-soft">
        End
        <input
          type="datetime-local"
          value={draft.end}
          onChange={(event) => set({ end: event.target.value })}
          className="rounded-lg bg-canvas px-3 py-2 text-base text-ink"
        />
        {draft.wasOpen && (
          <span className="text-xs text-ink-muted">
            Leave empty to keep this entry running.
          </span>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm text-ink-soft">
        Note
        <input
          value={draft.note}
          onChange={(event) => set({ note: event.target.value })}
          placeholder="optional"
          className="rounded-lg bg-canvas px-3 py-2 text-base text-ink"
        />
      </label>

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex gap-2">
        <Button type="submit" variant="primary" className="flex-1">
          Save
        </Button>
        {entryId && (
          <Button variant="danger" onClick={() => confirmDelete(entryId, onClose)}>
            Delete
          </Button>
        )}
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </form>
  )
}

function confirmDelete(id: string, onDeleted: () => void) {
  // Native confirm: a delete is rare enough not to style.
  if (confirm('Delete this entry? Totals will stop counting it.')) {
    void softDeleteEntry(id).then(onDeleted)
  }
}
