import { saveActivity, softDeleteActivity } from './activities.ts'
import { setCompletion } from './completions.ts'
import { deleteAllData } from './db.ts'
import { saveEntry } from './entries.ts'
import type { Activity, ActivityInput } from './types.ts'
import { dateKey } from '../lib/time.ts'

// Generated relative to `now` (a fixture would drift) with a seeded `random`, so runs are deterministic.
// ponytail: dev-only, imported dynamically by Settings. If a screen needs data this lacks, add an activity here.

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const HISTORY_DAYS = 365

export type SeedCounts = {
  activities: number
  entries: number
  completions: number
}

export async function seedSampleData(now: number = Date.now()): Promise<SeedCounts> {
  await deleteAllData()

  const random = seededRandom(20260818)
  const counts: SeedCounts = { activities: 0, entries: 0, completions: 0 }

  const midnight = (daysAgo: number) => {
    const date = new Date(now - daysAgo * DAY)
    date.setHours(0, 0, 0, 0)
    return date.getTime()
  }

  const add = async (input: ActivityInput): Promise<Activity> => {
    counts.activities += 1
    return saveActivity(input)
  }

  const track = async (activity: Activity, daysAgo: number, startMinute: number, minutes: number) => {
    // Skip blocks that have not happened yet.
    const startedAt = midnight(daysAgo) + startMinute * MINUTE
    const endedAt = startedAt + minutes * MINUTE
    if (endedAt > now) return
    await saveEntry({ activityId: activity.id, startedAt, endedAt })
    counts.entries += 1
  }

  const check = async (activity: Activity, daysAgo: number, done = true) => {
    await setCompletion(activity.id, dateKey(midnight(daysAgo)), done)
    counts.completions += 1
  }

  const meditate = await add({
    name: 'Meditate',
    description: 'Ten minutes, first thing.',
    color: '#a78bfa',
    icon: '🧘',
    measure: 'count',
    display: 'habit',
    targetAmount: 1,
    targetPeriod: 'day',
  })
  for (let daysAgo = 0; daysAgo < HISTORY_DAYS; daysAgo++) {
    const kept = daysAgo < 9 || random() < 0.72
    if (kept) await check(meditate, daysAgo)
    else if (random() < 0.15) await check(meditate, daysAgo, false)
  }

  const deepWork = await add({
    name: 'Deep work',
    description: 'Uninterrupted, no meetings.',
    color: '#38bdf8',
    icon: '🧠',
    measure: 'duration',
    display: 'timer',
    targetAmount: 12 * HOUR,
    targetPeriod: 'week',
  })
  for (let daysAgo = 0; daysAgo < HISTORY_DAYS; daysAgo++) {
    const weekday = new Date(midnight(daysAgo)).getDay()
    if (weekday === 0 || weekday === 6) continue
    if (random() < 0.2) continue
    await track(deepWork, daysAgo, 9 * 60 + Math.floor(random() * 45), 60 + Math.floor(random() * 75))
    if (random() < 0.75) {
      await track(deepWork, daysAgo, 13 * 60 + Math.floor(random() * 60), 45 + Math.floor(random() * 90))
    }
  }

  const run = await add({
    name: 'Run',
    description: 'Anything over a mile counts.',
    color: '#f472b6',
    icon: '🏃',
    measure: 'count',
    display: 'habit',
    targetAmount: 4,
    targetPeriod: 'week',
  })
  for (let daysAgo = 0; daysAgo < HISTORY_DAYS; daysAgo++) {
    if (random() > 0.55) continue
    await track(run, daysAgo, 7 * 60 + Math.floor(random() * 30), 25 + Math.floor(random() * 40))
    if (random() < 0.2) await check(run, daysAgo)
  }

  const reading = await add({
    name: 'Reading',
    description: 'Paper, not a screen.',
    color: '#fbbf24',
    icon: '📖',
    measure: 'count',
    display: 'timer',
    targetAmount: 1,
    targetPeriod: 'day',
  })
  for (let daysAgo = 0; daysAgo < HISTORY_DAYS; daysAgo++) {
    if (random() > 0.6) continue
    await track(reading, daysAgo, 21 * 60 + Math.floor(random() * 60), 20 + Math.floor(random() * 50))
  }

  // Entries cross midnight, which catches window reads anchored on `startedAt`.
  const sleep = await add({
    name: 'Sleep',
    color: '#818cf8',
    icon: '🌙',
    measure: 'duration',
    display: 'timer',
    targetAmount: 49 * HOUR,
    targetPeriod: 'week',
  })
  for (let daysAgo = 1; daysAgo < 120; daysAgo++) {
    await track(sleep, daysAgo + 1, 23 * 60 + Math.floor(random() * 40), 6 * 60 + Math.floor(random() * 120))
  }

  const walk = await add({
    name: 'Long walk',
    color: '#34d399',
    icon: '🥾',
    measure: 'count',
    display: 'habit',
    targetAmount: 12,
    targetPeriod: 'month',
  })
  for (let daysAgo = 0; daysAgo < HISTORY_DAYS; daysAgo++) {
    if (random() < 0.4) await check(walk, daysAgo)
  }

  const guitar = await add({
    name: 'Guitar',
    description: 'Put down in the spring.',
    color: '#fb923c',
    icon: '🎸',
    measure: 'duration',
    display: 'timer',
    archived: true,
  })
  for (let daysAgo = 120; daysAgo < 300; daysAgo++) {
    if (random() < 0.45) await track(guitar, daysAgo, 18 * 60, 20 + Math.floor(random() * 40))
  }

  const spanish = await add({
    name: 'Spanish',
    color: '#f87171',
    icon: '🗣️',
    measure: 'count',
    display: 'habit',
    targetAmount: 1,
    targetPeriod: 'day',
  })
  for (let daysAgo = 200; daysAgo < 260; daysAgo++) {
    if (random() < 0.6) await check(spanish, daysAgo)
  }
  await softDeleteActivity(spanish.id)

  return counts
}

// mulberry32
function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let drawn = Math.imul(state ^ (state >>> 15), 1 | state)
    drawn = (drawn + Math.imul(drawn ^ (drawn >>> 7), 61 | drawn)) ^ drawn
    return ((drawn ^ (drawn >>> 14)) >>> 0) / 4294967296
  }
}
