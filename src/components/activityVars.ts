import type { CSSProperties } from 'react'

/** Sets `--activity`, the colour that activity-scoped styles beneath it read. */
export const activityVars = (color: string) => ({ '--activity': color }) as CSSProperties
