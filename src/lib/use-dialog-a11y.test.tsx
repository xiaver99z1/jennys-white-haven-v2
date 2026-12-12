import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { useDialogA11y } from './use-dialog-a11y'

function TestDialog({
  isOpen,
  onClose,
  disabled = false,
  lockScroll = false,
}: {
  isOpen: boolean
  onClose: () => void
  disabled?: boolean
  lockScroll?: boolean
}) {
  const ref = useDialogA11y({ isOpen, onClose, disabled, lockScroll })
  if (!isOpen) return null
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true">
      <button type="button">First</button>
      <button type="button">Last</button>
    </div>
  )
}

describe('useDialogA11y', () => {
  it('focuses dialog, traps Tab navigation, locks body scroll, respects disabled, and closes on Escape', () => {
    const onClose = vi.fn()
    const { rerender } = render(
      <TestDialog isOpen={true} onClose={onClose} disabled={true} lockScroll />,
    )

    const dialog = screen.getByRole('dialog')
    expect(document.activeElement).toBe(dialog)
    expect(document.body.style.overflow).toBe('hidden')

    const firstBtn = screen.getByRole('button', { name: 'First' })
    const lastBtn = screen.getByRole('button', { name: 'Last' })

    // Immediate Shift+Tab while dialog container is focused wraps to last focusable item
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(lastBtn)

    // Escape blocked while disabled
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()

    // Focus trap cycles from last to first
    lastBtn.focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(firstBtn)

    // Escape fires once enabled
    rerender(
      <TestDialog isOpen={true} onClose={onClose} disabled={false} lockScroll />,
    )
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    // Scroll lock restored on close
    rerender(
      <TestDialog isOpen={false} onClose={onClose} disabled={false} lockScroll />,
    )
    expect(document.body.style.overflow).toBe('')
  })
})
