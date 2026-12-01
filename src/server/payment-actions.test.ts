import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  computePaymentStatus,
  getBookingPaymentsHandler,
  recordPaymentHandler,
  reviewPaymentProofHandler,
  submitPublicPaymentProofHandler,
  validateBookingId,
  validateRecordPayment,
} from './payment-actions'

const {
  mockAuthSession,
  mockRequirePermission,
  mockLogActivity,
  mockCreateNotification,
  mockPutR2Object,
  mockDeleteR2Object,
  mockAssertNoBookingOverlap,
  mockPaymentFindMany,
  mockBookingFindUnique,
  mockBookingFindFirst,
  mockTransaction,
  mockPaymentCreate,
  mockBookingUpdate,
  mockMediaUpsert,
  mockBookingMediaCreate,
  mockPaymentProofCount,
  mockPaymentProofFindMany,
  mockPaymentProofFindUnique,
  mockPaymentProofCreate,
  mockPaymentProofUpdate,
} = vi.hoisted(() => ({
  mockAuthSession: vi.fn(),
  mockRequirePermission: vi.fn(),
  mockLogActivity: vi.fn(),
  mockCreateNotification: vi.fn(),
  mockPutR2Object: vi.fn(),
  mockDeleteR2Object: vi.fn(),
  mockAssertNoBookingOverlap: vi.fn(),
  mockPaymentFindMany: vi.fn(),
  mockBookingFindUnique: vi.fn(),
  mockBookingFindFirst: vi.fn(),
  mockTransaction: vi.fn(),
  mockPaymentCreate: vi.fn(),
  mockBookingUpdate: vi.fn(),
  mockMediaUpsert: vi.fn(),
  mockBookingMediaCreate: vi.fn(),
  mockPaymentProofCount: vi.fn(),
  mockPaymentProofFindMany: vi.fn(),
  mockPaymentProofFindUnique: vi.fn(),
  mockPaymentProofCreate: vi.fn(),
  mockPaymentProofUpdate: vi.fn(),
}))

vi.mock('#/lib/auth-helpers', () => ({
  authSession: mockAuthSession,
}))

vi.mock('#/lib/require-permission', () => ({
  requirePermission: mockRequirePermission,
}))

vi.mock('#/lib/logger', () => ({
  logActivity: mockLogActivity,
}))

vi.mock('#/server/notification-actions', () => ({
  createNotification: mockCreateNotification,
}))

vi.mock('#/lib/r2', () => ({
  buildObjectKey: vi.fn(
    (scope: string, filename: string) => ({
      objectKey: `private/${scope}/test-${filename}`,
      thumbnailKey: null,
    }),
  ),
  putR2Object: mockPutR2Object,
  deleteR2Object: mockDeleteR2Object,
}))

vi.mock('#/server/booking-actions', () => ({
  assertNoBookingOverlap: mockAssertNoBookingOverlap,
}))

vi.mock('#/lib/prisma', () => ({
  prisma: {
    payment: {
      findMany: mockPaymentFindMany,
      create: mockPaymentCreate,
    },
    booking: {
      findUnique: mockBookingFindUnique,
      findFirst: mockBookingFindFirst,
      update: mockBookingUpdate,
    },
    media: {
      upsert: mockMediaUpsert,
    },
    bookingMedia: {
      create: mockBookingMediaCreate,
    },
    paymentProof: {
      count: mockPaymentProofCount,
      findMany: mockPaymentProofFindMany,
      findUnique: mockPaymentProofFindUnique,
      create: mockPaymentProofCreate,
      update: mockPaymentProofUpdate,
    },
    $transaction: mockTransaction,
  },
}))

describe('payment-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequirePermission.mockResolvedValue({ id: 'u1', role: 'owner' })
    mockAuthSession.mockResolvedValue({
      user: { id: 'u1', role: 'owner' },
      session: { ipAddress: '127.0.0.1', userAgent: 'Vitest' },
    })
    mockPaymentProofFindMany.mockResolvedValue([])
    mockPutR2Object.mockResolvedValue(true)
    mockDeleteR2Object.mockResolvedValue(true)
    mockAssertNoBookingOverlap.mockResolvedValue(undefined)
    mockTransaction.mockImplementation(async (cb) =>
      cb({
        payment: { create: mockPaymentCreate },
        booking: {
          findUnique: mockBookingFindUnique,
          update: mockBookingUpdate,
        },
        media: { upsert: mockMediaUpsert },
        bookingMedia: { create: mockBookingMediaCreate },
        paymentProof: {
          count: mockPaymentProofCount,
          findUnique: mockPaymentProofFindUnique,
          create: mockPaymentProofCreate,
          update: mockPaymentProofUpdate,
        },
      }),
    )
  })

  it('computes payment status accurately and validates inputs', () => {
    expect(validateBookingId({ bookingId: 'b1' })).toEqual({ bookingId: 'b1' })
    expect(
      validateRecordPayment({ bookingId: 'b1', amount: 100, method: 'CASH' }),
    ).toEqual({ bookingId: 'b1', amount: 100, method: 'CASH' })
    expect(computePaymentStatus(0, 2500)).toBe('UNPAID')
    expect(computePaymentStatus(1000, 2500)).toBe('PARTIAL')
    expect(computePaymentStatus(2500, 2500)).toBe('PAID')
    expect(computePaymentStatus(3000, 2500)).toBe('PAID')
  })

  it('fetches and serializes booking payments', async () => {
    mockPaymentFindMany.mockResolvedValue([
      {
        id: 'p1',
        bookingId: 'b1',
        amount: '1500.00',
        method: 'GCASH',
        referenceNo: 'REF-1',
        notes: 'Deposit',
        paidAt: new Date('2026-11-12T00:00:00Z'),
        receivedBy: { name: 'Admin' },
      },
    ])

    const res = await getBookingPaymentsHandler({ data: { bookingId: 'b1' } })
    expect(res.success).toBe(true)
    expect(res.payments[0].amount).toBe(1500)
    expect(mockRequirePermission).toHaveBeenCalledWith('view:bookings')
  })

  it('rejects invalid payment amounts or missing bookings', async () => {
    await expect(
      recordPaymentHandler({
        data: { bookingId: 'b1', amount: 0, method: 'CASH' },
      }),
    ).rejects.toThrow('Payment amount must be greater than 0.')

    await expect(
      recordPaymentHandler({
        data: { bookingId: 'b1', amount: 10.123, method: 'CASH' },
      }),
    ).rejects.toThrow('Payment amount cannot have more than 2 decimal places.')

    mockBookingFindUnique.mockResolvedValue(null)
    await expect(
      recordPaymentHandler({
        data: { bookingId: 'missing', amount: 500, method: 'CASH' },
      }),
    ).rejects.toThrow('Booking not found.')

    mockBookingFindUnique.mockResolvedValue({
      id: 'b1',
      deletedAt: new Date(),
    })
    await expect(
      recordPaymentHandler({
        data: { bookingId: 'b1', amount: 500, method: 'CASH' },
      }),
    ).rejects.toThrow('Booking not found.')
  })

  it('records payment in transaction, updates booking totals, and logs activity', async () => {
    mockBookingFindUnique.mockResolvedValue({
      id: 'b1',
      bookingReference: 'JWH-001',
      totalAmount: '2500',
      amountPaid: '500',
      deletedAt: null,
    })
    mockPaymentCreate.mockResolvedValue({
      id: 'p2',
      bookingId: 'b1',
      amount: '2000',
      method: 'CASH',
      referenceNo: null,
      notes: null,
      paidAt: new Date(),
      receivedBy: { name: 'Owner' },
    })

    const res = await recordPaymentHandler({
      data: {
        bookingId: 'b1',
        amount: 2000,
        method: 'CASH',
        referenceNo: 'REF-1',
      },
    })

    expect(res.success).toBe(true)
    expect(res.amountPaid).toBe(2500)
    expect(res.paymentStatus).toBe('PAID')
    expect(mockBookingUpdate).toHaveBeenCalledWith({
      where: { id: 'b1' },
      data: {
        amountPaid: 2500,
        paymentStatus: 'PAID',
        paymentMethod: 'CASH',
      },
    })
    expect(mockLogActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        action: 'PAYMENT_RECORDED',
        description: expect.stringContaining('JWH-001'),
      }),
    )

    mockAuthSession.mockResolvedValueOnce({
      user: { id: 'u1', role: 'owner' },
      session: { ipAddress: null, userAgent: null },
    })
    await recordPaymentHandler({
      data: {
        bookingId: 'b1',
        amount: 100,
        method: 'CASH',
      },
    })
  })

  it('validates and uploads a 50% deposit payment proof into private storage', async () => {
    mockBookingFindFirst.mockResolvedValue({
      id: 'b1',
      bookingReference: 'JWH-1234',
      status: 'PENDING',
      totalAmount: '5000',
      amountPaid: '0',
      deletedAt: null,
      guest: {
        firstName: 'Maria',
        lastName: 'Santos',
        phone: '639171234567',
        email: 'maria@example.com',
      },
      room: { name: 'Ocean Suite', roomNumber: '101' },
    })
    mockBookingFindUnique.mockResolvedValue({
      id: 'b1',
      status: 'PENDING',
      totalAmount: '5000',
      amountPaid: '0',
      deletedAt: null,
    })
    mockPaymentProofCount.mockResolvedValue(0)
    mockMediaUpsert.mockResolvedValue({ id: 'm1' })
    mockBookingMediaCreate.mockResolvedValue({ id: 'bm1' })
    mockPaymentProofCreate.mockResolvedValue({
      id: 'proof-1',
      bookingId: 'b1',
      objectKey: 'private/bookings/test-receipt.png',
      amount: '2500',
      paymentOption: 'DEPOSIT_50',
      method: 'GCASH',
      referenceNo: 'GC-7788',
      notes: 'Sent deposit',
      status: 'PENDING',
      rejectionReason: null,
      createdAt: new Date('2026-11-20T00:00:00Z'),
    })

    const formData = new FormData()
    formData.append('bookingReference', 'jwh-1234')
    formData.append('contact', '09171234567')
    formData.append('paymentOption', 'DEPOSIT_50')
    formData.append('method', 'GCASH')
    formData.append('referenceNo', 'GC-7788')
    formData.append('notes', 'Sent deposit')
    formData.append(
      'file',
      new File([new Uint8Array([1, 2, 3, 4])], 'receipt.png', {
        type: 'image/png',
      }),
    )

    const res = await submitPublicPaymentProofHandler({ data: formData })

    expect(res.success).toBe(true)
    expect(res.proof.amount).toBe(2500)
    expect(mockPutR2Object).toHaveBeenCalledWith(
      expect.objectContaining({
        objectKey: 'private/bookings/test-receipt.png',
        isPrivate: true,
        mimeType: 'image/png',
      }),
    )
    expect(mockBookingMediaCreate).toHaveBeenCalledWith({
      data: {
        bookingId: 'b1',
        mediaId: 'm1',
        category: 'RECEIPT',
      },
    })
    expect(mockPaymentProofCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: 2500,
          paymentOption: 'DEPOSIT_50',
          method: 'GCASH',
          status: 'PENDING',
        }),
      }),
    )
    expect(mockCreateNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'PAYMENT_PROOF_SUBMITTED',
        href: '/admin/bookings',
      }),
    )
  })

  it('rejects payment proof upload when verification contact fails or pending limit reached', async () => {
    mockBookingFindFirst.mockResolvedValue({
      id: 'b1',
      bookingReference: 'JWH-1234',
      status: 'PENDING',
      totalAmount: '5000',
      amountPaid: '0',
      deletedAt: null,
      guest: {
        firstName: 'Maria',
        lastName: 'Santos',
        phone: '639171234567',
        email: null,
      },
      room: { name: 'Ocean Suite', roomNumber: '101' },
    })

    const wrongContact = new FormData()
    wrongContact.append('bookingReference', 'JWH-1234')
    wrongContact.append('contact', '09999999999')
    wrongContact.append('paymentOption', 'DEPOSIT_50')
    wrongContact.append('method', 'GCASH')
    wrongContact.append(
      'file',
      new File([new Uint8Array([1])], 'receipt.png', { type: 'image/png' }),
    )

    await expect(
      submitPublicPaymentProofHandler({ data: wrongContact }),
    ).rejects.toThrow('No booking matched that reference and phone/email.')

    mockPaymentProofCount.mockResolvedValue(3)
    const tooMany = new FormData()
    tooMany.append('bookingReference', 'JWH-1234')
    tooMany.append('contact', '09171234567')
    tooMany.append('paymentOption', 'DEPOSIT_50')
    tooMany.append('method', 'GCASH')
    tooMany.append(
      'file',
      new File([new Uint8Array([1])], 'receipt.png', { type: 'image/png' }),
    )

    await expect(
      submitPublicPaymentProofHandler({ data: tooMany }),
    ).rejects.toThrow(/3 pending receipts/i)
  })

  it('approves and rejects submitted payment proofs inside Serializable transactions', async () => {
    const sampleProofBooking = {
      id: 'b1',
      bookingReference: 'JWH-1234',
      status: 'PENDING',
      totalAmount: '5000',
      amountPaid: '0',
      checkIn: new Date('2026-12-01'),
      checkOut: new Date('2026-12-03'),
      deletedAt: null,
      guest: { firstName: 'Maria', lastName: 'Santos' },
      room: { id: 'r1', roomNumber: '101', name: 'Suite', type: 'Standard' },
    }

    mockPaymentProofFindUnique.mockResolvedValueOnce({
      id: 'proof-1',
      bookingId: 'b1',
      objectKey: 'private/bookings/test.png',
      amount: '2500',
      paymentOption: 'DEPOSIT_50',
      method: 'GCASH',
      referenceNo: 'GC-7788',
      notes: 'Deposit',
      status: 'PENDING',
      booking: sampleProofBooking,
    })
    mockPaymentCreate.mockResolvedValueOnce({
      id: 'pay-99',
      bookingId: 'b1',
      amount: '2500',
      method: 'GCASH',
      referenceNo: 'GC-7788',
      notes: 'Deposit',
      paidAt: new Date(),
      receivedBy: { name: 'Owner' },
    })
    mockPaymentProofUpdate.mockResolvedValueOnce({
      id: 'proof-1',
      bookingId: 'b1',
      objectKey: 'private/bookings/test.png',
      amount: '2500',
      paymentOption: 'DEPOSIT_50',
      method: 'GCASH',
      referenceNo: 'GC-7788',
      notes: 'Deposit',
      status: 'APPROVED',
      approvedPaymentId: 'pay-99',
      reviewedBy: { name: 'Owner' },
    })

    const approveRes = await reviewPaymentProofHandler({
      data: {
        proofId: 'proof-1',
        decision: 'APPROVE',
        verifiedAmount: 2500,
        confirmBooking: true,
      },
    })

    expect(approveRes.success).toBe(true)
    expect(approveRes.amountPaid).toBe(2500)
    expect(approveRes.paymentStatus).toBe('PARTIAL')
    expect(approveRes.bookingConfirmed).toBe(true)
    expect(mockAssertNoBookingOverlap).toHaveBeenCalledTimes(1)
    expect(mockBookingUpdate).toHaveBeenCalledWith({
      where: { id: 'b1' },
      data: {
        amountPaid: 2500,
        paymentStatus: 'PARTIAL',
        paymentMethod: 'GCASH',
        status: 'CONFIRMED',
      },
    })
    expect(mockLogActivity).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PAYMENT_PROOF_APPROVED' }),
    )

    // Rejection flow
    mockPaymentProofFindUnique.mockResolvedValueOnce({
      id: 'proof-2',
      bookingId: 'b1',
      objectKey: 'private/bookings/blurry.png',
      amount: '2500',
      paymentOption: 'DEPOSIT_50',
      method: 'BANK_TRANSFER',
      referenceNo: null,
      notes: null,
      status: 'PENDING',
      booking: sampleProofBooking,
    })
    mockPaymentProofUpdate.mockResolvedValueOnce({
      id: 'proof-2',
      bookingId: 'b1',
      objectKey: 'private/bookings/blurry.png',
      amount: '2500',
      paymentOption: 'DEPOSIT_50',
      method: 'BANK_TRANSFER',
      status: 'REJECTED',
      rejectionReason: 'Screenshot unreadable',
      reviewedBy: { name: 'Owner' },
    })

    const rejectRes = await reviewPaymentProofHandler({
      data: {
        proofId: 'proof-2',
        decision: 'REJECT',
        rejectionReason: 'Screenshot unreadable',
      },
    })

    expect(rejectRes.success).toBe(true)
    expect(rejectRes.proof.status).toBe('REJECTED')
    expect(rejectRes.payment).toBeNull()
    expect(mockLogActivity).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PAYMENT_PROOF_REJECTED' }),
    )
  })

  it('cleans up uploaded private R2 file if booking becomes cancelled before commit and blocks approving cancelled bookings', async () => {
    mockBookingFindFirst.mockResolvedValueOnce({
      id: 'b1',
      bookingReference: 'JWH-1234',
      status: 'PENDING',
      totalAmount: '5000',
      amountPaid: '0',
      deletedAt: null,
      guest: {
        firstName: 'Maria',
        lastName: 'Santos',
        phone: '639171234567',
        email: null,
      },
      room: { name: 'Ocean Suite', roomNumber: '101' },
    })
    mockPaymentProofCount.mockResolvedValueOnce(0)
    mockBookingFindUnique.mockResolvedValueOnce({
      id: 'b1',
      status: 'CANCELLED',
      totalAmount: '5000',
      amountPaid: '0',
      deletedAt: null,
    })

    const formData = new FormData()
    formData.append('bookingReference', 'JWH-1234')
    formData.append('contact', '09171234567')
    formData.append('paymentOption', 'DEPOSIT_50')
    formData.append('method', 'GCASH')
    formData.append(
      'file',
      new File([new Uint8Array([1, 2])], 'race.png', { type: 'image/png' }),
    )

    await expect(
      submitPublicPaymentProofHandler({ data: formData }),
    ).rejects.toThrow(/cancelled or checked-out/i)
    expect(mockDeleteR2Object).toHaveBeenCalledWith({
      objectKey: 'private/bookings/test-race.png',
      isPrivate: true,
    })

    mockPaymentProofFindUnique.mockResolvedValueOnce({
      id: 'proof-cancelled',
      bookingId: 'b1',
      objectKey: 'private/bookings/old.png',
      amount: '2500',
      paymentOption: 'DEPOSIT_50',
      method: 'GCASH',
      status: 'PENDING',
      booking: {
        id: 'b1',
        bookingReference: 'JWH-1234',
        status: 'CANCELLED',
        totalAmount: '5000',
        amountPaid: '0',
        checkIn: new Date('2026-12-01'),
        checkOut: new Date('2026-12-03'),
        deletedAt: null,
        guest: { firstName: 'Maria', lastName: 'Santos' },
        room: { id: 'r1', roomNumber: '101', name: 'Suite', type: 'Standard' },
      },
    })

    await expect(
      reviewPaymentProofHandler({
        data: {
          proofId: 'proof-cancelled',
          decision: 'APPROVE',
          verifiedAmount: 2500,
        },
      }),
    ).rejects.toThrow(/cancelled booking/i)
    expect(mockPaymentCreate).not.toHaveBeenCalled()
  })
})
