// Device-local, never synced.
type Prefs = {
  compactActivities: boolean
  forgottenPromptSnoozedUntil: number
  /** Empty means sync is off. Must never travel inside the synced blob. */
  syncToken: string
  lastSyncAt: number
  /** Server `updatedAt` of the blob this device last merged; 0 = none. Describes this device, so never synced. */
  mergedServerVersion: number
  /** Times this device was erased, so a sync in flight can tell its server version no longer describes the database. */
  erasures: number
  /** Newest local `updatedAt` the server holds; 0 = none. */
  uploadedLocalChange: number
}

const DEFAULTS: Prefs = {
  compactActivities: false,
  forgottenPromptSnoozedUntil: 0,
  syncToken: '',
  lastSyncAt: 0,
  mergedServerVersion: 0,
  erasures: 0,
  uploadedLocalChange: 0,
}

const storageKey = (key: keyof Prefs) => `activity-tracker.${key}`

export function getPref<K extends keyof Prefs>(key: K): Prefs[K] {
  const stored = localStorage.getItem(storageKey(key))
  if (stored === null) return DEFAULTS[key]
  try {
    return JSON.parse(stored) as Prefs[K]
  } catch {
    return DEFAULTS[key]
  }
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
  localStorage.setItem(storageKey(key), JSON.stringify(value))
}
