import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  FileText,
  Loader2,
  Receipt,
  Upload,
} from 'lucide-react'
import type {
  PaymentProofMethod,
  PaymentScheduleOption,
  PublicPaymentProofItem,
} from '#/types'
import {
  computeOnlinePaymentOptionAmount,
  ONLINE_PROOF_METHODS,
  resolveAvailablePaymentOptions,
} from '#/lib/constants/rooms'
import { useCurrency } from '#/lib/currency'
import { formatPeso, getErrorMessage } from '#/lib/formatters'
import { useI18n } from '#/lib/i18n'
import {
  compressImageForUpload,
  IMAGE_UPLOAD_PRESETS,
} from '#/lib/image-compress'
import { validateReceiptFile, validateTextField } from '#/lib/validation'
import { submitPublicPaymentProof } from '#/server/payment-actions'
import {
  FieldError,
  getFieldValidationClass,
} from '#/components/common/FormFieldError'

interface PaymentProofUploadCardProps {
  bookingReference: string
  contact: string
  totalAmount: number
  amountPaid: number
  bookingStatus?: string
  existingProofs?: PublicPaymentProofItem[]
  onUploaded?: (proof: PublicPaymentProofItem) => void
}

const PROOF_STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
}

const EMPTY_PROOFS: PublicPaymentProofItem[] = []

export function PaymentProofUploadCard({
  bookingReference,
  contact,
  totalAmount,
  amountPaid,
  bookingStatus,
  existingProofs = EMPTY_PROOFS,
  onUploaded,
}: PaymentProofUploadCardProps) {
  const { isConverted, formatPrice } = useCurrency()
  const { t, formatStayDate } = useI18n()

  const fileInputId = useId()
  const refInputId = useId()
  const notesInputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const availableOptions = useMemo(
    () => resolveAvailablePaymentOptions(totalAmount, amountPaid),
    [totalAmount, amountPaid],
  )

  const [paymentOption, setPaymentOption] = useState<PaymentScheduleOption>(
    () => availableOptions[0] ?? 'DEPOSIT_50',
  )
  const [method, setMethod] = useState<PaymentProofMethod>('GCASH')
  const [referenceNo, setReferenceNo] = useState('')
  const [notes, setNotes] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [uploadedProofs, setUploadedProofs] = useState<
    PublicPaymentProofItem[]
  >([])

  const [fieldErrors, setFieldErrors] = useState<{
    file?: string | null
    referenceNo?: string | null
    notes?: string | null
  }>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    setUploadedProofs([])
  }, [bookingReference])

  const proofs = useMemo(() => {
    const seen = new Set<string>()
    const merged: PublicPaymentProofItem[] = []
    for (const item of [...uploadedProofs, ...existingProofs]) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      merged.push(item)
    }
    return merged
  }, [uploadedProofs, existingProofs])

  useEffect(() => {
    if (
      availableOptions.length > 0 &&
      !availableOptions.includes(paymentOption)
    ) {
      setPaymentOption(availableOptions[0])
    }
  }, [availableOptions, paymentOption])

  useEffect(() => {
    if (!selectedFile || !selectedFile.type.startsWith('image/')) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(selectedFile)
    setPreviewUrl(url)
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [selectedFile])

  const isTerminal =
    bookingStatus === 'CANCELLED' || bookingStatus === 'CHECKED_OUT'
  const canUpload = !isTerminal && availableOptions.length > 0

  if (!canUpload && proofs.length === 0) {
    return null
  }

  const amountToPay = computeOnlinePaymentOptionAmount(
    totalAmount,
    amountPaid,
    paymentOption,
  )

  const getMethodLabel = (val: string) => {
    switch (val) {
      case 'GCASH':
        return t.paymentProof.methodGCash
      case 'BANK_TRANSFER':
        return t.paymentProof.methodBankTransfer
      case 'QR_PH':
        return t.paymentProof.methodQrPh
      default:
        return val
    }
  }

  const getOptionTag = (opt: PaymentScheduleOption) => {
    switch (opt) {
      case 'DEPOSIT_50':
        return t.paymentProof.optionDeposit50Tag
      case 'FULL_100':
        return t.paymentProof.optionFull100Tag
      case 'BALANCE':
        return t.paymentProof.optionBalanceTag
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return t.paymentProof.statusApproved
      case 'REJECTED':
        return t.paymentProof.statusRejected
      default:
        return t.paymentProof.statusPending
    }
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    setSuccessMessage(null)
    setSubmitError(null)
    if (!file) {
      setSelectedFile(null)
      setFieldErrors((prev) => ({ ...prev, file: null }))
      return
    }
    const err = validateReceiptFile({
      size: file.size,
      type: file.type || '',
      name: file.name || 'receipt',
    })
    if (err) {
      setSelectedFile(null)
      setFieldErrors((prev) => ({ ...prev, file: err }))
      return
    }
    setSelectedFile(file)
    setFieldErrors((prev) => ({ ...prev, file: null }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canUpload) return

    const fileErr = selectedFile
      ? validateReceiptFile({
          size: selectedFile.size,
          type: selectedFile.type || '',
          name: selectedFile.name || 'receipt',
        })
      : t.paymentProof.fileRequired

    const refErr = validateTextField(referenceNo, {
      label: t.paymentProof.referenceNoLabel,
      required: false,
      maxLength: 80,
    })
    const notesErr = validateTextField(notes, {
      label: t.paymentProof.notesLabel,
      required: false,
      maxLength: 300,
    })

    if (fileErr || refErr || notesErr) {
      setFieldErrors({ file: fileErr, referenceNo: refErr, notes: notesErr })
      return
    }

    setIsSubmitting(true)
    setSubmitError(null)
    setSuccessMessage(null)

    try {
      const compressed = await compressImageForUpload(
        selectedFile!,
        IMAGE_UPLOAD_PRESETS.room.maxDimension,
        IMAGE_UPLOAD_PRESETS.room.quality,
      )
      const postCompressErr = validateReceiptFile({
        size: compressed.size,
        type: compressed.type || '',
        name: compressed.name || 'receipt',
      })
      if (postCompressErr) {
        setFieldErrors((prev) => ({ ...prev, file: postCompressErr }))
        setIsSubmitting(false)
        return
      }

      const formData = new FormData()
      formData.append('bookingReference', bookingReference)
      formData.append('contact', contact)
      formData.append('paymentOption', paymentOption)
      formData.append('method', method)
      if (referenceNo.trim()) formData.append('referenceNo', referenceNo.trim())
      if (notes.trim()) formData.append('notes', notes.trim())
      formData.append('file', compressed)

      const res = await submitPublicPaymentProof({ data: formData })
      const createdProof: PublicPaymentProofItem = res.proof
      setUploadedProofs((prev) => [createdProof, ...prev])
      onUploaded?.(createdProof)

      setSelectedFile(null)
      setReferenceNo('')
      setNotes('')
      setFieldErrors({})
      if (fileInputRef.current) fileInputRef.current.value = ''
      setSuccessMessage(t.paymentProof.uploadSuccess)
    } catch (err) {
      setSubmitError(
        getErrorMessage(err, 'Failed to upload payment receipt.'),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="rounded-2xl border border-[#e6e0d5] bg-[#faf8f4] p-5 sm:p-6 space-y-5 text-left">
      <div className="space-y-1">
        <p className="text-[11px] uppercase tracking-[0.2em] text-[#8c7a62]">
          {t.paymentProof.eyebrow}
        </p>
        <h3 className="font-serif text-lg sm:text-xl text-[#1c1a17]">
          {t.paymentProof.title}
        </h3>
        {canUpload && (
          <p className="text-xs text-[#6e655a] leading-relaxed">
            {t.paymentProof.subtitle}
          </p>
        )}
      </div>

      {canUpload && (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Payment schedule option */}
          <div className="space-y-2">
            <span className="block text-[11px] uppercase tracking-[0.16em] text-[#6e655a]">
              {t.paymentProof.scheduleLabel}
            </span>
            {availableOptions.length > 1 ? (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {availableOptions.map((opt) => {
                  const optAmount = computeOnlinePaymentOptionAmount(
                    totalAmount,
                    amountPaid,
                    opt,
                  )
                  const selected = paymentOption === opt
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setPaymentOption(opt)}
                      className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                        selected
                          ? 'border-[#1c1a17] bg-white shadow-xs ring-1 ring-[#1c1a17]'
                          : 'border-[#e0d9ce] bg-white/70 hover:border-[#b9ae9c]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#1c1a17]">
                          {opt === 'DEPOSIT_50'
                            ? t.paymentProof.deposit50Title
                            : t.paymentProof.full100Title}
                        </span>
                        <span className="text-xs font-semibold text-[#1c1a17] tabular-nums">
                          {formatPrice(optAmount)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#6e655a] leading-snug">
                        {opt === 'DEPOSIT_50'
                          ? t.paymentProof.deposit50Desc
                          : t.paymentProof.full100Desc}
                      </p>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-[#1c1a17] bg-white p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#1c1a17]">
                    {t.paymentProof.balanceTitle}
                  </p>
                  <p className="text-[11px] text-[#6e655a]">
                    {t.paymentProof.balanceDesc}
                  </p>
                </div>
                <span className="text-sm font-semibold text-[#1c1a17] tabular-nums">
                  {formatPrice(amountToPay)}
                </span>
              </div>
            )}
          </div>

          {/* Official amount banner */}
          <div className="rounded-xl bg-white border border-[#e6e0d5] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#6e655a]">
              {t.paymentProof.amountToPayLabel}
            </span>
            <div className="text-right">
              <span className="text-base font-semibold text-[#1c1a17] tabular-nums">
                {formatPrice(amountToPay)}
              </span>
              {isConverted && (
                <span className="block text-[11px] text-[#8c7a62]">
                  {formatPeso(amountToPay)} PHP
                </span>
              )}
            </div>
          </div>

          {/* Transfer method */}
          <div className="space-y-2">
            <span className="block text-[11px] uppercase tracking-[0.16em] text-[#6e655a]">
              {t.paymentProof.methodLabel}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {ONLINE_PROOF_METHODS.map((item) => {
                const active = method === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setMethod(item.value)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'border-[#1c1a17] bg-[#1c1a17] text-white'
                        : 'border-[#e0d9ce] bg-white text-[#1c1a17] hover:border-[#b9ae9c]'
                    }`}
                  >
                    {getMethodLabel(item.value)}
                  </button>
                )
              })}
            </div>
          </div>

          {/* File input */}
          <div>
            <label
              htmlFor={fileInputId}
              className="block text-[11px] uppercase tracking-[0.16em] text-[#6e655a] mb-1.5"
            >
              {t.paymentProof.receiptFileLabel}
            </label>
            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif,application/pdf"
              onChange={handleFileChange}
              aria-invalid={Boolean(fieldErrors.file)}
              className="sr-only"
            />
            <div
              className={`rounded-xl border border-dashed bg-white p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                fieldErrors.file ? 'border-rose-400' : 'border-[#d6cfc3]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={selectedFile?.name ?? 'Receipt preview'}
                    className="w-11 h-11 rounded-lg object-cover border border-[#e6e0d5] shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-lg bg-[#f4f0e8] text-[#8c7a62] flex items-center justify-center shrink-0">
                    {selectedFile?.type === 'application/pdf' ? (
                      <FileText className="w-5 h-5" />
                    ) : (
                      <Upload className="w-5 h-5" />
                    )}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#1c1a17] truncate">
                    {selectedFile
                      ? t.paymentProof.selectedFileLabel(selectedFile.name)
                      : t.paymentProof.receiptFileHint}
                  </p>
                </div>
              </div>
              <label
                htmlFor={fileInputId}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#d6cfc3] bg-[#faf8f4] text-xs font-medium text-[#1c1a17] hover:bg-white transition cursor-pointer shrink-0"
              >
                <Receipt className="w-3.5 h-3.5" />
                {selectedFile
                  ? t.paymentProof.changeFileBtn
                  : t.paymentProof.chooseFileBtn}
              </label>
            </div>
            <FieldError message={fieldErrors.file} />
          </div>

          {/* Reference & notes */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={refInputId}
                className="block text-[11px] uppercase tracking-[0.16em] text-[#6e655a] mb-1.5"
              >
                {t.paymentProof.referenceNoLabel}
              </label>
              <input
                id={refInputId}
                type="text"
                maxLength={80}
                value={referenceNo}
                onChange={(e) => {
                  setReferenceNo(e.target.value)
                  if (fieldErrors.referenceNo) {
                    setFieldErrors((prev) => ({ ...prev, referenceNo: null }))
                  }
                }}
                placeholder={t.paymentProof.referenceNoPlaceholder}
                aria-invalid={Boolean(fieldErrors.referenceNo)}
                className={getFieldValidationClass(
                  'w-full px-3.5 py-2.5 rounded-xl border border-[#e0d9ce] bg-white text-xs text-[#1c1a17] focus:outline-none focus:border-[#1c1a17]',
                  Boolean(fieldErrors.referenceNo),
                )}
              />
              <FieldError message={fieldErrors.referenceNo} />
            </div>
            <div>
              <label
                htmlFor={notesInputId}
                className="block text-[11px] uppercase tracking-[0.16em] text-[#6e655a] mb-1.5"
              >
                {t.paymentProof.notesLabel}
              </label>
              <input
                id={notesInputId}
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value)
                  if (fieldErrors.notes) {
                    setFieldErrors((prev) => ({ ...prev, notes: null }))
                  }
                }}
                placeholder={t.paymentProof.notesPlaceholder}
                aria-invalid={Boolean(fieldErrors.notes)}
                className={getFieldValidationClass(
                  'w-full px-3.5 py-2.5 rounded-xl border border-[#e0d9ce] bg-white text-xs text-[#1c1a17] focus:outline-none focus:border-[#1c1a17]',
                  Boolean(fieldErrors.notes),
                )}
              />
              <FieldError message={fieldErrors.notes} />
            </div>
          </div>

          {submitError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {submitError}
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{successMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 rounded-full bg-[#1c1a17] text-white text-xs uppercase tracking-[0.18em] font-medium hover:bg-[#312d28] transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {t.paymentProof.submitting}
              </>
            ) : (
              t.paymentProof.submitBtn
            )}
          </button>
        </form>
      )}

      {!canUpload && proofs.length > 0 && (
        <p className="text-xs text-[#6e655a]">{t.paymentProof.allSettledNote}</p>
      )}

      {/* Uploaded proof history */}
      {proofs.length > 0 && (
        <div className="pt-4 border-t border-[#e6e0d5] space-y-2.5">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#6e655a]">
            {t.paymentProof.submittedReceiptsTitle}
          </p>
          <div className="space-y-2">
            {proofs.map((proof) => (
              <div
                key={proof.id}
                className="rounded-xl border border-[#e6e0d5] bg-white px-3.5 py-2.5 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-medium text-[#1c1a17]">
                    <span className="tabular-nums">
                      {formatPrice(proof.amount)}
                    </span>
                    <span className="text-[#8c7a62]">·</span>
                    <span>{getMethodLabel(proof.method)}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#f4f0e8] text-[#6e655a]">
                      {getOptionTag(proof.paymentOption)}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-medium ${
                      PROOF_STATUS_BADGE[proof.status] ??
                      'bg-stone-100 text-stone-700 border-stone-200'
                    }`}
                  >
                    {getStatusLabel(proof.status)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6e655a]">
                  <span>
                    {proof.referenceNo ? `#${proof.referenceNo}` : '—'}
                  </span>
                  <span>{formatStayDate(proof.createdAt)}</span>
                </div>
                {proof.status === 'REJECTED' && proof.rejectionReason && (
                  <p className="text-[11px] text-rose-700">
                    {t.paymentProof.rejectionReasonPrefix} {proof.rejectionReason}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
