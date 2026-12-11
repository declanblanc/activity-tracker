import { db } from './db.ts'
import { completionId, type Completion, type DateKey } from './types.ts'

// Whole table on purpose, so totals and streaks are all-time.
// ponytail: O(n) read on every dashboard open (~15k rows, a few hundred KB). If slow, range on `day` and accept a bounded total, or keep a running count.
export async function getCompletions(): Promise<Completion[]> {
  return db.completions.toArray()
}

export async function getCompletionsInRange(
  fromDay: DateKey,
  toDay: DateKey,
): Promise<Completion[]> {
  // Zero-padded keys make lexical order chronological.
  return db.completions.where('day').between(fromDay, toDay, true, true).toArray()
}

// No toggle on purpose: a timer-credited day is checked with no row, so "opposite of stored" is not "opposite of what is shown". Callers pass the state they see.
export async function setCompletion(
  activityId: string,
  day: DateKey,
  done: boolean,
): Promise<void> {
  await write(activityId, day, done)
}

// Writes `done: false` rather than deleting: a deleted row lets a stale import resurrect the day.
async function write(activityId: string, day: DateKey, done: boolean): Promise<void> {
  await db.completions.put({
    id: completionId(activityId, day),
    activityId,
    day,
    done,
    updatedAt: Date.now(),
  })
}
