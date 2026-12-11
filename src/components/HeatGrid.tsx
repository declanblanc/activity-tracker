import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { DateKey } from '../data/types.ts'
import { GAP, SQUARE, weekGrid } from '../lib/heatStrip.ts'
import { formatKey } from '../lib/time.ts'

type DayCredit = 'none' | 'partial' | 'full'

type Props = {
  color: string
  amounts: Map<DateKey, number>
  today: DateKey
  weeks: number
  /** Absent for an every-day activity, which never shades a column. */
  weeklyTarget?: number
  onDayActivate?: (day: DateKey) => void
}

/** Check-off activities only: takes a colour and target rather than an `Activity`, so there is no `measure` to branch on. */
export function HeatGrid({ color, amounts, today, weeks, weeklyTarget, onDayActivate }: Props) {
  const cells = useMemo(() => weekGrid(today, weeks), [today, weeks])
  const scroller = useRef<HTMLDivElement>(null)

  // `weekGrid` and `weekWindow` share `WEEK_STARTS_ON`, so a shaded column is the same week the goal scores. */
  const metWeeks = useMemo(() => {
    if (weeklyTarget === undefined) return []
    return Array.from({ length: weeks }, (_, column) => {
      let total = 0
      for (let row = 0; row < 7; row++) {
        const day = cells[column * 7 + row]
        if (day !== null) total += amounts.get(day) ?? 0
      }
      return total >= weeklyTarget
    })
  }, [amounts, cells, weeks, weeklyTarget])

  useEffect(() => {
    const element = scroller.current
    if (!element) return

    const pinToToday = () => {
      element.scrollLeft = element.scrollWidth
    }
    pinToToday()

    const observer = new ResizeObserver(pinToToday)
    observer.observe(element)
    return () => observer.disconnect()
  }, [weeks])

  const gridStyle = {
    display: 'grid',
    gridAutoFlow: 'column',
    gridTemplateRows: `repeat(7, ${SQUARE}px)`,
    gridAutoColumns: `${SQUARE}px`,
    gap: `${GAP}px`,
    '--activity': color,
  } as CSSProperties

  return (
    <div ref={scroller} className="overflow-x-auto overscroll-x-contain py-0.5">
      <div style={gridStyle}>
        {cells.map((day, index) => {
          if (day === null) {
            return <div key={`empty-${index}`} aria-hidden="true" />
          }

          const done = (amounts.get(day) ?? 0) > 0
          const weekMet = metWeeks[Math.floor(index / 7)] ?? false
          // `partial`: the week hit its goal but this day was not logged, so a plain miss would misreport it.
          const credit: DayCredit = done ? 'full' : weekMet ? 'partial' : 'none'
          const shared = {
            className: 'heat-square',
            'data-credit': credit,
            'data-today': day === today,
            title: formatKey(day),
          }
          const label = squareLabel(day, done, weekMet)

          if (!onDayActivate) return <div key={day} {...shared} aria-label={label} />

          return (
            <button
              key={day}
              type="button"
              {...shared}
              aria-label={label}
              aria-pressed={done}
              onClick={() => onDayActivate(day)}
            />
          )
        })}
      </div>
    </div>
  )
}

function squareLabel(day: DateKey, done: boolean, weekMet: boolean): string {
  const date = formatKey(day)
  if (done) return `${date} — completed`
  return weekMet ? `${date} — not completed, weekly goal met` : `${date} — not completed`
}
