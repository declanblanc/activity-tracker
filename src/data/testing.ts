import { vi } from 'vitest'
import { HOUR } from '../lib/time.ts'
import { db } from './db.ts'
import { NOT_DELETED, completionId, type Activity, type Completion, type Entry } from './types.ts'

export { HOUR }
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

// Prefs live in localStorage, which node lacks.
export function stubLocalStorage(): void {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => void store.clear(),
  })
}

export const clearDatabase = () =>
  Promise.all([db.activities.clear(), db.entries.clear(), db.completions.clear()])
