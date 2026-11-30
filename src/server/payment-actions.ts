import { createServerFn } from '@tanstack/react-start'
import { prisma } from '#/lib/prisma'
import { logActivity } from '#/lib/logger'
import { authSession } from '#/lib/auth-helpers'
import { requirePermission } from '#/lib/require-permission'
import { createNotification } from '#/server/notification-actions'
import { assertNoBookingOverlap } from '#/server/booking-actions'
import {
  computeOnlinePaymentOptionAmount,
  resolveAvailablePaymentOptions,
} from '#/lib/constants/rooms'
import { formatPeso } from '#/lib/formatters'
import { phonesMatch } from '#/lib/phone'
import { buildObjectKey, deleteR2Object, putR2Object } from '#/lib/r2'
import {
  resolveReceiptMimeType,
  validateMoneyField,
  validateReceiptFile,
  validateTextField,
} from '#/lib/validation'
import type {
  PaymentMethod,
  PaymentProofMethod,
  PaymentScheduleOption,
  PaymentStatus,
} from '#/types'

export interface RecordPaymentInput {
  bookingId: string
  amount: number
  method: PaymentMethod | string
  referenceNo?: string
  notes?: string
}

export function computePaymentStatus(
  amountPaid: number,
  totalAmount: number,
): PaymentStatus {
  if (amountPaid <= 0) return 'UNPAID'
  if (amountPaid >= totalAmount) return 'PAID'
  return 'PARTIAL'
}

export async function getBookingPaymentsHandler({
  data,
}: {
  data: { bookingId: string }
}) {
  await requirePermission('view:bookings')

  const paymentProofClient = (
    prisma as { paymentProof?: typeof prisma.paymentProof }
  ).paymentProof

  const [payments, rawProofs] = await Promise.all([
    prisma.payment.findMany({
      where: { bookingId: data.bookingId },
      orderBy: { paidAt: 'desc' },
      include: {
        receivedBy: {
          select: { name: true },
        },
      },
    }),
    paymentProofClient?.findMany
      ? paymentProofClient.findMany({
          where: { bookingId: data.bookingId },
          orderBy: { createdAt: 'desc' },
          include: {
            reviewedBy: {
              select: { name: true },
            },
          },
        })
      : Promise.resolve([]),
  ])

  return {
    success: true,
    payments: payments.map((p) => ({
      ...p,
      amount: Number(p.amount),
    })),
    proofs: rawProofs.map((proof) => ({
      ...proof,
      amount: Number(proof.amount),
      paymentOption: proof.paymentOption as PaymentScheduleOption,
    })),
  }
}

export function validateBookingId(data: { bookingId: string }) {
  return data
}

export const getBookingPayments = createServerFn({ method: 'GET' })
  .validator(validateBookingId)
  .handler(getBookingPaymentsHandler)

export async function recordPaymentHandler({
  data,
}: {
  data: RecordPaymentInput
}) {
  const admin = await requirePermission('update:bookings')

  if (!Number.isFinite(data.amount) || data.amount <= 0) {
    throw new Error('Payment amount must be greater than 0.')
  }

  const amountCents = Math.round(data.amount * 100)
  if (Math.abs(data.amount * 100 - amountCents) > 1e-6) {
    throw new Error('Payment amount cannot have more than 2 decimal places.')
  }
  const extraErr =
    validateMoneyField(data.amount, {
      label: 'Payment amount',
      allowZero: false,
    }) ||
    validateTextField(data.referenceNo, {
      label: 'Reference number',
      required: false,
      maxLength: 80,
    }) ||
    validateTextField(data.notes, {
      label: 'Payment notes',
      required: false,
      maxLength: 500,
    })
  if (extraErr) {
    throw new Error(extraErr)
  }

  const session = await authSession()

  const { booking, payment, newAmountPaid, newPaymentStatus } =
    await prisma.$transaction(
      async (tx) => {
        const foundBooking = await tx.booking.findUnique({
          where: { id: data.bookingId },
        })

        if (!foundBooking || foundBooking.deletedAt) {
          throw new Error('Booking not found.')
        }

        const totalCents = Math.round(Number(foundBooking.totalAmount) * 100)
        const existingPaidCents = Math.round(
          Number(foundBooking.amountPaid) * 100,
        )
        const nextPaidCents = existingPaidCents + amountCents
        const computedAmountPaid = nextPaidCents / 100
        const computedPaymentStatus = computePaymentStatus(
          nextPaidCents,
          totalCents,
        )

        const created = await tx.payment.create({
          data: {
            bookingId: data.bookingId,
            amount: amountCents / 100,
            method: data.method,
            referenceNo: data.referenceNo?.trim() || null,
            notes: data.notes?.trim() || null,
            receivedById: admin.id,
          },
          include: {
            receivedBy: { select: { name: true } },
          },
        })

        await tx.booking.update({
          where: { id: data.bookingId },
          data: {
            amountPaid: computedAmountPaid,
            paymentStatus: computedPaymentStatus,
            paymentMethod: data.method,
          },
        })

        return {
          booking: foundBooking,
          payment: created,
          newAmountPaid: computedAmountPaid,
          newPaymentStatus: computedPaymentStatus,
        }
      },
      { isolationLevel: 'Serializable' },
    )

  await logActivity({
    userId: admin.id,
    action: 'PAYMENT_RECORDED',
    description: `Recorded ${formatPeso(data.amount)} (${data.method}) for booking ${booking.bookingReference}`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  await createNotification({
    type: 'PAYMENT_RECORDED',
    title: `Payment Recorded: ${formatPeso(data.amount)}`,
    message: `${data.method} payment for ${booking.bookingReference}`,
    href: '/admin/bookings',
  })

  return {
    success: true,
    payment: {
      ...payment,
      amount: Number(payment.amount),
    },
    amountPaid: newAmountPaid,
    paymentStatus: newPaymentStatus,
  }
}

export function validateRecordPayment(data: RecordPaymentInput) {
  return data
}

export const recordPayment = createServerFn({ method: 'POST' })
  .validator(validateRecordPayment)
  .handler(recordPaymentHandler)

// --- 3. GUEST ONLINE PAYMENT RECEIPT UPLOAD ---
const ALLOWED_PROOF_METHOD_SET = new Set<PaymentProofMethod>([
  'GCASH',
  'BANK_TRANSFER',
  'QR_PH',
])

const ALLOWED_PAYMENT_OPTION_SET = new Set<PaymentScheduleOption>([
  'DEPOSIT_50',
  'FULL_100',
  'BALANCE',
])

export function validateSubmitPaymentProof(formData: FormData) {
  return formData
}

export async function submitPublicPaymentProofHandler({
  data,
}: {
  data: FormData
}) {
  if (!(data instanceof FormData)) {
    throw new Error('Invalid payment receipt submission.')
  }

  const bookingReference = String(data.get('bookingReference') ?? '')
    .trim()
    .toUpperCase()
  const contact = String(data.get('contact') ?? '').trim()
  const paymentOption = String(
    data.get('paymentOption') ?? 'DEPOSIT_50',
  ).trim() as PaymentScheduleOption
  const method = String(data.get('method') ?? '').trim() as PaymentProofMethod
  const referenceNo = String(data.get('referenceNo') ?? '').trim()
  const notes = String(data.get('notes') ?? '').trim()
  const file = data.get('file')

  if (!bookingReference || bookingReference.length < 3) {
    throw new Error('Booking reference is required.')
  }
  if (!contact || contact.length < 3) {
    throw new Error('Booking phone number or email is required.')
  }
  if (!ALLOWED_PAYMENT_OPTION_SET.has(paymentOption)) {
    throw new Error('Invalid payment schedule option.')
  }
  if (!ALLOWED_PROOF_METHOD_SET.has(method)) {
    throw new Error('Please choose GCash, Bank Transfer, or QR Ph.')
  }

  const refErr = validateTextField(referenceNo, {
    label: 'Reference number',
    required: false,
    maxLength: 80,
  })
  if (refErr) throw new Error(refErr)

  const notesErr = validateTextField(notes, {
    label: 'Notes',
    required: false,
    maxLength: 300,
  })
  if (notesErr) throw new Error(notesErr)

  if (
    !file ||
    typeof file === 'string' ||
    typeof (file as { arrayBuffer?: unknown }).arrayBuffer !== 'function'
  ) {
    throw new Error('Please attach a valid receipt image or PDF.')
  }

  const fileObj = file
  const fileName = fileObj.name || 'receipt'
  const fileErr = validateReceiptFile({
    size: fileObj.size,
    type: fileObj.type || '',
    name: fileName,
  })
  if (fileErr) throw new Error(fileErr)

  const booking = await prisma.booking.findFirst({
    where: {
      bookingReference: { equals: bookingReference, mode: 'insensitive' },
      deletedAt: null,
    },
    include: {
      guest: {
        select: {
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
        },
      },
      room: {
        select: {
          name: true,
          roomNumber: true,
        },
      },
    },
  })

  const matchesPhone = booking
    ? phonesMatch(booking.guest.phone, contact)
    : false
  const matchesEmail = Boolean(
    booking?.guest.email &&
      booking.guest.email.trim().toLowerCase() === contact.toLowerCase(),
  )
  if (!booking || (!matchesPhone && !matchesEmail)) {
    throw new Error('No booking matched that reference and phone/email.')
  }

  if (booking.status === 'CANCELLED' || booking.status === 'CHECKED_OUT') {
    throw new Error(
      'Payment receipts cannot be uploaded for cancelled or checked-out bookings.',
    )
  }

  const totalAmount = Number(booking.totalAmount)
  const amountPaid = Number(booking.amountPaid)
  const availableOptions = resolveAvailablePaymentOptions(
    totalAmount,
    amountPaid,
  )
  if (availableOptions.length === 0) {
    throw new Error('This booking is already fully paid.')
  }
  if (!availableOptions.includes(paymentOption)) {
    throw new Error(
      amountPaid > 0
        ? 'Only remaining balance payments can be submitted when a deposit has already been recorded.'
        : 'Please choose 50% Deposit or 100% Full Payment.',
    )
  }

  const pendingCount = await prisma.paymentProof.count({
    where: {
      bookingId: booking.id,
      status: 'PENDING',
    },
  })
  if (pendingCount >= 3) {
    throw new Error(
      'You already have 3 pending receipts awaiting verification for this booking.',
    )
  }

  const expectedAmount = computeOnlinePaymentOptionAmount(
    totalAmount,
    amountPaid,
    paymentOption,
  )
  const amountErr = validateMoneyField(expectedAmount, {
    label: 'Payment amount',
    allowZero: false,
  })
  if (amountErr) throw new Error(amountErr)

  const mimeType = resolveReceiptMimeType({
    type: fileObj.type || '',
    name: fileName,
  })
  const { objectKey } = buildObjectKey('bookings', fileName)
  const arrayBuffer = await fileObj.arrayBuffer()
  const bytes = new Uint8Array(arrayBuffer)

  const uploadedToR2 = await putR2Object({
    objectKey,
    body: bytes,
    mimeType,
    isPrivate: true,
  })

  if (!uploadedToR2 && process.env.NODE_ENV !== 'test') {
    throw new Error(
      'Private R2 storage must be configured to upload payment receipts.',
    )
  }

  let createdProof
  try {
    createdProof = await prisma.$transaction(
      async (tx) => {
        const freshBooking = await tx.booking.findUnique({
          where: { id: booking.id },
        })
        if (!freshBooking || freshBooking.deletedAt) {
          throw new Error('No booking matched that reference and phone/email.')
        }
        if (
          freshBooking.status === 'CANCELLED' ||
          freshBooking.status === 'CHECKED_OUT'
        ) {
          throw new Error(
            'Payment receipts cannot be uploaded for cancelled or checked-out bookings.',
          )
        }

        const freshTotalAmount = Number(freshBooking.totalAmount)
        const freshAmountPaid = Number(freshBooking.amountPaid)
        const freshOptions = resolveAvailablePaymentOptions(
          freshTotalAmount,
          freshAmountPaid,
        )
        if (freshOptions.length === 0) {
          throw new Error('This booking is already fully paid.')
        }
        if (!freshOptions.includes(paymentOption)) {
          throw new Error(
            freshAmountPaid > 0
              ? 'Only remaining balance payments can be submitted when a deposit has already been recorded.'
              : 'Please choose 50% Deposit or 100% Full Payment.',
          )
        }

        const freshPendingCount = await tx.paymentProof.count({
          where: {
            bookingId: booking.id,
            status: 'PENDING',
          },
        })
        if (freshPendingCount >= 3) {
          throw new Error(
            'You already have 3 pending receipts awaiting verification for this booking.',
          )
        }

        const authoritativeAmount = computeOnlinePaymentOptionAmount(
          freshTotalAmount,
          freshAmountPaid,
          paymentOption,
        )
        const freshAmountErr = validateMoneyField(authoritativeAmount, {
          label: 'Payment amount',
          allowZero: false,
        })
        if (freshAmountErr) throw new Error(freshAmountErr)

        const media = await tx.media.upsert({
          where: { objectKey },
          create: {
            objectKey,
            thumbnailKey: null,
            bucket: 'private',
            mimeType,
            sizeBytes: fileObj.size || bytes.byteLength,
            status: 'READY',
          },
          update: {
            mimeType,
            sizeBytes: fileObj.size || bytes.byteLength,
            status: 'READY',
            deletedAt: null,
          },
        })

        await tx.bookingMedia.create({
          data: {
            bookingId: booking.id,
            mediaId: media.id,
            category: 'RECEIPT',
            notes: referenceNo || notes || null,
          },
        })

        return tx.paymentProof.create({
          data: {
            bookingId: booking.id,
            mediaId: media.id,
            objectKey,
            amount: authoritativeAmount,
            paymentOption,
            method,
            referenceNo: referenceNo || null,
            notes: notes || null,
            status: 'PENDING',
          },
        })
      },
      { isolationLevel: 'Serializable' },
    )
  } catch (err) {
    if (uploadedToR2) {
      await deleteR2Object({ objectKey, isPrivate: true }).catch(() => undefined)
    }
    throw err
  }

  const recordedAmount = Number(createdProof.amount)

  await createNotification({
    type: 'PAYMENT_PROOF_SUBMITTED',
    title: 'Payment receipt uploaded',
    message: `${booking.guest.firstName} ${booking.guest.lastName} submitted a ${formatPeso(recordedAmount)} ${method} receipt for ${booking.bookingReference}.`,
    href: '/admin/bookings',
  })

  return {
    success: true,
    proof: {
      id: createdProof.id,
      amount: Number(createdProof.amount),
      paymentOption: createdProof.paymentOption as PaymentScheduleOption,
      method: createdProof.method,
      referenceNo: createdProof.referenceNo,
      notes: createdProof.notes,
      status: createdProof.status,
      rejectionReason: createdProof.rejectionReason,
      createdAt: createdProof.createdAt,
    },
  }
}

export const submitPublicPaymentProof = createServerFn({ method: 'POST' })
  .validator(validateSubmitPaymentProof)
  .handler(submitPublicPaymentProofHandler)

// --- 4. ADMIN PAYMENT RECEIPT VERIFICATION ---
export interface ReviewPaymentProofInput {
  proofId: string
  decision: 'APPROVE' | 'REJECT'
  verifiedAmount?: number
  confirmBooking?: boolean
  rejectionReason?: string
}

export function validateReviewPaymentProof(data: ReviewPaymentProofInput) {
  return data
}

export async function reviewPaymentProofHandler({
  data,
}: {
  data: ReviewPaymentProofInput
}) {
  await requirePermission('update:bookings')

  const session = await authSession()
  const proofId = data.proofId.trim()
  if (!proofId) {
    throw new Error('Payment receipt ID is required.')
  }

  const decision = data.decision as string
  if (decision !== 'APPROVE' && decision !== 'REJECT') {
    throw new Error('Invalid review decision.')
  }

  if (data.decision === 'APPROVE' && data.verifiedAmount !== undefined) {
    const amountErr = validateMoneyField(data.verifiedAmount, {
      label: 'Verified amount',
      allowZero: false,
    })
    if (amountErr) throw new Error(amountErr)
  }

  if (data.decision === 'REJECT') {
    const reasonErr = validateTextField(data.rejectionReason, {
      label: 'Rejection reason',
      required: true,
      minLength: 2,
      maxLength: 300,
    })
    if (reasonErr) throw new Error(reasonErr)
  }

  const result = await prisma.$transaction(
    async (tx) => {
      const proof = await tx.paymentProof.findUnique({
        where: { id: proofId },
        include: {
          booking: {
            include: {
              guest: {
                select: { firstName: true, lastName: true },
              },
              room: {
                select: {
                  id: true,
                  roomNumber: true,
                  name: true,
                  type: true,
                },
              },
            },
          },
        },
      })

      if (!proof || proof.booking.deletedAt) {
        throw new Error('Payment receipt not found.')
      }

      if (proof.status !== 'PENDING') {
        throw new Error('This payment receipt has already been reviewed.')
      }

      if (
        data.decision === 'APPROVE' &&
        (proof.booking.status === 'CANCELLED' ||
          proof.booking.status === 'CHECKED_OUT')
      ) {
        throw new Error(
          `Cannot approve a payment receipt for a ${proof.booking.status === 'CANCELLED' ? 'cancelled' : 'checked-out'} booking.`,
        )
      }

      const reviewedAt = new Date()

      if (data.decision === 'REJECT') {
        const rejectionReason = data.rejectionReason!.trim()
        const updatedProof = await tx.paymentProof.update({
          where: { id: proof.id },
          data: {
            status: 'REJECTED',
            rejectionReason,
            reviewedById: session.user.id,
            reviewedAt,
          },
          include: {
            reviewedBy: { select: { name: true } },
          },
        })

        return {
          proof: updatedProof,
          booking: proof.booking,
          payment: null,
          amountPaid: Number(proof.booking.amountPaid),
          paymentStatus: proof.booking.paymentStatus,
          bookingConfirmed: false,
          finalAmount: Number(proof.amount),
        }
      }

      const finalAmount =
        data.verifiedAmount !== undefined
          ? data.verifiedAmount
          : Number(proof.amount)
      const amountErr = validateMoneyField(finalAmount, {
        label: 'Verified amount',
        allowZero: false,
      })
      if (amountErr) throw new Error(amountErr)

      const payment = await tx.payment.create({
        data: {
          bookingId: proof.bookingId,
          amount: finalAmount,
          method: proof.method,
          referenceNo: proof.referenceNo || null,
          notes: proof.notes || `Verified online ${proof.method} receipt`,
          receivedById: session.user.id,
        },
        include: {
          receivedBy: { select: { name: true } },
        },
      })

      const newAmountPaid = Number(proof.booking.amountPaid) + finalAmount
      const newPaymentStatus = computePaymentStatus(
        newAmountPaid,
        Number(proof.booking.totalAmount),
      )

      let bookingConfirmed = false
      if (data.confirmBooking && proof.booking.status === 'PENDING') {
        await assertNoBookingOverlap(tx, {
          targetRoom: proof.booking.room,
          checkInDate: new Date(proof.booking.checkIn),
          checkOutDate: new Date(proof.booking.checkOut),
          excludeBookingId: proof.booking.id,
          actionPrefix: 'Cannot confirm booking',
        })
        bookingConfirmed = true
      }

      await tx.booking.update({
        where: { id: proof.bookingId },
        data: {
          amountPaid: newAmountPaid,
          paymentStatus: newPaymentStatus,
          paymentMethod: proof.method,
          ...(bookingConfirmed ? { status: 'CONFIRMED' } : {}),
        },
      })

      const updatedProof = await tx.paymentProof.update({
        where: { id: proof.id },
        data: {
          status: 'APPROVED',
          amount: finalAmount,
          approvedPaymentId: payment.id,
          reviewedById: session.user.id,
          reviewedAt,
        },
        include: {
          reviewedBy: { select: { name: true } },
        },
      })

      return {
        proof: updatedProof,
        booking: proof.booking,
        payment,
        amountPaid: newAmountPaid,
        paymentStatus: newPaymentStatus,
        bookingConfirmed,
        finalAmount,
      }
    },
    { isolationLevel: 'Serializable' },
  )

  await logActivity({
    userId: session.user.id,
    action:
      data.decision === 'APPROVE'
        ? 'PAYMENT_PROOF_APPROVED'
        : 'PAYMENT_PROOF_REJECTED',
    description:
      data.decision === 'APPROVE'
        ? `Approved ${formatPeso(result.finalAmount)} (${result.proof.method}) receipt for booking ${result.booking.bookingReference}${result.bookingConfirmed ? ' and confirmed booking' : ''}`
        : `Rejected ${result.proof.method} receipt for booking ${result.booking.bookingReference}: ${result.proof.rejectionReason}`,
    ipAddress: session.session.ipAddress ?? undefined,
    userAgent: session.session.userAgent ?? undefined,
  })

  return {
    success: true,
    proof: {
      ...result.proof,
      amount: Number(result.proof.amount),
      paymentOption: result.proof.paymentOption as PaymentScheduleOption,
    },
    payment: result.payment
      ? {
          ...result.payment,
          amount: Number(result.payment.amount),
        }
      : null,
    amountPaid: result.amountPaid,
    paymentStatus: result.paymentStatus,
    bookingConfirmed: result.bookingConfirmed,
  }
}

export const reviewPaymentProof = createServerFn({ method: 'POST' })
  .validator(validateReviewPaymentProof)
  .handler(reviewPaymentProofHandler)
