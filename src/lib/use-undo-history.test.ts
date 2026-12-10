import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useUndoHistory } from './use-undo-history'

describe('useUndoHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('tracks undo/redo checkpoints, skips no-ops, and clears redo stack on new edit', () => {
    const { result } = renderHook(() => useUndoHistory('initial'))

    expect(result.current.present).toBe('initial')
    expect(result.current.canUndo).toBe(false)
    expect(result.current.canRedo).toBe(false)

    // No-op does not push history
    act(() => result.current.set('initial'))
    expect(result.current.canUndo).toBe(false)

    act(() => result.current.set('step-1', { commit: true }))
    act(() => result.current.set('step-2', { commit: true }))
    expect(result.current.present).toBe('step-2')
    expect(result.current.undoCount).toBe(2)

    act(() => result.current.undo())
    expect(result.current.present).toBe('step-1')
    expect(result.current.canRedo).toBe(true)

    act(() => result.current.redo())
    expect(result.current.present).toBe('step-2')

    // Undo then make a new edit clears future redo stack
    act(() => result.current.undo())
    act(() => result.current.set('branch-edit', { commit: true }))
    expect(result.current.present).toBe('branch-edit')
    expect(result.current.canRedo).toBe(false)
  })

  it('coalesces rapid updates sharing the same mergeKey into a single undo step and respects maxHistory', () => {
    const { result } = renderHook(() =>
      useUndoHistory(0, { coalesceMs: 500, maxHistory: 3 }),
    )

    // Continuous slider drag within 500ms folds into ONE undo checkpoint back to 0
    act(() => result.current.set(10, { mergeKey: 'zoom' }))
    act(() => {
      vi.advanceTimersByTime(100)
      result.current.set(20, { mergeKey: 'zoom' })
    })
    act(() => {
      vi.advanceTimersByTime(100)
      result.current.set(30, { mergeKey: 'zoom' })
    })

    expect(result.current.present).toBe(30)
    expect(result.current.undoCount).toBe(1)

    act(() => result.current.undo())
    expect(result.current.present).toBe(0)

    // Explicit commits beyond maxHistory trim oldest entries
    act(() => result.current.set(1, { commit: true }))
    act(() => result.current.set(2, { commit: true }))
    act(() => result.current.set(3, { commit: true }))
    act(() => result.current.set(4, { commit: true }))
    expect(result.current.undoCount).toBe(3)

    act(() => result.current.reset(99))
    expect(result.current.present).toBe(99)
    expect(result.current.canUndo).toBe(false)
    expect(result.current.canRedo).toBe(false)
  })
})
