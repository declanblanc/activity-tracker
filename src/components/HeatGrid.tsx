import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { DateKey } from '../data/types.ts'
import { isChecked, trackedSince } from '../lib/days.ts'
import { columnTotals, GAP, SQUARE, weekGrid } from '../lib/heatStrip.ts'
import { formatKey } from '../lib/time.ts'

type DayCredit = 'untracked' | 'none' | 'partial' | 'full'

type Props = {
  color: string
  amounts: Map<DateKey, number>
  /** Empty days before tracking began draw as untracked rather than missed. */
  createdAt: number
  today: DateKey
  weeks: number
  /** Absent for an every-day activity, which never shades a column. */
  weeklyTarget?: number
  /** Spread the sub-column remainder across the gaps so the grid ends flush with its container. */
  fillWidth?: boolean
  onDayActivate?: (day: DateKey) => void
}

const FADE_HOLD_WEEKS = 5

/** 0 at the start shade, 1 at the grid's far edge. `column` counts from the oldest; the cutoff's column is 1 back. */
function fadeAge(column: number, untrackedColumns: number, held: number): number {
  const back = untrackedColumns - column
  return back <= held ? 0 : (back - held) / (untrackedColumns - held)
}

/** Check-off activities only: takes a colour and target rather than an `Activity`, so there is no `measure` to branch on. */
export function HeatGrid({
  color,
  amounts,
  createdAt,
  today,
  weeks,
  weeklyTarget,
  fillWidth = false,
  onDayActivate,
}: Props) {
  const cells = useMemo(() => weekGrid(today, weeks), [today, weeks])
  const scroller = useRef<HTMLDivElement>(null)
  const since = useMemo(() => trackedSince(createdAt, amounts), [createdAt, amounts])
  const fade = useMemo(() => {
    const days = cells.filter((day) => day !== null)
    const untracked = days.filter((day) => day < since).length
    return {
      // Columns holding any pre-tracking day, which is the span an untracked square's `--age` runs across.
      columns: Math.ceil(untracked / 7),
      // Once an activity has history of its own, the weeks just before it began hold the start shade.
      held: days.length - untracked > FADE_HOLD_WEEKS * 7 ? FADE_HOLD_WEEKS : 0,
    }
  }, [cells, since])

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
              untracked={day < since}
              style={
                day < since
                  ? ({ '--age': fadeAge(Math.floor(index / 7), fade.columns, fade.held) } as CSSProperties)
                  : undefined
              }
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
  untracked = false,
  weekMet = false,
  style,
  onActivate,
}: {
  day: DateKey
  today: DateKey
  done: boolean
  untracked?: boolean
  weekMet?: boolean
  style?: CSSProperties
  onActivate?: (day: DateKey) => void
}) {
  // `partial`: the week hit its goal but this day was not logged, so a plain miss would misreport it.
  const credit: DayCredit = done ? 'full' : untracked ? 'untracked' : weekMet ? 'partial' : 'none'
  const shared = {
    className: 'heat-square',
    style,
    'data-credit': credit,
    'data-today': day === today,
    title: formatKey(day),
    'aria-label': squareLabel(day, credit),
  }

  if (!onActivate) return <div {...shared} />

  return (
    <button type="button" {...shared} aria-pressed={done} onClick={() => onActivate(day)} />
  )
}

const CREDIT_LABEL: Record<DayCredit, string> = {
  full: 'completed',
  partial: 'not completed, weekly goal met',
  none: 'not completed',
  untracked: 'before tracking began',
}

function squareLabel(day: DateKey, credit: DayCredit): string {
  return `${formatKey(day)} — ${CREDIT_LABEL[credit]}`
}
