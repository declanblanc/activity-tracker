/** `overscroll-y-contain` on the scroll container (`App.tsx`) stops the native pull-to-refresh firing on top of this one. */
import { RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { pullDistance, THRESHOLD } from '../lib/pullToRefresh.ts'

export default function PullToRefresh({
  scrollRef,
  onRefresh,
  children,
}: {
  scrollRef: RefObject<HTMLElement | null>
  onRefresh: () => Promise<void>
  children: ReactNode
}) {
  const [distance, setDistance] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [dragging, setDragging] = useState(false)

  const startY = useRef<number | null>(null)
  const distanceRef = useRef(0)
  const refreshingRef = useRef(false)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const settle = () => {
      startY.current = null
      distanceRef.current = 0
      setDistance(0)
      setDragging(false)
    }

    const onStart = (event: TouchEvent) => {
      if (el.scrollTop <= 0 && !refreshingRef.current) startY.current = event.touches[0].clientY
    }

    const onMove = (event: TouchEvent) => {
      if (startY.current === null) return
      const delta = event.touches[0].clientY - startY.current
      if (delta <= 0) {
        settle()
        return
      }
      // Needs a non-passive listener, registered below.
      event.preventDefault()
      const pulled = pullDistance(delta)
      distanceRef.current = pulled
      setDistance(pulled)
      setDragging(true)
    }

    const onEnd = () => {
      if (startY.current === null) return
      const triggered = distanceRef.current >= THRESHOLD
      startY.current = null
      setDragging(false)
      if (!triggered) {
        distanceRef.current = 0
        setDistance(0)
        return
      }
      refreshingRef.current = true
      setRefreshing(true)
      setDistance(THRESHOLD)
      void onRefresh().finally(() => {
        refreshingRef.current = false
        setRefreshing(false)
        distanceRef.current = 0
        setDistance(0)
      })
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [scrollRef, onRefresh])

  const progress = Math.min(1, distance / THRESHOLD)

  return (
    <>
      {(distance > 0 || refreshing) && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center ${
            dragging ? '' : 'transition-transform duration-200'
          }`}
          style={{ transform: `translateY(${distance}px)` }}
        >
          <div className="panel -mt-11 flex size-9 items-center justify-center rounded-full shadow-lg shadow-black/30">
            <RefreshCw
              className={`size-5 text-ink-muted ${refreshing ? 'animate-spin' : ''}`}
              style={
                refreshing
                  ? undefined
                  : { transform: `rotate(${progress * 270}deg)`, opacity: 0.3 + progress * 0.7 }
              }
              aria-hidden
            />
          </div>
        </div>
      )}
      {children}
    </>
  )
}
