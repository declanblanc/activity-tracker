/** Separate from `ActivityForm` so the form file exports only a component, which keeps fast refresh working. */
import { displayMode } from '../data/types.ts'
import type { ActivityInput, DisplayMode, Measure, Period } from '../data/types.ts'
import { HOUR } from '../lib/time.ts'

export type Draft = {
  name: string
  description: string
  icon: string
  color: string
  /** While no goal is on, the axis follows the Display mode: `toInput` derives it and this field is ignored. */
  measure: Measure
  display: DisplayMode
  hasGoal: boolean
  targetAmount: string
  targetPeriod: Period
}

/** `days` x `day` is missing on purpose: a day is checked off once, so that goal is the fixed "once" shape. */
export type GoalShape =
  | 'once'
  | 'days-week'
  | 'days-month'
  | 'hours-day'
  | 'hours-week'
  | 'hours-month'

export const GOAL_SHAPES: { value: GoalShape; measure: Measure; period: Period; label: string }[] =
  [
    { value: 'once', measure: 'count', period: 'day', label: 'Once a day' },
    { value: 'days-week', measure: 'count', period: 'week', label: 'days per week' },
    { value: 'days-month', measure: 'count', period: 'month', label: 'days per month' },
    { value: 'hours-day', measure: 'duration', period: 'day', label: 'hours per day' },
    { value: 'hours-week', measure: 'duration', period: 'week', label: 'hours per week' },
    { value: 'hours-month', measure: 'duration', period: 'month', label: 'hours per month' },
  ]

export function goalShapeOf(draft: Pick<Draft, 'measure' | 'targetPeriod'>): GoalShape {
  if (draft.measure === 'count' && draft.targetPeriod === 'day') return 'once'
  const unit = draft.measure === 'count' ? 'days' : 'hours'
  return `${unit}-${draft.targetPeriod}` as GoalShape
}

export function applyGoalShape(draft: Draft, value: GoalShape): Draft {
  const shape = GOAL_SHAPES.find((option) => option.value === value) ?? GOAL_SHAPES[0]
  return {
    ...draft,
    measure: shape.measure,
    targetPeriod: shape.period,
    targetAmount: shape.value === 'once' ? '1' : draft.targetAmount.trim() === '' ? '1' : draft.targetAmount,
  }
}

export function blankDraft(color: string): Draft {
  return {
    name: '',
    description: '',
    icon: '💪',
    color,
    measure: 'count',
    display: 'habit',
    hasGoal: true,
    targetAmount: '1',
    targetPeriod: 'day',
  }
}

export function draftFrom(activity: {
  name: string
  description?: string
  icon?: string
  color: string
  measure: Measure
  display?: DisplayMode
  targetAmount?: number
  targetPeriod?: Period
}): Draft {
  const hasGoal = activity.targetAmount !== undefined
  return {
    name: activity.name,
    description: activity.description ?? '',
    icon: activity.icon ?? '💪',
    color: activity.color,
    measure: activity.measure,
    display: displayMode(activity),
    hasGoal,
    targetAmount: hasGoal
      ? String(activity.measure === 'duration' ? activity.targetAmount! / HOUR : activity.targetAmount)
      : '1',
    targetPeriod: hasGoal ? (activity.targetPeriod ?? 'day') : 'day',
  }
}

export function toInput(draft: Draft, id?: string): ActivityInput {
  const amount =
    draft.hasGoal && draft.targetAmount.trim() !== '' ? Number(draft.targetAmount) : undefined
  const measure = draft.hasGoal ? draft.measure : draft.display === 'timer' ? 'duration' : 'count'
  return {
    id,
    name: draft.name,
    description: draft.description,
    icon: draft.icon,
    color: draft.color,
    measure,
    display: draft.display,
    targetAmount: amount === undefined ? undefined : measure === 'duration' ? amount * HOUR : amount,
    targetPeriod: amount === undefined ? undefined : draft.targetPeriod,
  }
}
