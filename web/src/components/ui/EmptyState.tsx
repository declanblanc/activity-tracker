import type { ReactNode } from 'react'

export default function EmptyState({
  icon,
  children,
  action,
}: {
  icon: ReactNode
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="mt-10 flex flex-col items-center gap-3 px-6 text-center">
      <span aria-hidden className="text-ink-subtle">
        {icon}
      </span>
      <p className="max-w-xs text-sm text-ink-muted">{children}</p>
      {action}
    </div>
  )
}
