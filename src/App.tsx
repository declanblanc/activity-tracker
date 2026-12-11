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

/**
 * Activities is the whole app; Settings and the deleted-activities list hang off it as errands.
 * There is no navigation chrome: with the Today and Insights tabs gone, a sidebar or bottom bar
 * held two destinations, one of them rarely visited. Settings opens from a cog in the Activities
 * header and closes back to it with an X in the same corner.
 */
export default function App() {
  // `<main>` is the scroll container, so it is what a pull-to-refresh listens on.
  const mainRef = useRef<HTMLElement>(null)

  // Pulling down means "sync now" — the only refresh a local-first app has to offer. Silent on
  // failure and a no-op without a token, exactly like the background SyncAgent.
  const refresh = useCallback(async () => {
    if (!getPref('syncToken')) return
    try {
      await syncNow()
    } catch {
      // Silent: a failed sync is the normal state offline, and Settings shows the last success.
    }
  }, [])

  return (
    // `h-dvh` and not `min-h-dvh`: the shell is pinned to the viewport and scrolling happens inside
    // `<main>`, which is what pull-to-refresh listens on. The toasts are fixed, so they do not
    // notice. The column puts the offline banner above the scroll rather than inside it, so it
    // stays put while `<main>` scrolls; `min-h-0` lets `<main>` shrink to the height left over.
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas">
      {/* Runs sync on whichever screen the app opens on, and draws the offline banner. */}
      <SyncAgent />
      {/* `relative` anchors the pull-to-refresh indicator to the top of the scroll area;
          `overscroll-y-contain` stops the browser's own pull-to-refresh from firing on top of it. */}
      <main
        ref={mainRef}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
      >
        <PullToRefresh scrollRef={mainRef} onRefresh={refresh}>
          <Routes>
            <Route path="/" element={<Activities />} />
            {/* Reached from the cog in the Activities header. */}
            <Route path="/settings" element={<Settings />} />
            {/* Reached from Settings: recovering a deleted activity is a rare errand. */}
            <Route path="/deleted" element={<DeletedActivities />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </PullToRefresh>
      </main>
      {/* Mounted here, not on a screen: a forgotten timer is worth raising whichever screen the
          app happens to open on. */}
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
