import { BarChart3, LayoutGrid, Settings2 } from 'lucide-react'
import { lazy, Suspense, useCallback, useRef, type ComponentType, type ReactElement } from 'react'
import { NavLink, Route, Routes } from 'react-router'
import ForgottenPrompt from './components/ForgottenPrompt.tsx'
import PullToRefresh from './components/PullToRefresh.tsx'
import SyncAgent from './components/SyncAgent.tsx'
import { getPref } from './data/prefs.ts'
import { syncNow } from './data/sync.ts'
import Activities from './screens/Activities.tsx'
import DeletedActivities from './screens/DeletedActivities.tsx'
import Settings from './screens/Settings.tsx'

/**
 * The one lazily loaded screen. Recharts is 450 kB of a 740 kB precache, for one bar chart on
 * one screen — so the install cost and the cold start of every other screen were paying for a
 * chart most sessions never open.
 */
const Insights = lazy(() => import('./screens/Insights.tsx'))

/**
 * The three screens, in tab order. One list drives both the routes and the nav.
 *
 * Home is "Activities" rather than "Tracker": it holds everything now, checked off or timed, so
 * naming it after the timer half would be a lie about two thirds of the cards on it.
 *
 * There is no Log tab. A per-activity history reads better inside that activity's own sheet, and a
 * screen of its own listing the same entries another way was not worth a tab.
 */
const SCREENS: {
  path: string
  label: string
  Icon: ComponentType<{ className?: string }>
  element?: ReactElement
}[] = [
  { path: '/', label: 'Activities', Icon: LayoutGrid, element: <Activities /> },
  { path: '/insights', label: 'Insights', Icon: BarChart3, element: <Insights /> },
  { path: '/settings', label: 'Settings', Icon: Settings2, element: <Settings /> },
]

/**
 * Phone and desktop differ only in where the navigation sits: a thumb-reachable bar pinned to
 * the bottom edge, or a sidebar down the left. Exactly one of the two is rendered at any width —
 * `display: none` keeps the other out of the accessibility tree as well as off the screen, so
 * nothing is announced twice.
 *
 * The sidebar wins over a top bar because vertical space is the scarce resource on a laptop;
 * horizontal space is the surplus one.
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
    // `<main>`, which is what pull-to-refresh listens on. The tab bar and the toasts are fixed, so
    // nothing else notices.
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas md:flex-row">
      <Sidebar />
      {/* `min-w-0` so a wide child (the trend chart) cannot push the flex row past the viewport
          instead of shrinking. `clear-nav` leaves room for the bottom bar and the home indicator
          beneath it, and collapses at `md` where neither exists. */}
      {/* The column puts the offline banner above the scroll rather than inside it, so it stays put
          while `<main>` scrolls; `min-h-0` lets `<main>` shrink to the height left over. */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Runs sync on whichever screen the app opens on, and draws the offline banner. */}
        <SyncAgent />
        {/* `relative` anchors the pull-to-refresh indicator to the top of the scroll area;
            `overscroll-y-contain` stops the browser's own pull-to-refresh from firing on top of it. */}
        <main
          ref={mainRef}
          className="clear-nav relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
        >
          <PullToRefresh scrollRef={mainRef} onRefresh={refresh}>
            {/* No fallback content: the chunk is served from the same cache as the shell, so the
                wait is a frame or two, and a spinner that flashes is worse than nothing. */}
            <Suspense fallback={null}>
              <Routes>
                {SCREENS.map(({ path, element }) => (
                  <Route key={path} path={path} element={element} />
                ))}
                {/* Reached from Settings, not the tab bar: recovering a deleted activity is a rare
                    errand and does not earn a fourth tab. */}
                <Route path="/deleted" element={<DeletedActivities />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </PullToRefresh>
        </main>
      </div>
      <BottomBar />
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
        That page does not exist. Everything lives behind the three tabs.
      </p>
    </section>
  )
}

/** Desktop navigation: icon and label, pinned beside the content for the whole scroll. */
function Sidebar() {
  return (
    <nav
      aria-label="Main"
      className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col gap-1 border-r border-line bg-surface p-3 md:flex"
    >
      <p className="px-3 pt-2 pb-4 text-sm font-semibold tracking-wide text-ink-muted uppercase">
        Activity Tracker
      </p>
      {SCREENS.map(({ path, label, Icon }) => (
        <NavLink
          key={path}
          to={path}
          end
          className={({ isActive }) =>
            `focus-ring flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-raised text-accent-ink'
                : 'text-ink-muted hover:bg-raised/50 hover:text-ink'
            }`
          }
        >
          <Icon className="size-5 shrink-0" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

/**
 * Phone navigation: three tabs across the bottom edge, above the home indicator.
 *
 * The labels are visible rather than `aria-label`-only. The icons alone left several of the
 * destinations as guesswork. The visible text is also the accessible name now, so there are no
 * longer two of those to keep in agreement.
 */
function BottomBar() {
  return (
    <nav
      aria-label="Main"
      // `z-20` above any sticky heading a screen of its own sets at `z-10`, which would otherwise
      // scroll out over the top of the tab bar.
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-line bg-surface md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {SCREENS.map(({ path, label, Icon }) => (
        <NavLink
          key={path}
          to={path}
          end
          className={({ isActive }) =>
            `focus-ring flex h-16 flex-col items-center justify-center gap-1 ${
              isActive ? 'text-accent-ink' : 'text-ink-muted'
            }`
          }
        >
          <Icon className="size-5 shrink-0" aria-hidden />
          <span className="text-2xs leading-none font-medium">{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
