/**
 * Two routes over one JSON blob, behind one shared secret. The blob is never parsed beyond checking
 * that it is JSON: conflict resolution is the client's job.
 *
 * The blob's `updatedAt` is its version. `GET` honours `If-None-Match` (304) so polling is cheap;
 * `PUT` requires `If-Match` (412 when stale) so a concurrent upload cannot be silently overwritten.
 */

import type { D1Database } from '@cloudflare/workers-types'

type Env = {
  DB: D1Database
  SYNC_TOKEN: string
}

type StoredBlob = { json: string; updatedAt: number }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!isAuthorized(request, env)) {
      return new Response('unauthorized', { status: 401 })
    }

    if (new URL(request.url).pathname !== '/api/data') {
      return new Response('not found', { status: 404 })
    }

    switch (request.method) {
      case 'GET':
        return await readBlob(env, request.headers.get('If-None-Match'))
      case 'PUT':
        return await writeBlob(env, await request.text(), request.headers.get('If-Match'))
      default:
        return new Response('method not allowed', { status: 405 })
    }
  },
}

function isAuthorized(request: Request, env: Env): boolean {
  // Unset secret refuses everything; otherwise "Bearer undefined" would be a valid password.
  if (!env.SYNC_TOKEN) return false

  const presented = request.headers.get('Authorization')
  const expected = `Bearer ${env.SYNC_TOKEN}`

  // `timingSafeEqual` throws on differing lengths, so compare lengths first.
  if (presented === null || presented.length !== expected.length) return false

  const encoder = new TextEncoder()
  return crypto.subtle.timingSafeEqual(encoder.encode(presented), encoder.encode(expected))
}

async function readBlob(env: Env, ifNoneMatch: string | null): Promise<Response> {
  const row = await env.DB.prepare('SELECT json, updatedAt FROM blob WHERE id = 1').first<StoredBlob>()

  // No row means nothing has synced: `null` json at version 0.
  const { json, updatedAt } = row ?? { json: null, updatedAt: 0 }

  if (ifNoneMatch === etag(updatedAt)) {
    return new Response(null, { status: 304, headers: versionHeaders(updatedAt) })
  }

  return Response.json({ json, updatedAt }, { headers: versionHeaders(updatedAt) })
}

async function writeBlob(env: Env, body: string, ifMatch: string | null): Promise<Response> {
  try {
    JSON.parse(body)
  } catch {
    return new Response('body must be JSON', { status: 400 })
  }

  const updatedAt = Date.now()
  const expected = expectedVersion(ifMatch)

  // Compare-and-swap in one statement: a stale caller must not overwrite another device's records.
  const replaced = await env.DB.prepare('UPDATE blob SET json = ?, updatedAt = ? WHERE id = 1 AND updatedAt = ?')
    .bind(body, updatedAt, expected)
    .run()
  if (replaced.meta.changes === 1) return written(updatedAt)

  // Only a caller claiming the empty server may create the row; `OR IGNORE` settles a race between two such callers.
  if (expected === 0) {
    const created = await env.DB.prepare('INSERT OR IGNORE INTO blob (id, json, updatedAt) VALUES (1, ?, ?)')
      .bind(body, updatedAt)
      .run()
    if (created.meta.changes === 1) return written(updatedAt)
  }

  return new Response('blob has moved on; merge again and retry', { status: 412 })
}

const written = (updatedAt: number) =>
  Response.json({ updatedAt }, { headers: versionHeaders(updatedAt) })

const etag = (updatedAt: number) => `"${updatedAt}"`

/** The version an `If-Match` names; 0 (also for absent or unparseable) permits only the first-ever write. */
function expectedVersion(ifMatch: string | null): number {
  const version = Number(ifMatch?.replaceAll('"', ''))
  return Number.isSafeInteger(version) && version > 0 ? version : 0
}

const versionHeaders = (updatedAt: number) => ({
  ETag: etag(updatedAt),
  'Cache-Control': 'no-store',
})
