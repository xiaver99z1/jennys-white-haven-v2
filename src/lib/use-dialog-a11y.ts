import { useEffect, useRef } from 'react'

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export interface UseDialogA11yOptions {
  isOpen: boolean
  onClose: () => void
  /** When true, Escape will not close the dialog (e.g. while saving). */
  disabled?: boolean
  /** Locks `document.body.style.overflow = 'hidden'` while the dialog is open. */
  lockScroll?: boolean
  /** Optional callback invoked once each time `isOpen` transitions from false to true. */
  onOpen?: () => void
}

/**
 * Shared accessible modal behavior hook:
 * - Focuses the dialog container on open and restores focus to the trigger element on close
 * - Traps Tab / Shift+Tab focus within the dialog
 * - Handles Escape key close without re-running effects when inline `onClose` changes
 * - Optionally locks body scroll while open
 */
export function useDialogA11y<T extends HTMLElement = HTMLDivElement>({
  isOpen,
  onClose,
  disabled = false,
  lockScroll = false,
  onOpen,
}: UseDialogA11yOptions) {
  const dialogRef = useRef<T | null>(null)
  const onCloseRef = useRef(onClose)
  const disabledRef = useRef(disabled)
  const onOpenRef = useRef(onOpen)

  onCloseRef.current = onClose
  disabledRef.current = disabled
  onOpenRef.current = onOpen

  useEffect(() => {
    if (!isOpen) return

    onOpenRef.current?.()

    const previousActive =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const prevOverflow = lockScroll ? document.body.style.overflow : null
    if (lockScroll) {
      document.body.style.overflow = 'hidden'
    }

    dialogRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!disabledRef.current) {
          onCloseRef.current()
        }
        return
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const dialog = dialogRef.current
        const focusables =
          dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        if (focusables.length === 0) {
          event.preventDefault()
          dialog.focus()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const active = document.activeElement
        const isOutside = !active || !dialog.contains(active)
        if (event.shiftKey) {
          if (isOutside || active === dialog || active === first) {
            event.preventDefault()
            last.focus()
          }
        } else if (isOutside || active === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      if (lockScroll && prevOverflow !== null) {
        document.body.style.overflow = prevOverflow
      }
      previousActive?.focus()
    }
  }, [isOpen, lockScroll])

  return dialogRef
}
