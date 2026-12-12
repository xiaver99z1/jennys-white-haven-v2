import { useState, useEffect, useMemo, useRef } from 'react'
import { updateRoom, deleteRoom } from '#/server/room-actions'
import {
  X,
  Bed,
  Trash2,
  Upload,
  Maximize2,
  Sparkles,
  Check,
} from 'lucide-react'
import {
  DEFAULT_EXTRA_CHILD_FEE,
  DEFAULT_EXTRA_PERSON_FEE,
  DEFAULT_WHOLE_HOUSE_PRICE,
  ROOM_TYPES,
  ROOM_STATUSES,
  normalizeAmenitiesList,
  saveLastRoomAmenities,
} from '#/lib/constants/rooms'
import type { RoomStatus, RoomType } from '#/lib/constants/rooms'
import type { RoomAmenityCopyOption } from '#/types'
import { AmenitySelectorModal } from '#/components/admin/rooms/AmenitySelectorModal'
import { ConfirmModal } from '#/components/common/ConfirmModal'
import { FieldError, getFieldValidationClass } from '#/components/common/FormFieldError'
import {
  compressImageForUpload,
  IMAGE_UPLOAD_PRESETS,
} from '#/lib/image-compress'
import {
  hasFieldErrors,
  validateIntegerField,
  validateMoneyField,
  validateRoomDisplayNameField,
  validateRoomNumberField,
  validateTextField,
} from '#/lib/validation'

type EditRoomFieldErrors = Partial<
  Record<
    | 'roomNumber'
    | 'name'
    | 'capacity'
    | 'pricePerNight'
    | 'extraPersonFee'
    | 'extraChildFee'
    | 'description',
    string | null
  >
>

const EDIT_ROOM_INPUT_CLASS =
  'w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 text-stone-800'

interface EditRoomModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => Promise<void> | void
  onSaveStart: (roomId: string) => void
  onDeleteStart: (roomId: string) => void
  availableRooms?: RoomAmenityCopyOption[]
  room: {
    id: string
    roomNumber: string
    name: string
    type: string
    description?: string | null
    capacity: number
    pricePerNight: number | any
    extraPersonFee?: number | any
    extraChildFee?: number | any
    status: string
    amenities: string[]
    images?: string[]
  } | null
}

// 🛡️ Helper to safely normalize incoming room data and prevent null/undefined runtime bugs
const getInitialFormData = (room: EditRoomModalProps['room']) => ({
  roomNumber: room?.roomNumber ?? '',
  name: room?.name ?? '',
  type: (room?.type ?? 'Standard') as RoomType,
  description: room?.description ?? '',
  capacity: room?.capacity ?? 2,
  pricePerNight: room?.pricePerNight ? Number(room.pricePerNight) : 0,
  extraPersonFee:
    room?.extraPersonFee !== undefined
      ? Number(room.extraPersonFee)
      : DEFAULT_EXTRA_PERSON_FEE,
  extraChildFee:
    room?.extraChildFee !== undefined
      ? Number(room.extraChildFee)
      : DEFAULT_EXTRA_CHILD_FEE,
  status: (room?.status ?? 'AVAILABLE') as RoomStatus,
  amenities: room?.amenities ?? [],
  images: room?.images ?? [],
})

export function EditRoomModal({
  isOpen,
  onClose,
  onSuccess,
  onSaveStart,
  onDeleteStart,
  availableRooms = [],
  room,
}: EditRoomModalProps) {
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [pendingUploads, setPendingUploads] = useState(0)
  const activeRoomIdRef = useRef<string | null>(room?.id ?? null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<EditRoomFieldErrors>({})
  const [selectedImagePreview, setSelectedImagePreview] = useState<
    string | null
  >(null)
  const [isAmenityModalOpen, setIsAmenityModalOpen] = useState(false)
  const [showSaveConfirm, setShowSaveConfirm] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const [formData, setFormData] = useState(() => getInitialFormData(room))

  useEffect(() => {
    activeRoomIdRef.current = room?.id ?? null
    setPendingUploads(0)
    if (room) {
      setFormData(getInitialFormData(room))
      setError(null)
      setFieldErrors({})
      setShowSaveConfirm(false)
      setShowDeleteConfirm(false)
    }
  }, [room])

  // 🔍 Check if any fields, images, or amenities have been modified
  const hasChanges = useMemo(() => {
    if (!room) return false

    const initial = getInitialFormData(room)

    if (formData.roomNumber !== initial.roomNumber) return true
    if (formData.name !== initial.name) return true
    if (formData.type !== initial.type) return true
    if (formData.description !== initial.description) return true
    if (formData.capacity !== initial.capacity) return true
    if (formData.pricePerNight !== initial.pricePerNight) return true
    if (formData.extraPersonFee !== initial.extraPersonFee) return true
    if (formData.extraChildFee !== initial.extraChildFee) return true
    if (formData.status !== initial.status) return true

    // Compare amenities array
    const currentAmenities = [...formData.amenities].sort()
    const initialAmenities = [...initial.amenities].sort()
    if (currentAmenities.length !== initialAmenities.length) return true
    if (currentAmenities.some((val, idx) => val !== initialAmenities[idx]))
      return true

    // Compare images array
    const currentImages = formData.images
    const initialImages = initial.images
    if (currentImages.length !== initialImages.length) return true
    if (currentImages.some((val, idx) => val !== initialImages[idx]))
      return true

    return false
  }, [formData, room])

  if (!isOpen || !room) return null

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files) return

    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) {
        setError('Please upload valid image files (JPG, PNG, WEBP).')
        return
      }
      if (file.size > 5 * 1024 * 1024) {
        setError('Image file size must be less than 5MB.')
        return
      }

      const targetRoomId = room.id
      setPendingUploads((count) => count + 1)

      void compressImageForUpload(
        file,
        IMAGE_UPLOAD_PRESETS.room.maxDimension,
        IMAGE_UPLOAD_PRESETS.room.quality,
      ).then((compressedFile) => {
        const reader = new FileReader()
        reader.onloadend = () => {
          if (activeRoomIdRef.current === targetRoomId) {
            setFormData((prev) => ({
              ...prev,
              images: [...prev.images, reader.result as string],
            }))
            setPendingUploads((count) => Math.max(0, count - 1))
          }
        }
        reader.readAsDataURL(compressedFile)
      })
    })
    e.target.value = ''
  }

  const handleRemoveImage = (indexToRemove: number) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.filter((_, idx) => idx !== indexToRemove),
    }))
  }

  const validateAllFields = (): EditRoomFieldErrors => ({
    roomNumber: validateRoomNumberField(formData.roomNumber),
    name: validateRoomDisplayNameField(formData.name),
    capacity: validateIntegerField(Number(formData.capacity), {
      label: 'Capacity',
      min: 1,
      max: 30,
    }),
    pricePerNight: validateMoneyField(Number(formData.pricePerNight), {
      label: 'Price per night',
      min: 0,
      allowZero: true,
    }),
    extraPersonFee: validateMoneyField(Number(formData.extraPersonFee), {
      label: 'Extra adult fee',
      min: 0,
      allowZero: true,
    }),
    extraChildFee: validateMoneyField(Number(formData.extraChildFee), {
      label: 'Extra child fee',
      min: 0,
      allowZero: true,
    }),
    description: validateTextField(formData.description, {
      label: 'Description',
      required: false,
      maxLength: 1000,
    }),
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!hasChanges) return
    const nextErrors = validateAllFields()
    setFieldErrors(nextErrors)
    if (hasFieldErrors(nextErrors)) {
      return
    }
    setShowSaveConfirm(true)
  }

  const handleSaveConfirm = async () => {
    setLoading(true)
    setError(null)

    // 🔒 Lock table row & close edit modal immediately
    onSaveStart(room.id)
    setShowSaveConfirm(false)
    onClose()

    try {
      const normalizedAmenities = normalizeAmenitiesList(formData.amenities)
      await updateRoom({
        data: {
          id: room.id,
          roomNumber: formData.roomNumber,
          name: formData.name,
          type: formData.type,
          description: formData.description || undefined,
          capacity: Number(formData.capacity),
          pricePerNight: Number(formData.pricePerNight),
          extraPersonFee: Number(formData.extraPersonFee),
          extraChildFee: Number(formData.extraChildFee),
          status: formData.status,
          amenities: normalizedAmenities,
          images: formData.images,
        },
      })
      saveLastRoomAmenities(normalizedAmenities)
      await onSuccess()
    } catch (err: any) {
      console.error('Failed to update room:', err)
      setError(err.message || 'Failed to update room.')
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteConfirm = async () => {
    setDeleting(true)
    setError(null)

    // 🔒 Lock table row & close modals immediately
    onDeleteStart(room.id)
    setShowDeleteConfirm(false)
    onClose()

    try {
      await deleteRoom({ data: { id: room.id } })
      await onSuccess()
    } catch (err: any) {
      console.error('Failed to delete room:', err)
      setError(err.message || 'Failed to delete room.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl max-w-xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-stone-200">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-stone-100 p-5 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center border border-amber-200">
                <Bed className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Edit Room {room.roomNumber}
                </h3>
                <p className="text-xs text-stone-500">
                  Update availability, rates, photos, or amenities
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-stone-400 hover:text-stone-600 rounded-lg hover:bg-stone-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

      {/* Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex flex-col flex-1 overflow-hidden"
          >
            <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium"
                >
                  {error}
                </div>
              )}

              {/* Photos Gallery */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-semibold text-stone-700">
                    Room Photos & Gallery ({formData.images.length})
                  </label>
                  <span className="text-[10px] text-stone-400">
                    Scroll horizontally ➔
                  </span>
                </div>

                <div className="flex items-center gap-2.5 overflow-x-auto pb-2 pt-1 px-1">
                  <label className="border-2 border-dashed border-stone-200 hover:border-amber-600 hover:bg-amber-50/50 rounded-xl w-20 h-20 shrink-0 flex flex-col items-center justify-center gap-1 text-stone-400 hover:text-amber-800 cursor-pointer transition p-2 text-center">
                    <Upload className="w-4 h-4" />
                    <span className="text-[10px] font-semibold">Add Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>

                  {formData.images.map((imgUrl, index) => (
                    <div
                      key={index}
                      className="relative group w-20 h-20 shrink-0 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 shadow-2xs"
                    >
                      <img
                        src={imgUrl}
                        alt={`Room photo ${index + 1}`}
                        className="w-full h-full object-cover cursor-pointer transition group-hover:scale-105"
                        onClick={() => setSelectedImagePreview(imgUrl)}
                      />
                      <button
                        type="button"
                        onClick={() => setSelectedImagePreview(imgUrl)}
                        className="absolute bottom-1 left-1 p-1 bg-stone-900/60 hover:bg-stone-900 text-white rounded-md transition opacity-0 group-hover:opacity-100 cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(index)}
                        className="absolute top-1 right-1 p-1 bg-stone-900/70 hover:bg-rose-600 text-white rounded-lg transition opacity-0 group-hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="edit-room-number"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Room Number / Identifier
                  </label>
                  <input
                    id="edit-room-number"
                    type="text"
                    required
                    value={formData.roomNumber}
                    onChange={(e) => {
                      const next = e.target.value
                      setFormData({ ...formData, roomNumber: next })
                      if (fieldErrors.roomNumber) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          roomNumber: validateRoomNumberField(next),
                        }))
                      }
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        roomNumber: validateRoomNumberField(formData.roomNumber),
                      }))
                    }
                    aria-invalid={Boolean(fieldErrors.roomNumber)}
                    aria-describedby={
                      fieldErrors.roomNumber ? 'edit-room-number-error' : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_ROOM_INPUT_CLASS,
                      Boolean(fieldErrors.roomNumber),
                    )}
                  />
                  <FieldError
                    id="edit-room-number-error"
                    message={fieldErrors.roomNumber}
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-room-status"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="edit-room-status"
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        status: e.target.value as RoomStatus,
                      })
                    }
                    className={`${EDIT_ROOM_INPUT_CLASS} bg-white`}
                  >
                    {ROOM_STATUSES.map((status) => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="edit-room-type"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Room Type
                  </label>
                  <select
                    id="edit-room-type"
                    value={formData.type}
                    onChange={(e) => {
                      const nextType = e.target.value as RoomType
                      setFormData((prev) => ({
                        ...prev,
                        type: nextType,
                        pricePerNight:
                          nextType === 'Whole House' &&
                          prev.type !== 'Whole House' &&
                          prev.pricePerNight === Number(room.pricePerNight)
                            ? DEFAULT_WHOLE_HOUSE_PRICE
                            : prev.pricePerNight,
                      }))
                    }}
                    className={`${EDIT_ROOM_INPUT_CLASS} bg-white`}
                  >
                    {!ROOM_TYPES.includes(formData.type) && (
                      <option value={formData.type}>
                        {formData.type} (Legacy)
                      </option>
                    )}
                    {ROOM_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="edit-room-price"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Price Per Night (₱)
                  </label>
                  <input
                    id="edit-room-price"
                    type="number"
                    min={0}
                    step="50"
                    placeholder="0"
                    value={formData.pricePerNight === 0 ? '' : formData.pricePerNight}
                    onChange={(e) => {
                      const next = Number(e.target.value) || 0
                      setFormData({
                        ...formData,
                        pricePerNight: next,
                      })
                      if (fieldErrors.pricePerNight) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          pricePerNight: validateMoneyField(next, {
                            label: 'Price per night',
                            min: 0,
                            allowZero: true,
                          }),
                        }))
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.pricePerNight)}
                    aria-describedby={
                      fieldErrors.pricePerNight
                        ? 'edit-room-price-error'
                        : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_ROOM_INPUT_CLASS,
                      Boolean(fieldErrors.pricePerNight),
                    )}
                  />
                  <FieldError
                    id="edit-room-price-error"
                    message={fieldErrors.pricePerNight}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-room-name"
                  className="block font-semibold text-stone-700 mb-1"
                >
                  Display Name
                </label>
                <input
                  id="edit-room-name"
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => {
                    const next = e.target.value
                    setFormData({ ...formData, name: next })
                    if (fieldErrors.name) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        name: validateRoomDisplayNameField(next),
                      }))
                    }
                  }}
                  onBlur={() =>
                    setFieldErrors((prev) => ({
                      ...prev,
                      name: validateRoomDisplayNameField(formData.name),
                    }))
                  }
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={
                    fieldErrors.name ? 'edit-room-name-error' : undefined
                  }
                  className={getFieldValidationClass(
                    EDIT_ROOM_INPUT_CLASS,
                    Boolean(fieldErrors.name),
                  )}
                />
                <FieldError
                  id="edit-room-name-error"
                  message={fieldErrors.name}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="edit-room-capacity"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Capacity (Guests)
                  </label>
                  <input
                    id="edit-room-capacity"
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={formData.capacity}
                    onChange={(e) => {
                      const next = Number(e.target.value)
                      setFormData({
                        ...formData,
                        capacity: next,
                      })
                      if (fieldErrors.capacity) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          capacity: validateIntegerField(next, {
                            label: 'Capacity',
                            min: 1,
                            max: 30,
                          }),
                        }))
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.capacity)}
                    aria-describedby={
                      fieldErrors.capacity
                        ? 'edit-room-capacity-error'
                        : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_ROOM_INPUT_CLASS,
                      Boolean(fieldErrors.capacity),
                    )}
                  />
                  <FieldError
                    id="edit-room-capacity-error"
                    message={fieldErrors.capacity}
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-room-extra-adult"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Extra Adult Fee (₱/night)
                  </label>
                  <input
                    id="edit-room-extra-adult"
                    type="number"
                    min={0}
                    step="50"
                    placeholder="0"
                    value={formData.extraPersonFee === 0 ? '' : formData.extraPersonFee}
                    onChange={(e) => {
                      const next = Number(e.target.value) || 0
                      setFormData({
                        ...formData,
                        extraPersonFee: next,
                      })
                      if (fieldErrors.extraPersonFee) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          extraPersonFee: validateMoneyField(next, {
                            label: 'Extra adult fee',
                            min: 0,
                            allowZero: true,
                          }),
                        }))
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.extraPersonFee)}
                    aria-describedby={
                      fieldErrors.extraPersonFee
                        ? 'edit-room-extra-adult-error'
                        : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_ROOM_INPUT_CLASS,
                      Boolean(fieldErrors.extraPersonFee),
                    )}
                  />
                  <FieldError
                    id="edit-room-extra-adult-error"
                    message={fieldErrors.extraPersonFee}
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-room-extra-child"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Extra Child Fee (₱/night)
                  </label>
                  <input
                    id="edit-room-extra-child"
                    type="number"
                    min={0}
                    step="50"
                    placeholder="0"
                    value={formData.extraChildFee === 0 ? '' : formData.extraChildFee}
                    onChange={(e) => {
                      const next = Number(e.target.value) || 0
                      setFormData({
                        ...formData,
                        extraChildFee: next,
                      })
                      if (fieldErrors.extraChildFee) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          extraChildFee: validateMoneyField(next, {
                            label: 'Extra child fee',
                            min: 0,
                            allowZero: true,
                          }),
                        }))
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.extraChildFee)}
                    aria-describedby={
                      fieldErrors.extraChildFee
                        ? 'edit-room-extra-child-error'
                        : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_ROOM_INPUT_CLASS,
                      Boolean(fieldErrors.extraChildFee),
                    )}
                  />
                  <FieldError
                    id="edit-room-extra-child-error"
                    message={fieldErrors.extraChildFee}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-room-description"
                  className="block font-semibold text-stone-700 mb-1"
                >
                  Description
                </label>
                <textarea
                  id="edit-room-description"
                  rows={2}
                  maxLength={1000}
                  value={formData.description}
                  onChange={(e) => {
                    const next = e.target.value
                    setFormData({ ...formData, description: next })
                    if (fieldErrors.description) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        description: validateTextField(next, {
                          label: 'Description',
                          required: false,
                          maxLength: 1000,
                        }),
                      }))
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={
                    fieldErrors.description
                      ? 'edit-room-description-error'
                      : undefined
                  }
                  className={getFieldValidationClass(
                    `${EDIT_ROOM_INPUT_CLASS} resize-none`,
                    Boolean(fieldErrors.description),
                  )}
                />
                <FieldError
                  id="edit-room-description-error"
                  message={fieldErrors.description}
                />
              </div>

              {/* Amenities Section */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-semibold text-stone-700">
                    Resort Amenities ({formData.amenities.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsAmenityModalOpen(true)}
                    className="text-xs font-semibold text-amber-800 hover:text-amber-900 flex items-center gap-1 cursor-pointer transition hover:underline"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Manage Amenities
                  </button>
                </div>

                <div className="p-3 bg-stone-50 rounded-2xl border border-stone-200 space-y-2">
                  {formData.amenities.length === 0 ? (
                    <p className="text-stone-400 text-xs italic">
                      No amenities selected.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {formData.amenities.map((item) => (
                        <span
                          key={item}
                          className="px-2.5 py-1 bg-white border border-stone-200 text-stone-800 font-semibold text-[11px] rounded-lg shadow-2xs flex items-center gap-1"
                        >
                          <Check className="w-3 h-3 text-amber-800" />
                          {item}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between p-4 border-t border-stone-100 bg-white rounded-b-2xl shrink-0">
              <button
                type="button"
                disabled={deleting || loading}
                onClick={() => setShowDeleteConfirm(true)}
                className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer transition text-xs disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" /> Delete Room
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loading || deleting}
                  onClick={onClose}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium rounded-xl cursor-pointer transition text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    loading || deleting || !hasChanges || pendingUploads > 0
                  }
                  className="px-5 py-2 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded-xl shadow-md cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed text-xs"
                >
                  {loading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Reusable Confirm Modal for Saving Edits */}
      <ConfirmModal
        isOpen={showSaveConfirm}
        variant="amber"
        title={`Update Room ${room.roomNumber}?`}
        description={`Are you sure you want to save changes to "${formData.name}"?`}
        confirmText="Yes, Save Changes"
        cancelText="Cancel"
        isLoading={loading}
        onConfirm={handleSaveConfirm}
        onClose={() => setShowSaveConfirm(false)}
      />

      {/* Reusable Confirm Modal for Deletion */}
      <ConfirmModal
        isOpen={showDeleteConfirm}
        variant="danger"
        title={`Archive Room ${room.roomNumber}?`}
        description={`Are you sure you want to delete "${room.name}"? You can restore it later from the archived rooms list.`}
        confirmText="Yes, Delete"
        cancelText="Cancel"
        isLoading={deleting}
        onConfirm={handleDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
      />

      <AmenitySelectorModal
        isOpen={isAmenityModalOpen}
        onClose={() => setIsAmenityModalOpen(false)}
        selectedAmenities={formData.amenities}
        copyFromRooms={availableRooms}
        currentRoomId={room.id}
        onSave={(newAmenities) =>
          setFormData((prev) => ({
            ...prev,
            amenities: normalizeAmenitiesList(newAmenities),
          }))
        }
      />

      {selectedImagePreview && (
        <div
          className="fixed inset-0 bg-black/90 z-80 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={() => setSelectedImagePreview(null)}
        >
          <button
            onClick={() => setSelectedImagePreview(null)}
            className="absolute top-5 right-5 p-2 bg-white/10 hover:bg-white/20 text-white rounded-full transition cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={selectedImagePreview}
            alt="Fullscreen Preview"
            className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl border border-white/10"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  )
}
