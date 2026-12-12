import { useState, useEffect, useRef } from 'react'
import { AddRoomModal } from '#/components/admin/rooms/AddRoomModal'
import { EditRoomModal } from '#/components/admin/rooms/EditRoomModal'
import { ConfirmModal } from '#/components/common/ConfirmModal'
import { EmptyState } from '#/components/common/EmptyState'
import { StatusBadge } from '#/components/common/StatusBadge'
import { formatPeso } from '#/lib/formatters'
import { useCanViewResource } from '#/lib/admin-access'
import { ADMIN_LABELS } from '#/lib/constants/labels'
import { ROOM_TYPES } from '#/lib/constants/rooms'
import type { AdminRouter } from '#/types'
import {
  Plus,
  Search,
  Bed,
  Users,
  Archive,
  RotateCcw,
  Edit,
  CheckCircle2,
  AlertCircle,
  Building2,
} from 'lucide-react'

interface RoomsListProps {
  initialRooms: any[]
  router: AdminRouter
  initialEditRoomId?: string
}

export function RoomsList({
  initialRooms,
  router,
  initialEditRoomId,
}: RoomsListProps) {
  const showInventory = useCanViewResource('section.rooms.inventory')
  const showArchivedControl = useCanViewResource('section.rooms.archived')
  const showCreateAction = useCanViewResource('section.rooms.create_action')
  const [searchQuery, setSearchQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('ALL')

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingRoom, setEditingRoom] = useState<any | null>(null)
  const [highlightedRoomId, setHighlightedRoomId] = useState<string | null>(
    null,
  )
  const lastDeepLinkedRoomRef = useRef<string | null>(null)
  const scrollTimerRef = useRef<number | null>(null)
  const clearHighlightTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current)
      }
      if (clearHighlightTimerRef.current !== null) {
        window.clearTimeout(clearHighlightTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (
      !showInventory ||
      !initialEditRoomId ||
      lastDeepLinkedRoomRef.current === initialEditRoomId
    ) {
      return
    }
    const targetRoom = initialRooms.find((r: any) => r.id === initialEditRoomId)
    if (!targetRoom) return
    if (targetRoom.deletedAt !== null && !showArchivedControl) return

    lastDeepLinkedRoomRef.current = initialEditRoomId
    if (targetRoom.deletedAt !== null) {
      setShowArchived(true)
    }
    setHighlightedRoomId(targetRoom.id)
    setEditingRoom(targetRoom)

    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current)
    }
    if (clearHighlightTimerRef.current !== null) {
      window.clearTimeout(clearHighlightTimerRef.current)
    }

    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null
      const rows = Array.from(
        document.querySelectorAll<HTMLElement>('[data-admin-room-id]'),
      ).filter((node) => node.dataset.adminRoomId === targetRoom.id)
      const el = rows.find((node) => node.offsetParent !== null) ?? rows.at(0)
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 100)

    clearHighlightTimerRef.current = window.setTimeout(() => {
      clearHighlightTimerRef.current = null
      setHighlightedRoomId((curr) => (curr === targetRoom.id ? null : curr))
    }, 3000)
  }, [initialEditRoomId, initialRooms, showInventory, showArchivedControl])

  // Restore Modal State
  const [confirmRestoreRoom, setConfirmRestoreRoom] = useState<{
    id: string
    number: string
    name: string
  } | null>(null)

  // Action Loading Locks
  const [isRestoring, setIsRestoring] = useState(false)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)

  // Automatically clear restoring lock once room disappears from archived or comes back active
  useEffect(() => {
    if (restoringId) {
      const room = initialRooms.find((r: any) => r.id === restoringId)
      if (!room || room.deletedAt === null) {
        setRestoringId(null)
      }
    }
  }, [initialRooms, restoringId])

  // Automatically clear deleting lock once room disappears from active rooms
  useEffect(() => {
    if (deletingId) {
      const room = initialRooms.find((r: any) => r.id === deletingId)
      if (!room || room.deletedAt !== null) {
        setDeletingId(null)
      }
    }
  }, [initialRooms, deletingId])

  // Automatically clear saving lock once data refreshes
  useEffect(() => {
    if (savingId) {
      setSavingId(null)
    }
  }, [initialRooms])

  // Filter rooms based on search, type, and archived status
  const filteredRooms = initialRooms.filter((room: any) => {
    const matchesArchived = showArchived
      ? room.deletedAt !== null
      : room.deletedAt === null
    const matchesSearch =
      room.roomNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.type.toLowerCase().includes(searchQuery.toLowerCase())

    const matchesType =
      selectedTypeFilter === 'ALL' || room.type === selectedTypeFilter

    return matchesArchived && matchesSearch && matchesType
  })

  // Executes restore action
  const handleExecuteRestore = async () => {
    const roomId = confirmRestoreRoom!.id

    setRestoringId(roomId)
    setConfirmRestoreRoom(null)

    try {
      setIsRestoring(true)
      const { restoreRoom } = await import('#/server/room-actions')
      const res = await restoreRoom({ data: { id: roomId } })

      if (res.success) {
        await router.invalidate()
      }
    } catch (err: any) {
      console.error('Failed to restore room:', err)
      setRestoringId(null)
    } finally {
      setIsRestoring(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 tracking-tight">
            Rooms Management
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Manage room inventories, pricing, photo galleries, and amenities
            checklists.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {showArchivedControl && (
            <button
              onClick={() => setShowArchived(!showArchived)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                showArchived
                  ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                  : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
              }`}
            >
              <Archive className="w-4 h-4" />
              {showArchived ? 'View Rooms' : 'View Archived Rooms'}
            </button>
          )}
          {!showArchived && showCreateAction && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded-xl shadow-md flex items-center gap-2 transition cursor-pointer text-xs"
            >
              <Plus className="w-4 h-4" />
              Add Room
            </button>
          )}
        </div>
      </div>

      {/* Filters and Search Bar */}
      {showInventory ? (
      <>
      <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
          <input
            type="text"
            placeholder="Search by room number, name, type..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-stone-200 bg-stone-50/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 text-stone-800"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {(['ALL', ...ROOM_TYPES] as const).map((type) => (
            <button
              key={type}
              onClick={() => setSelectedTypeFilter(type)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer shrink-0 ${
                selectedTypeFilter === type
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Rooms Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden">
        {filteredRooms.length === 0 ? (
          <EmptyState
            icon={<Building2 className="w-6 h-6" />}
            title={ADMIN_LABELS.rooms.emptyActiveTitle}
            description={
              showArchived
                ? 'No archived or soft-deleted rooms match your filters.'
                : 'Get started by adding your first room.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50/70 text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Room & Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Capacity</th>
                  <th className="py-3 px-4">Price / Night</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Amenities</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs text-stone-700">
                {filteredRooms.map((room: any) => (
                  <tr
                    key={room.id}
                    data-admin-room-id={room.id}
                    className={`hover:bg-stone-50/50 transition ${
                      highlightedRoomId === room.id
                        ? 'animate-cms-highlight'
                        : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-stone-100 border border-stone-200 overflow-hidden shrink-0">
                          {room.images && room.images.length > 0 ? (
                            <img
                              src={room.images[0]}
                              alt={room.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-stone-400">
                              <Bed className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-stone-900">
                            {room.roomNumber}
                          </div>
                          <div className="text-stone-500 text-[11px]">
                            {room.name}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 font-semibold text-stone-800">
                      <span className="px-2.5 py-1 rounded-lg bg-stone-100 text-stone-700 border border-stone-200 text-[11px]">
                        {room.type}
                      </span>
                    </td>

                    <td className="py-3 px-4 font-medium">
                      <div className="flex items-center gap-1 text-stone-600">
                        <Users className="w-3.5 h-3.5 text-stone-400" />
                        <span>{room.capacity} Guests</span>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-bold text-amber-900">
                        {formatPeso(room.pricePerNight)}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        +{formatPeso(room.extraPersonFee ?? 500)} adult · +
                        {formatPeso(room.extraChildFee ?? 300)} child
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      {showArchived ? (
                        <StatusBadge
                          label="Archived"
                          size="xs"
                          icon={<AlertCircle className="w-3 h-3" />}
                          className="bg-rose-50 text-rose-700 border-rose-200 font-bold"
                        />
                      ) : room.status === 'AVAILABLE' ? (
                        <StatusBadge
                          label="Available"
                          size="xs"
                          icon={<CheckCircle2 className="w-3 h-3" />}
                          className="bg-emerald-50 text-emerald-700 border-emerald-200 font-bold"
                        />
                      ) : (
                        <StatusBadge
                          label={room.status}
                          size="xs"
                          icon={<AlertCircle className="w-3 h-3" />}
                          className="bg-amber-50 text-amber-700 border-amber-200 font-bold"
                        />
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <span className="text-stone-600 font-medium">
                        {room.amenities?.length || 0} amenities
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2 ml-auto">
                        {showArchived ? (
                          <button
                            onClick={() =>
                              setConfirmRestoreRoom({
                                id: room.id,
                                number: room.roomNumber,
                                name: room.name,
                              })
                            }
                            disabled={restoringId === room.id}
                            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-xl text-xs inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {restoringId === room.id
                              ? 'Restoring...'
                              : 'Restore Room'}
                          </button>
                        ) : (
                          <button
                            onClick={() => setEditingRoom(room)}
                            disabled={
                              savingId === room.id || deletingId === room.id
                            }
                            className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold rounded-xl text-xs inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            {savingId === room.id
                              ? 'Saving...'
                              : deletingId === room.id
                                ? 'Deleting...'
                                : 'Edit Room'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-500">
          Rooms directory viewing is disabled for your role.
        </div>
      )}

      {/* Add Room Modal */}
      <AddRoomModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={() => router.invalidate()}
        availableRooms={initialRooms
          .filter((r) => !r.deletedAt)
          .map((r) => ({
            id: r.id,
            roomNumber: r.roomNumber,
            name: r.name,
            amenities: r.amenities ?? [],
          }))}
      />

      {/* Edit Room Modal */}
      <EditRoomModal
        isOpen={Boolean(editingRoom)}
        onClose={() => setEditingRoom(null)}
        onSaveStart={(roomId) => setSavingId(roomId)}
        onDeleteStart={(roomId) => setDeletingId(roomId)}
        onSuccess={() => router.invalidate()}
        availableRooms={initialRooms
          .filter((r) => !r.deletedAt)
          .map((r) => ({
            id: r.id,
            roomNumber: r.roomNumber,
            name: r.name,
            amenities: r.amenities ?? [],
          }))}
        room={editingRoom}
      />

      {/* Restore Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmRestoreRoom)}
        variant="success"
        title={`Restore Room ${confirmRestoreRoom?.number || ''}?`}
        description={`Are you sure you want to restore "${confirmRestoreRoom?.name || ''}" back to active rooms?`}
        confirmText="Yes, Restore"
        cancelText="Cancel"
        isLoading={isRestoring}
        onConfirm={handleExecuteRestore}
        onClose={() => setConfirmRestoreRoom(null)}
      />
    </div>
  )
}
