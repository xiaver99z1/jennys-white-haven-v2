import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { PaymentHistoryModal } from '#/components/admin/bookings/PaymentHistoryModal'
import type { BookingItem } from '#/types'

const {
  mockGetBookingPayments,
  mockRecordPayment,
  mockReviewPaymentProof,
  mockGetPrivateMediaUrl,
} = vi.hoisted(() => ({
  mockGetBookingPayments: vi.fn(),
  mockRecordPayment: vi.fn(),
  mockReviewPaymentProof: vi.fn(),
  mockGetPrivateMediaUrl: vi.fn(),
}))

vi.mock('#/server/payment-actions', () => ({
  getBookingPayments: mockGetBookingPayments,
  recordPayment: mockRecordPayment,
  reviewPaymentProof: mockReviewPaymentProof,
}))

vi.mock('#/server/upload', () => ({
  getPrivateMediaUrl: mockGetPrivateMediaUrl,
}))

const sampleBooking: BookingItem = {
  id: 'b1',
  bookingReference: 'JWH-001',
  roomId: 'r1',
  guestId: 'g1',
  checkIn: '2026-11-12',
  checkOut: '2026-11-13',
  nights: 1,
  guestsCount: 2,
  totalAmount: 2500,
  amountPaid: 500,
  paymentStatus: 'PARTIAL',
  status: 'CONFIRMED',
  room: {
    id: 'r1',
    roomNumber: '101',
    name: 'Room 1',
    type: 'Standard',
    pricePerNight: 2500,
  },
  guest: {
    id: 'g1',
    firstName: 'Maria',
    lastName: 'Santos',
    phone: '09171234567',
  },
}

describe('PaymentHistoryModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns null when closed or booking is null', () => {
    const { container } = render(
      <PaymentHistoryModal
        isOpen={false}
        booking={null}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    )
    expect(container.firstChild).toBeNull()
  })

  it('loads payments, displays empty state, validates amount, and records payment', async () => {
    const user = userEvent.setup()
    const onSuccess = vi.fn()
    const onClose = vi.fn()

    mockGetBookingPayments.mockResolvedValue({
      success: true,
      payments: [
        {
          id: 'p0',
          bookingId: 'b1',
          amount: 500,
          method: 'CASH',
          referenceNo: null,
          notes: null,
          paidAt: '2026-11-12T00:00:00.000Z',
          receivedBy: null,
        },
      ],
    })
    mockRecordPayment.mockResolvedValue({
      success: true,
      payment: {
        id: 'p1',
        bookingId: 'b1',
        amount: 2000,
        method: 'GCASH',
        referenceNo: 'GC-99',
        notes: 'Balance',
        paidAt: '2026-11-13T00:00:00.000Z',
        receivedBy: { name: 'Admin' },
      },
      amountPaid: 2500,
      paymentStatus: 'PAID',
    })

    render(
      <PaymentHistoryModal
        isOpen
        booking={sampleBooking}
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText('+₱500')).toBeInTheDocument()
    })

    const amountInput = screen.getByLabelText('Amount (₱)')
    await user.clear(amountInput)
    await user.type(amountInput, '0')
    await user.click(screen.getByRole('button', { name: /Record Payment/i }))
    expect(
      screen.getByText('Please enter a valid payment amount greater than 0.'),
    ).toBeInTheDocument()

    await user.clear(amountInput)
    await user.type(amountInput, '2000')
    await user.selectOptions(screen.getByLabelText('Method'), 'GCASH')
    await user.type(screen.getByLabelText(/Reference No/i), 'GC-99')
    await user.type(screen.getByLabelText(/Notes/i), 'Balance')
    await user.click(screen.getByRole('button', { name: /Record Payment/i }))

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled()
      expect(screen.getByText('+₱2,000')).toBeInTheDocument()
      expect(screen.getByText('Paid')).toBeInTheDocument()
    })

    // Also verify partial payment updates remaining amount
    mockRecordPayment.mockResolvedValueOnce({
      success: true,
      payment: {
        id: 'p2',
        bookingId: 'b1',
        amount: 500,
        method: 'CASH',
        referenceNo: null,
        notes: null,
        paidAt: '2026-11-13T01:00:00.000Z',
        receivedBy: { name: 'Admin' },
      },
      amountPaid: 1000,
      paymentStatus: 'PARTIAL',
    })
    await user.type(amountInput, '500')
    await user.click(screen.getByRole('button', { name: /Record Payment/i }))
    await waitFor(() => {
      expect(screen.getByText('₱1,000')).toBeInTheDocument()
      expect(amountInput).toHaveValue(1500)
    })

    await user.click(screen.getByRole('button', { name: 'Close payment modal' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('handles load and submit errors gracefully', async () => {
    const user = userEvent.setup()
    mockGetBookingPayments.mockRejectedValue(new Error('Load failed'))
    mockRecordPayment.mockRejectedValue('unknown')

    render(
      <PaymentHistoryModal
        isOpen
        booking={{ ...sampleBooking, amountPaid: 2500 }}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText('Load failed')).toBeInTheDocument()
    })

    await user.type(screen.getByLabelText('Amount (₱)'), '100')
    await user.click(screen.getByRole('button', { name: /Record Payment/i }))

    await waitFor(() => {
      expect(screen.getByText('Failed to record payment.')).toBeInTheDocument()
    })
  })

  it('separates refresh failure from payment success and allows retry refresh', async () => {
    const user = userEvent.setup()
    const onSuccess = vi
      .fn()
      .mockRejectedValueOnce(new Error('Refresh failed'))
      .mockResolvedValueOnce(undefined)

    mockGetBookingPayments.mockResolvedValue({ success: true, payments: [] })
    mockRecordPayment.mockResolvedValue({
      success: true,
      payment: {
        id: 'p-ref',
        bookingId: 'b1',
        amount: 2500,
        method: 'CASH',
        referenceNo: null,
        notes: null,
        paidAt: '2026-11-13T00:00:00.000Z',
        receivedBy: { name: 'Admin' },
      },
      amountPaid: 2500,
      paymentStatus: 'PAID',
    })

    render(
      <PaymentHistoryModal
        isOpen
        booking={sampleBooking}
        onClose={vi.fn()}
        onSuccess={onSuccess}
      />,
    )

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Record Payment/i }),
      ).not.toBeDisabled()
    })

    await user.click(screen.getByRole('button', { name: /Record Payment/i }))

    await waitFor(() => {
      expect(screen.getByText('Refresh failed')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /Retry refresh/i }))
    await waitFor(() => {
      expect(screen.queryByText('Refresh failed')).not.toBeInTheDocument()
    })
    expect(mockRecordPayment).toHaveBeenCalledTimes(1)
  })

  it('ignores async resolution and rejection after unmount', async () => {
    let resolveFetch!: (val: { success: boolean; payments: any[] }) => void
    mockGetBookingPayments.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve
        }),
    )

    const { unmount } = render(
      <PaymentHistoryModal
        isOpen
        booking={sampleBooking}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    )

    unmount()
    resolveFetch({ success: true, payments: [] })

    let rejectFetch!: (err: unknown) => void
    mockGetBookingPayments.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectFetch = reject
        }),
    )

    const { unmount: unmount2 } = render(
      <PaymentHistoryModal
        isOpen
        booking={sampleBooking}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    )

    unmount2()
    rejectFetch(new Error('late error'))
  })

  it('displays pending online receipts and supports previewing and approving', async () => {
    const user = userEvent.setup()
    const onSuccess = vi.fn().mockResolvedValue(undefined)
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

    mockGetBookingPayments.mockResolvedValue({
      success: true,
      payments: [],
      proofs: [
        {
          id: 'proof-1',
          bookingId: 'b1',
          objectKey: 'private/bookings/gcash.png',
          amount: 1250,
          paymentOption: 'DEPOSIT_50',
          method: 'GCASH',
          referenceNo: 'GC-901',
          notes: '50% down',
          status: 'PENDING',
          createdAt: '2026-11-12T00:00:00.000Z',
        },
      ],
    })
    mockGetPrivateMediaUrl.mockResolvedValue({
      url: 'https://r2.example.com/signed-receipt',
    })
    mockReviewPaymentProof.mockResolvedValue({
      success: true,
      proof: {
        id: 'proof-1',
        bookingId: 'b1',
        objectKey: 'private/bookings/gcash.png',
        amount: 1250,
        paymentOption: 'DEPOSIT_50',
        method: 'GCASH',
        referenceNo: 'GC-901',
        notes: '50% down',
        status: 'APPROVED',
        reviewedBy: { name: 'Owner' },
        createdAt: '2026-11-12T00:00:00.000Z',
      },
      payment: {
        id: 'pay-9',
        bookingId: 'b1',
        amount: 1250,
        method: 'GCASH',
        referenceNo: 'GC-901',
        notes: '50% down',
        paidAt: '2026-11-12T00:00:00.000Z',
        receivedBy: { name: 'Owner' },
      },
      amountPaid: 1750,
      paymentStatus: 'PARTIAL',
      bookingConfirmed: false,
    })

    render(
      <PaymentHistoryModal
        isOpen
        booking={sampleBooking}
        onClose={vi.fn()}
        onSuccess={onSuccess}
      />,
    )

    await waitFor(() => {
      expect(
        screen.getByText(/Submitted Online Receipts \(1\)/i),
      ).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /View Receipt/i }))
    await waitFor(() => {
      expect(mockGetPrivateMediaUrl).toHaveBeenCalledWith({
        data: { objectKey: 'private/bookings/gcash.png' },
      })
      expect(openSpy).toHaveBeenCalledWith(
        'https://r2.example.com/signed-receipt',
        '_blank',
        'noopener,noreferrer',
      )
    })

    await user.click(screen.getByRole('button', { name: /Approve & Record/i }))
    await waitFor(() => {
      expect(mockReviewPaymentProof).toHaveBeenCalledWith({
        data: {
          proofId: 'proof-1',
          decision: 'APPROVE',
          verifiedAmount: 1250,
          confirmBooking: false,
        },
      })
      expect(screen.getByText(/Reviewed by Owner/i)).toBeInTheDocument()
    })
    openSpy.mockRestore()
  })

  it('clears previous booking receipts when switching bookings and the next load fails', async () => {
    mockGetBookingPayments
      .mockResolvedValueOnce({
        success: true,
        payments: [],
        proofs: [
          {
            id: 'proof-a',
            bookingId: 'b1',
            objectKey: 'private/bookings/a.png',
            amount: 1250,
            paymentOption: 'DEPOSIT_50',
            method: 'GCASH',
            referenceNo: 'REF-BOOKING-A',
            notes: null,
            status: 'PENDING',
            createdAt: '2026-11-12T00:00:00.000Z',
          },
        ],
      })
      .mockRejectedValueOnce(new Error('Network error loading B'))

    const { rerender } = render(
      <PaymentHistoryModal
        isOpen
        booking={sampleBooking}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText(/REF-BOOKING-A/i)).toBeInTheDocument()
    })

    const bookingB = {
      ...sampleBooking,
      id: 'b2',
      bookingReference: 'JWH-002',
    }
    rerender(
      <PaymentHistoryModal
        isOpen
        booking={bookingB}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText(/Network error loading B/i)).toBeInTheDocument()
    })
    expect(screen.queryByText(/REF-BOOKING-A/i)).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Submitted Online Receipts/i),
    ).not.toBeInTheDocument()
  })
})
