import { useState } from 'react'
import { AddBookingModal } from '#/components/admin/bookings/AddBookingModal'
import { BlockedDatesModal } from '#/components/admin/bookings/BlockedDatesModal'
import { EditBookingModal } from '#/components/admin/bookings/EditBookingModal'
import { BookingCalendar } from '#/components/admin/bookings/BookingCalendar'
import { MonthlyRateCalendar } from '#/components/admin/bookings/MonthlyRateCalendar'
import { PaymentHistoryModal } from '#/components/admin/bookings/PaymentHistoryModal'
import type {
  AdminRouter,
  BlockedDateItem,
  BookingGuestOption,
  BookingItem,
  BookingRoomOption,
  BookingStatus,
  DiscountItem,
  RoomDateOverrideItem,
} from '#/types'
import { ConfirmModal } from '#/components/common/ConfirmModal'
import { EmptyState } from '#/components/common/EmptyState'
import { StatusBadge } from '#/components/common/StatusBadge'
import { restoreBooking } from '#/server/booking-actions'
import { useCanViewResource } from '#/lib/admin-access'
import { BOOKING_STATUSES } from '#/lib/constants/rooms'
import { ADMIN_LABELS } from '#/lib/constants/labels'
import {
  formatDate,
  formatFullName,
  formatPeso,
  getBookingStatusMeta,
  getPaymentStatusMeta,
} from '#/lib/formatters'
import {
  Plus,
  Search,
  Calendar,
  Bed,
  Users,
  Edit2,
  RotateCcw,
  Archive,
  Loader2,
  List,
  CalendarDays,
  CalendarRange,
  CalendarOff,
  Receipt,
} from 'lucide-react'

interface BookingsListProps {
  initialBookings: BookingItem[]
  rooms: BookingRoomOption[]
  guests: BookingGuestOption[]
  blockedDates?: BlockedDateItem[]
  roomDateOverrides?: RoomDateOverrideItem[]
  discounts?: DiscountItem[]
  router: AdminRouter
}

export function BookingsList({
  initialBookings,
  rooms,
  guests,
  blockedDates = [],
  roomDateOverrides = [],
  discounts = [],
  router,
}: BookingsListProps) {
  const showListCalendar = useCanViewResource('section.bookings.list_calendar')
  const showBlockedDates = useCanViewResource('section.bookings.blocked_dates')
  const showCreateAction = useCanViewResource('section.bookings.create_action')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | BookingStatus>('ALL')
  const [showDeleted, setShowDeleted] = useState(false)
  const [viewMode, setViewMode] = useState<'list' | 'weekly' | 'calendar'>(
    'list',
  )

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isBlockedDatesOpen, setIsBlockedDatesOpen] = useState(false)
  const [editingBooking, setEditingBooking] = useState<BookingItem | null>(null)
  const [paymentBookingId, setPaymentBookingId] = useState<string | null>(null)
  const paymentBooking =
    initialBookings.find((b) => b.id === paymentBookingId) ?? null
  const [restoringBookingTarget, setRestoringBookingTarget] =
    useState<BookingItem | null>(null)

  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const filteredBookings = initialBookings.filter((booking) => {
    const isDeleted = Boolean(booking.deletedAt)
    if (showDeleted ? !isDeleted : isDeleted) return false

    const fullGuestName =
      `${booking.guest.firstName} ${booking.guest.lastName}`.toLowerCase()
    const q = searchQuery.toLowerCase()
    const matchesSearch =
      booking.bookingReference.toLowerCase().includes(q) ||
      fullGuestName.includes(q) ||
      booking.room.roomNumber.toLowerCase().includes(q) ||
      booking.room.name.toLowerCase().includes(q)

    const matchesStatus =
      statusFilter === 'ALL' || booking.status === statusFilter

    return matchesSearch && matchesStatus
  })

  const handleConfirmRestore = async () => {
    const targetId = restoringBookingTarget!.id

    setRestoringBookingTarget(null)
    setRestoringId(targetId)
    setActionError(null)

    try {
      const res = await restoreBooking({ data: { id: targetId } })
      if (res.success) {
        await router.invalidate()
      } else {
        setActionError('Failed to restore booking.')
      }
    } catch (err: any) {
      console.error('Failed to restore booking:', err)
      setActionError(err.message || 'Failed to restore booking.')
    } finally {
      setRestoringId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 tracking-tight">
            Bookings Management
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Manage staycation reservations, check-ins, check-outs, and payments
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {showListCalendar && (
            <div className="inline-flex rounded-xl border border-stone-200 bg-white p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('weekly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'weekly'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                Calendar
              </button>
            </div>
          )}
          {showBlockedDates && (
            <button
              type="button"
              onClick={() => setIsBlockedDatesOpen(true)}
              className="px-3.5 py-2.5 bg-white hover:bg-rose-50 text-stone-700 hover:text-rose-800 border border-stone-200 hover:border-rose-300 font-semibold rounded-xl shadow-2xs flex items-center gap-2 text-xs transition cursor-pointer"
            >
              <CalendarOff className="w-4 h-4 text-rose-700" />
              <span>Block Dates</span>
              {blockedDates.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                  {blockedDates.length}
                </span>
              )}
            </button>
          )}
          {showCreateAction && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2.5 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded-xl shadow-xs flex items-center gap-2 text-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> New Booking
            </button>
          )}
        </div>
      </div>

      {showBlockedDates && blockedDates.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-rose-50/60 border border-rose-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <CalendarOff className="w-4 h-4 text-rose-700 shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-stone-700">
              <span className="font-bold text-rose-950">
                {blockedDates.length} Blocked Date{' '}
                {blockedDates.length === 1 ? 'Range' : 'Ranges'}:
              </span>{' '}
              {blockedDates
                .slice(0, 3)
                .map(
                  (bd) =>
                    `${bd.room ? `Room ${bd.room.roomNumber}` : 'Entire Property'} (${formatDate(bd.startDate)} → ${formatDate(bd.endDate)}: ${bd.reason})`,
                )
                .join(' · ')}
              {blockedDates.length > 3
                ? ` · +${blockedDates.length - 3} more`
                : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsBlockedDatesOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-semibold transition cursor-pointer self-start sm:self-auto shrink-0"
          >
            Manage Blocked Dates
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {actionError}
        </div>
      )}

      {!showListCalendar ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-500">
          Reservations list and calendar viewing is disabled for your role.
        </div>
      ) : viewMode === 'weekly' ? (
        <BookingCalendar
          bookings={initialBookings}
          rooms={rooms}
          blockedDates={showBlockedDates ? blockedDates : []}
          onSelectBooking={(booking) => setEditingBooking(booking)}
          onManageBlockedDates={
            showBlockedDates ? () => setIsBlockedDatesOpen(true) : undefined
          }
        />
      ) : viewMode === 'calendar' ? (
        <MonthlyRateCalendar
          bookings={initialBookings}
          rooms={rooms}
          blockedDates={showBlockedDates ? blockedDates : []}
          roomDateOverrides={roomDateOverrides}
          discounts={discounts}
          onSelectBooking={(booking) => setEditingBooking(booking)}
          onRefresh={() => router.invalidate()}
        />
      ) : (
        <>
          {/* Filters & Search Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-stone-200 shadow-2xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by reference (JWH-...), guest name, or room..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            {(['ALL', ...BOOKING_STATUSES.map((s) => s.value)] as const).map(
              (status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    statusFilter === status
                      ? 'bg-amber-900 text-white shadow-2xs'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {status === 'ALL'
                    ? 'All Bookings'
                    : getBookingStatusMeta(status).label}
                </button>
              ),
            )}
          </div>

          <div className="h-5 w-[1px] bg-stone-200 hidden sm:block mx-1" />

          <button
            onClick={() => setShowDeleted(!showDeleted)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 border ${
              showDeleted
                ? 'bg-rose-50 text-rose-800 border-rose-300 shadow-2xs'
                : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            {showDeleted ? 'View Active Bookings' : 'View Archived Bookings'}
          </button>
        </div>
      </div>

      {/* Bookings Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden">
        {filteredBookings.length === 0 ? (
          <EmptyState
            icon={<Calendar className="w-6 h-6 text-amber-800" />}
            title={ADMIN_LABELS.bookings.emptyActiveTitle}
            description={
              showDeleted
                ? 'No archived or soft-deleted bookings match your filters.'
                : 'Get started by creating your first staycation reservation.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/70 text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Reference</th>
                  <th className="py-3.5 px-4">Guest</th>
                  <th className="py-3.5 px-4">Room</th>
                  <th className="py-3.5 px-4">Stay Dates</th>
                  <th className="py-3.5 px-4">Payment</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                {filteredBookings.map((booking) => {
                  const isRestoringThis = restoringId === booking.id
                  const isSavingThis = savingId === booking.id
                  const isDeletingThis = deletingId === booking.id
                  const isRowLocked =
                    isRestoringThis || isSavingThis || isDeletingThis

                  return (
                    <tr
                      key={booking.id}
                      className={`hover:bg-amber-50/30 transition group ${
                        booking.deletedAt ? 'bg-stone-50/60' : ''
                      } ${isRowLocked ? 'opacity-60 pointer-events-none' : ''}`}
                    >
                      {/* Reference */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-stone-900 flex items-center gap-1.5">
                          {booking.bookingReference}
                          {booking.deletedAt && (
                            <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded-md text-[10px] font-bold">
                              Archived
                            </span>
                          )}
                        </div>
                        {booking.specialRequests && (
                          <div className="text-[11px] text-stone-400 truncate max-w-44 mt-0.5">
                            {booking.specialRequests}
                          </div>
                        )}
                      </td>

                      {/* Guest */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-stone-800">
                          {formatFullName(
                            booking.guest.firstName,
                            booking.guest.lastName,
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {booking.guest.phone}
                        </div>
                      </td>

                      {/* Room */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-stone-800 flex items-center gap-1.5">
                          <Bed className="w-3.5 h-3.5 text-amber-800" />
                          Room {booking.room.roomNumber}
                        </div>
                        <div className="text-[11px] text-stone-500 flex items-center gap-1 mt-0.5">
                          <span>{booking.room.name}</span>
                          <span>•</span>
                          <Users className="w-3 h-3" />
                          <span>{booking.guestsCount}</span>
                        </div>
                      </td>

                      {/* Stay Dates */}
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-stone-800">
                          {formatDate(booking.checkIn)} →{' '}
                          {formatDate(booking.checkOut)}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {booking.nights} night(s)
                        </div>
                      </td>

                      {/* Payment */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-stone-900">
                          {formatPeso(booking.totalAmount)}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <StatusBadge
                            label={booking.paymentStatus}
                            size="xs"
                            className={
                              getPaymentStatusMeta(booking.paymentStatus)
                                .className
                            }
                          />
                          <span className="text-[10px] text-stone-500">
                            Paid: {formatPeso(booking.amountPaid)}
                          </span>
                          {(booking.pendingProofCount ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => setPaymentBookingId(booking.id)}
                              className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800 hover:bg-amber-100 transition cursor-pointer w-fit"
                            >
                              {booking.pendingProofCount}{' '}
                              {booking.pendingProofCount === 1
                                ? 'Receipt Pending'
                                : 'Receipts Pending'}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Booking Status */}
                      <td className="py-3.5 px-4">
                        <StatusBadge
                          label={getBookingStatusMeta(booking.status).label}
                          size="xs"
                          className={
                            getBookingStatusMeta(booking.status).className
                          }
                        />
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        {booking.deletedAt ? (
                          <button
                            disabled={isRowLocked}
                            onClick={() => setRestoringBookingTarget(booking)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-xs transition shadow-2xs cursor-pointer disabled:opacity-50"
                          >
                            {isRestoringThis ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Restoring...
                              </>
                            ) : (
                              <>
                                <RotateCcw className="w-3.5 h-3.5" /> Restore
                                Booking
                              </>
                            )}
                          </button>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isRowLocked}
                              onClick={() => setPaymentBookingId(booking.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white font-semibold rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
                            >
                              <Receipt className="w-3.5 h-3.5" /> Payments
                            </button>
                            <button
                              disabled={isRowLocked}
                              onClick={() => setEditingBooking(booking)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-amber-800 text-stone-700 hover:text-white font-semibold rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
                            >
                              {isSavingThis ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-800" />
                                  Saving...
                                </>
                              ) : isDeletingThis ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                                  Deleting...
                                </>
                              ) : (
                                <>
                                  <Edit2 className="w-3.5 h-3.5" /> Edit Booking
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {/* Add Booking Modal */}
      <AddBookingModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={async () => {
          await router.invalidate()
          window.dispatchEvent(new Event('admin-notifications-refresh'))
        }}
        rooms={rooms}
        guests={guests}
        existingBookings={initialBookings}
        blockedDates={blockedDates}
      />

      {/* Blocked Dates Modal */}
      {showBlockedDates && (
        <BlockedDatesModal
          isOpen={isBlockedDatesOpen}
          onClose={() => setIsBlockedDatesOpen(false)}
          onSuccess={async () => {
            await router.invalidate()
          }}
          rooms={rooms}
          blockedDates={blockedDates}
          existingBookings={initialBookings}
        />
      )}

      {/* Edit Booking Modal */}
      <EditBookingModal
        isOpen={Boolean(editingBooking)}
        booking={editingBooking}
        rooms={rooms}
        guests={guests}
        existingBookings={initialBookings}
        blockedDates={blockedDates}
        onClose={() => setEditingBooking(null)}
        onSaveStart={(id) => setSavingId(id)}
        onSaveError={() => setSavingId(null)}
        onDeleteStart={(id) => setDeletingId(id)}
        onDeleteError={() => setDeletingId(null)}
        onSuccess={async () => {
          try {
            await router.invalidate()
            window.dispatchEvent(new Event('admin-notifications-refresh'))
          } finally {
            setSavingId(null)
            setDeletingId(null)
            setEditingBooking(null)
          }
        }}
      />

      {/* Payment History Modal */}
      <PaymentHistoryModal
        isOpen={Boolean(paymentBooking)}
        booking={paymentBooking}
        onClose={() => setPaymentBookingId(null)}
        onSuccess={async () => {
          await router.invalidate()
          window.dispatchEvent(new Event('admin-notifications-refresh'))
        }}
      />

      {/* Restore Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(restoringBookingTarget)}
        variant="success"
        title={`Restore Booking ${restoringBookingTarget?.bookingReference || ''}?`}
        description={`Are you sure you want to restore booking "${restoringBookingTarget?.bookingReference || ''}" back to the active bookings list?`}
        confirmText="Yes, Restore"
        cancelText="Cancel"
        onConfirm={handleConfirmRestore}
        onClose={() => setRestoringBookingTarget(null)}
      />
    </div>
  )
}
