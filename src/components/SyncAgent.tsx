/** A failed sync raises no error, only the retrying/offline banner: failing is the normal state offline. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { onLocalChange } from '../data/db.ts'
import { getPref } from '../data/prefs.ts'
import { syncNow } from '../data/sync.ts'

const INTERVAL_MS = 5_000

const SETTLE_MS = 300

const FAILURES_BEFORE_OFFLINE = 3

export default function SyncAgent() {
  const [failures, setFailures] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [syncing, setSyncing] = useState(() => getPref('syncToken') !== '')

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => {
    // One pass at a time: overlapping passes merge from the same blob version, so the second upload is refused. `again` queues a mid-pass change.
    let running = false
    let again = false

    async function sync(): Promise<void> {
      if (document.hidden) return
      const hasToken = getPref('syncToken') !== ''
      setSyncing(hasToken)
      if (!hasToken) return
      if (running) {
        again = true
        return
      }

      running = true
      try {
        await syncNow()
        setFailures(0)
      } catch {
        setFailures((count) => count + 1)
      } finally {
        running = false
      }

      if (again) {
        again = false
        await sync()
      }
    }

    let settling: ReturnType<typeof setTimeout> | undefined
    // `onLocalChange` also fires once on subscribe, which would be a second pass right behind the mount sync.
    let subscribed = false
    const syncWhenSettled = () => {
      if (!subscribed) {
        subscribed = true
        return
      }
      clearTimeout(settling)
      settling = setTimeout(() => void sync(), SETTLE_MS)
    }

    const onVisibilityChange = () => void sync()

    void sync()
    const interval = setInterval(() => void sync(), INTERVAL_MS)
    document.addEventListener('visibilitychange', onVisibilityChange)
    const stopWatchingDatabase = onLocalChange(syncWhenSettled)

    return () => {
      clearInterval(interval)
      clearTimeout(settling)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      stopWatchingDatabase()
    }
  }, [])

  if (!syncing || (online && failures === 0)) return null

  const offline = !online || failures >= FAILURES_BEFORE_OFFLINE

  return (
    <Link
      to="/settings"
      role="status"
      className="focus-ring block shrink-0 border-b border-line bg-surface px-4 py-1.5 text-center text-xs text-ink-soft"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.375rem)' }}
    >
      {offline ? 'Offline mode · changes will sync later' : 'Failed to sync · retrying'}
    </Link>
  )
}
