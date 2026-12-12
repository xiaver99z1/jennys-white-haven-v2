import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MonthlyRateCalendar } from './MonthlyRateCalendar'
import type {
  BlockedDateItem,
  BookingItem,
  BookingRoomOption,
  DiscountItem,
  RoomDateOverrideItem,
} from '#/types'

const { mockUpsertOverride, mockDeleteOverride } = vi.hoisted(() => ({
  mockUpsertOverride: vi.fn(),
  mockDeleteOverride: vi.fn(),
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

vi.mock('#/server/room-rate-actions', () => ({
  upsertRoomDateOverride: mockUpsertOverride,
  deleteRoomDateOverride: mockDeleteOverride,
}))

describe('MonthlyRateCalendar', () => {
  const rooms: BookingRoomOption[] = [
    {
      id: 'room-1',
      roomNumber: '001',
      name: 'Standard Double Room',
      type: 'Standard',
      status: 'AVAILABLE',
      capacity: 2,
      pricePerNight: 2500,
      extraPersonFee: 500,
      extraChildFee: 300,
    },
  ]

  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  const mm = String(month + 1).padStart(2, '0')
  const isoDay15 = `${year}-${mm}-15`
  const isoDay20 = `${year}-${mm}-20`
  const isoDay21 = `${year}-${mm}-21`
  const isoDay22 = `${year}-${mm}-22`

  const bookings: BookingItem[] = [
    {
      id: 'b-1',
      bookingReference: 'JWH-TEST-001',
      guestId: 'g-1',
      roomId: 'room-1',
      checkIn: `${isoDay20}T14:00:00+08:00`,
      checkOut: `${isoDay22}T12:00:00+08:00`,
      nights: 2,
      guestsCount: 2,
      totalAmount: 5000,
      amountPaid: 5000,
      paymentStatus: 'PAID',
      status: 'CONFIRMED',
      guest: {
        id: 'g-1',
        firstName: 'Ana',
        lastName: 'Reyes',
        phone: '09171234567',
      },
      room: rooms[0],
    },
  ]

  const blockedDates: BlockedDateItem[] = []
  const overrides: RoomDateOverrideItem[] = [
    {
      id: 'ov-15',
      roomId: 'room-1',
      date: isoDay15,
      pricePerNight: 3200,
      extraPersonFee: 600,
      extraChildFee: 350,
      status: 'MAINTENANCE',
      note: 'AC tune-up',
    },
  ]
  const discounts: DiscountItem[] = [
    {
      id: 'disc-1',
      name: 'Island Escape 20%',
      discountType: 'PERCENTAGE',
      value: 20,
      startDate: `${year}-${mm}-10T00:00:00+08:00`,
      endDate: `${year}-${mm}-18T00:00:00+08:00`,
      roomId: null,
      isActive: true,
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    mockUpsertOverride.mockResolvedValue({ success: true, overrides: [] })
    mockDeleteOverride.mockResolvedValue({ success: true })
  })

  it('displays green available prices, red maintenance/occupied days, active discounts, and saves day edits from modal', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined)
    render(
      <MonthlyRateCalendar
        bookings={bookings}
        rooms={rooms}
        blockedDates={blockedDates}
        roomDateOverrides={overrides}
        discounts={discounts}
        onSelectBooking={vi.fn()}
        onRefresh={onRefresh}
      />,
    )

    // Active month discount banner appears
    expect(screen.getByText(/Island Escape 20%/i)).toBeInTheDocument()

    // Day 15 has maintenance override -> red unavailable cell
    const day15Btn = screen.getByRole('button', {
      name: new RegExp(`^${isoDay15}`),
    })
    expect(day15Btn.className).toContain('bg-rose-200')

    // Day 21 is mid-stay occupied -> red unavailable cell
    const day21Btn = screen.getByRole('button', {
      name: new RegExp(`^${isoDay21}`),
    })
    expect(day21Btn.className).toContain('bg-rose-200')

    // Clicking Day 15 opens RoomDateOverrideModal with prefilled values
    fireEvent.click(day15Btn)
    expect(
      screen.getByRole('dialog', {
        name: `Edit day rate and status for ${isoDay15}`,
      }),
    ).toBeInTheDocument()

    const priceInput = screen.getByLabelText(/Nightly Price/i)
    const adultInput = screen.getByLabelText(/Extra Adult Price/i)
    const childInput = screen.getByLabelText(/Extra Child Price/i)
    const statusSelect = screen.getByLabelText(/Room Status/i)

    expect(priceInput).toHaveValue(3200)
    expect(adultInput).toHaveValue(600)
    expect(childInput).toHaveValue(350)
    expect(statusSelect).toHaveValue('MAINTENANCE')

    fireEvent.change(priceInput, { target: { value: '2800' } })
    fireEvent.change(adultInput, { target: { value: '550' } })
    fireEvent.change(childInput, { target: { value: '250' } })
    fireEvent.change(statusSelect, { target: { value: 'AVAILABLE' } })
    fireEvent.click(screen.getByRole('button', { name: /Save Day Settings/i }))

    await waitFor(() => {
      expect(mockUpsertOverride).toHaveBeenCalledWith({
        data: expect.objectContaining({
          roomId: 'room-1',
          startDate: isoDay15,
          pricePerNight: 2800,
          extraPersonFee: 550,
          extraChildFee: 250,
          status: 'AVAILABLE',
        }),
      })
      expect(onRefresh).toHaveBeenCalled()
    })

    // Reopen Day 15 and test Reset to Default
    fireEvent.click(day15Btn)
    fireEvent.click(screen.getByRole('button', { name: /Reset to Default/i }))
    await waitFor(() => {
      expect(mockDeleteOverride).toHaveBeenCalledWith({
        data: expect.objectContaining({
          roomId: 'room-1',
          startDate: isoDay15,
        }),
      })
    })
  })
})
