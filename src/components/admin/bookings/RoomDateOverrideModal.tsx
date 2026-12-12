import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Ban,
  Calendar,
  ExternalLink,
  Loader2,
  RotateCcw,
  Tag,
  X,
} from 'lucide-react'
import {
  DEFAULT_EXTRA_CHILD_FEE,
  DEFAULT_EXTRA_PERSON_FEE,
} from '#/lib/constants/rooms'
import { formatFullName, formatPeso, getErrorMessage } from '#/lib/formatters'
import {
  ROOM_DAY_STATUS_OPTIONS,
  computeDiscountSavings,
  expandIsoDateRange,
  formatDiscountBadge,
} from '#/lib/pricing'
import {
  deleteRoomDateOverride,
  upsertRoomDateOverride,
} from '#/server/room-rate-actions'
import type {
  BlockedDateItem,
  BookingItem,
  BookingRoomOption,
  DiscountItem,
  RoomDateOverrideItem,
  RoomDayStatus,
} from '#/types'

interface RoomDateOverrideModalProps {
  isOpen: boolean
  onClose: () => void
  room: BookingRoomOption | null
  selectedDateIso: string | null
  override: RoomDateOverrideItem | null
  activeBooking?: BookingItem | null
  blockedDate?: BlockedDateItem | null
  appliedDiscount?: DiscountItem | null
  onSuccess: () => Promise<void> | void
  onSelectBooking?: (booking: BookingItem) => void
}

function formatReadableDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export function RoomDateOverrideModal({
  isOpen,
  onClose,
  room,
  selectedDateIso,
  override,
  activeBooking,
  blockedDate,
  appliedDiscount,
  onSuccess,
  onSelectBooking,
}: RoomDateOverrideModalProps) {
  const [endDate, setEndDate] = useState('')
  const [pricePerNight, setPricePerNight] = useState('')
  const [extraPersonFee, setExtraPersonFee] = useState('')
  const [extraChildFee, setExtraChildFee] = useState('')
  const [status, setStatus] = useState<RoomDayStatus>('AVAILABLE')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !room || !selectedDateIso) return
    setEndDate(selectedDateIso)
    setPricePerNight(
      String(
        override?.pricePerNight !== null &&
          override?.pricePerNight !== undefined
          ? override.pricePerNight
          : room.pricePerNight,
      ),
    )
    setExtraPersonFee(
      String(
        override?.extraPersonFee !== null &&
          override?.extraPersonFee !== undefined
          ? override.extraPersonFee
          : (room.extraPersonFee ?? DEFAULT_EXTRA_PERSON_FEE),
      ),
    )
    setExtraChildFee(
      String(
        override?.extraChildFee !== null &&
          override?.extraChildFee !== undefined
          ? override.extraChildFee
          : (room.extraChildFee ?? DEFAULT_EXTRA_CHILD_FEE),
      ),
    )
    setStatus(override?.status ?? 'AVAILABLE')
    setNote(override?.note ?? '')
    setError(null)
  }, [isOpen, room, selectedDateIso, override])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !resetting) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, saving, resetting, onClose])

  if (!isOpen || !room || !selectedDateIso) return null

  const numericPrice = Number(pricePerNight)
  const hasValidPreviewPrice =
    pricePerNight.trim() !== '' &&
    Number.isFinite(numericPrice) &&
    numericPrice > 0
  const previewBasePrice = hasValidPreviewPrice
    ? numericPrice
    : room.pricePerNight
  const previewDiscountSavings = appliedDiscount
    ? computeDiscountSavings(previewBasePrice, appliedDiscount)
    : 0
  const previewFinalPrice = Math.max(
    0,
    Math.round((previewBasePrice - previewDiscountSavings) * 100) / 100,
  )

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!room || !selectedDateIso) return
    setError(null)

    const priceVal = Number(pricePerNight)
    const adultVal = Number(extraPersonFee)
    const childVal = Number(extraChildFee)

    if (!Number.isFinite(priceVal) || priceVal <= 0) {
      setError('Nightly price must be greater than zero.')
      return
    }
    if (!Number.isFinite(adultVal) || adultVal < 0) {
      setError('Extra adult price must be 0 or higher.')
      return
    }
    if (!Number.isFinite(childVal) || childVal < 0) {
      setError('Extra child price must be 0 or higher.')
      return
    }
    const effectiveEndDate = endDate.trim() || selectedDateIso
    if (effectiveEndDate < selectedDateIso) {
      setError('End date must be on or after the selected date.')
      return
    }
    const expanded = expandIsoDateRange(selectedDateIso, effectiveEndDate, 91)
    if (expanded.length === 0) {
      setError('Please choose a valid date range.')
      return
    }
    if (expanded.length > 90) {
      setError('You can update at most 90 days at a time.')
      return
    }

    setSaving(true)
    try {
      await upsertRoomDateOverride({
        data: {
          roomId: room.id,
          startDate: selectedDateIso,
          endDate: effectiveEndDate,
          pricePerNight: priceVal,
          extraPersonFee: adultVal,
          extraChildFee: childVal,
          status,
          note: note.trim() || undefined,
        },
      })
      await onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to save day settings.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleResetToDefault() {
    if (!room || !selectedDateIso) return
    const effectiveEndDate = endDate.trim() || selectedDateIso
    if (effectiveEndDate < selectedDateIso) {
      setError('End date must be on or after the selected date.')
      return
    }
    const expanded = expandIsoDateRange(selectedDateIso, effectiveEndDate, 91)
    if (expanded.length === 0) {
      setError('Please choose a valid date range.')
      return
    }
    if (expanded.length > 90) {
      setError('You can reset at most 90 days at a time.')
      return
    }
    setResetting(true)
    setError(null)
    try {
      await deleteRoomDateOverride({
        data: {
          roomId: room.id,
          startDate: selectedDateIso,
          endDate: effectiveEndDate,
        },
      })
      await onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to reset day override.'))
    } finally {
      setResetting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/55 backdrop-blur-xs z-60 flex items-center justify-center p-3 sm:p-4"
      onClick={() => {
        if (!saving && !resetting) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Edit day rate and status for ${selectedDateIso}`}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-stone-200"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-stone-100 bg-stone-50/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-stone-900 truncate">
                Room {room.roomNumber} — {room.name}
              </h2>
              <p className="text-[11px] text-stone-500">
                {formatReadableDay(selectedDateIso)}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close day rate modal"
            disabled={saving || resetting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
          {/* Context Notices (Active Booking / Blocked Date / Discount) */}
          {activeBooking && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-center justify-between gap-2">
              <div>
                <div className="font-bold">
                  Active Booking: {activeBooking.bookingReference}
                </div>
                <div className="text-[11px] text-rose-700">
                  {formatFullName(
                    activeBooking.guest.firstName,
                    activeBooking.guest.lastName,
                  )}{' '}
                  · {activeBooking.status}
                </div>
              </div>
              {onSelectBooking && (
                <button
                  type="button"
                  disabled={saving || resetting}
                  onClick={() => {
                    onClose()
                    onSelectBooking(activeBooking)
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-[11px] font-semibold text-rose-800 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  View
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {blockedDate && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-center gap-2">
              <Ban className="w-4 h-4 text-rose-700 shrink-0" />
              <div>
                <span className="font-bold">Blocked Date Range:</span>{' '}
                {blockedDate.reason}
              </div>
            </div>
          )}

          {appliedDiscount && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-amber-800 shrink-0" />
                <div>
                  <div className="font-bold">
                    {appliedDiscount.name} (
                    {formatDiscountBadge(appliedDiscount)})
                  </div>
                  <div className="text-[11px] text-amber-800">
                    Discounted nightly rate:{' '}
                    <strong>{formatPeso(previewFinalPrice)}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium"
            >
              {error}
            </div>
          )}

          {/* Optional Date Range */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="day-override-start"
                className="block font-semibold text-stone-700 mb-1"
              >
                Date
              </label>
              <input
                id="day-override-start"
                type="date"
                value={selectedDateIso}
                disabled
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-stone-600"
              />
            </div>
            <div>
              <label
                htmlFor="day-override-end"
                className="block font-semibold text-stone-700 mb-1"
              >
                Apply Through Date (optional)
              </label>
              <input
                id="day-override-end"
                type="date"
                min={selectedDateIso}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
              />
            </div>
          </div>

          {/* Price & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="day-override-price"
                className="block font-semibold text-stone-700 mb-1"
              >
                Nightly Price (₱)
              </label>
              <input
                id="day-override-price"
                type="number"
                min={1}
                step="any"
                required
                value={pricePerNight}
                onChange={(e) => setPricePerNight(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
              />
              <p className="text-[10px] text-stone-400 mt-0.5">
                Room default: {formatPeso(room.pricePerNight)}
              </p>
            </div>

            <div>
              <label
                htmlFor="day-override-status"
                className="block font-semibold text-stone-700 mb-1"
              >
                Room Status
              </label>
              <select
                id="day-override-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as RoomDayStatus)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
              >
                {ROOM_DAY_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-stone-400 mt-0.5">
                Non-available statuses highlight red &amp; block online bookings
              </p>
            </div>
          </div>

          {/* Extra Adult & Child Prices */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="day-override-adult"
                className="block font-semibold text-stone-700 mb-1"
              >
                Extra Adult Price (₱)
              </label>
              <input
                id="day-override-adult"
                type="number"
                min={0}
                step="any"
                required
                value={extraPersonFee}
                onChange={(e) => setExtraPersonFee(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
              />
              <p className="text-[10px] text-stone-400 mt-0.5">
                Default:{' '}
                {formatPeso(room.extraPersonFee ?? DEFAULT_EXTRA_PERSON_FEE)}
              </p>
            </div>

            <div>
              <label
                htmlFor="day-override-child"
                className="block font-semibold text-stone-700 mb-1"
              >
                Extra Child Price (₱)
              </label>
              <input
                id="day-override-child"
                type="number"
                min={0}
                step="any"
                required
                value={extraChildFee}
                onChange={(e) => setExtraChildFee(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
              />
              <p className="text-[10px] text-stone-400 mt-0.5">
                Default:{' '}
                {formatPeso(room.extraChildFee ?? DEFAULT_EXTRA_CHILD_FEE)}
              </p>
            </div>
          </div>

          {/* Optional Note */}
          <div>
            <label
              htmlFor="day-override-note"
              className="block font-semibold text-stone-700 mb-1"
            >
              Note (optional)
            </label>
            <input
              id="day-override-note"
              type="text"
              maxLength={160}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Weekend Peak Rate, AC Deep Cleaning"
              className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-100">
            <div>
              {override && (
                <button
                  type="button"
                  disabled={saving || resetting}
                  onClick={handleResetToDefault}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-stone-600 font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  {resetting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  Reset to Default
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving || resetting}
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || resetting}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white font-semibold shadow-xs cursor-pointer disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Day Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
