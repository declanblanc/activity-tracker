import { db } from './db.ts'
import {
  NOT_DELETED,
  OPEN_ENTRY_END,
  isLive,
  isOpen,
  newId,
  type Entry,
  type EntryInput,
} from './types.ts'

export async function getOpenEntries(): Promise<Entry[]> {
  const open = await db.entries.where('endedAt').equals(OPEN_ENTRY_END).toArray()
  return open.filter(isLive)
}

// Intersects the window: `endedAt > rangeStart AND startedAt < rangeEnd`. Anchoring on `startedAt`
// would drop an entry that began before the window (23:00 to 07:00).
// ponytail: the `endedAt` range scans every entry since `rangeStart`; fine at ~18k entries/year. If slow, add a `[deletedAt+endedAt]` index.
export async function getEntriesInRange(rangeStart: number, rangeEnd: number): Promise<Entry[]> {
  const candidates = await db.entries.where('endedAt').above(rangeStart).toArray()
  return candidates
    .filter((entry) => entry.startedAt < rangeEnd && entry.deletedAt === NOT_DELETED)
    .sort((a, b) => a.startedAt - b.startedAt)
}

// Same `endedAt`-anchored window rule as `getEntriesInRange`.
export async function getEntriesForActivity(
  activityId: string,
  rangeStart: number,
  rangeEnd: number,
): Promise<Entry[]> {
  const candidates = await db.entries
    .where('[activityId+endedAt]')
    .between([activityId, rangeStart], [activityId, OPEN_ENTRY_END], false, true)
    .toArray()
  return candidates
    .filter((entry) => entry.startedAt < rangeEnd && isLive(entry))
    .sort((a, b) => a.startedAt - b.startedAt)
}

export async function getEntry(id: string): Promise<Entry | undefined> {
  const entry = await db.entries.get(id)
  return entry && isLive(entry) ? entry : undefined
}

// One open entry per activity: reuse an existing one rather than erroring. Read and insert share
// a transaction so concurrent calls cannot both insert.
export async function startActivity(activityId: string, at: number = Date.now()): Promise<Entry> {
  return db.transaction('rw', db.entries, async () => {
    const [existing] = await openEntriesFor(activityId)
    if (existing) return existing

    const now = Date.now()
    const entry: Entry = {
      id: newId(),
      activityId,
      startedAt: at,
      endedAt: OPEN_ENTRY_END,
      createdAt: now,
      updatedAt: now,
      deletedAt: NOT_DELETED,
    }
    await db.entries.add(entry)
    return entry
  })
}

/** Shorter stretches are treated as mis-taps. Applies to `stopActivity` only, not `saveEntry`. */
export const MIN_TRACKED_MS = 30_000

// Closes every open entry found, not just one: a stray open entry would inflate later totals.
export async function stopActivity(
  activityId: string,
  at: number = Date.now(),
): Promise<{ discarded: boolean }> {
  const open = await openEntriesFor(activityId)
  const now = Date.now()

  const discarded = await Promise.all(
    open.map(async (entry) => {
      const tooShort = at - entry.startedAt < MIN_TRACKED_MS
      const changes: Partial<Entry> = { endedAt: at, updatedAt: now }
      if (tooShort) changes.deletedAt = now
      await db.entries.update(entry.id, changes)
      return tooShort
    }),
  )

  return { discarded: discarded.some(Boolean) }
}

// Error messages are user-facing: the form renders them. The whole record is `put`, so clearing a
// note removes it. The returned entry may be a merged survivor, not the one passed in.
export async function saveEntry(input: EntryInput): Promise<Entry> {
  return db.transaction('rw', db.entries, async () => {
    const existing = input.id ? await getEntry(input.id) : undefined
    if (input.id && !existing) throw new Error('That entry no longer exists.')

    const problem = invalid(input, existing)
    if (problem) throw new Error(problem)

    const now = Date.now()
    const note = input.note?.trim()
    const saved: Entry = {
      id: existing?.id ?? newId(),
      activityId: input.activityId,
      startedAt: input.startedAt,
      endedAt: input.endedAt ?? OPEN_ENTRY_END,
      ...(note ? { note } : {}),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      deletedAt: NOT_DELETED,
    }
    await db.entries.put(saved)
    return mergeSameActivityOverlaps(saved)
  })
}

// Only *strict* overlap merges; touching intervals stay separate (unlike the wall-clock union).
async function mergeSameActivityOverlaps(saved: Entry): Promise<Entry> {
  let span = { startedAt: saved.startedAt, endedAt: saved.endedAt }
  const absorbed = new Map<string, Entry>()

  // Absorbing widens the span and can pull in more records, so repeat until a pass finds none.
  for (;;) {
    const overlapping = (
      await getEntriesForActivity(saved.activityId, span.startedAt, span.endedAt)
    ).filter((other) => other.id !== saved.id && !absorbed.has(other.id))
    if (overlapping.length === 0) break

    for (const other of overlapping) {
      absorbed.set(other.id, other)
      span = {
        startedAt: Math.min(span.startedAt, other.startedAt),
        endedAt: Math.max(span.endedAt, other.endedAt),
      }
    }
  }

  if (absorbed.size === 0) return saved

  const group = [saved, ...absorbed.values()]
  // The open entry survives so a live timer is not stopped.
  const open = group.find(isOpen)
  const now = Date.now()
  const survivor: Entry = {
    ...(open ?? saved),
    startedAt: span.startedAt,
    endedAt: open ? OPEN_ENTRY_END : span.endedAt,
    updatedAt: now,
  }

  await db.entries.put(survivor)
  await Promise.all(
    group
      .filter((entry) => entry.id !== survivor.id)
      .map((entry) => db.entries.update(entry.id, { deletedAt: now, updatedAt: now })),
  )
  return survivor
}

// Goes through `saveEntry` because the entry may overlap one on the destination activity.
export async function reassignEntry(id: string, activityId: string): Promise<Entry> {
  return db.transaction('rw', db.entries, async () => {
    const existing = await getEntry(id)
    if (!existing) throw new Error('That entry no longer exists.')

    return saveEntry({
      id: existing.id,
      activityId,
      startedAt: existing.startedAt,
      endedAt: existing.endedAt,
      note: existing.note,
    })
  })
}

export async function softDeleteEntry(id: string): Promise<void> {
  const now = Date.now()
  await db.entries.update(id, { deletedAt: now, updatedAt: now })
}

function invalid(input: EntryInput, existing?: Entry): string | null {
  if (!input.activityId) return 'Choose an activity.'
  if (!Number.isFinite(input.startedAt)) return 'Enter a start time.'

  // `null` and the sentinel both mean open; neither may reopen a closed entry.
  if (input.endedAt === null || input.endedAt === OPEN_ENTRY_END) {
    return existing && isOpen(existing) ? null : 'Enter an end time.'
  }

  if (!Number.isFinite(input.endedAt)) return 'Enter an end time.'
  if (input.endedAt === input.startedAt) return 'An entry cannot be zero minutes long.'
  if (input.endedAt < input.startedAt) return 'The end time must be after the start time.'
  return null
}

async function openEntriesFor(activityId: string): Promise<Entry[]> {
  const open = await db.entries
    .where('[activityId+endedAt]')
    .equals([activityId, OPEN_ENTRY_END])
    .toArray()
  return open.filter(isLive)
}
