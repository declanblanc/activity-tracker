import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Dexie from 'dexie'
import { db, deleteAllData } from './db.ts'
import { getPref, setPref } from './prefs.ts'
import { syncNow } from './sync.ts'
import { exportJson } from './transfer.ts'
import { HOUR } from '../lib/time.ts'
import { activity, completion, entry, T0 } from '../testing.ts'
import { clearDatabase, stubLocalStorage } from './testing.ts'
import { OPEN_ENTRY_END, completionId } from './types.ts'

const TOKEN = 'test-token'

async function remoteBlob(seed: () => Promise<unknown>): Promise<string> {
  await seed()
  const json = await exportJson()
  await clearDatabase()
  return json
}

type FakeServer = { json: string | null; updatedAt: number; downloads: number; uploads: number }

/** Fake of the worker's one-blob contract; `onUpload` runs just before a write is evaluated, to open the If-Match race. */
function stubServer(initial: string | null = null, onUpload?: (server: FakeServer) => void): FakeServer {
  const server: FakeServer = {
    json: initial,
    updatedAt: initial === null ? 0 : T0,
    downloads: 0,
    uploads: 0,
  }
  const version = () => `"${server.updatedAt}"`
  let writes = 0

  vi.stubGlobal(
    'fetch',
    vi.fn((_input: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>

      if (init.method === 'GET') {
        if (headers['If-None-Match'] === version()) {
          return Promise.resolve(new Response(null, { status: 304 }))
        }
        server.downloads += 1
        return Promise.resolve(jsonResponse({ json: server.json, updatedAt: server.updatedAt }))
      }

      onUpload?.(server)
      if (headers['If-Match'] !== version()) {
        return Promise.resolve(new Response('stale', { status: 412 }))
      }
      server.uploads += 1
      server.json = init.body as string
      writes += 1
      server.updatedAt = T0 + HOUR * writes
      return Promise.resolve(jsonResponse({ updatedAt: server.updatedAt }))
    }),
  )

  return server
}

function stubUnauthorizedServer(): void {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('unauthorized', { status: 401 }))))
}

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

describe('syncNow', () => {
  beforeEach(async () => {
    stubLocalStorage()
    setPref('syncToken', TOKEN)
    await clearDatabase()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('refuses to run without a token, rather than calling the server', async () => {
    setPref('syncToken', '')
    const server = stubServer()

    await expect(syncNow()).rejects.toThrow(/sync token/)
    expect(fetch).not.toHaveBeenCalled()
    expect(server.json).toBeNull()
  })

  it('uploads the local database on a first-ever sync', async () => {
    await db.activities.add(activity())
    await db.entries.add(entry())
    const server = stubServer(null)

    const { syncedAt } = await syncNow()

    expect(server.json).toContain('activity-1')
    expect(getPref('lastSyncAt')).toBe(syncedAt)
  })

  it('pulls a remote record into an empty database', async () => {
    const blob = await remoteBlob(() =>
      Promise.all([db.activities.add(activity({ name: 'Reading' })), db.entries.add(entry())]),
    )
    stubServer(blob)

    await syncNow()

    expect((await db.activities.get('activity-1'))?.name).toBe('Reading')
    expect(await db.entries.count()).toBe(1)
  })

  it('lets the newer remote edit win', async () => {
    const blob = await remoteBlob(() =>
      db.activities.add(activity({ name: 'Remote', updatedAt: T0 + HOUR })),
    )
    await db.activities.add(activity({ name: 'Local', updatedAt: T0 }))
    stubServer(blob)

    await syncNow()

    expect((await db.activities.get('activity-1'))?.name).toBe('Remote')
  })

  it('lets the newer local edit win, and uploads it', async () => {
    const blob = await remoteBlob(() =>
      db.activities.add(activity({ name: 'Remote', updatedAt: T0 })),
    )
    await db.activities.add(activity({ name: 'Local', updatedAt: T0 + HOUR }))
    const server = stubServer(blob)

    await syncNow()

    expect((await db.activities.get('activity-1'))?.name).toBe('Local')
    expect(server.json).toContain('Local')
  })

  it('keeps a cleared day cleared when it arrives as the newer edit', async () => {
    const blob = await remoteBlob(() =>
      db.completions.add(completion({ done: false, updatedAt: T0 + HOUR })),
    )
    await db.completions.add(completion({ done: true, updatedAt: T0 }))
    stubServer(blob)

    await syncNow()

    const row = await db.completions.get(completionId('habit-1', '2026-01-15'))
    expect(row?.done).toBe(false)
  })

  it('resolves two open timers for one activity instead of failing', async () => {
    const blob = await remoteBlob(() =>
      db.entries.add(entry({ id: 'remote-open', startedAt: T0 + HOUR, endedAt: OPEN_ENTRY_END })),
    )
    await db.entries.add(entry({ id: 'local-open', startedAt: T0, endedAt: OPEN_ENTRY_END }))
    stubServer(blob)

    await syncNow()

    expect((await db.entries.get('local-open'))?.endedAt).toBe(T0 + HOUR)
    expect((await db.entries.get('remote-open'))?.endedAt).toBe(OPEN_ENTRY_END)
  })

  it('moves nothing once both sides agree', async () => {
    await db.activities.add(activity())
    const server = stubServer(null)

    await syncNow()
    expect(server.uploads).toBe(1)

    await syncNow()
    await syncNow()

    expect(server.downloads).toBe(0)
    expect(server.uploads).toBe(1)
  })

  it('uploads a local edit made after the last sync', async () => {
    await db.activities.add(activity({ name: 'Before' }))
    const server = stubServer(null)
    await syncNow()

    await db.activities.put(activity({ name: 'After', updatedAt: T0 + HOUR }))
    await syncNow()

    expect(server.json).toContain('After')
    expect(server.uploads).toBe(2)
  })

  it('merges again rather than overwriting a blob another device wrote first', async () => {
    const theirs = await remoteBlob(() =>
      db.entries.add(entry({ id: 'theirs', updatedAt: T0 + HOUR })),
    )
    await db.entries.add(entry({ id: 'mine', updatedAt: T0 + HOUR }))

    let raced = false
    const server = stubServer(null, (state) => {
      if (raced) return
      raced = true
      state.json = theirs
      state.updatedAt = T0 + 2 * HOUR
    })

    await syncNow()

    expect(server.json).toContain('theirs')
    expect(server.json).toContain('mine')
    expect(await db.entries.count()).toBe(2)
  })

  it('does not erase the server when this device is erased during an upload', async () => {
    await db.activities.add(activity({ name: 'Old' }))
    let erasing: Promise<void> | undefined
    const server = stubServer(null, () => {
      erasing ??= deleteAllData()
    })

    await syncNow()
    await erasing
    await db.activities.add(activity({ id: 'activity-2', name: 'New', updatedAt: Date.now() }))
    await syncNow()

    expect(erasing).toBeDefined()
    expect(server.json).toContain('Old')
    expect(server.json).toContain('New')
  })

  it('does not erase the server when this device is erased during a merge', async () => {
    const server = stubServer(await remoteBlob(() => db.activities.add(activity({ name: 'Old' }))))
    let erasing: Promise<void> | undefined
    // Queued behind the merge's own transaction, so the merged records are cleared right after they land.
    const eraseOnce = () => {
      erasing ??= Dexie.ignoreTransaction(() => deleteAllData())
    }
    db.activities.hook('creating', eraseOnce)

    try {
      await syncNow()
      await erasing
    } finally {
      db.activities.hook('creating').unsubscribe(eraseOnce)
    }
    await db.activities.add(activity({ id: 'activity-2', name: 'New', updatedAt: Date.now() }))
    await syncNow()

    expect(erasing).toBeDefined()
    expect(server.json).toContain('Old')
    expect(server.json).toContain('New')
  })

  it('leaves the database and the watermark untouched when the token is refused', async () => {
    await db.activities.add(activity({ name: 'Local' }))
    stubUnauthorizedServer()

    await expect(syncNow()).rejects.toThrow(/refused/)

    expect((await db.activities.get('activity-1'))?.name).toBe('Local')
    expect(getPref('lastSyncAt')).toBe(0)
  })
})
