import type { Scale } from './types.ts'

/**
 * Persisted device settings — the second of the three state tiers (Dexie for domain data,
 * this for device settings, component state for the ephemeral rest).
 *
 * These are device-local and never synced: a UI preference is not worth a conflict rule.
 * They live in `localStorage` rather than a fourth Dexie table so they can never force a
 * schema migration. Losing them to storage eviction costs a forgotten preference, which is
 * self-healing.
 *
 * This module is the only place in the app that touches `localStorage`.
 */

/** The complete list of persisted device state. */
type Prefs = {
  insightsScale: Scale
  /** Activities screen: drop each card's heat strip so more fit on one page. */
  compactActivities: boolean
  /** Epoch ms; 0 = not snoozed. */
  forgottenPromptSnoozedUntil: number
  /**
   * The shared secret the sync API checks, pasted in once per device. Empty means sync is off.
   *
   * Device-local like everything else here, and that is the point rather than an accident: it is
   * the one value that must never travel inside the synced blob.
   */
  syncToken: string
  /** Epoch ms of the last successful sync, on this device's clock; 0 = never. Display only. */
  lastSyncAt: number
  /**
   * The version — the server's `updatedAt` — of the blob this device has merged; 0 = none yet.
   *
   * Sync sends it back as the condition on both halves of the exchange: `If-None-Match` on the
   * download, so a poll that finds nothing new costs one small response instead of the whole
   * database, and `If-Match` on the upload, so a write that another device beat to it is refused
   * rather than silently overwriting that device's records.
   *
   * Device-local like everything else here, and it has to be: it describes what *this* device has
   * seen. Losing it costs one full download.
   */
  mergedServerVersion: number
  /**
   * The newest local `updatedAt` the server is known to hold; 0 = nothing uploaded yet.
   *
   * The whole upload decision: a local edit pushes the newest `updatedAt` past this, and nothing
   * else does. Losing it costs one full upload.
   */
  uploadedLocalChange: number
}

const DEFAULTS: Prefs = {
  insightsScale: 'day',
  compactActivities: false,
  forgottenPromptSnoozedUntil: 0,
  syncToken: '',
  lastSyncAt: 0,
  mergedServerVersion: 0,
  uploadedLocalChange: 0,
}

const storageKey = (key: keyof Prefs) => `activity-tracker.${key}`

export function getPref<K extends keyof Prefs>(key: K): Prefs[K] {
  const stored = localStorage.getItem(storageKey(key))
  if (stored === null) return DEFAULTS[key]
  try {
    return JSON.parse(stored) as Prefs[K]
  } catch {
    // A hand-edited or half-written value is not worth crashing a screen over.
    return DEFAULTS[key]
  }
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
  localStorage.setItem(storageKey(key), JSON.stringify(value))
}
