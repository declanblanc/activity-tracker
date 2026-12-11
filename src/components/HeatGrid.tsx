import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { DateKey } from '../data/types.ts'
import { isChecked } from '../lib/days.ts'
import { columnTotals, GAP, SQUARE, weekGrid } from '../lib/heatStrip.ts'
import { formatKey } from '../lib/time.ts'

type DayCredit = 'none' | 'partial' | 'full'

type Props = {
  color: string
  amounts: Map<DateKey, number>
  today: DateKey
  weeks: number
  /** Absent for an every-day activity, which never shades a column. */
  weeklyTarget?: number
  /** Spread the sub-column remainder across the gaps so the grid ends flush with its container. */
  fillWidth?: boolean
  onDayActivate?: (day: DateKey) => void
}

/** Check-off activities only: takes a colour and target rather than an `Activity`, so there is no `measure` to branch on. */
export function HeatGrid({
  color,
  amounts,
  today,
  weeks,
  weeklyTarget,
  fillWidth = false,
  onDayActivate,
}: Props) {
  const cells = useMemo(() => weekGrid(today, weeks), [today, weeks])
  const scroller = useRef<HTMLDivElement>(null)

  // `weekGrid` and `weekWindow` share `WEEK_STARTS_ON`, so a shaded column is the same week the goal scores.
  const metWeeks = useMemo(() => {
    if (weeklyTarget === undefined) return []
    return columnTotals(cells, amounts).map((total) => total >= weeklyTarget)
  }, [amounts, cells, weeklyTarget])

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
    justifyContent: fillWidth ? 'space-between' : undefined,
    '--activity': color,
  } as CSSProperties

  return (
    // The scroller clips, so `p-1` leaves room for the 4px focus ring and the today outline; the negative margins keep the squares where they were.
    <div ref={scroller} className="-mx-1 -my-0.5 overflow-x-auto overscroll-x-contain p-1">
      <div style={gridStyle}>
        {cells.map((day, index) =>
          day === null ? (
            <div key={`empty-${index}`} aria-hidden="true" />
          ) : (
            <DaySquare
              key={day}
              day={day}
              today={today}
              done={isChecked(amounts, day)}
              weekMet={metWeeks[Math.floor(index / 7)] ?? false}
              onActivate={onDayActivate}
            />
          ),
        )}
      </div>
    </div>
  )
}

/** A `<button>` when `onActivate` is given, else a plain `<div>`. */
export function DaySquare({
  day,
  today,
  done,
  weekMet = false,
  style,
  onActivate,
}: {
  day: DateKey
  today: DateKey
  done: boolean
  weekMet?: boolean
  style?: CSSProperties
  onActivate?: (day: DateKey) => void
}) {
  // `partial`: the week hit its goal but this day was not logged, so a plain miss would misreport it.
  const credit: DayCredit = done ? 'full' : weekMet ? 'partial' : 'none'
  const shared = {
    className: 'heat-square',
    style,
    'data-credit': credit,
    'data-today': day === today,
    title: formatKey(day),
    'aria-label': squareLabel(day, done, weekMet),
  }

  if (!onActivate) return <div {...shared} />

  return (
    <button type="button" {...shared} aria-pressed={done} onClick={() => onActivate(day)} />
  )
}

function squareLabel(day: DateKey, done: boolean, weekMet: boolean): string {
  const date = formatKey(day)
  if (done) return `${date} — completed`
  return weekMet ? `${date} — not completed, weekly goal met` : `${date} — not completed`
}
