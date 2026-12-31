import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getActivities,
  getDeletedActivities,
  reorderActivities,
  restoreActivity,
  saveActivity,
  softDeleteActivity,
} from './activities.ts'
import { db } from './db.ts'
import { clearDatabase } from './testing.ts'
import { NOT_DELETED, OPEN_ENTRY_END, newId, type ActivityInput, type Entry } from './types.ts'

const create = (fields: Partial<ActivityInput> = {}) =>
  saveActivity({ name: 'Work', color: '#38bdf8', measure: 'duration', ...fields })

function openEntry(activityId: string): Entry {
  return {
    id: newId(),
    activityId,
    startedAt: Date.now() - 60_000,
    endedAt: OPEN_ENTRY_END,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    deletedAt: NOT_DELETED,
  }
}

beforeEach(clearDatabase)

describe('saveActivity', () => {
  it('rejects a blank name', async () => {
    await expect(create({ name: '   ' })).rejects.toThrow(/name/)
  })

  it('rejects a non-positive target', async () => {
    await expect(create({ targetAmount: 0, targetPeriod: 'week' })).rejects.toThrow(/greater than zero/)
  })

  it('rejects a target that is not a number at all', async () => {
    await expect(create({ targetAmount: Number.NaN, targetPeriod: 'week' })).rejects.toThrow(
      /greater than zero/,
    )
  })

  it('rejects a count target of more days than the period holds', async () => {
    await expect(create({ measure: 'count', targetAmount: 9, targetPeriod: 'week' })).rejects.toThrow(
      /never be met/,
    )
  })

  it('rejects a fractional count target', async () => {
    await expect(create({ measure: 'count', targetAmount: 2.5, targetPeriod: 'week' })).rejects.toThrow(
      /whole number/,
    )
  })

  it('accepts a fractional duration target, which is a measurement not a day count', async () => {
    const saved = await create({ targetAmount: 90 * 60 * 1000, targetPeriod: 'day' })
    expect(saved.targetAmount).toBe(90 * 60 * 1000)
  })

  it('accepts a duration target far above any count ceiling', async () => {
    const saved = await create({ targetAmount: 40 * 60 * 60 * 1000, targetPeriod: 'week' })
    expect(saved.targetAmount).toBe(40 * 60 * 60 * 1000)
  })

  it('lets the goal measure of an existing activity change', async () => {
    const activity = await create({ measure: 'count' })

    const updated = await saveActivity({ ...activity, measure: 'duration' })

    expect(updated.measure).toBe('duration')
  })

  it('allows a goal on the axis the card does not draw', async () => {
    const saved = await create({
      measure: 'count',
      display: 'timer',
      targetAmount: 1,
      targetPeriod: 'day',
    })

    expect(saved.measure).toBe('count')
    expect(saved.display).toBe('timer')
  })

  it('keeps the display mode when an update says nothing about it', async () => {
    const gym = await create({ name: 'Gym', measure: 'count', display: 'timer' })

    const renamed = await saveActivity({ ...gym, display: undefined, name: 'Gym & sauna' })

    expect(renamed.display).toBe('timer')
  })

  it('takes the measure’s card when a new activity names no display mode', async () => {
    const timed = await create({ measure: 'duration' })
    const counted = await create({ measure: 'count' })

    expect([timed.display, counted.display]).toEqual(['timer', 'habit'])
  })

  it('validates a target against the submitted measure, which can now change', async () => {
    const activity = await create({ measure: 'count' })

    await expect(
      saveActivity({ ...activity, targetAmount: 9, targetPeriod: 'week' }),
    ).rejects.toThrow(/never be met/)

    const timed = await saveActivity({
      ...activity,
      measure: 'duration',
      targetAmount: 9,
      targetPeriod: 'week',
    })
    expect(timed.measure).toBe('duration')
  })

  it('appends new activities in creation order', async () => {
    await create({ name: 'Sleeping' })
    await create({ name: 'Deep Work' })

    expect((await getActivities()).map((a) => a.name)).toEqual(['Sleeping', 'Deep Work'])
  })

  it('updates in place and refreshes updatedAt, keeping the id and position', async () => {
    const first = await create({ name: 'Sleeping' })
    await create({ name: 'Deep Work' })

    const renamed = await create({ id: first.id, name: 'Sleep', color: '#f472b6' })

    expect(renamed.id).toBe(first.id)
    expect(renamed.sortOrder).toBe(first.sortOrder)
    expect(renamed.createdAt).toBe(first.createdAt)
    expect(renamed.updatedAt).toBeGreaterThanOrEqual(first.updatedAt)
    expect((await getActivities()).map((a) => a.name)).toEqual(['Sleep', 'Deep Work'])
  })

  it('hides an archived activity but keeps it available on request', async () => {
    const activity = await create({ name: 'Sleeping' })
    await saveActivity({ ...activity, archived: true })

    expect(await getActivities()).toEqual([])
    expect((await getActivities(true)).map((a) => a.name)).toEqual(['Sleeping'])
  })

  it('closes an open entry when the activity is archived', async () => {
    const activity = await create({ name: 'Sleeping' })
    const running = openEntry(activity.id)
    await db.entries.add(running)

    await saveActivity({ ...activity, archived: true })

    const closed = await db.entries.get(running.id)
    expect(closed?.endedAt).toBeLessThan(OPEN_ENTRY_END)
    expect(closed?.endedAt).toBeGreaterThan(running.startedAt)
  })

  it('leaves an unrelated activity still running', async () => {
    const archived = await create({ name: 'Sleeping' })
    const other = await create({ name: 'Deep Work' })
    const stillRunning = openEntry(other.id)
    await db.entries.bulkAdd([openEntry(archived.id), stillRunning])

    await saveActivity({ ...archived, archived: true })

    expect((await db.entries.get(stillRunning.id))?.endedAt).toBe(OPEN_ENTRY_END)
  })
})

describe('softDeleteActivity', () => {
  it('tombstones the activity, closes its open entry, and keeps its history', async () => {
    const activity = await create({ name: 'Sleeping' })
    const running = openEntry(activity.id)
    await db.entries.add(running)

    await softDeleteActivity(activity.id)

    expect(await getActivities(true)).toEqual([])
    expect((await db.activities.get(activity.id))?.deletedAt).toBeGreaterThan(NOT_DELETED)
    expect((await db.entries.get(running.id))?.endedAt).toBeLessThan(OPEN_ENTRY_END)
  })
})

describe('getDeletedActivities and restoreActivity', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lists only deleted activities, most-recently-deleted first', async () => {
    const live = await create({ name: 'Sleeping' })
    const first = await create({ name: 'Deep Work' })
    const second = await create({ name: 'Exercise' })
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000)
    await softDeleteActivity(first.id)
    now.mockReturnValue(2_000)
    await softDeleteActivity(second.id)

    const deleted = await getDeletedActivities()

    expect(deleted.map((a) => a.name)).toEqual(['Exercise', 'Deep Work'])
    expect(deleted).toHaveLength(2)
    expect(deleted.some((a) => a.id === live.id)).toBe(false)
  })

  it('lifts the tombstone and bumps updatedAt so the restore wins the next sync', async () => {
    const activity = await create({ name: 'Sleeping' })
    await softDeleteActivity(activity.id)
    const deletedAt = (await db.activities.get(activity.id))?.updatedAt ?? 0

    await restoreActivity(activity.id)

    const restored = await db.activities.get(activity.id)
    expect(restored?.deletedAt).toBe(NOT_DELETED)
    expect(restored?.updatedAt).toBeGreaterThanOrEqual(deletedAt)
    expect((await getActivities()).map((a) => a.name)).toEqual(['Sleeping'])
    expect(await getDeletedActivities()).toEqual([])
  })

  it('puts the activity back where it was, with its original createdAt', async () => {
    await create({ name: 'Sleeping' })
    const middle = await create({ name: 'Deep Work' })
    await create({ name: 'Exercise' })
    await softDeleteActivity(middle.id)

    await restoreActivity(middle.id)

    const restored = await db.activities.get(middle.id)
    expect(restored?.sortOrder).toBe(middle.sortOrder)
    expect(restored?.createdAt).toBe(middle.createdAt)
    expect((await getActivities()).map((a) => a.name)).toEqual(['Sleeping', 'Deep Work', 'Exercise'])
  })
})

describe('reorderActivities', () => {
  it('saves the new order', async () => {
    const first = await create({ name: 'Sleeping' })
    const second = await create({ name: 'Deep Work' })
    const third = await create({ name: 'Exercise' })

    await reorderActivities([third.id, first.id, second.id])

    expect((await getActivities()).map((a) => a.name)).toEqual([
      'Exercise',
      'Sleeping',
      'Deep Work',
    ])
  })
})
