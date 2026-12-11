import { useState, type ReactNode } from 'react'
import type { DisplayMode } from '../data/types.ts'
import { ICONS, PALETTE } from '../lib/palette.ts'
import { GOAL_SHAPES, applyGoalShape, goalShapeOf, type Draft, type GoalShape } from './activityDraft.ts'
import Button from './ui/Button.tsx'

const FIELD = 'mt-1 w-full rounded-lg bg-raised px-3 py-2 text-ink focus-ring'

/** Mirrors `MAX_COUNT_TARGET` in `data/activities.ts`, kept here so the form does not import Dexie. */
const MAX_DAYS: Record<'week' | 'month', number> = { week: 7, month: 31 }

export default function ActivityForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: Draft
  submitLabel: string
  onSubmit: (draft: Draft) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))

  const counted = draft.measure === 'count'
  const shape = goalShapeOf(draft)
  const onceADay = shape === 'once'

  return (
    <form
      className="w-[min(26rem,calc(100vw-2rem))] rounded-2xl bg-surface p-5 shadow-xl"
      onSubmit={(event) => {
        event.preventDefault()
        if (!draft.name.trim()) return
        onSubmit({ ...draft, name: draft.name.trim(), description: draft.description.trim() })
      }}
    >
      <fieldset>
        <legend className="text-sm font-medium text-ink">Display mode</legend>
        <p className="mt-0.5 text-xs text-ink-muted">
          How the card looks on the Activities list. Its own page always shows both.
        </p>
        <div className="mt-2 flex flex-col gap-2">
          <ModeOption
            label="Habit"
            hint="A filled square for each day you check it off."
            mode="habit"
            selected={draft.display}
            onSelect={(mode) => set('display', mode)}
          />
          <ModeOption
            label="Timer"
            hint="Start and stop a timer, with a running total."
            mode="timer"
            selected={draft.display}
            onSelect={(mode) => set('display', mode)}
          />
        </div>
      </fieldset>

      <label className="mt-4 block text-sm font-medium text-ink" htmlFor="activity-name">
        Name
      </label>
      <input
        id="activity-name"
        value={draft.name}
        onChange={(event) => set('name', event.target.value)}
        required
        maxLength={60}
        autoFocus
        className={FIELD}
      />

      <label className="mt-4 block text-sm font-medium text-ink" htmlFor="activity-description">
        Description <span className="font-normal text-ink-muted">(optional)</span>
      </label>
      <input
        id="activity-description"
        value={draft.description}
        onChange={(event) => set('description', event.target.value)}
        maxLength={120}
        className={FIELD}
      />

      <fieldset className="mt-4">
        <div className="flex items-center justify-between">
          <legend className="text-sm font-medium text-ink">Goal</legend>
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            Set a goal
            <input
              type="checkbox"
              checked={draft.hasGoal}
              onChange={(event) => set('hasGoal', event.target.checked)}
              className="focus-ring size-4 accent-accent"
            />
          </label>
        </div>
        {draft.hasGoal ? (
          <>
            <div className="mt-1 flex items-center gap-2">
              {!onceADay && (
                <input
                  value={draft.targetAmount}
                  onChange={(event) => set('targetAmount', event.target.value)}
                  type="number"
                  required
                  min={counted ? 1 : 0.25}
                  step={counted ? 1 : 0.25}
                  max={counted ? MAX_DAYS[draft.targetPeriod as 'week' | 'month'] : undefined}
                  inputMode={counted ? 'numeric' : 'decimal'}
                  aria-label={counted ? 'Days per period' : 'Hours per period'}
                  className={`${FIELD} mt-0 w-20`}
                />
              )}
              <select
                value={shape}
                onChange={(event) =>
                  setDraft((current) => applyGoalShape(current, event.target.value as GoalShape))
                }
                aria-label="Goal"
                className={`${FIELD} mt-0 min-w-40 flex-1`}
              >
                {GOAL_SHAPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-1 text-xs text-ink-muted">{goalHint(draft)}</p>
          </>
        ) : (
          <p className="mt-1 text-xs text-ink-muted">Just tracked, with nothing to hit.</p>
        )}
      </fieldset>

      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-ink">Icon</legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ICONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => set('icon', option)}
              aria-pressed={draft.icon === option}
              aria-label={option}
              className="focus-ring size-9 rounded-lg text-lg transition-transform active:scale-90 aria-pressed:ring-2 aria-pressed:ring-ink-muted"
            >
              {option}
            </button>
          ))}
        </div>
        <input
          value={draft.icon}
          onChange={(event) => set('icon', event.target.value)}
          maxLength={2}
          aria-label="Or type any emoji"
          placeholder="Or type any emoji"
          className={`${FIELD} mt-2 text-sm`}
        />
      </fieldset>

      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-ink">Colour</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {PALETTE.map((option) => (
            <button
              key={option.hex}
              type="button"
              onClick={() => set('color', option.hex)}
              style={{ backgroundColor: option.hex }}
              aria-label={option.name}
              aria-pressed={draft.color === option.hex}
              className="focus-ring size-8 rounded-full transition-transform active:scale-90 aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-2 aria-pressed:ring-offset-surface"
            />
          ))}
        </div>
      </fieldset>

      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" type="submit">
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

function ModeOption({
  label,
  hint,
  mode,
  selected,
  onSelect,
}: {
  label: string
  hint: ReactNode
  mode: DisplayMode
  selected: DisplayMode
  onSelect: (mode: DisplayMode) => void
}) {
  return (
    <label className="flex items-start gap-3">
      <input
        type="radio"
        name="display-mode"
        value={mode}
        checked={selected === mode}
        onChange={() => onSelect(mode)}
        className="focus-ring mt-0.5 size-5 shrink-0 accent-accent"
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span className="mt-0.5 block text-xs text-ink-muted">{hint}</span>
      </span>
    </label>
  )
}

function goalHint(draft: Draft): string {
  if (draft.targetPeriod === 'day') {
    return draft.measure === 'count'
      ? 'Streak counts consecutive days you check it off.'
      : 'Streak counts consecutive days you hit the hours.'
  }
  return `Streak counts consecutive ${draft.targetPeriod}s that hit the goal.`
}
