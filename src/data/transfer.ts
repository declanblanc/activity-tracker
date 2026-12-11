import { parseKey, toDateTimeInput } from '../lib/time.ts'
import { db } from './db.ts'
import {
  NOT_DELETED,
  OPEN_ENTRY_END,
  completionId,
  isLive,
  type Activity,
  type Completion,
  type DisplayMode,
  type Entry,
  type Measure,
  type Period,
} from './types.ts'

export const FORMAT_VERSION = 1

type ExportedActivity = Omit<Activity, 'deletedAt'> & { deletedAt: number | null }

type ExportedEntry = Omit<Entry, 'endedAt' | 'note' | 'deletedAt'> & {
  endedAt: number | null
  note: string | null
  deletedAt: number | null
}

type ExportedCompletion = Completion

export type TransferFile = {
  formatVersion: number
  exportedAt: number
  activities: ExportedActivity[]
  entries: ExportedEntry[]
  completions: ExportedCompletion[]
}

const nullIfAbsent = (deletedAt: number) => (deletedAt === NOT_DELETED ? null : deletedAt)

export async function exportJson(): Promise<string> {
  const [activities, entries, completions] = await Promise.all([
    db.activities.toArray(),
    db.entries.toArray(),
    db.completions.toArray(),
  ])

  const file: TransferFile = {
    formatVersion: FORMAT_VERSION,
    exportedAt: Date.now(),
    activities: activities.map((activity) => ({
      ...activity,
      deletedAt: nullIfAbsent(activity.deletedAt),
    })),
    entries: entries.map((entry) => ({
      ...entry,
      endedAt: entry.endedAt === OPEN_ENTRY_END ? null : entry.endedAt,
      note: entry.note ?? null,
      deletedAt: nullIfAbsent(entry.deletedAt),
    })),
    // Verbatim: dropping `done: false` rows would let a re-import resurrect cleared days.
    completions,
  }

  return JSON.stringify(file, null, 2)
}

const CSV_COLUMNS = [
  'activity',
  'measure',
  'date',
  'started',
  'ended',
  'duration_minutes',
  'note',
] as const

// Times are local: UTC would shift late-evening entries into tomorrow. A running entry has no end or duration.
// ponytail: one table for both measures, so check-off rows leave the interval columns blank; filter on `measure`.
export async function exportCsv(): Promise<string> {
  const [activities, entries, completions] = await Promise.all([
    db.activities.toArray(),
    db.entries.toArray(),
    db.completions.toArray(),
  ])
  const nameById = new Map(activities.map((activity) => [activity.id, activity.name]))
  const nameOf = (activityId: string) => nameById.get(activityId) ?? '(deleted activity)'

  const entryRows = entries.filter(isLive).map((entry) => {
    const running = entry.endedAt === OPEN_ENTRY_END
    return {
      at: entry.startedAt,
      cells: [
        nameOf(entry.activityId),
        'duration' satisfies Measure,
        localTimestamp(entry.startedAt).slice(0, 10),
        localTimestamp(entry.startedAt),
        running ? '' : localTimestamp(entry.endedAt),
        running ? '' : String(Math.round((entry.endedAt - entry.startedAt) / 60_000)),
        entry.note ?? '',
      ],
    }
  })

  const completionRows = completions
    .filter((row) => row.done)
    .map((row) => ({
      at: parseKey(row.day).getTime(),
      cells: [nameOf(row.activityId), 'count' satisfies Measure, row.day, '', '', '', ''],
    }))

  const rows = [...entryRows, ...completionRows]
    .sort((a, b) => a.at - b.at)
    .map((row) => row.cells.map(escapeCsv).join(','))

  return [CSV_COLUMNS.join(','), ...rows].join('\n')
}

const localTimestamp = (at: number) => toDateTimeInput(at).replace('T', ' ')

export function escapeCsv(field: string): string {
  if (!/[",\n\r]/.test(field)) return field
  return `"${field.replaceAll('"', '""')}"`
}

// Newer `updatedAt` wins; ties break on the greater `id` so every device resolves a pair the same way.
// Completions have identical ids, so a tie returns `remote`; harmless.
export function winner<T extends { id: string; updatedAt: number }>(local: T, remote: T): T {
  if (local.updatedAt !== remote.updatedAt) {
    return local.updatedAt > remote.updatedAt ? local : remote
  }
  return local.id > remote.id ? local : remote
}

export type ImportResult = { activities: number; entries: number; completions: number }

// Validates the whole file before one transaction, so a bad file leaves the database untouched.
// ponytail: the invariant check reads the entries table whole (a few MB); if slow, count via the `endedAt` index.
export async function importJson(text: string): Promise<ImportResult> {
  const file = parseTransferFile(text)

  return db.transaction('rw', db.activities, db.entries, db.completions, async () => {
    const activities = await resolve(file.activities.map(toStoredActivity), db.activities)
    const entries = await resolve(file.entries.map(toStoredEntry), db.entries)
    const completions = await resolve(file.completions.map(toStoredCompletion), db.completions)

    const corrected = await resolveDuplicateOpenEntries(entries)

    // `corrected` overrides `entries`: a record can appear in both.
    const toWrite = new Map(entries.map((entry) => [entry.id, entry]))
    for (const entry of corrected) toWrite.set(entry.id, entry)

    await db.activities.bulkPut(activities)
    await db.entries.bulkPut([...toWrite.values()])
    await db.completions.bulkPut(completions)
    return {
      activities: activities.length,
      entries: entries.length,
      completions: completions.length,
    }
  })
}

// Overwrites instead of merging, restamping every record so the backup beats newer tombstones, here and on sync.
// ponytail: a record only in the cloud still returns on the next sync (union merge). Tombstoning records the file omits would close it.
export async function restoreJson(text: string): Promise<ImportResult> {
  const file = parseTransferFile(text)
  const now = Date.now()
  const restamp = <T extends { updatedAt: number }>(record: T): T => ({ ...record, updatedAt: now })

  const activities = file.activities.map(toStoredActivity).map(restamp)
  const entries = file.entries.map(toStoredEntry).map(restamp)
  const completions = file.completions.map(toStoredCompletion).map(restamp)

  return db.transaction('rw', db.activities, db.entries, db.completions, async () => {
    await db.activities.clear()
    await db.entries.clear()
    await db.completions.clear()

    const corrected = await resolveDuplicateOpenEntries(entries)
    const toWrite = new Map(entries.map((entry) => [entry.id, entry]))
    for (const entry of corrected) toWrite.set(entry.id, entry)

    await db.activities.bulkPut(activities)
    await db.entries.bulkPut([...toWrite.values()])
    await db.completions.bulkPut(completions)
    return {
      activities: activities.length,
      entries: entries.length,
      completions: completions.length,
    }
  })
}

async function resolve<T extends { id: string; updatedAt: number }>(
  incoming: T[],
  table: { bulkGet(ids: string[]): Promise<(T | undefined)[]> },
): Promise<T[]> {
  const stored = await table.bulkGet(incoming.map((record) => record.id))
  return incoming.map((record, index) => {
    const local = stored[index]
    return local ? winner(local, record) : record
  })
}

// Two devices can start the same timer offline. Resolve rather than refuse (refusing wedges sync forever):
// the latest start stays open, earlier ones close where the next began. Restamping `updatedAt` makes the fix converge.
// Returns corrections to write alongside the incoming records, since a loser may already be stored.
async function resolveDuplicateOpenEntries(incoming: Entry[]): Promise<Entry[]> {
  const stored = await db.entries.where('endedAt').equals(OPEN_ENTRY_END).toArray()
  const openAfterImport = new Map(stored.filter(isLive).map((entry) => [entry.id, entry]))

  for (const entry of incoming) {
    if (entry.endedAt === OPEN_ENTRY_END && isLive(entry)) openAfterImport.set(entry.id, entry)
    else openAfterImport.delete(entry.id)
  }

  const openByActivity = new Map<string, Entry[]>()
  for (const entry of openAfterImport.values()) {
    const open = openByActivity.get(entry.activityId) ?? []
    open.push(entry)
    openByActivity.set(entry.activityId, open)
  }

  const now = Date.now()
  const corrected: Entry[] = []
  for (const open of openByActivity.values()) {
    if (open.length < 2) continue

    const byStart = [...open].sort((a, b) => a.startedAt - b.startedAt)
    for (let index = 0; index < byStart.length - 1; index += 1) {
      const entry = byStart[index]
      const nextStart = byStart[index + 1].startedAt
      corrected.push(
        nextStart > entry.startedAt
          ? { ...entry, endedAt: nextStart, updatedAt: now }
          // Identical starts leave no interval to close, so the duplicate is tombstoned.
          : { ...entry, deletedAt: now, updatedAt: now },
      )
    }
  }
  return corrected
}

function toStoredActivity(activity: ExportedActivity): Activity {
  return { ...activity, deletedAt: activity.deletedAt ?? NOT_DELETED }
}

function toStoredEntry({ note, ...entry }: ExportedEntry): Entry {
  return {
    ...entry,
    endedAt: entry.endedAt ?? OPEN_ENTRY_END,
    deletedAt: entry.deletedAt ?? NOT_DELETED,
    ...(note === null ? {} : { note }),
  }
}

// The id is recomputed, not trusted, and before `resolve` so LWW compares colliding pairs.
function toStoredCompletion(completion: ExportedCompletion): Completion {
  return { ...completion, id: completionId(completion.activityId, completion.day) }
}

// Error messages are user-facing.
export function parseTransferFile(text: string): TransferFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }

  const file = parsed as Partial<TransferFile>
  if (!isObject(parsed) || typeof file.formatVersion !== 'number') {
    throw new Error('That file is not an Activity Tracker export.')
  }
  if (file.formatVersion > FORMAT_VERSION) {
    throw new Error(
      `That file was exported by a newer version of the app (format ${file.formatVersion}). ` +
        'Update the app and import again.',
    )
  }
  if (file.formatVersion !== FORMAT_VERSION) {
    throw new Error(`Unknown export format ${file.formatVersion}.`)
  }
  if (!Array.isArray(file.activities) || !Array.isArray(file.entries)) {
    throw new Error('That export is missing its activities or entries.')
  }
  file.completions ??= []
  if (!Array.isArray(file.completions)) {
    throw new Error('That export’s check-offs are not a list.')
  }

  file.activities.forEach(validateActivity)
  file.entries.forEach(validateEntry)
  file.completions.forEach(validateCompletion)
  return file as TransferFile
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const PERIODS: Period[] = ['day', 'week', 'month']
const MEASURES: Measure[] = ['count', 'duration']
const DISPLAY_MODES: DisplayMode[] = ['habit', 'timer']
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function validateActivity(value: unknown, index: number): void {
  const reject = (why: string) => {
    throw new Error(`Activity ${index + 1} ${why}.`)
  }
  if (!isObject(value)) reject('is not a record')
  const activity = value as Record<string, unknown>

  if (!isNonEmptyString(activity.id)) reject('has no id')
  if (!isNonEmptyString(activity.name)) reject('has no name')
  if (!isNonEmptyString(activity.color)) reject('has no color')
  if (!MEASURES.includes(activity.measure as Measure)) reject('has no measure')
  // Optional for older files; only a present unknown value is corrupt.
  if (
    activity.display !== undefined &&
    !DISPLAY_MODES.includes(activity.display as DisplayMode)
  ) {
    reject('has an unknown display mode')
  }
  if (typeof activity.archived !== 'boolean') reject('has no archived flag')
  if (!Number.isFinite(activity.sortOrder)) reject('has no sort order')
  if (activity.description !== undefined && typeof activity.description !== 'string') {
    reject('has an unreadable description')
  }
  if (activity.targetAmount !== undefined && !Number.isFinite(activity.targetAmount)) {
    reject('has an unreadable target')
  }
  if (activity.targetPeriod !== undefined && !PERIODS.includes(activity.targetPeriod as Period)) {
    reject('has an unknown target period')
  }
  validateTimestamps(activity, reject)
}

function validateEntry(value: unknown, index: number): void {
  const reject = (why: string) => {
    throw new Error(`Entry ${index + 1} ${why}.`)
  }
  if (!isObject(value)) reject('is not a record')
  const entry = value as Record<string, unknown>

  if (!isNonEmptyString(entry.id)) reject('has no id')
  if (!isNonEmptyString(entry.activityId)) reject('has no activity')
  if (!Number.isFinite(entry.startedAt)) reject('has no start time')
  if (entry.endedAt !== null && !Number.isFinite(entry.endedAt)) {
    reject('has an unreadable end time')
  }
  if (typeof entry.endedAt === 'number' && entry.endedAt <= (entry.startedAt as number)) {
    reject('ends before it starts')
  }
  if (entry.note !== null && entry.note !== undefined && typeof entry.note !== 'string') {
    reject('has an unreadable note')
  }
  validateTimestamps(entry, reject)
}

function validateCompletion(value: unknown, index: number): void {
  const reject = (why: string) => {
    throw new Error(`Check-off ${index + 1} ${why}.`)
  }
  if (!isObject(value)) reject('is not a record')
  const completion = value as Record<string, unknown>

  if (!isNonEmptyString(completion.activityId)) reject('has no activity')
  if (!isNonEmptyString(completion.day) || !DAY_PATTERN.test(completion.day as string)) {
    reject('has no day')
  }
  // Never coerce: `done ?? true` or `!!done` would revive a cleared day.
  if (typeof completion.done !== 'boolean') reject('does not say whether it was done')
  if (!Number.isFinite(completion.updatedAt)) reject('has no updatedAt')
}

function validateTimestamps(record: Record<string, unknown>, reject: (why: string) => void): void {
  if (!Number.isFinite(record.createdAt)) reject('has no createdAt')
  if (!Number.isFinite(record.updatedAt)) reject('has no updatedAt')
  if (record.deletedAt !== null && !Number.isFinite(record.deletedAt)) {
    reject('has an unreadable deletedAt')
  }
}

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0
