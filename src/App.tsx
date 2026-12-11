import { useCallback, useRef } from 'react'
import { Link, Route, Routes } from 'react-router'
import ForgottenPrompt from './components/ForgottenPrompt.tsx'
import PullToRefresh from './components/PullToRefresh.tsx'
import SyncAgent from './components/SyncAgent.tsx'
import { getPref } from './data/prefs.ts'
import { syncNow } from './data/sync.ts'
import Activities from './screens/Activities.tsx'
import DeletedActivities from './screens/DeletedActivities.tsx'
import Settings from './screens/Settings.tsx'

export default function App() {
  const mainRef = useRef<HTMLElement>(null)

  const refresh = useCallback(async () => {
    if (!getPref('syncToken')) return
    try {
      await syncNow()
    } catch {
      // Silent: a failed sync is the normal state offline.
    }
  }, [])

  return (
    // `h-dvh`, not `min-h-dvh`: `<main>` is the scroll container (what pull-to-refresh listens on),
    // so the offline banner stays above the scroll.
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas">
      <SyncAgent />
      {/* `overscroll-y-contain` stops the browser's own pull-to-refresh firing on top of ours. */}
      <main
        ref={mainRef}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
      >
        <PullToRefresh scrollRef={mainRef} onRefresh={refresh}>
          <Routes>
            <Route path="/" element={<Activities />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/deleted" element={<DeletedActivities />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </PullToRefresh>
      </main>
      <ForgottenPrompt />
    </div>
  )
}

function NotFound() {
  return (
    <section className="screen-pad mx-auto w-full max-w-3xl">
      <h1 className="text-xl font-semibold text-ink">Not found</h1>
      <p className="mt-2 text-sm text-ink-muted">
        That page does not exist.{' '}
        <Link to="/" className="focus-ring text-accent-ink">
          Back to activities
        </Link>
      </p>
    </section>
  )
}
