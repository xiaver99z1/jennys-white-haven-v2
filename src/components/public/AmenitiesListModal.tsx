import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Search, Sparkles, X } from 'lucide-react'
import {
  groupAmenitiesByCategory,
  normalizeAmenitiesList,
} from '#/lib/constants/rooms'

interface AmenitiesListModalProps {
  isOpen: boolean
  onClose: () => void
  eyebrow: string
  title: string
  highlights?: readonly string[]
  highlightsLabel?: string
  amenities: readonly string[]
  customCategoryLabel?: string
  searchPlaceholder?: string
  emptySearchMessage?: string
  closeLabel?: string
}

export function AmenitiesListModal({
  isOpen,
  onClose,
  eyebrow,
  title,
  highlights = [],
  highlightsLabel = 'Stay Highlights',
  amenities,
  customCategoryLabel = 'More Amenities',
  searchPlaceholder = 'Search amenities...',
  emptySearchMessage = 'No amenities match your search.',
  closeLabel = 'Close amenities dialog',
}: AmenitiesListModalProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!isOpen) return
    setSearchQuery('')

    const previousActive =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current()
        return
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previousActive?.focus()
    }
  }, [isOpen])

  const normalizedHighlights = useMemo(
    () => normalizeAmenitiesList(highlights),
    [highlights],
  )
  const normalizedAmenities = useMemo(
    () => normalizeAmenitiesList(amenities),
    [amenities],
  )

  // Avoid showing the same item twice if a highlight is also in the categorized list
  const highlightLowerSet = useMemo(
    () => new Set(normalizedHighlights.map((item) => item.toLowerCase())),
    [normalizedHighlights],
  )
  const remainingAmenities = useMemo(
    () =>
      normalizedAmenities.filter(
        (item) => !highlightLowerSet.has(item.toLowerCase()),
      ),
    [normalizedAmenities, highlightLowerSet],
  )

  const groupedAmenities = useMemo(
    () => groupAmenitiesByCategory(remainingAmenities, customCategoryLabel),
    [remainingAmenities, customCategoryLabel],
  )

  const totalCount = normalizedHighlights.length + remainingAmenities.length
  const showSearch = totalCount > 12
  const query = searchQuery.trim().toLowerCase()

  const filteredHighlights = useMemo(() => {
    if (!query) return normalizedHighlights
    return normalizedHighlights.filter((item) =>
      item.toLowerCase().includes(query),
    )
  }, [normalizedHighlights, query])

  const filteredGroups = useMemo(() => {
    if (!query) return groupedAmenities
    return groupedAmenities
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.toLowerCase().includes(query) ||
            group.category.toLowerCase().includes(query),
        ),
      }))
      .filter((group) => group.items.length > 0)
  }, [groupedAmenities, query])

  if (!isOpen) return null

  const hasVisibleResults =
    filteredHighlights.length > 0 || filteredGroups.length > 0

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-6 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#FAF8F4] w-full sm:max-w-3xl max-h-[88vh] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-stone-200/80 flex flex-col overflow-hidden focus:outline-none"
      >
        {/* Header */}
        <div className="px-6 sm:px-8 pt-6 pb-5 border-b border-stone-200/80 bg-[#FAF8F4] shrink-0 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-[0.26em] text-amber-800 font-semibold">
                {eyebrow}
              </p>
              <h2 className="text-2xl sm:text-3xl font-serif text-stone-900 leading-tight">
                {title}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="p-2 rounded-full border border-stone-200/80 bg-white text-stone-500 hover:text-stone-900 hover:border-stone-300 transition cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {showSearch && (
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-stone-200 bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-800/15 focus:border-amber-700/60"
              />
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-8">
          {!hasVisibleResults ? (
            <div className="py-12 text-center text-sm text-stone-500">
              {emptySearchMessage}
            </div>
          ) : (
            <>
              {filteredHighlights.length > 0 && (
                <div className="rounded-2xl bg-[#F3EFE7] border border-stone-200/80 p-5 sm:p-6 space-y-4">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-amber-800 font-semibold">
                    {highlightsLabel}
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredHighlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-sm text-stone-800"
                      >
                        <Sparkles className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {filteredGroups.map((group) => (
                <div
                  key={group.category}
                  className="space-y-3.5 pb-6 border-b border-stone-200/70 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs uppercase tracking-[0.22em] text-stone-500 font-semibold">
                      {group.category}
                    </h3>
                    <span className="text-[11px] text-stone-400">
                      {group.items.length}
                    </span>
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                    {group.items.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-sm text-stone-800"
                      >
                        <Check className="w-4 h-4 text-amber-800/80 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
