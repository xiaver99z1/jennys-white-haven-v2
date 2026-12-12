import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Check, Copy, Search, Sparkles } from 'lucide-react'
import {
  RESORT_AMENITY_CATEGORIES,
  normalizeAmenitiesList,
} from '#/lib/constants/rooms'
import type { RoomAmenityCopyOption } from '#/types'

interface AmenitySelectorModalProps {
  isOpen: boolean
  onClose: () => void
  selectedAmenities: string[]
  onSave: (amenities: string[]) => void
  copyFromRooms?: RoomAmenityCopyOption[]
  currentRoomId?: string
  title?: string
  subtitle?: string
  applyLabel?: string
}

export function AmenitySelectorModal({
  isOpen,
  onClose,
  selectedAmenities,
  onSave,
  copyFromRooms = [],
  currentRoomId,
  title = 'Select Resort Amenities',
  subtitle = 'Check off all available amenities for this room',
  applyLabel = 'Apply Amenities',
}: AmenitySelectorModalProps) {
  const [tempSelected, setTempSelected] = useState<string[]>(() =>
    normalizeAmenitiesList(selectedAmenities),
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const copyableRooms = useMemo(
    () =>
      copyFromRooms
        .filter((room) => room.id !== currentRoomId)
        .map((room) => ({
          ...room,
          amenities: normalizeAmenitiesList(room.amenities),
        }))
        .filter((room) => room.amenities.length > 0),
    [copyFromRooms, currentRoomId],
  )

  const wasOpenRef = useRef(false)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setTempSelected(normalizeAmenitiesList(selectedAmenities))
      setSearchQuery('')
      setCopiedNotice(null)
    }
    wasOpenRef.current = isOpen
  }, [isOpen, selectedAmenities])

  useEffect(() => {
    if (!isOpen) return
    const previousActive =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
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
      window.removeEventListener('keydown', handleKeyDown)
      previousActive?.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleToggle = (amenity: string) => {
    setCopiedNotice(null)
    setTempSelected((prev) =>
      prev.includes(amenity)
        ? prev.filter((item) => item !== amenity)
        : [...prev, amenity],
    )
  }

  const handleSelectAllCategory = (items: readonly string[]) => {
    setCopiedNotice(null)
    const allSelected = items.every((item) => tempSelected.includes(item))
    if (allSelected) {
      setTempSelected((prev) => prev.filter((item) => !items.includes(item)))
    } else {
      setTempSelected((prev) => Array.from(new Set([...prev, ...items])))
    }
  }

  const handleCopyFromRoom = (roomId: string) => {
    if (!roomId) return
    const source = copyableRooms.find((r) => r.id === roomId)
    if (!source) return
    setTempSelected(source.amenities)
    setCopiedNotice(
      `Copied ${source.amenities.length} amenities from Room ${source.roomNumber} (${source.name})`,
    )
  }

  const handleApply = () => {
    onSave(normalizeAmenitiesList(tempSelected))
    onClose()
  }

  const modalNode = (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-60 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 focus:outline-none"
      >
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-stone-100 p-4 sm:p-5 bg-stone-50/50 shrink-0">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center justify-between gap-3 min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-900 flex items-center justify-center border border-amber-200 shadow-2xs shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-stone-900 truncate">
                    {title}
                  </h3>
                  <p className="text-xs text-stone-500">
                    {subtitle} ({tempSelected.length} selected)
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close amenities selector"
                onClick={onClose}
                className="p-2 text-stone-400 hover:text-stone-600 rounded-xl hover:bg-stone-200/60 transition cursor-pointer md:hidden shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Responsive Copy From Room + Search Bar (single DOM instance) */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              {copyableRooms.length > 0 && (
                <div className="relative sm:w-56">
                  <Copy className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-amber-800 pointer-events-none" />
                  <select
                    aria-label="Copy amenities from room"
                    value=""
                    onChange={(e) => handleCopyFromRoom(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 sm:py-1.5 text-xs font-medium rounded-xl border border-amber-200 bg-amber-50/70 text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 cursor-pointer"
                  >
                    <option value="">Copy from room...</option>
                    {copyableRooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        Room {room.roomNumber} — {room.name} (
                        {room.amenities.length})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="relative sm:w-52">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  placeholder="Search amenities..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault()
                  }}
                  className="w-full pl-9 pr-3 py-2 sm:py-1.5 text-xs rounded-xl border border-stone-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                />
              </div>

              <button
                type="button"
                aria-label="Close amenities selector"
                onClick={onClose}
                className="hidden md:inline-flex p-2 text-stone-400 hover:text-stone-600 rounded-xl hover:bg-stone-200/60 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {copiedNotice && (
            <div
              role="status"
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{copiedNotice}</span>
            </div>
          )}
        </div>

        {/* Scrollable Categories Grid */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {RESORT_AMENITY_CATEGORIES.map((group) => {
              const filteredItems = group.items.filter((item) =>
                item.toLowerCase().includes(searchQuery.toLowerCase()),
              )

              if (searchQuery && filteredItems.length === 0) return null

              const isAllCatSelected = group.items.every((item) =>
                tempSelected.includes(item),
              )

              return (
                <div
                  key={group.category}
                  className={`rounded-2xl border ${group.borderColor} bg-white overflow-hidden shadow-2xs flex flex-col`}
                >
                  {/* Category Banner */}
                  <div
                    className={`px-4 py-2.5 font-bold text-xs uppercase tracking-wider flex items-center justify-between ${group.headerBg}`}
                  >
                    <span>{group.category}</span>
                    <button
                      type="button"
                      onClick={() => handleSelectAllCategory(group.items)}
                      className="text-[10px] font-semibold underline underline-offset-2 opacity-90 hover:opacity-100 cursor-pointer"
                    >
                      {isAllCatSelected ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>

                  {/* Amenities List */}
                  <div className="p-3 space-y-1">
                    {filteredItems.map((amenity) => {
                      const isChecked = tempSelected.includes(amenity)
                      return (
                        <label
                          key={amenity}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer select-none text-xs transition focus-within:ring-2 focus-within:ring-amber-600/40 ${
                            isChecked
                              ? 'bg-amber-50/70 text-amber-950 font-semibold'
                              : 'hover:bg-stone-50 text-stone-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggle(amenity)}
                            className="sr-only"
                          />
                          <div
                            aria-hidden="true"
                            className={`w-4 h-4 rounded-md border flex items-center justify-center transition shrink-0 ${
                              isChecked
                                ? 'bg-amber-800 border-amber-800 text-white'
                                : 'border-stone-300 bg-white'
                            }`}
                          >
                            {isChecked && (
                              <Check className="w-3 h-3 stroke-[3]" />
                            )}
                          </div>
                          <span>{amenity}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-t border-stone-100 bg-stone-50/50 shrink-0">
          <div className="flex items-center gap-3 text-xs text-stone-600 font-medium">
            <span>
              Total Selected:{' '}
              <span className="font-bold text-amber-900">
                {tempSelected.length}
              </span>{' '}
              amenities
            </span>
            {tempSelected.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCopiedNotice(null)
                  setTempSelected([])
                }}
                className="text-[11px] font-semibold text-stone-500 hover:text-rose-700 underline underline-offset-2 cursor-pointer transition"
              >
                Clear All
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-stone-200/80 hover:bg-stone-200 text-stone-700 font-medium rounded-xl cursor-pointer transition text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-5 py-2 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded-xl shadow-md cursor-pointer transition text-xs"
            >
              {applyLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined'
    ? createPortal(modalNode, document.body)
    : modalNode
}
