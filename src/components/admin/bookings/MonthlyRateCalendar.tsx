import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Calendar, ChevronLeft, ChevronRight, Tag } from 'lucide-react'
import { EmptyState } from '#/components/common/EmptyState'
import { RoomDateOverrideModal } from '#/components/admin/bookings/RoomDateOverrideModal'
import {
  DEFAULT_EXTRA_CHILD_FEE,
  DEFAULT_EXTRA_PERSON_FEE,
  isWholeHouseRoom,
} from '#/lib/constants/rooms'
import { formatPeso } from '#/lib/formatters'
import {
  ROOM_DAY_STATUS_OPTIONS,
  formatDiscountBadge,
  isUnavailableOverrideStatus,
  prepareDiscountsForRoom,
  resolveDayPricing,
  toIsoDayString,
} from '#/lib/pricing'
import type {
  BlockedDateItem,
  BookingItem,
  BookingRoomOption,
  DiscountItem,
  RoomDateOverrideItem,
} from '#/types'

interface MonthlyRateCalendarProps {
  bookings: BookingItem[]
  rooms: BookingRoomOption[]
  blockedDates?: BlockedDateItem[]
  roomDateOverrides?: RoomDateOverrideItem[]
  discounts?: DiscountItem[]
  onSelectBooking: (booking: BookingItem) => void
  onRefresh: () => Promise<void> | void
}

const WEEKDAY_HEADERS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

const DAY_STATUS_SHORT_LABEL = new Map<string, string>(
  ROOM_DAY_STATUS_OPTIONS.map((opt) => [opt.value, opt.shortLabel]),
)

function buildIsoDay(year: number, monthIndex: number, day: number): string {
  const mm = String(monthIndex + 1).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

function getCurrentPhDateParts(): {
  iso: string
  year: number
  month: number
} {
  const iso = toIsoDayString(new Date())
  const [year, month] = iso.split('-').map(Number)
  return { iso, year, month: month - 1 }
}

export function MonthlyRateCalendar({
  bookings,
  rooms,
  blockedDates = [],
  roomDateOverrides = [],
  discounts = [],
  onSelectBooking,
  onRefresh,
}: MonthlyRateCalendarProps) {
  const initialPhToday = useMemo(() => getCurrentPhDateParts(), [])
  const todayIso = initialPhToday.iso

  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    rooms.at(0)?.id ?? '',
  )
  const [viewYear, setViewYear] = useState<number>(initialPhToday.year)
  const [viewMonth, setViewMonth] = useState<number>(initialPhToday.month)
  const [activeDateIso, setActiveDateIso] = useState<string | null>(null)

  const selectedRoom: BookingRoomOption | undefined =
    rooms.find((r) => r.id === selectedRoomId) ?? rooms.at(0)

  const roomsById = useMemo(
    () => new Map(rooms.map((r) => [r.id, r])),
    [rooms],
  )

  const yearOptions = useMemo(() => {
    const minYear = Math.min(initialPhToday.year - 1, viewYear)
    const maxYear = Math.max(initialPhToday.year + 3, viewYear)
    const list: number[] = []
    for (let yr = minYear; yr <= maxYear; yr += 1) {
      list.push(yr)
    }
    return list
  }, [initialPhToday.year, viewYear])

  const { overridesByDate, crossRoomUnavailableByDate } = useMemo(() => {
    const own = new Map<string, RoomDateOverrideItem>()
    const crossRoom = new Map<string, RoomDateOverrideItem>()
    if (!selectedRoom) {
      return { overridesByDate: own, crossRoomUnavailableByDate: crossRoom }
    }
    const targetIsWholeHouse = isWholeHouseRoom(selectedRoom)
    for (const ov of roomDateOverrides) {
      if (ov.roomId === selectedRoom.id) {
        own.set(ov.date, ov)
        continue
      }
      if (!isUnavailableOverrideStatus(ov.status)) continue
      const sourceRoom = roomsById.get(ov.roomId)
      if (targetIsWholeHouse || isWholeHouseRoom(sourceRoom)) {
        if (!crossRoom.has(ov.date)) {
          crossRoom.set(ov.date, ov)
        }
      }
    }
    return { overridesByDate: own, crossRoomUnavailableByDate: crossRoom }
  }, [roomDateOverrides, selectedRoom, roomsById])

  const roomBookings = useMemo(() => {
    if (!selectedRoom) return []
    const targetIsWholeHouse = isWholeHouseRoom(selectedRoom)
    return bookings
      .filter((b) => {
        if (b.deletedAt || b.status === 'CANCELLED') return false
        if (b.roomId === selectedRoom.id) return true
        if (targetIsWholeHouse || isWholeHouseRoom(b.room)) return true
        return false
      })
      .map((booking) => ({
        booking,
        checkInIso: toIsoDayString(booking.checkIn),
        checkOutIso: toIsoDayString(booking.checkOut),
      }))
  }, [bookings, selectedRoom])

  const roomBlocks = useMemo(() => {
    if (!selectedRoom) return []
    const targetIsWholeHouse = isWholeHouseRoom(selectedRoom)
    return blockedDates
      .filter(
        (bd) =>
          !bd.roomId ||
          bd.roomId === selectedRoom.id ||
          targetIsWholeHouse ||
          isWholeHouseRoom(bd.room),
      )
      .map((block) => ({
        block,
        startIso: toIsoDayString(block.startDate),
        endIso: toIsoDayString(block.endDate),
      }))
  }, [blockedDates, selectedRoom])

  // Build Monday-first calendar cells for the current month
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1)
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> convert to Monday-first offset (0 = Mon ... 6 = Sun)
    const leadingBlanks = (firstOfMonth.getDay() + 6) % 7
    const totalSlots = Math.ceil((leadingBlanks + daysInMonth) / 7) * 7

    return Array.from({ length: totalSlots }, (_, idx) => {
      const dayNumber = idx - leadingBlanks + 1
      if (dayNumber < 1 || dayNumber > daysInMonth) return null
      return {
        dayNumber,
        iso: buildIsoDay(viewYear, viewMonth, dayNumber),
      }
    })
  }, [viewYear, viewMonth])

  const monthStartIso = buildIsoDay(viewYear, viewMonth, 1)
  const monthEndIso = buildIsoDay(
    viewYear,
    viewMonth,
    new Date(viewYear, viewMonth + 1, 0).getDate(),
  )

  const precomputedDiscounts = useMemo(
    () =>
      selectedRoom ? prepareDiscountsForRoom(discounts, selectedRoom.id) : [],
    [discounts, selectedRoom],
  )

  const monthActiveDiscounts = useMemo(() => {
    return precomputedDiscounts
      .filter((entry) => entry.startIso <= monthEndIso && entry.endIso >= monthStartIso)
      .map((entry) => entry.discount)
  }, [precomputedDiscounts, monthStartIso, monthEndIso])

  const renderedCalendarCells = useMemo(() => {
    if (!selectedRoom) return []
    return calendarCells.map((cell) => {
      if (!cell) return null
      const { dayNumber, iso } = cell
      const isToday = iso === todayIso
      const isPast = iso < todayIso
      const override = overridesByDate.get(iso) ?? null
      const crossRoomOverride = crossRoomUnavailableByDate.get(iso) ?? null
      const pricing = resolveDayPricing({
        dateIso: iso,
        room: selectedRoom,
        override,
        precomputedDiscounts,
      })

      let activeBooking = null
      let checkInToday = false
      let checkOutToday = false
      for (const b of roomBookings) {
        if (!activeBooking && iso >= b.checkInIso && iso < b.checkOutIso) {
          activeBooking = b
        }
        if (b.checkInIso === iso) checkInToday = true
        if (b.checkOutIso === iso) checkOutToday = true
      }

      const matchingBlock = roomBlocks.find(
        (b) => iso >= b.startIso && iso < b.endIso,
      )

      const roomBaseUnavailable =
        !override &&
        (selectedRoom.status === 'MAINTENANCE' ||
          selectedRoom.status === 'CLEANING')

      const overrideUnavailable =
        isUnavailableOverrideStatus(override?.status) ||
        Boolean(crossRoomOverride)

      const isFullyUnavailable =
        Boolean(matchingBlock) ||
        overrideUnavailable ||
        roomBaseUnavailable ||
        (Boolean(activeBooking) && !checkInToday)

      // Diagonal check-in / check-out visual styling matching Image 3
      const isCheckInSplit =
        !matchingBlock &&
        !overrideUnavailable &&
        !roomBaseUnavailable &&
        checkInToday &&
        !checkOutToday
      const isCheckOutSplit =
        !matchingBlock &&
        !overrideUnavailable &&
        !roomBaseUnavailable &&
        checkOutToday &&
        !checkInToday &&
        !activeBooking

      let statusTag: string | null = null
      if (matchingBlock) {
        statusTag = 'Blocked'
      } else if (override && isUnavailableOverrideStatus(override.status)) {
        statusTag =
          DAY_STATUS_SHORT_LABEL.get(override.status) ?? override.status
      } else if (crossRoomOverride) {
        statusTag =
          DAY_STATUS_SHORT_LABEL.get(crossRoomOverride.status) ?? 'Blocked'
      } else if (activeBooking) {
        statusTag = checkInToday ? 'Check-in' : 'Occupied'
      } else if (roomBaseUnavailable) {
        statusTag =
          selectedRoom.status === 'MAINTENANCE' ? 'Maint.' : 'Cleaning'
      }

      let cellClass =
        'bg-emerald-100/85 hover:bg-emerald-200/80 text-emerald-950 border-emerald-200/70'
      let cellStyle: React.CSSProperties | undefined

      if (isFullyUnavailable) {
        cellClass =
          'bg-rose-200/85 hover:bg-rose-300/80 text-rose-950 border-rose-300/80'
      } else if (isCheckInSplit) {
        cellClass = 'text-stone-900 border-rose-200/80 hover:opacity-90'
        cellStyle = {
          background: 'linear-gradient(135deg, #dcfce7 50%, #fecdd3 50%)',
        }
      } else if (isCheckOutSplit) {
        cellClass = 'text-stone-900 border-emerald-200/80 hover:opacity-90'
        cellStyle = {
          background: 'linear-gradient(135deg, #fecdd3 50%, #dcfce7 50%)',
        }
      } else if (isPast && !override && !pricing.appliedDiscount) {
        cellClass =
          'bg-white hover:bg-stone-50 text-stone-400 border-stone-100'
      }

      const showPrice =
        (!isFullyUnavailable && !isCheckInSplit && !isPast) ||
        isCheckOutSplit ||
        Boolean(override)

      return {
        dayNumber,
        iso,
        isToday,
        override,
        pricing,
        statusTag,
        cellClass,
        cellStyle,
        showPrice,
      }
    })
  }, [
    calendarCells,
    selectedRoom,
    todayIso,
    overridesByDate,
    crossRoomUnavailableByDate,
    precomputedDiscounts,
    roomBookings,
    roomBlocks,
  ])

  function handlePrevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  function handleJumpToday() {
    const nowPh = getCurrentPhDateParts()
    setViewYear(nowPh.year)
    setViewMonth(nowPh.month)
  }

  if (!selectedRoom) {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xs">
        <EmptyState
          icon={<Calendar className="w-6 h-6 text-amber-800" />}
          title="No rooms available"
          description="Add rooms first to manage nightly rates and availability on the monthly calendar."
        />
      </div>
    )
  }

  const selectedDayOverride = activeDateIso
    ? (overridesByDate.get(activeDateIso) ?? null)
    : null
  const selectedDayBooking = activeDateIso
    ? (roomBookings.find(
        (b) => activeDateIso >= b.checkInIso && activeDateIso < b.checkOutIso,
      )?.booking ?? null)
    : null
  const selectedDayBlock = activeDateIso
    ? (roomBlocks.find(
        (b) => activeDateIso >= b.startIso && activeDateIso < b.endIso,
      )?.block ?? null)
    : null
  const selectedDayPricing = activeDateIso
    ? resolveDayPricing({
        dateIso: activeDateIso,
        room: selectedRoom,
        override: selectedDayOverride,
        precomputedDiscounts,
      })
    : null

  return (
    <div className="space-y-4">
      {/* Room Selector & Base Rates Bar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-3.5 sm:p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <label
            htmlFor="monthly-calendar-room"
            className="text-xs font-bold text-stone-700 whitespace-nowrap"
          >
            Room:
          </label>
          <select
            id="monthly-calendar-room"
            aria-label="Select room for monthly calendar"
            value={selectedRoom.id}
            onChange={(e) => setSelectedRoomId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 cursor-pointer"
          >
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                Room {room.roomNumber} — {room.name} (
                {formatPeso(room.pricePerNight)}/night)
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-600">
          <span className="px-2.5 py-1 rounded-lg bg-stone-100 font-semibold text-stone-800">
            Base: {formatPeso(selectedRoom.pricePerNight)}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-stone-100 font-medium">
            Extra Adult:{' '}
            {formatPeso(
              selectedRoom.extraPersonFee ?? DEFAULT_EXTRA_PERSON_FEE,
            )}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-stone-100 font-medium">
            Extra Child:{' '}
            {formatPeso(selectedRoom.extraChildFee ?? DEFAULT_EXTRA_CHILD_FEE)}
          </span>
          <Link
            to="/admin/discounts"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-semibold transition"
          >
            <Tag className="w-3 h-3" />
            Discounts
          </Link>
        </div>
      </div>

      {/* Active Discounts Banner for the Viewed Month */}
      {monthActiveDiscounts.length > 0 && (
        <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-amber-950">
            <Tag className="w-4 h-4 text-amber-800 shrink-0" />
            <span className="font-bold">Active Discounts This Month:</span>
            {monthActiveDiscounts.map((disc) => (
              <span
                key={disc.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-amber-200 text-[11px] font-semibold text-amber-900"
              >
                {disc.name} ({formatDiscountBadge(disc)} ·{' '}
                {toIsoDayString(disc.startDate)} →{' '}
                {toIsoDayString(disc.endDate)})
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Main Monthly Calendar Card */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden">
        {/* Top Dark Navigation Bar (Image 3 style) */}
        <div className="bg-stone-800 text-white px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Previous month"
            onClick={handlePrevMonth}
            className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleJumpToday}
            className="px-4 py-1 rounded-lg text-sm font-semibold hover:bg-white/15 transition cursor-pointer"
          >
            Today
          </button>

          <button
            type="button"
            aria-label="Next month"
            onClick={handleNextMonth}
            className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Month & Year Dropdown Sub-bar */}
        <div className="bg-stone-50 border-b border-stone-200 px-4 py-2.5 flex items-center justify-center gap-3">
          <select
            aria-label="Select month"
            value={viewMonth}
            onChange={(e) => setViewMonth(Number(e.target.value))}
            className="px-2.5 py-1 rounded-lg bg-transparent hover:bg-stone-200/60 text-sm sm:text-base font-semibold text-stone-800 focus:outline-none cursor-pointer"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Select year"
            value={viewYear}
            onChange={(e) => setViewYear(Number(e.target.value))}
            className="px-2.5 py-1 rounded-lg bg-transparent hover:bg-stone-200/60 text-sm sm:text-base font-semibold text-stone-800 focus:outline-none cursor-pointer"
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        {/* Weekday Headers (Mo – Su) */}
        <div className="grid grid-cols-7 border-b border-stone-100 bg-white">
          {WEEKDAY_HEADERS.map((day) => (
            <div
              key={day}
              className="py-2.5 text-center text-[11px] sm:text-xs font-semibold text-stone-500"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1 p-1.5 sm:p-2 bg-white">
          {renderedCalendarCells.map((cell, idx) => {
            if (!cell) {
              return (
                <div
                  key={`blank-${idx}`}
                  className="min-h-[68px] sm:min-h-[84px] rounded-lg bg-stone-50/40"
                />
              )
            }

            const {
              dayNumber,
              iso,
              isToday,
              override,
              pricing,
              statusTag,
              cellClass,
              cellStyle,
              showPrice,
            } = cell

            return (
              <button
                key={iso}
                type="button"
                aria-label={`${iso} ${statusTag ?? 'Available'} ${formatPeso(pricing.finalPrice)}`}
                onClick={() => setActiveDateIso(iso)}
                style={cellStyle}
                className={`relative min-h-[68px] sm:min-h-[84px] p-1.5 sm:p-2 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition cursor-pointer text-center ${cellClass} ${
                  isToday ? 'ring-2 ring-stone-900 ring-offset-1' : ''
                }`}
              >
                {/* Custom override indicator dot */}
                {override && (
                  <span
                    title="Custom rate/status override"
                    className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-700"
                  />
                )}

                <span
                  className={`text-xs sm:text-sm font-bold leading-none ${
                    isToday ? 'underline underline-offset-2' : ''
                  }`}
                >
                  {dayNumber}
                </span>

                {statusTag && (
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-tight leading-tight truncate max-w-full">
                    {statusTag}
                  </span>
                )}

                {showPrice && (
                  <div className="flex flex-col items-center leading-tight">
                    {pricing.appliedDiscount ? (
                      <>
                        <span className="text-[9px] line-through opacity-60 hidden sm:inline">
                          {formatPeso(pricing.basePrice)}
                        </span>
                        <span className="text-[10px] sm:text-xs font-bold">
                          {formatPeso(pricing.finalPrice)}
                        </span>
                        <span className="mt-0.5 px-1 py-0.2 rounded bg-amber-800 text-white text-[8px] sm:text-[9px] font-bold leading-tight">
                          {formatDiscountBadge(pricing.appliedDiscount)}
                        </span>
                      </>
                    ) : (
                      <span className="text-[10px] sm:text-xs font-semibold">
                        {formatPeso(pricing.finalPrice)}
                      </span>
                    )}
                  </div>
                )}
              </button>
            )
          })}
        </div>

        {/* Footer Legend */}
        <div className="px-4 py-3 border-t border-stone-100 bg-stone-50/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-emerald-100 border border-emerald-300" />
              Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-rose-200 border border-rose-300" />
              Blocked / Occupied / Maint. / Cleaning
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3.5 h-3.5 rounded border border-stone-300"
                style={{
                  background:
                    'linear-gradient(135deg, #dcfce7 50%, #fecdd3 50%)',
                }}
              />
              Check-in / Check-out
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-1.5 py-0.2 rounded bg-amber-800 text-white text-[9px] font-bold">
                -%
              </span>
              Active Discount
            </span>
          </div>
          <span className="text-stone-400">
            Click any date to edit price, adult/child fees, or status
          </span>
        </div>
      </div>

      {/* Day Rate & Status Override Modal */}
      <RoomDateOverrideModal
        isOpen={Boolean(activeDateIso)}
        onClose={() => setActiveDateIso(null)}
        room={selectedRoom}
        selectedDateIso={activeDateIso}
        override={selectedDayOverride}
        activeBooking={selectedDayBooking}
        blockedDate={selectedDayBlock}
        appliedDiscount={selectedDayPricing?.appliedDiscount ?? null}
        onSuccess={onRefresh}
        onSelectBooking={onSelectBooking}
      />
    </div>
  )
}
