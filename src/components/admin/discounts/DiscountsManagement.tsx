import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Calendar,
  Edit2,
  Loader2,
  Pause,
  Percent,
  Play,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { ConfirmModal } from '#/components/common/ConfirmModal'
import { EmptyState } from '#/components/common/EmptyState'
import { useCanViewResource, useHasCapability } from '#/lib/admin-access'
import { getErrorMessage } from '#/lib/formatters'
import {
  formatDiscountBadge,
  getDiscountLifecycleStatus,
  toIsoDayString,
} from '#/lib/pricing'
import type { DiscountLifecycleStatus } from '#/lib/pricing'
import {
  createDiscount,
  deleteDiscount,
  toggleDiscountStatus,
  updateDiscount,
} from '#/server/discount-actions'
import type { AdminRouter, DiscountItem, DiscountType } from '#/types'

interface DiscountRoomOption {
  id: string
  roomNumber: string
  name: string
  type: string
  pricePerNight: number
}

interface DiscountsManagementProps {
  initialDiscounts: DiscountItem[]
  rooms: DiscountRoomOption[]
  router: AdminRouter
}

interface DiscountFormState {
  id?: string
  name: string
  description: string
  discountType: DiscountType
  value: string
  startDate: string
  endDate: string
  roomId: string
  isActive: boolean
}

const LIFECYCLE_BADGE: Record<
  DiscountLifecycleStatus,
  { label: string; className: string }
> = {
  ACTIVE: {
    label: 'Active Now',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  UPCOMING: {
    label: 'Scheduled',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  EXPIRED: {
    label: 'Expired',
    className: 'bg-stone-100 text-stone-600 border-stone-200',
  },
  INACTIVE: {
    label: 'Paused',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
}

function buildEmptyForm(todayIso: string): DiscountFormState {
  return {
    name: '',
    description: '',
    discountType: 'PERCENTAGE',
    value: '10',
    startDate: todayIso,
    endDate: todayIso,
    roomId: '',
    isActive: true,
  }
}

export function DiscountsManagement({
  initialDiscounts,
  rooms,
  router,
}: DiscountsManagementProps) {
  const showOverview = useCanViewResource('section.discounts.overview')
  const canViewManageSection = useCanViewResource('section.discounts.manage')
  const canUpdateRooms = useHasCapability('update:rooms')
  const canManage = canViewManageSection && canUpdateRooms
  const todayIso = useMemo(() => toIsoDayString(new Date()), [])

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | DiscountLifecycleStatus
  >('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<DiscountFormState>(() =>
    buildEmptyForm(todayIso),
  )
  const [saving, setSaving] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [deletingTarget, setDeletingTarget] = useState<DiscountItem | null>(
    null,
  )
  const [deleting, setDeleting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    if (!modalOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        setModalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [modalOpen, saving])

  const decorated = useMemo(
    () =>
      initialDiscounts.map((discount) => ({
        discount,
        lifecycle: getDiscountLifecycleStatus(discount, todayIso),
      })),
    [initialDiscounts, todayIso],
  )

  const counts = useMemo(() => {
    let active = 0
    let upcoming = 0
    for (const item of decorated) {
      if (item.lifecycle === 'ACTIVE') active += 1
      else if (item.lifecycle === 'UPCOMING') upcoming += 1
    }
    return { active, upcoming, total: decorated.length }
  }, [decorated])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return decorated.filter(({ discount, lifecycle }) => {
      if (statusFilter !== 'ALL' && lifecycle !== statusFilter) return false
      if (!q) return true
      const roomLabel = discount.room
        ? `room ${discount.room.roomNumber} ${discount.room.name}`.toLowerCase()
        : 'all rooms'
      return (
        discount.name.toLowerCase().includes(q) ||
        (discount.description ?? '').toLowerCase().includes(q) ||
        roomLabel.includes(q)
      )
    })
  }, [decorated, searchQuery, statusFilter])

  function openCreateModal() {
    setForm(buildEmptyForm(todayIso))
    setFormError(null)
    setModalOpen(true)
  }

  function openEditModal(discount: DiscountItem) {
    setForm({
      id: discount.id,
      name: discount.name,
      description: discount.description ?? '',
      discountType: discount.discountType,
      value: String(discount.value),
      startDate: toIsoDayString(discount.startDate),
      endDate: toIsoDayString(discount.endDate),
      roomId: discount.roomId ?? '',
      isActive: discount.isActive,
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)

    const numericValue = Number(form.value)
    if (!form.name.trim() || form.name.trim().length < 2) {
      setFormError('Please enter a discount name (at least 2 characters).')
      return
    }
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      setFormError('Discount value must be greater than zero.')
      return
    }
    if (form.discountType === 'PERCENTAGE' && numericValue > 100) {
      setFormError('Percentage discount cannot exceed 100%.')
      return
    }
    if (!form.startDate || !form.endDate || form.endDate < form.startDate) {
      setFormError('End date must be on or after the start date.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        discountType: form.discountType,
        value: numericValue,
        startDate: form.startDate,
        endDate: form.endDate,
        roomId: form.roomId || null,
        isActive: form.isActive,
      }
      if (form.id) {
        await updateDiscount({ data: { ...payload, id: form.id } })
      } else {
        await createDiscount({ data: payload })
      }
      setModalOpen(false)
      await router.invalidate()
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, 'Failed to save discount.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleActive(discount: DiscountItem) {
    setTogglingId(discount.id)
    setActionError(null)
    try {
      await toggleDiscountStatus({
        data: { id: discount.id, isActive: !discount.isActive },
      })
      await router.invalidate()
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, 'Failed to update discount status.'))
    } finally {
      setTogglingId(null)
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTarget) return
    setDeleting(true)
    setActionError(null)
    try {
      await deleteDiscount({ data: { id: deletingTarget.id } })
      setDeletingTarget(null)
      await router.invalidate()
    } catch (err: unknown) {
      setDeletingTarget(null)
      setActionError(getErrorMessage(err, 'Failed to delete discount.'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 tracking-tight">
            Discounts &amp; Seasonal Promos
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Schedule date-based discounts for all rooms or specific suites.
            Active discounts appear automatically on the Bookings Calendar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Link
            to="/admin/bookings"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 transition"
          >
            <Calendar className="w-4 h-4 text-amber-800" />
            View on Calendar
          </Link>
          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Discount
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Active Now
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {counts.active}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Scheduled Upcoming
          </p>
          <p className="text-2xl font-bold text-sky-700 mt-1">
            {counts.upcoming}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Total Discounts
          </p>
          <p className="text-2xl font-bold text-stone-900 mt-1">
            {counts.total}
          </p>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium"
        >
          {actionError}
        </div>
      )}

      {!showOverview ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-500">
          Discounts listing is disabled for your role.
        </div>
      ) : (
        <>
          {/* Filter & Search Toolbar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-stone-200 shadow-2xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search discounts by name, room, or notes..."
                className="w-full pl-9 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
              {(
                [
                  { key: 'ALL', label: 'All' },
                  { key: 'ACTIVE', label: 'Active' },
                  { key: 'UPCOMING', label: 'Scheduled' },
                  { key: 'INACTIVE', label: 'Paused' },
                  { key: 'EXPIRED', label: 'Expired' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    statusFilter === tab.key
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Discounts Table / Responsive List */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden">
            {filtered.length === 0 ? (
              <EmptyState
                icon={<Tag className="w-6 h-6 text-amber-800" />}
                title="No discounts found"
                description={
                  initialDiscounts.length === 0
                    ? 'Create your first seasonal or room discount to highlight promo pricing on the booking calendar.'
                    : 'Try adjusting your search query or status filter.'
                }
                action={
                  canManage && initialDiscounts.length === 0 ? (
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Create First Discount
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[680px]">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/70 text-[11px] uppercase tracking-wider text-stone-500">
                      <th className="py-3 px-4 font-semibold">Discount</th>
                      <th className="py-3 px-4 font-semibold">Value</th>
                      <th className="py-3 px-4 font-semibold">Applies To</th>
                      <th className="py-3 px-4 font-semibold">Valid Dates</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      {canManage && (
                        <th className="py-3 px-4 font-semibold text-right">
                          Actions
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filtered.map(({ discount, lifecycle }) => {
                      const badge = LIFECYCLE_BADGE[lifecycle]
                      const isBusy = togglingId === discount.id
                      return (
                        <tr
                          key={discount.id}
                          className="hover:bg-stone-50/60 transition"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-stone-900">
                              {discount.name}
                            </div>
                            {discount.description && (
                              <div className="text-[11px] text-stone-500 mt-0.5 max-w-xs truncate">
                                {discount.description}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-bold">
                              {formatDiscountBadge(discount)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-stone-700 font-medium">
                            {discount.room
                              ? `Room ${discount.room.roomNumber} — ${discount.room.name}`
                              : 'All Rooms'}
                          </td>
                          <td className="py-3.5 px-4 text-stone-700 whitespace-nowrap">
                            {toIsoDayString(discount.startDate)} →{' '}
                            {toIsoDayString(discount.endDate)}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          {canManage && (
                            <td className="py-3.5 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleActive(discount)}
                                  title={
                                    discount.isActive
                                      ? 'Pause discount'
                                      : 'Activate discount'
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 font-semibold transition cursor-pointer disabled:opacity-50"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : discount.isActive ? (
                                    <Pause className="w-3.5 h-3.5" />
                                  ) : (
                                    <Play className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {discount.isActive ? 'Pause' : 'Activate'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Edit ${discount.name}`}
                                  onClick={() => openEditModal(discount)}
                                  className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-600 transition cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${discount.name}`}
                                  onClick={() => setDeletingTarget(discount)}
                                  className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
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

      {/* Create / Edit Discount Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 bg-black/55 backdrop-blur-xs z-60 flex items-center justify-center p-4"
          onClick={() => {
            if (!saving) setModalOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={form.id ? 'Edit discount' : 'Create discount'}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-stone-200 overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100 bg-stone-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center">
                  <Percent className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-stone-900">
                    {form.id ? 'Edit Discount' : 'Create Seasonal Discount'}
                  </h2>
                  <p className="text-[11px] text-stone-500">
                    Automatically highlights discounted nightly rates on the
                    booking calendar.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close discount modal"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium"
                >
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="discount-name"
                  className="block font-semibold text-stone-700 mb-1"
                >
                  Discount Name
                </label>
                <input
                  id="discount-name"
                  type="text"
                  required
                  maxLength={80}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Summer Camotes Promo, Early Bird 15% Off"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="discount-type"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Discount Type
                  </label>
                  <select
                    id="discount-type"
                    value={form.discountType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        discountType: e.target.value as DiscountType,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                  >
                    <option value="PERCENTAGE">Percentage (% Off)</option>
                    <option value="FIXED_AMOUNT">Fixed Amount (₱ Off)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="discount-value"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    {form.discountType === 'PERCENTAGE'
                      ? 'Percent Off (%)'
                      : 'Amount Off (₱)'}
                  </label>
                  <input
                    id="discount-value"
                    type="number"
                    min={1}
                    max={form.discountType === 'PERCENTAGE' ? 100 : 1000000}
                    step="any"
                    required
                    value={form.value}
                    onChange={(e) =>
                      setForm({ ...form, value: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="discount-start"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Start Date
                  </label>
                  <input
                    id="discount-start"
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        startDate: e.target.value,
                        endDate:
                          prev.endDate < e.target.value
                            ? e.target.value
                            : prev.endDate,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="discount-end"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    End Date
                  </label>
                  <input
                    id="discount-end"
                    type="date"
                    required
                    min={form.startDate}
                    value={form.endDate}
                    onChange={(e) =>
                      setForm({ ...form, endDate: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="discount-room"
                  className="block font-semibold text-stone-700 mb-1"
                >
                  Applies To
                </label>
                <select
                  id="discount-room"
                  value={form.roomId}
                  onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                >
                  <option value="">All Rooms</option>
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      Room {room.roomNumber} — {room.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="discount-description"
                  className="block font-semibold text-stone-700 mb-1"
                >
                  Notes / Description (optional)
                </label>
                <textarea
                  id="discount-description"
                  rows={2}
                  maxLength={300}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Optional internal note or promo details..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm({ ...form, isActive: e.target.checked })
                  }
                  className="rounded border-stone-300 text-amber-800 focus:ring-amber-600"
                />
                <span className="font-semibold text-stone-700">
                  Discount is active
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {form.id ? 'Save Discount' : 'Create Discount'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deletingTarget)}
        variant="danger"
        title={`Delete "${deletingTarget?.name ?? ''}"?`}
        description="This discount will be permanently removed and will no longer appear on the booking calendar."
        confirmText="Delete Discount"
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeletingTarget(null)}
      />
    </div>
  )
}
