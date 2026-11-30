import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { PaymentProofUploadCard } from './PaymentProofUploadCard'
import { I18nProvider } from '#/lib/i18n'
import { CurrencyProvider } from '#/lib/currency'

const { mockSubmitPublicPaymentProof } = vi.hoisted(() => ({
  mockSubmitPublicPaymentProof: vi.fn(),
}))

vi.mock('#/server/payment-actions', () => ({
  submitPublicPaymentProof: mockSubmitPublicPaymentProof,
}))

vi.mock('#/lib/image-compress', () => ({
  IMAGE_UPLOAD_PRESETS: {
    room: { maxDimension: 1440, quality: 0.82 },
  },
  compressImageForUpload: vi.fn(async (file: File) => file),
}))

function renderCard(
  props?: Partial<React.ComponentProps<typeof PaymentProofUploadCard>>,
) {
  return render(
    <I18nProvider>
      <CurrencyProvider>
        <PaymentProofUploadCard
          bookingReference="JWH-2026"
          contact="639171234567"
          totalAmount={5000}
          amountPaid={0}
          bookingStatus="PENDING"
          {...props}
        />
      </CurrencyProvider>
    </I18nProvider>,
  )
}

describe('PaymentProofUploadCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('shows 50% deposit vs 100% full options when unpaid and remaining balance when partial', () => {
    const { rerender } = renderCard()
    expect(screen.getByText('50% Reservation Deposit')).toBeInTheDocument()
    expect(screen.getByText('100% Full Payment')).toBeInTheDocument()
    expect(screen.getAllByText('₱2,500').length).toBeGreaterThanOrEqual(1)

    rerender(
      <I18nProvider>
        <CurrencyProvider>
          <PaymentProofUploadCard
            bookingReference="JWH-2026"
            contact="639171234567"
            totalAmount={5000}
            amountPaid={2500}
            bookingStatus="CONFIRMED"
          />
        </CurrencyProvider>
      </I18nProvider>,
    )

    expect(screen.queryByText('50% Reservation Deposit')).not.toBeInTheDocument()
    expect(screen.getByText('Remaining Balance')).toBeInTheDocument()
  })

  it('validates missing receipt file before submitting and submits FormData cleanly', async () => {
    const user = userEvent.setup()
    const onUploaded = vi.fn()

    mockSubmitPublicPaymentProof.mockResolvedValueOnce({
      success: true,
      proof: {
        id: 'proof-1',
        amount: 5000,
        paymentOption: 'FULL_100',
        method: 'QR_PH',
        referenceNo: 'QR-555',
        notes: 'Paid in full',
        status: 'PENDING',
        rejectionReason: null,
        createdAt: '2026-11-30T00:00:00.000Z',
      },
    })

    renderCard({ onUploaded })

    await user.click(
      screen.getByRole('button', { name: /Submit Receipt for Verification/i }),
    )
    expect(
      await screen.findByText(/Please attach a receipt image or PDF/i),
    ).toBeInTheDocument()
    expect(mockSubmitPublicPaymentProof).not.toHaveBeenCalled()

    await user.click(screen.getByText('100% Full Payment'))
    await user.click(screen.getByRole('button', { name: 'QR Ph' }))

    const fileInput = screen.getByLabelText(/Payment Receipt/i)
    const file = new File(['%PDF-1.4'], 'receipt.pdf', {
      type: 'application/pdf',
    })
    await user.upload(fileInput, file)

    await user.type(screen.getByLabelText(/Transfer Reference No/i), 'QR-555')
    await user.click(
      screen.getByRole('button', { name: /Submit Receipt for Verification/i }),
    )

    await waitFor(() => {
      expect(mockSubmitPublicPaymentProof).toHaveBeenCalledTimes(1)
    })

    const submitted = mockSubmitPublicPaymentProof.mock.calls[0][0]
      .data as FormData
    expect(submitted.get('bookingReference')).toBe('JWH-2026')
    expect(submitted.get('paymentOption')).toBe('FULL_100')
    expect(submitted.get('method')).toBe('QR_PH')
    expect(submitted.get('referenceNo')).toBe('QR-555')
    expect(onUploaded).toHaveBeenCalledTimes(1)
    expect(
      screen.getByText(/uploaded and is pending verification/i),
    ).toBeInTheDocument()
  })
})
