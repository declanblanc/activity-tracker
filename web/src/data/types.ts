// `null` is not a valid IndexedDB key: an indexed field holding it vanishes from the index,
// so open-ness and liveness use numeric sentinels. Export translates them back to `null`.
export const OPEN_ENTRY_END = Number.MAX_SAFE_INTEGER

export const NOT_DELETED = 0

export function newId(): string {
  return crypto.randomUUID()
}

/** `YYYY-MM-DD`, from local calendar parts. */
export type DateKey = string

export type Period = 'day' | 'week' | 'month'

// `month: 31` lets "31 days in February" through; fix by scoring against the month's real length at read time.
export const MAX_COUNT_TARGET: Record<Period, number> = { day: 1, week: 7, month: 31 }

/** The scored axis: `count` goals count days, `duration` goals count milliseconds. Not what is stored or what the card shows. */
export type Measure = 'count' | 'duration'

/** Which card the Activities list draws. Independent of `measure`. */
export type DisplayMode = 'habit' | 'timer'

export type Activity = {
  id: string
  name: string
  description?: string
  color: string
  icon?: string
  measure: Measure
  /** In the measure's unit: days for `count`, milliseconds for `duration`. */
  targetAmount?: number
  targetPeriod?: Period
  /** Optional only so older exports import unchanged; `displayMode` falls back to `measure`. */
  display?: DisplayMode
  archived: boolean
  sortOrder: number
  createdAt: number
  updatedAt: number
  deletedAt: number
}

export type ActivityInput = {
  id?: string
  name: string
  description?: string
  color: string
  icon?: string
  measure: Measure
  targetAmount?: number
  targetPeriod?: Period
  display?: DisplayMode
  archived?: boolean
}

export type Entry = {
  id: string
  activityId: string
  startedAt: number
  endedAt: number
  note?: string
  createdAt: number
  updatedAt: number
  deletedAt: number
}

/** `endedAt` is `null` for a running entry; the sentinel stays inside `src/data/`. */
export type EntryInput = {
  id?: string
  activityId: string
  startedAt: number
  endedAt: number | null
  note?: string
}

// `done: false` is a real stored value and the tombstone: dropping it lets a stale import
// resurrect a cleared day. It is inert on a day with tracked time. No `deletedAt`: it would
// need a rule against `done`. `done` is never indexed (booleans are not valid keys).
export type Completion = {
  /** `${activityId}:${day}`, derived so one activity-day holds one row. */
  id: string
  activityId: string
  day: DateKey
  done: boolean
  updatedAt: number
}

export const completionId = (activityId: string, day: DateKey) => `${activityId}:${day}`

export const isOpen = (entry: Entry) => entry.endedAt === OPEN_ENTRY_END

export const isLive = (record: { deletedAt: number }) => record.deletedAt === NOT_DELETED

export const displayMode = (activity: Pick<Activity, 'measure' | 'display'>): DisplayMode =>
  activity.display ?? (activity.measure === 'duration' ? 'timer' : 'habit')
