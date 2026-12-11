/** Separate from `EntryForm` so the form file exports only a component, which keeps fast refresh working. */
import { isOpen, type Entry } from '../data/types.ts'
import { fromDateTimeInput, toDateTimeInput } from '../lib/time.ts'

export type Draft = {
  id?: string
  activityId: string
  start: string
  end: string
  note: string
  wasOpen: boolean
}

export const blankDraft = (now: number): Draft => ({
  activityId: '',
  start: toDateTimeInput(now - 60 * 60 * 1000),
  end: toDateTimeInput(now),
  note: '',
  wasOpen: false,
})

export const draftFrom = (entry: Entry): Draft => ({
  id: entry.id,
  activityId: entry.activityId,
  start: toDateTimeInput(entry.startedAt),
  end: isOpen(entry) ? '' : toDateTimeInput(entry.endedAt),
  note: entry.note ?? '',
  wasOpen: isOpen(entry),
})

export function toInput(draft: Draft) {
  return {
    id: draft.id,
    activityId: draft.activityId,
    startedAt: fromDateTimeInput(draft.start),
    endedAt: draft.end.trim() === '' ? null : fromDateTimeInput(draft.end),
    note: draft.note,
  }
}
