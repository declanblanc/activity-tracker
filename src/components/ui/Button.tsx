import type { ComponentProps, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'

const VARIANTS = {
  primary: 'bg-accent text-on-accent enabled:hover:bg-accent-hover',
  quiet: 'bg-raised text-ink enabled:hover:bg-raised-hover',
  // `ghost`'s `hover:text-ink` outranks a bare `aria-pressed:`, so the pressed hover pair is needed to keep the state visible under the cursor.
  ghost:
    'text-ink-muted enabled:hover:bg-raised enabled:hover:text-ink aria-pressed:bg-raised aria-pressed:text-accent-ink aria-pressed:enabled:hover:bg-raised-hover aria-pressed:enabled:hover:text-accent-ink',
  danger: 'bg-raised text-danger enabled:hover:bg-raised-hover',
} as const

type Variant = keyof typeof VARIANTS

const BASE =
  'focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-40'

export default function Button({
  variant = 'quiet',
  className = '',
  ...rest
}: ComponentProps<'button'> & { variant?: Variant }) {
  return (
    // `type="button"` first so a caller inside a form can still pass `type="submit"`.
    <button type="button" className={`${BASE} px-4 ${VARIANTS[variant]} ${className}`} {...rest} />
  )
}

/** The size class is the whole height, so this omits `BASE`'s `min-h-11`; `compact` drops below 44px on purpose. */
const ICON_BASE =
  'focus-ring inline-flex items-center justify-center rounded-lg transition-colors disabled:opacity-40'

export function IconButton({
  label,
  variant = 'ghost',
  compact = false,
  className = '',
  children,
  ...rest
}: Omit<ComponentProps<'button'>, 'aria-label'> & {
  label: string
  variant?: Variant
  compact?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`${ICON_BASE} ${compact ? 'size-9' : 'size-11'} shrink-0 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

export function IconLink({
  label,
  variant = 'ghost',
  className = '',
  children,
  ...rest
}: Omit<LinkProps, 'aria-label'> & { label: string; variant?: Variant; children: ReactNode }) {
  return (
    <Link
      aria-label={label}
      className={`${ICON_BASE} size-11 shrink-0 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </Link>
  )
}
