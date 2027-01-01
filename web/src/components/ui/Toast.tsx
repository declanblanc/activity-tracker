import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from './Button.tsx'

export type ToastAction = { label: string; onAction: () => void }

export default function Toast({
  message,
  action,
  onDismiss,
}: {
  message: string
  action?: ToastAction
  onDismiss: () => void
}): ReactNode {
  return (
    <div role="status" className="docked flex items-center gap-3 rounded-xl bg-raised p-3 shadow-lg">
      <p className="min-w-0 flex-1 text-sm text-ink">{message}</p>
      {action && (
        <button
          type="button"
          onClick={action.onAction}
          className="focus-ring min-h-11 shrink-0 rounded-lg px-2 text-sm font-semibold text-accent-ink"
        >
          {action.label}
        </button>
      )}
      <IconButton label="Dismiss" onClick={onDismiss} className="size-8">
        <X className="size-4" />
      </IconButton>
    </div>
  )
}
