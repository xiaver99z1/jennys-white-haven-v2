import { useCallback, useRef, useState } from 'react'

export interface UndoHistoryOptions<T> {
  /** Maximum number of undo steps retained in memory (default: 50). */
  maxHistory?: number
  /**
   * Time window (ms) in which rapid updates sharing the same `mergeKey`
   * coalesce into a single undo checkpoint (default: 650ms).
   */
  coalesceMs?: number
  /** Custom equality comparator to skip no-op snapshots. */
  isEqual?: (a: T, b: T) => boolean
}

export interface SetHistoryOptions {
  /**
   * Optional grouping key so continuous edits (e.g. typing, dragging, sliders)
   * within `coalesceMs` fold into one undo step.
   */
  mergeKey?: string
  /**
   * Force an immediate dedicated undo checkpoint (e.g. clicking Apply, toggling,
   * adding/removing items) regardless of `mergeKey` or `coalesceMs`.
   */
  commit?: boolean
}

interface HistoryState<T> {
  past: T[]
  present: T
  future: T[]
}

const DEFAULT_MAX_HISTORY = 50
const DEFAULT_COALESCE_MS = 650

export function useUndoHistory<T>(
  initialPresent: T | (() => T),
  options?: UndoHistoryOptions<T>,
) {
  const maxHistory = options?.maxHistory ?? DEFAULT_MAX_HISTORY
  const coalesceMs = options?.coalesceMs ?? DEFAULT_COALESCE_MS
  const isEqualRef = useRef(options?.isEqual)
  isEqualRef.current = options?.isEqual

  const [state, setState] = useState<HistoryState<T>>(() => ({
    past: [],
    present:
      typeof initialPresent === 'function'
        ? (initialPresent as () => T)()
        : initialPresent,
    future: [],
  }))

  const lastMergeRef = useRef<{ key: string | null; at: number }>({
    key: null,
    at: 0,
  })

  const set = useCallback(
    (updater: T | ((prev: T) => T), setOptions?: SetHistoryOptions) => {
      const now = Date.now()
      const commit = setOptions?.commit === true
      const mergeKey = setOptions?.mergeKey ?? null

      setState((prev) => {
        const next =
          typeof updater === 'function'
            ? (updater as (current: T) => T)(prev.present)
            : updater

        const equal = isEqualRef.current
          ? isEqualRef.current(prev.present, next)
          : Object.is(prev.present, next)
        if (equal) return prev

        const shouldCoalesce =
          !commit &&
          mergeKey !== null &&
          lastMergeRef.current.key === mergeKey &&
          now - lastMergeRef.current.at <= coalesceMs &&
          prev.past.length > 0

        lastMergeRef.current = {
          key: commit ? null : mergeKey,
          at: now,
        }

        if (shouldCoalesce) {
          return {
            past: prev.past,
            present: next,
            future: [],
          }
        }

        const nextPast =
          prev.past.length >= maxHistory
            ? [...prev.past.slice(prev.past.length - maxHistory + 1), prev.present]
            : [...prev.past, prev.present]

        return {
          past: nextPast,
          present: next,
          future: [],
        }
      })
    },
    [coalesceMs, maxHistory],
  )

  const undo = useCallback(() => {
    lastMergeRef.current = { key: null, at: 0 }
    setState((prev) => {
      if (prev.past.length === 0) return prev
      const previous = prev.past[prev.past.length - 1]
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future.slice(0, maxHistory - 1)],
      }
    })
  }, [maxHistory])

  const redo = useCallback(() => {
    lastMergeRef.current = { key: null, at: 0 }
    setState((prev) => {
      if (prev.future.length === 0) return prev
      const [next, ...restFuture] = prev.future
      const nextPast =
        prev.past.length >= maxHistory
          ? [...prev.past.slice(prev.past.length - maxHistory + 1), prev.present]
          : [...prev.past, prev.present]
      return {
        past: nextPast,
        present: next,
        future: restFuture,
      }
    })
  }, [maxHistory])

  const reset = useCallback((nextPresent: T) => {
    lastMergeRef.current = { key: null, at: 0 }
    setState({
      past: [],
      present: nextPresent,
      future: [],
    })
  }, [])

  return {
    present: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    undoCount: state.past.length,
    redoCount: state.future.length,
    set,
    undo,
    redo,
    reset,
  }
}
