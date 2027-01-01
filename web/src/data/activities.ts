import { db } from './db.ts'
import { stopActivity } from './entries.ts'
import {
  MAX_COUNT_TARGET,
  NOT_DELETED,
  displayMode,
  isLive,
  newId,
  type Activity,
  type ActivityInput,
} from './types.ts'

export async function getActivities(includeArchived = false): Promise<Activity[]> {
  const ordered = await db.activities.orderBy('sortOrder').toArray()
  return ordered.filter(
    (activity) => isLive(activity) && (includeArchived || !activity.archived),
  )
}

async function getActivity(id: string): Promise<Activity | undefined> {
  const activity = await db.activities.get(id)
  return activity && isLive(activity) ? activity : undefined
}

export async function saveActivity(input: ActivityInput): Promise<Activity> {
  const name = input.name.trim()
  if (name === '') throw new Error('An activity needs a name.')

  const existing = input.id ? await getActivity(input.id) : undefined

  const measure = input.measure

  const display = input.display ?? existing?.display ?? displayMode({ measure })

  const problem = invalidTarget(input)
  if (problem) throw new Error(problem)

  const now = Date.now()
  const definition = {
    name,
    description: input.description?.trim() || undefined,
    color: input.color,
    icon: input.icon?.trim() || undefined,
    measure,
    display,
    targetAmount: input.targetAmount,
    targetPeriod: input.targetPeriod,
    archived: input.archived ?? false,
    updatedAt: now,
  }

  const saved: Activity = existing
    ? { ...existing, ...definition }
    : {
        ...definition,
        id: input.id ?? newId(),
        sortOrder: await nextSortOrder(),
        createdAt: now,
        deletedAt: NOT_DELETED,
      }

  await db.activities.put(saved)
  // An archived activity must not keep accruing time.
  if (saved.archived && !existing?.archived) await stopActivity(saved.id, now)
  return saved
}

export async function softDeleteActivity(id: string): Promise<void> {
  const now = Date.now()
  await stopActivity(id, now)
  await db.activities.update(id, { deletedAt: now, updatedAt: now })
}

export async function getDeletedActivities(): Promise<Activity[]> {
  const all = await db.activities.toArray()
  return all
    .filter((activity) => !isLive(activity))
    .sort((a, b) => b.deletedAt - a.deletedAt)
}

export async function restoreActivity(id: string): Promise<void> {
  await db.activities.update(id, { deletedAt: NOT_DELETED, updatedAt: Date.now() })
}

export async function reorderActivities(orderedIds: string[]): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.activities, async () => {
    await Promise.all(
      orderedIds.map((id, index) => db.activities.update(id, { sortOrder: index, updatedAt: now })),
    )
  })
}

function invalidTarget(input: ActivityInput): string | null {
  if (input.targetAmount === undefined) return null
  // Negated so NaN is rejected too.
  if (!(input.targetAmount > 0)) return 'A target must be greater than zero.'
  if (input.measure !== 'count') return null
  if (!Number.isInteger(input.targetAmount)) return 'A check-off target is a whole number of days.'

  const period = input.targetPeriod ?? 'day'
  const ceiling = MAX_COUNT_TARGET[period]
  if (input.targetAmount > ceiling) {
    return `A target of more than ${ceiling} day(s) per ${period} can never be met.`
  }
  return null
}

// `sortOrder` is an append counter and reordering renumbers the list; use fractional keys only at larger sizes.
async function nextSortOrder(): Promise<number> {
  const last = await db.activities.orderBy('sortOrder').last()
  return last ? last.sortOrder + 1 : 0
}
