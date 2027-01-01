import { completionId, NOT_DELETED, type Activity, type Completion, type Entry } from './data/types.ts'
import { HOUR } from './lib/time.ts'

/** Wall-clock time in the zone vite.config.ts pins tests to (America/Los_Angeles). */
export const local = (iso: string) => new Date(iso).getTime()

export const T0 = Date.UTC(2026, 0, 15, 8)

export function activity(fields: Partial<Activity> = {}): Activity {
  return {
    id: 'activity-1',
    name: 'Work',
    color: '#38bdf8',
    measure: 'duration',
    archived: false,
    sortOrder: 0,
    createdAt: T0,
    updatedAt: T0,
    deletedAt: NOT_DELETED,
    ...fields,
  }
}

export function entry(fields: Partial<Entry> = {}): Entry {
  return {
    id: 'entry-1',
    activityId: 'activity-1',
    startedAt: T0,
    endedAt: T0 + HOUR,
    createdAt: T0,
    updatedAt: T0,
    deletedAt: NOT_DELETED,
    ...fields,
  }
}

export function completion(fields: Partial<Completion> = {}): Completion {
  const activityId = fields.activityId ?? 'habit-1'
  const day = fields.day ?? '2026-01-15'
  return { id: completionId(activityId, day), activityId, day, done: true, updatedAt: T0, ...fields }
}
