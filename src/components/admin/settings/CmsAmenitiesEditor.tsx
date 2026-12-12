import { useMemo, useState } from 'react'
import { Plus, Sparkles, X } from 'lucide-react'
import { AmenitySelectorModal } from '#/components/admin/rooms/AmenitySelectorModal'
import {
  groupAmenitiesByCategory,
  normalizeAmenitiesList,
} from '#/lib/constants/rooms'
import type { RoomAmenityCopyOption } from '#/types'

interface CmsAmenitiesEditorProps {
  selectedAmenities: string[]
  availableRooms?: RoomAmenityCopyOption[]
  disabled?: boolean
  onChange: (nextAmenities: string[]) => void
}

export function CmsAmenitiesEditor({
  selectedAmenities,
  availableRooms = [],
  disabled = false,
  onChange,
}: CmsAmenitiesEditorProps) {
  const [modalOpen, setModalOpen] = useState(false)
  const [customInput, setCustomInput] = useState('')

  const normalized = useMemo(
    () => normalizeAmenitiesList(selectedAmenities),
    [selectedAmenities],
  )
  const grouped = useMemo(
    () => groupAmenitiesByCategory(normalized, 'Custom Amenities'),
    [normalized],
  )

  function handleAddCustom() {
    const trimmed = customInput.trim()
    if (!trimmed) return
    onChange(normalizeAmenitiesList([...normalized, trimmed]))
    setCustomInput('')
  }

  function handleRemove(target: string) {
    onChange(
      normalized.filter(
        (item) => item.toLowerCase() !== target.toLowerCase(),
      ),
    )
  }

  return (
    <div className="pt-4 border-t border-stone-100 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-700">
            Full Sanctuary &amp; Resort Amenities ({normalized.length})
          </h3>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Displayed grouped by category inside the &ldquo;See All
            Amenities&rdquo; modal under Included With Every Stay.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {normalized.length > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange([])}
              className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-600 hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
            >
              Clear All
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Select Resort Amenities
          </button>
        </div>
      </div>

      {/* Add Custom Amenity Row */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={customInput}
          disabled={disabled}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleAddCustom()
            }
          }}
          placeholder="Add a custom sanctuary amenity (e.g. Complimentary Morning Coffee)..."
          className="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 disabled:opacity-50"
        />
        <button
          type="button"
          disabled={disabled || !customInput.trim()}
          onClick={handleAddCustom}
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 transition cursor-pointer disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </div>

      {/* Selected Amenities Categorized Preview */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-200 bg-stone-50/70 p-5 text-center space-y-1">
          <p className="text-xs font-semibold text-stone-700">
            No full resort amenities selected yet
          </p>
          <p className="text-[11px] text-stone-500">
            Click &ldquo;Select Resort Amenities&rdquo; to pick from Essentials,
            Bedroom, Bathroom, Kitchen, Living Room, and Outdoor categories — or
            copy directly from an existing room.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {grouped.map((group) => (
            <div
              key={group.category}
              className="rounded-2xl border border-stone-200 bg-stone-50/50 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
                  {group.category}
                </span>
                <span className="text-[10px] font-semibold text-stone-400">
                  {group.items.length}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {group.items.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-white border border-stone-200 text-[11px] font-medium text-stone-800 shadow-2xs"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleRemove(item)}
                      aria-label={`Remove ${item}`}
                      className="p-0.5 rounded-full text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-40"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <AmenitySelectorModal
        isOpen={modalOpen && !disabled}
        onClose={() => setModalOpen(false)}
        selectedAmenities={normalized}
        onSave={onChange}
        copyFromRooms={availableRooms}
        title="Select Sanctuary Amenities"
        subtitle="Choose amenities displayed in the Home 'See All Amenities' modal"
        applyLabel="Apply to Sanctuary"
      />
    </div>
  )
}
