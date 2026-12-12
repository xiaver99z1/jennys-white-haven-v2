import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { DiscountsManagement } from './DiscountsManagement'
import type { DiscountItem } from '#/types'

const {
  mockCreateDiscount,
  mockUpdateDiscount,
  mockToggleDiscountStatus,
  mockDeleteDiscount,
} = vi.hoisted(() => ({
  mockCreateDiscount: vi.fn(),
  mockUpdateDiscount: vi.fn(),
  mockToggleDiscountStatus: vi.fn(),
  mockDeleteDiscount: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    children,
    className,
  }: {
    to: string
    children: ReactNode
    className?: string
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

vi.mock('#/server/discount-actions', () => ({
  createDiscount: mockCreateDiscount,
  updateDiscount: mockUpdateDiscount,
  toggleDiscountStatus: mockToggleDiscountStatus,
  deleteDiscount: mockDeleteDiscount,
}))

describe('DiscountsManagement', () => {
  const mockRouter = { invalidate: vi.fn().mockResolvedValue(undefined) }
  const rooms = [
    {
      id: 'room-1',
      roomNumber: '001',
      name: 'Standard Double Room',
      type: 'Standard',
      pricePerNight: 2500,
    },
  ]
  const initialDiscounts: DiscountItem[] = [
    {
      id: 'disc-1',
      name: 'Summer Promo',
      description: 'Direct booking deal',
      discountType: 'PERCENTAGE',
      value: 15,
      startDate: '2026-12-01T00:00:00+08:00',
      endDate: '2026-12-31T00:00:00+08:00',
      roomId: null,
      isActive: true,
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    mockCreateDiscount.mockResolvedValue({ success: true })
    mockUpdateDiscount.mockResolvedValue({ success: true })
    mockToggleDiscountStatus.mockResolvedValue({ success: true })
    mockDeleteDiscount.mockResolvedValue({ success: true })
  })

  it('creates, pauses, and deletes seasonal discounts', async () => {
    render(
      <DiscountsManagement
        initialDiscounts={initialDiscounts}
        rooms={rooms}
        router={mockRouter}
      />,
    )

    expect(screen.getByText('Summer Promo')).toBeInTheDocument()
    expect(screen.getByText('-15%')).toBeInTheDocument()
    expect(screen.getByText('2026-12-01 → 2026-12-31')).toBeInTheDocument()

    // Editing preserves Philippine calendar dates without shifting backward by 1 day
    fireEvent.click(screen.getByRole('button', { name: 'Edit Summer Promo' }))
    expect(screen.getByLabelText(/Start Date/i)).toHaveValue('2026-12-01')
    expect(screen.getByLabelText(/End Date/i)).toHaveValue('2026-12-31')
    fireEvent.click(screen.getByRole('button', { name: 'Close discount modal' }))

    // Create a new room-specific discount
    fireEvent.click(screen.getByRole('button', { name: /New Discount/i }))
    fireEvent.change(screen.getByLabelText(/Discount Name/i), {
      target: { value: 'Holiday ₱400 Off' },
    })
    fireEvent.change(screen.getByLabelText(/Discount Type/i), {
      target: { value: 'FIXED_AMOUNT' },
    })
    fireEvent.change(screen.getByLabelText(/Amount Off/i), {
      target: { value: '400' },
    })
    fireEvent.change(screen.getByLabelText(/Applies To/i), {
      target: { value: 'room-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Create Discount/i }))

    await waitFor(() => {
      expect(mockCreateDiscount).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: 'Holiday ₱400 Off',
          discountType: 'FIXED_AMOUNT',
          value: 400,
          roomId: 'room-1',
          isActive: true,
        }),
      })
      expect(mockRouter.invalidate).toHaveBeenCalled()
    })

    // Pause existing discount
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await waitFor(() => {
      expect(mockToggleDiscountStatus).toHaveBeenCalledWith({
        data: { id: 'disc-1', isActive: false },
      })
    })

    // Delete existing discount via confirmation modal
    fireEvent.click(screen.getByRole('button', { name: 'Delete Summer Promo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete Discount' }))
    await waitFor(() => {
      expect(mockDeleteDiscount).toHaveBeenCalledWith({
        data: { id: 'disc-1' },
      })
    })
  })
})
