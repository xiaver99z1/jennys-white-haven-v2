import { useState, useEffect, useMemo } from 'react'
import { updateGuest, deleteGuest } from '#/server/guest-actions'
import { X, UserCheck, Trash2 } from 'lucide-react'
import { GUEST_ID_TYPES, DEFAULT_NATIONALITY } from '#/lib/constants/rooms'
import { normalizePhoneForStorage } from '#/lib/phone'
import type { GuestIdType, GuestItem } from '#/types'
import { ConfirmModal } from '#/components/common/ConfirmModal'
import { FieldError, getFieldValidationClass } from '#/components/common/FormFieldError'
import { PhoneNumberInput } from '#/components/common/PhoneNumberInput'
import {
  hasFieldErrors,
  validateEmailField,
  validateGovernmentIdFields,
  validateNationalityField,
  validatePersonName,
  validatePersonNameLive,
  validatePhoneField,
  validateTextField,
} from '#/lib/validation'

export type { GuestItem }

interface EditGuestModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => Promise<void> | void
  onSaveStart: (guestId: string) => void
  onDeleteStart: (guestId: string) => void
  guest: GuestItem | null
}

type EditGuestFieldErrors = Partial<
  Record<
    | 'firstName'
    | 'lastName'
    | 'phone'
    | 'email'
    | 'nationality'
    | 'idType'
    | 'idNumber'
    | 'specialNotes',
    string | null
  >
>

const EDIT_GUEST_INPUT_CLASS =
  'w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 text-stone-800'

const getInitialFormData = (guest: EditGuestModalProps['guest']) => ({
  firstName: guest?.firstName ?? '',
  lastName: guest?.lastName ?? '',
  email: guest?.email ?? '',
  phone: normalizePhoneForStorage(guest?.phone),
  idType: (guest?.idType ?? '') as GuestIdType | '',
  idNumber: guest?.idNumber ?? '',
  nationality: guest?.nationality ?? DEFAULT_NATIONALITY,
  specialNotes: guest?.specialNotes ?? '',
})

export function EditGuestModal({
  isOpen,
  onClose,
  onSuccess,
  onSaveStart,
  onDeleteStart,
  guest,
}: EditGuestModalProps) {
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<EditGuestFieldErrors>({})
  const [showSaveConfirm, setShowSaveConfirm] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const [formData, setFormData] = useState(() => getInitialFormData(guest))

  useEffect(() => {
    if (guest) {
      setFormData(getInitialFormData(guest))
      setError(null)
      setFieldErrors({})
      setShowSaveConfirm(false)
      setShowDeleteConfirm(false)
    }
  }, [guest])

  const hasChanges = useMemo(() => {
    if (!guest) return false

    const initial = getInitialFormData(guest)

    if (formData.firstName !== initial.firstName) return true
    if (formData.lastName !== initial.lastName) return true
    if (formData.email !== initial.email) return true
    if (formData.phone !== initial.phone) return true
    if (formData.idType !== initial.idType) return true
    if (formData.idNumber !== initial.idNumber) return true
    if (formData.nationality !== initial.nationality) return true
    if (formData.specialNotes !== initial.specialNotes) return true

    return false
  }, [formData, guest])

  if (!isOpen || !guest) return null

  const validateAllFields = (): EditGuestFieldErrors => {
    const idErrs = validateGovernmentIdFields(formData.idType, formData.idNumber)
    return {
      firstName: validatePersonName(formData.firstName, { label: 'First name' }),
      lastName: validatePersonName(formData.lastName, { label: 'Last name' }),
      phone: validatePhoneField(formData.phone, { required: true }),
      email: validateEmailField(formData.email, { required: false }),
      nationality: validateNationalityField(formData.nationality),
      idType: idErrs.idType,
      idNumber: idErrs.idNumber,
      specialNotes: validateTextField(formData.specialNotes, {
        label: 'Special notes',
        required: false,
        maxLength: 1000,
      }),
    }
  }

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

    onSaveStart(guest.id)
    setShowSaveConfirm(false)
    onClose()

    try {
      await updateGuest({
        data: {
          id: guest.id,
          firstName: formData.firstName,
          lastName: formData.lastName,
          email: formData.email,
          phone: formData.phone,
          idType: formData.idType,
          idNumber: formData.idNumber,
          nationality: formData.nationality,
          specialNotes: formData.specialNotes,
        },
      })
      await onSuccess()
    } catch (err: any) {
      console.error('Failed to update guest:', err)
      setError(err.message || 'Failed to update guest.')
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteConfirm = async () => {
    setDeleting(true)
    setError(null)

    onDeleteStart(guest.id)
    setShowDeleteConfirm(false)
    onClose()

    try {
      await deleteGuest({ data: { id: guest.id } })
      await onSuccess()
    } catch (err: any) {
      console.error('Failed to delete guest:', err)
      setError(err.message || 'Failed to delete guest.')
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
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Edit Guest {guest.firstName} {guest.lastName}
                </h3>
                <p className="text-xs text-stone-500">
                  Update guest contact info, identification, or special notes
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

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="edit-guest-first-name"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    First Name
                  </label>
                  <input
                    id="edit-guest-first-name"
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => {
                      const next = e.target.value
                      setFormData({ ...formData, firstName: next })
                      setFieldErrors((prev) => ({
                        ...prev,
                        firstName: validatePersonNameLive(next, prev.firstName, {
                          label: 'First name',
                        }),
                      }))
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        firstName: validatePersonName(formData.firstName, {
                          label: 'First name',
                        }),
                      }))
                    }
                    aria-invalid={Boolean(fieldErrors.firstName)}
                    aria-describedby={
                      fieldErrors.firstName
                        ? 'edit-guest-first-name-error'
                        : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_GUEST_INPUT_CLASS,
                      Boolean(fieldErrors.firstName),
                    )}
                  />
                  <FieldError
                    id="edit-guest-first-name-error"
                    message={fieldErrors.firstName}
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-guest-last-name"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Last Name
                  </label>
                  <input
                    id="edit-guest-last-name"
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => {
                      const next = e.target.value
                      setFormData({ ...formData, lastName: next })
                      setFieldErrors((prev) => ({
                        ...prev,
                        lastName: validatePersonNameLive(next, prev.lastName, {
                          label: 'Last name',
                        }),
                      }))
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        lastName: validatePersonName(formData.lastName, {
                          label: 'Last name',
                        }),
                      }))
                    }
                    aria-invalid={Boolean(fieldErrors.lastName)}
                    aria-describedby={
                      fieldErrors.lastName
                        ? 'edit-guest-last-name-error'
                        : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_GUEST_INPUT_CLASS,
                      Boolean(fieldErrors.lastName),
                    )}
                  />
                  <FieldError
                    id="edit-guest-last-name-error"
                    message={fieldErrors.lastName}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="edit-guest-phone"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Phone Number
                  </label>
                  <PhoneNumberInput
                    id="edit-guest-phone"
                    required
                    size="sm"
                    variant="admin"
                    invalid={Boolean(fieldErrors.phone)}
                    ariaDescribedBy={
                      fieldErrors.phone ? 'edit-guest-phone-error' : undefined
                    }
                    value={formData.phone}
                    onChange={(phone) => {
                      setFormData({ ...formData, phone })
                      if (fieldErrors.phone) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          phone: validatePhoneField(phone, { required: true }),
                        }))
                      }
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        phone: validatePhoneField(formData.phone, {
                          required: true,
                        }),
                      }))
                    }
                  />
                  <FieldError
                    id="edit-guest-phone-error"
                    message={fieldErrors.phone}
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-guest-email"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Email Address (Optional)
                  </label>
                  <input
                    id="edit-guest-email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => {
                      const next = e.target.value
                      setFormData({ ...formData, email: next })
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          email: validateEmailField(next, { required: false }),
                        }))
                      }
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        email: validateEmailField(formData.email, {
                          required: false,
                        }),
                      }))
                    }
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={
                      fieldErrors.email ? 'edit-guest-email-error' : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_GUEST_INPUT_CLASS,
                      Boolean(fieldErrors.email),
                    )}
                  />
                  <FieldError
                    id="edit-guest-email-error"
                    message={fieldErrors.email}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="edit-guest-nationality"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Nationality
                  </label>
                  <input
                    id="edit-guest-nationality"
                    type="text"
                    value={formData.nationality}
                    onChange={(e) => {
                      const next = e.target.value
                      setFormData({ ...formData, nationality: next })
                      if (fieldErrors.nationality || /\p{N}/u.test(next)) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          nationality: validateNationalityField(next),
                        }))
                      }
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        nationality: validateNationalityField(
                          formData.nationality,
                        ),
                      }))
                    }
                    aria-invalid={Boolean(fieldErrors.nationality)}
                    aria-describedby={
                      fieldErrors.nationality
                        ? 'edit-guest-nationality-error'
                        : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_GUEST_INPUT_CLASS,
                      Boolean(fieldErrors.nationality),
                    )}
                  />
                  <FieldError
                    id="edit-guest-nationality-error"
                    message={fieldErrors.nationality}
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-guest-id-type"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    ID Type
                  </label>
                  <select
                    id="edit-guest-id-type"
                    value={formData.idType}
                    onChange={(e) => {
                      const nextType = e.target.value as GuestIdType | ''
                      setFormData({
                        ...formData,
                        idType: nextType,
                      })
                      if (fieldErrors.idType || fieldErrors.idNumber) {
                        const idErrs = validateGovernmentIdFields(
                          nextType,
                          formData.idNumber,
                        )
                        setFieldErrors((prev) => ({
                          ...prev,
                          idType: idErrs.idType,
                          idNumber: idErrs.idNumber,
                        }))
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.idType)}
                    aria-describedby={
                      fieldErrors.idType
                        ? 'edit-guest-id-type-error'
                        : undefined
                    }
                    className={getFieldValidationClass(
                      `${EDIT_GUEST_INPUT_CLASS} bg-white`,
                      Boolean(fieldErrors.idType),
                    )}
                  >
                    <option value="">None</option>
                    {GUEST_ID_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                  <FieldError
                    id="edit-guest-id-type-error"
                    message={fieldErrors.idType}
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-guest-id-number"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    ID Number
                  </label>
                  <input
                    id="edit-guest-id-number"
                    type="text"
                    value={formData.idNumber}
                    onChange={(e) => {
                      const next = e.target.value
                      setFormData({ ...formData, idNumber: next })
                      if (fieldErrors.idNumber || fieldErrors.idType) {
                        const idErrs = validateGovernmentIdFields(
                          formData.idType,
                          next,
                        )
                        setFieldErrors((prev) => ({
                          ...prev,
                          idType: idErrs.idType,
                          idNumber: idErrs.idNumber,
                        }))
                      }
                    }}
                    onBlur={() => {
                      const idErrs = validateGovernmentIdFields(
                        formData.idType,
                        formData.idNumber,
                      )
                      setFieldErrors((prev) => ({
                        ...prev,
                        idType: idErrs.idType,
                        idNumber: idErrs.idNumber,
                      }))
                    }}
                    aria-invalid={Boolean(fieldErrors.idNumber)}
                    aria-describedby={
                      fieldErrors.idNumber
                        ? 'edit-guest-id-number-error'
                        : undefined
                    }
                    className={getFieldValidationClass(
                      EDIT_GUEST_INPUT_CLASS,
                      Boolean(fieldErrors.idNumber),
                    )}
                  />
                  <FieldError
                    id="edit-guest-id-number-error"
                    message={fieldErrors.idNumber}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-guest-notes"
                  className="block font-semibold text-stone-700 mb-1"
                >
                  Special Notes / VIP Preferences
                </label>
                <textarea
                  id="edit-guest-notes"
                  rows={3}
                  maxLength={1000}
                  value={formData.specialNotes}
                  onChange={(e) => {
                    const next = e.target.value
                    setFormData({ ...formData, specialNotes: next })
                    if (fieldErrors.specialNotes) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        specialNotes: validateTextField(next, {
                          label: 'Special notes',
                          required: false,
                          maxLength: 1000,
                        }),
                      }))
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.specialNotes)}
                  aria-describedby={
                    fieldErrors.specialNotes
                      ? 'edit-guest-notes-error'
                      : undefined
                  }
                  className={getFieldValidationClass(
                    `${EDIT_GUEST_INPUT_CLASS} resize-none`,
                    Boolean(fieldErrors.specialNotes),
                  )}
                />
                <FieldError
                  id="edit-guest-notes-error"
                  message={fieldErrors.specialNotes}
                />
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
                <Trash2 className="w-4 h-4" /> Delete Guest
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
                  disabled={loading || deleting || !hasChanges}
                  className="px-5 py-2 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded-xl shadow-md cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed text-xs"
                >
                  {loading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <ConfirmModal
        isOpen={showSaveConfirm}
        variant="amber"
        title={`Update Guest ${guest.firstName} ${guest.lastName}?`}
        description={`Are you sure you want to save changes to "${formData.firstName} ${formData.lastName}"?`}
        confirmText="Yes, Save Changes"
        cancelText="Cancel"
        isLoading={loading}
        onConfirm={handleSaveConfirm}
        onClose={() => setShowSaveConfirm(false)}
      />

      <ConfirmModal
        isOpen={showDeleteConfirm}
        variant="danger"
        title={`Archive Guest ${guest.firstName} ${guest.lastName}?`}
        description={`Are you sure you want to archive "${guest.firstName} ${guest.lastName}"? You can restore this guest later from the archived guests list.`}
        confirmText="Yes, Delete"
        cancelText="Cancel"
        isLoading={deleting}
        onConfirm={handleDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
      />
    </>
  )
}
