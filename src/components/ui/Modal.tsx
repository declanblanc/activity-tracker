import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  open: boolean
  onClose: () => void
  label: string
  className?: string
  children: ReactNode
}

/** `ForgottenPrompt` uses a bare `<dialog>` instead: its open-ness comes from a live query, so there is no mount for this effect to fire on. */
export function Modal({ open, onClose, label, className = '', children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose()
      }}
      className={`bg-transparent p-0 text-ink backdrop:bg-black/60 ${className}`}
    >
      {open && children}
    </dialog>
  )
}
