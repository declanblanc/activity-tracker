import { NOT_DELETED, type Activity } from '../data/types.ts'

/** Wall-clock time in the zone vite.config.ts pins tests to (America/Los_Angeles). */
export const local = (iso: string) => new Date(iso).getTime()

export function activity(fields: Partial<Activity> = {}): Activity {
  return {
    id: 'a',
    name: 'Reading',
    color: '#38bdf8',
    measure: 'duration',
    archived: false,
    sortOrder: 0,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: NOT_DELETED,
    ...fields,
  }
}
