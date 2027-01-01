// Both halves are conditional on the blob's server `updatedAt` (`If-None-Match` on download, `If-Match` on upload). Both are required: the upload CAS heals the lost-update race.
// The whole database moves on every sync with changes (a few hundred KB). If it reaches MBs, push records above an `updatedAt` watermark and merge per record server-side.
// Another device sees a change on its next poll. A Durable Object WebSocket could push it, but that is a server rewrite.

import { latestLocalChange } from './db.ts'
import { getPref, setPref } from './prefs.ts'
import { exportJson, importJson } from './transfer.ts'

const ENDPOINT = '/api/data'

/** Retries after another device wrote first; losing twice needs a third device writing mid round trip. */
const ATTEMPTS = 2

export type SyncOutcome = { syncedAt: number }

type Call = { method: 'GET' | 'PUT'; headers: Record<string, string>; body?: string }

export async function syncNow(): Promise<SyncOutcome> {
  const token = getPref('syncToken')
  if (!token) throw new Error('Add your sync token below to turn syncing on.')

  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const outcome = await exchange(token)
    if (outcome) {
      setPref('lastSyncAt', outcome.syncedAt)
      return outcome
    }
  }

  throw new Error('Another device wrote while this one was syncing. It will try again shortly.')
}

/** One pass, or `null` when the blob moved before the upload or this device was erased, so the merge must be rebuilt. */
async function exchange(token: string): Promise<SyncOutcome | null> {
  const erasures = getPref('erasures')
  const erased = () => getPref('erasures') !== erasures

  const remote = await download(token, getPref('mergedServerVersion'))

  if (remote) {
    // `null` json is a first-ever sync.
    if (remote.json !== null) await importJson(remote.json)
    if (erased()) return null
    setPref('mergedServerVersion', remote.version)
  }

  // Read after the merge: it can write records of its own. A device that just received a change
  // echoes the blob back once; that carries records the sender lacked and does not repeat.
  const local = await latestLocalChange()
  if (local > getPref('uploadedLocalChange')) {
    const version = await upload(token, await exportJson(), getPref('mergedServerVersion'))
    if (version === null || erased()) return null
    setPref('mergedServerVersion', version)
    setPref('uploadedLocalChange', local)
  }

  return { syncedAt: Date.now() }
}

async function download(
  token: string,
  merged: number,
): Promise<{ json: string | null; version: number } | null> {
  const response = await request(token, {
    method: 'GET',
    headers: { 'If-None-Match': etag(merged) },
  })
  if (response.status === 304) return null

  const body = (await response.json()) as { json: string | null; updatedAt: number }
  return { json: body.json, version: body.updatedAt }
}

async function upload(token: string, blob: string, merged: number): Promise<number | null> {
  const response = await request(token, {
    method: 'PUT',
    headers: { 'If-Match': etag(merged), 'Content-Type': 'application/json' },
    body: blob,
  })
  if (response.status === 412) return null

  const body = (await response.json()) as { updatedAt: number }
  return body.updatedAt
}

// `0` means nothing merged yet.
const etag = (version: number) => `"${version}"`

// Error messages are user-facing.
async function request(token: string, call: Call): Promise<Response> {
  const response = await fetch(ENDPOINT, {
    ...call,
    // The browser cache must not answer or rewrite the conditional headers.
    cache: 'no-store',
    headers: { ...call.headers, Authorization: `Bearer ${token}` },
  })

  if (response.status === 401) {
    throw new Error('The server refused that sync token. Check it matches your other devices.')
  }
  // 304 and 412 are answers, not failures.
  if (!response.ok && response.status !== 304 && response.status !== 412) {
    throw new Error(`Sync failed with status ${response.status}.`)
  }

  return response
}
