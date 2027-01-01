import Dexie, { liveQuery, type Table } from 'dexie'
import { getPref, setPref } from './prefs.ts'
import {
  displayMode,
  type Activity,
  type Completion,
  type DisplayMode,
  type Entry,
} from './types.ts'

type LegacyActivity = Activity & { showCheckoff?: boolean; showTimer?: boolean }

function legacyDisplay(activity: LegacyActivity): DisplayMode {
  if (activity.showTimer && !activity.showCheckoff) return 'timer'
  if (activity.showCheckoff && !activity.showTimer) return 'habit'
  return displayMode({ measure: activity.measure })
}

export class ActivityTrackerDB extends Dexie {
  activities!: Table<Activity, string>
  entries!: Table<Entry, string>
  completions!: Table<Completion, string>

  constructor(name = 'activity-tracker') {
    super(name)
    // `archived` is not indexed: booleans are not valid IndexedDB keys.
    this.version(1).stores({
      activities: 'id, sortOrder, updatedAt, deletedAt',
      entries: 'id, activityId, startedAt, endedAt, [activityId+endedAt], updatedAt, deletedAt',
      // `done` is not indexed (boolean). No `activityId` index: the id prefix scan covers it.
      completions: 'id, day, updatedAt',
    })

    // `updatedAt` is restamped so the migrated value wins LWW over a device still holding the flag pair.
    this.version(2).upgrade((transaction) =>
      transaction
        .table<LegacyActivity, string>('activities')
        .toCollection()
        .modify((activity) => {
          activity.display = legacyDisplay(activity)
          activity.updatedAt = Date.now()
          delete activity.showCheckoff
          delete activity.showTimer
        }),
    )
  }
}

export const db = new ActivityTrackerDB()

export async function latestLocalChange(): Promise<number> {
  const newest = await Promise.all([
    db.activities.orderBy('updatedAt').last(),
    db.entries.orderBy('updatedAt').last(),
    db.completions.orderBy('updatedAt').last(),
  ])
  return Math.max(0, ...newest.map((record) => record?.updatedAt ?? 0))
}

/** Calls `changed` on every write and once immediately, so no mutation has to announce itself. */
export function onLocalChange(changed: () => void): () => void {
  const subscription = liveQuery(latestLocalChange).subscribe(changed)
  return () => subscription.unsubscribe()
}

// Intentional hard delete, the one in `data/`. Only clears the local copy; a later sync re-merges from other devices. Prefs are untouched.
export async function deleteAllData(): Promise<void> {
  // Otherwise the next sync reads this device's emptiness as agreement with the server (304) and the data does not come back.
  setPref('mergedServerVersion', 0)
  // Stops a sync already in flight from putting a version back.
  setPref('erasures', getPref('erasures') + 1)

  await db.transaction('rw', db.activities, db.entries, db.completions, async () => {
    await db.activities.clear()
    await db.entries.clear()
    await db.completions.clear()
  })
}
