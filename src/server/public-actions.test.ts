import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getPublicRoomsHandler,
  getPublicRoomByIdHandler,
  createPublicBookingHandler,
  lookupPublicBookingHandler,
  validatePublicRoomsSearch,
  validatePublicRoomId,
  validateCreatePublicBooking,
  validateLookupBooking,
} from './public-actions'

const {
  mockRoomFindMany,
  mockRoomFindFirst,
  mockBookingFindMany,
  mockBookingFindFirst,
  mockBlockedDateFindMany,
  mockRoomDateOverrideFindMany,
  mockTransaction,
  mockCreateNotification,
  mockSendBookingConfirmationEmail,
} = vi.hoisted(() => ({
  mockRoomFindMany: vi.fn(),
  mockRoomFindFirst: vi.fn(),
  mockBookingFindMany: vi.fn(),
  mockBookingFindFirst: vi.fn(),
  mockBlockedDateFindMany: vi.fn().mockResolvedValue([]),
  mockRoomDateOverrideFindMany: vi.fn().mockResolvedValue([]),
  mockTransaction: vi.fn(),
  mockCreateNotification: vi.fn(),
  mockSendBookingConfirmationEmail: vi.fn(),
}))

vi.mock('#/lib/prisma', () => ({
  prisma: {
    room: {
      findMany: mockRoomFindMany,
      findFirst: mockRoomFindFirst,
    },
    booking: {
      findMany: mockBookingFindMany,
      findFirst: mockBookingFindFirst,
    },
    blockedDate: {
      findMany: mockBlockedDateFindMany,
    },
    roomDateOverride: {
      findMany: mockRoomDateOverrideFindMany,
    },
    $transaction: mockTransaction,
  },
}))

vi.mock('#/server/notification-actions', () => ({
  createNotification: mockCreateNotification,
}))

vi.mock('#/lib/email', () => ({
  sendBookingConfirmationEmail: mockSendBookingConfirmationEmail,
}))

describe('public-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('filters out rooms with overlapping bookings and enforces Whole House mutual exclusivity', async () => {
    // 1. Individual room r1 is booked -> r1 AND Whole House (r-wh) are hidden, r2 remains available
    mockBookingFindMany.mockResolvedValueOnce([
      { roomId: 'r1', room: { type: 'Deluxe' } },
    ])
    mockRoomFindMany.mockResolvedValueOnce([
      {
        id: 'r1',
        roomNumber: '101',
        name: 'Booked Room',
        type: 'Deluxe',
        description: null,
        capacity: 2,
        pricePerNight: 3500,
        amenities: ['WiFi'],
        images: [],
        status: 'AVAILABLE',
      },
      {
        id: 'r2',
        roomNumber: '102',
        name: 'Open Deluxe',
        type: 'Deluxe',
        description: 'Ocean view',
        capacity: 4,
        pricePerNight: 5500,
        amenities: ['WiFi', 'AC'],
        images: ['https://example.com/r2.jpg'],
        status: 'AVAILABLE',
      },
      {
        id: 'r-wh',
        roomNumber: 'WH-01',
        name: 'Whole House Exclusive',
        type: 'Whole House',
        description: 'Entire house',
        capacity: 12,
        pricePerNight: 15000,
        amenities: ['WiFi', 'AC'],
        images: [],
        status: 'AVAILABLE',
      },
    ])

    const search = validatePublicRoomsSearch({
      checkIn: '2026-06-10',
      checkOut: '2026-06-12',
      guests: 2,
    })

    const rooms = await getPublicRoomsHandler({ data: search })
    expect(rooms).toHaveLength(1)
    expect(rooms[0].id).toBe('r2')

    // 2. Whole House is booked -> ALL rooms are hidden for those dates
    mockBookingFindMany.mockResolvedValueOnce([
      { roomId: 'r-wh', room: { type: 'Whole House' } },
    ])
    const noRooms = await getPublicRoomsHandler({ data: search })
    expect(noRooms).toEqual([])
  })

  it('returns room by id or null', async () => {
    mockRoomFindFirst.mockResolvedValueOnce({
      id: 'r2',
      roomNumber: '102',
      name: 'Open Suite',
      type: 'SUITE',
      description: 'Ocean view',
      capacity: 4,
      pricePerNight: 5500,
      amenities: [],
      images: [],
      status: 'AVAILABLE',
    })

    const found = await getPublicRoomByIdHandler({
      data: validatePublicRoomId({ id: 'r2' }),
    })
    expect(found?.name).toBe('Open Suite')

    mockRoomFindFirst.mockResolvedValueOnce(null)
    const missing = await getPublicRoomByIdHandler({ data: { id: 'missing' } })
    expect(missing).toBeNull()
  })

  it('creates a public pending booking and notifies staff', async () => {
    const tx = {
      room: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'r2',
          roomNumber: '102',
          capacity: 4,
          pricePerNight: 5000,
          deletedAt: null,
          status: 'AVAILABLE',
        }),
      },
      booking: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({
          id: 'b1',
          bookingReference: 'JWH-123456',
        }),
      },
      guest: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'g1' }),
      },
    }

    mockTransaction.mockImplementation(async (cb: (t: typeof tx) => unknown) =>
      cb(tx),
    )

    const input = validateCreatePublicBooking({
      roomId: 'r2',
      checkIn: '2026-06-10',
      checkOut: '2026-06-12',
      guestsCount: 2,
      extraAdults: 1,
      extraChildren: 1,
      firstName: 'Maria',
      lastName: 'Santos',
      phone: '+639171234567',
      email: 'maria@example.com',
    })

    const res = await createPublicBookingHandler({ data: input })

    expect(res.success).toBe(true)
    expect(res.bookingReference).toBe('JWH-123456')
    expect(res.nights).toBe(2)
    // Base: 2 nights * 5000 = 10000 + Extra: (1 adult * 500 + 1 child * 300) * 2 nights = 1600 -> 11600
    expect(res.totalAmount).toBe(11600)
    expect(tx.booking.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        totalAmount: 11600,
        specialRequests: expect.stringContaining(
          '[Additional Persons: 1 Adult (₱500/night), 1 Child (₱300/night) · +₱1,600]',
        ),
      }),
    })
    expect(mockCreateNotification).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'BOOKING_CREATED' }),
    )
    expect(mockSendBookingConfirmationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'maria@example.com',
        bookingReference: 'JWH-123456',
        guestPhone: '639171234567',
      }),
    )

    // Email failure does not roll back or fail the booking response
    mockSendBookingConfirmationEmail.mockRejectedValueOnce(
      new Error('SMTP offline'),
    )
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const resWhenEmailFails = await createPublicBookingHandler({ data: input })
    expect(resWhenEmailFails.success).toBe(true)
    consoleSpy.mockRestore()
  })

  it('persists newly supplied email onto a reused guest matched by phone', async () => {
    const mockGuestUpdate = vi.fn().mockResolvedValue({ id: 'g-reused' })
    const tx = {
      room: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'r2',
          roomNumber: '102',
          name: 'Garden Room',
          type: 'Deluxe',
          capacity: 4,
          pricePerNight: 3500,
          deletedAt: null,
          status: 'AVAILABLE',
        }),
      },
      booking: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({
          id: 'b2',
          bookingReference: 'JWH-777777',
        }),
      },
      guest: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi
          .fn()
          .mockResolvedValue([
            { id: 'g-reused', phone: '639171234567', email: null },
          ]),
        update: mockGuestUpdate,
        create: vi.fn(),
      },
    }

    mockTransaction.mockImplementation(async (cb: (t: typeof tx) => unknown) =>
      cb(tx),
    )

    await createPublicBookingHandler({
      data: {
        roomId: 'r2',
        checkIn: '2026-06-15',
        checkOut: '2026-06-16',
        guestsCount: 2,
        firstName: 'Maria',
        lastName: 'Santos',
        phone: '+639171234567',
        email: 'maria.new@example.com',
      },
    })

    expect(mockGuestUpdate).toHaveBeenCalledWith({
      where: { id: 'g-reused' },
      data: { email: 'maria.new@example.com' },
    })
    expect(mockSendBookingConfirmationEmail).toHaveBeenLastCalledWith(
      expect.objectContaining({
        to: 'maria.new@example.com',
        includeEmailInLookupHint: true,
      }),
    )
  })

  it('rejects public booking when dates are invalid or room overlaps', async () => {
    await expect(
      createPublicBookingHandler({
        data: {
          roomId: 'r2',
          checkIn: 'bad-date',
          checkOut: '2026-06-12',
          guestsCount: 2,
          firstName: 'Maria',
          lastName: 'Santos',
          phone: '+639171234567',
        },
      }),
    ).rejects.toThrow('Please provide valid check-in and check-out dates.')

    const txOverlap = {
      room: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'r2',
          roomNumber: '102',
          capacity: 4,
          pricePerNight: 5000,
          deletedAt: null,
          status: 'AVAILABLE',
        }),
      },
      booking: {
        findFirst: vi.fn().mockResolvedValue({ id: 'existing' }),
      },
    }
    mockTransaction.mockImplementationOnce(
      async (cb: (t: typeof txOverlap) => unknown) => cb(txOverlap),
    )

    await expect(
      createPublicBookingHandler({
        data: {
          roomId: 'r2',
          checkIn: '2026-06-10',
          checkOut: '2026-06-12',
          guestsCount: 2,
          firstName: 'Maria',
          lastName: 'Santos',
          phone: '+639171234567',
        },
      }),
    ).rejects.toThrow('already reserved')

    const txMismatchEmail = {
      room: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'r2',
          roomNumber: '102',
          capacity: 4,
          pricePerNight: 5000,
          deletedAt: null,
          status: 'AVAILABLE',
        }),
      },
      booking: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      guest: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'g-other',
          firstName: 'Juan',
          lastName: 'Cruz',
          phone: '+639999999999',
          deletedAt: null,
        }),
      },
    }
    mockTransaction.mockImplementationOnce(
      async (cb: (t: typeof txMismatchEmail) => unknown) => cb(txMismatchEmail),
    )

    await expect(
      createPublicBookingHandler({
        data: {
          roomId: 'r2',
          checkIn: '2026-06-10',
          checkOut: '2026-06-12',
          guestsCount: 2,
          firstName: 'Maria',
          lastName: 'Santos',
          phone: '+639171234567',
          email: 'juan@example.com',
        },
      }),
    ).rejects.toThrow('already exists with different details')
  })

  it('looks up public booking only when reference and contact match', async () => {
    mockBookingFindFirst.mockResolvedValue({
      bookingReference: 'JWH-123456',
      status: 'CONFIRMED',
      paymentStatus: 'PARTIAL',
      checkIn: new Date('2026-06-10T14:00:00+08:00'),
      checkOut: new Date('2026-06-12T12:00:00+08:00'),
      nights: 2,
      guestsCount: 2,
      totalAmount: 10000,
      amountPaid: 5000,
      room: { name: 'Ocean Villa', roomNumber: '101' },
      guest: {
        firstName: 'Maria',
        lastName: 'Santos',
        phone: '+639171234567',
        email: 'Maria@Example.com',
      },
    })

    const matched = await lookupPublicBookingHandler({
      data: validateLookupBooking({
        bookingReference: 'jwh-123456',
        contact: 'maria@example.com',
      }),
    })

    expect(matched?.bookingReference).toBe('JWH-123456')
    expect(matched?.guestName).toBe('Maria Santos')
    expect(matched?.totalAmount).toBe(10000)

    const mismatch = await lookupPublicBookingHandler({
      data: {
        bookingReference: 'JWH-123456',
        contact: 'wrong@example.com',
      },
    })
    expect(mismatch).toBeNull()
  })

  it('reuses a returning guest with a legacy formatted phone when booking without an email', async () => {
    const tx = {
      room: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'r2',
          roomNumber: '102',
          capacity: 4,
          pricePerNight: 5000,
          deletedAt: null,
          status: 'AVAILABLE',
        }),
      },
      booking: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({
          id: 'b2',
          bookingReference: 'JWH-777888',
        }),
      },
      guest: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'g-legacy', phone: '+63 917 123 4567' },
        ]),
        create: vi.fn(),
      },
    }

    mockTransaction.mockImplementationOnce(
      async (cb: (t: typeof tx) => unknown) => cb(tx),
    )

    const res = await createPublicBookingHandler({
      data: {
        roomId: 'r2',
        checkIn: '2026-07-01',
        checkOut: '2026-07-03',
        guestsCount: 2,
        firstName: 'Maria',
        lastName: 'Santos',
        phone: '639171234567',
      },
    })

    expect(res.bookingReference).toBe('JWH-777888')
    expect(tx.guest.create).not.toHaveBeenCalled()
    expect(tx.booking.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        guestId: 'g-legacy',
      }),
    })
  })

  it('passes take: limit to Prisma when querying featured rooms without dates', async () => {
    mockRoomFindMany.mockResolvedValueOnce([])

    await getPublicRoomsHandler({ data: { limit: 3 } })

    expect(mockRoomFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 3,
      }),
    )
  })

  it('excludes rooms blocked via daily roomDateOverride in search, room detail, and guest booking', async () => {
    // 1. Search hides overridden room r1 and Whole House
    mockBookingFindMany.mockResolvedValueOnce([])
    mockBlockedDateFindMany.mockResolvedValueOnce([])
    mockRoomDateOverrideFindMany.mockResolvedValueOnce([
      { roomId: 'r1', room: { type: 'Deluxe' } },
    ])
    mockRoomFindMany.mockResolvedValueOnce([
      {
        id: 'r1',
        roomNumber: '101',
        name: 'Blocked via Override',
        type: 'Deluxe',
        description: null,
        capacity: 2,
        pricePerNight: 3500,
        amenities: [],
        images: [],
        status: 'AVAILABLE',
      },
      {
        id: 'r2',
        roomNumber: '102',
        name: 'Available Room',
        type: 'Deluxe',
        description: null,
        capacity: 2,
        pricePerNight: 3500,
        amenities: [],
        images: [],
        status: 'AVAILABLE',
      },
      {
        id: 'r-wh',
        roomNumber: 'WH-01',
        name: 'Whole House',
        type: 'Whole House',
        description: null,
        capacity: 12,
        pricePerNight: 15000,
        amenities: [],
        images: [],
        status: 'AVAILABLE',
      },
    ])

    const availableRooms = await getPublicRoomsHandler({
      data: { checkIn: '2026-08-10', checkOut: '2026-08-12' },
    })
    expect(availableRooms.map((r) => r.id)).toEqual(['r2'])

    // 2. Room detail exposes unavailable override day in bookedRanges
    mockRoomFindFirst.mockResolvedValueOnce({
      id: 'r1',
      roomNumber: '101',
      name: 'Blocked via Override',
      type: 'Deluxe',
      description: null,
      capacity: 2,
      pricePerNight: 3500,
      amenities: [],
      images: [],
      status: 'AVAILABLE',
    })
    mockBookingFindMany.mockResolvedValueOnce([])
    mockBlockedDateFindMany.mockResolvedValueOnce([])
    mockRoomDateOverrideFindMany.mockResolvedValueOnce([{ date: '2026-08-11' }])

    const detail = await getPublicRoomByIdHandler({ data: { id: 'r1' } })
    expect(detail?.bookedRanges).toEqual([
      { checkIn: '2026-08-11', checkOut: '2026-08-12' },
    ])

    // 3. Guest booking rejects stays overlapping an unavailable override
    const tx = {
      room: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'r1',
          roomNumber: '101',
          capacity: 2,
          pricePerNight: 3500,
          type: 'Deluxe',
          deletedAt: null,
          status: 'AVAILABLE',
        }),
      },
      blockedDate: { findFirst: vi.fn().mockResolvedValue(null) },
      roomDateOverride: { findFirst: vi.fn().mockResolvedValue({ id: 'ov-1' }) },
      booking: { findFirst: vi.fn(), create: vi.fn() },
    }
    mockTransaction.mockImplementationOnce(
      async (cb: (t: typeof tx) => unknown) => cb(tx),
    )

    await expect(
      createPublicBookingHandler({
        data: {
          roomId: 'r1',
          checkIn: '2026-08-10',
          checkOut: '2026-08-12',
          guestsCount: 2,
          firstName: 'Juan',
          lastName: 'Cruz',
          phone: '09171234567',
        },
      }),
    ).rejects.toThrow(/unavailable for the selected dates/i)
    expect(tx.booking.create).not.toHaveBeenCalled()
  })
})
