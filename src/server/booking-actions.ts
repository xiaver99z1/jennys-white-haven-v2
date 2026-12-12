import { createServerFn } from '@tanstack/react-start'
import { prisma } from '#/lib/prisma'
import { logActivity } from '#/lib/logger'
import { authSession } from '#/lib/auth-helpers'
import { formatPeso } from '#/lib/formatters'
import { requirePermission } from '#/lib/require-permission'
import { createNotification } from '#/server/notification-actions'
import {
  DEFAULT_EXTRA_CHILD_FEE,
  DEFAULT_EXTRA_PERSON_FEE,
  isWholeHouseRoom,
} from '#/lib/constants/rooms'
import {
  validateMoneyField,
  validateTextField,
} from '#/lib/validation'
import type { BookingStatus, PaymentStatus } from '#/lib/constants/rooms'

export function calculateNights(
  checkIn: string | Date,
  checkOut: string | Date,
): number {
  const start = new Date(checkIn)
  const end = new Date(checkOut)

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error('Invalid check-in or check-out date.')
  }

  const diffMs = end.getTime() - start.getTime()
  const nights = Math.round(diffMs / (1000 * 60 * 60 * 24))

  if (nights < 1) {
    throw new Error('Check-out date must be after check-in date.')
  }

  return nights
}

export function validateBookingNumbers(
  guestsCount: number,
  totalAmount: number,
  amountPaid: number,
) {
  if (!Number.isInteger(guestsCount) || guestsCount < 1) {
    throw new Error('Guests count must be a whole number of at least 1.')
  }
  if (guestsCount > 30) {
    throw new Error('Guests count cannot exceed 30.')
  }
  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    throw new Error('Total amount must be a non-negative number.')
  }
  if (!Number.isFinite(amountPaid) || amountPaid < 0) {
    throw new Error('Amount paid must be a non-negative number.')
  }
  const moneyErr =
    validateMoneyField(totalAmount, {
      label: 'Total amount',
      min: 0,
      allowZero: true,
    }) ||
    validateMoneyField(amountPaid, {
      label: 'Amount paid',
      min: 0,
      allowZero: true,
    })
  if (moneyErr) {
    throw new Error(moneyErr)
  }
}

export function generateBookingReference(
  now: Date = new Date(),
  suffix?: string,
): string {
  const yyyy = now.getUTCFullYear()
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(now.getUTCDate()).padStart(2, '0')
  const rand =
    suffix ||
    Math.random().toString(36).substring(2, 6).toUpperCase().padEnd(4, 'X')
  return `JWH-${yyyy}${mm}${dd}-${rand}`
}

const PH_OFFSET_MS = 8 * 60 * 60 * 1000

export function toStayCalendarDay(dateInput: string | Date): string {
  if (
    typeof dateInput === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())
  ) {
    return dateInput.trim()
  }
  const d = new Date(dateInput)
  if (Number.isNaN(d.getTime())) {
    throw new Error('Invalid check-in or check-out date.')
  }
  return new Date(d.getTime() + PH_OFFSET_MS).toISOString().slice(0, 10)
}

export function getStayOverlapBounds(
  checkIn: string | Date,
  checkOut: string | Date,
) {
  const startDay = toStayCalendarDay(checkIn)
  const endDay = toStayCalendarDay(checkOut)
  return {
    startDay,
    endDay,
    checkInTimestamp: new Date(`${startDay}T14:00:00+08:00`),
    checkOutTimestamp: new Date(`${endDay}T12:00:00+08:00`),
    ltUpperBound: new Date(`${endDay}T00:00:00.000Z`),
    gtLowerBound: new Date(`${startDay}T14:00:00+08:00`),
  }
}

export async function assertNoBookingOverlap(
  tx: {
    booking: {
      findFirst: typeof prisma.booking.findFirst
    }
    blockedDate?: {
      findFirst: typeof prisma.blockedDate.findFirst
    }
    roomDateOverride?: {
      findFirst: typeof prisma.roomDateOverride.findFirst
    }
  },
  params: {
    targetRoom: {
      id: string
      roomNumber: string
      name: string
      type: string
    }
    checkInDate: Date
    checkOutDate: Date
    excludeBookingId?: string
    actionPrefix?: string
  },
) {
  const {
    targetRoom,
    checkInDate,
    checkOutDate,
    excludeBookingId,
    actionPrefix,
  } = params
  const isWholeHouse = isWholeHouseRoom(targetRoom)
  const prefix = actionPrefix ? `${actionPrefix}: ` : ''
  const datePhrase = actionPrefix ? 'those dates' : 'the selected dates'
  const bounds = getStayOverlapBounds(checkInDate, checkOutDate)

  if (tx.blockedDate?.findFirst) {
    const overlappingBlock = await tx.blockedDate.findFirst({
      where: {
        startDate: { lt: bounds.ltUpperBound },
        endDate: { gt: bounds.gtLowerBound },
        ...(isWholeHouse
          ? {
              OR: [{ roomId: null }, { room: { deletedAt: null } }],
            }
          : {
              OR: [
                { roomId: null },
                { roomId: targetRoom.id, room: { deletedAt: null } },
                {
                  room: {
                    deletedAt: null,
                    type: { equals: 'Whole House', mode: 'insensitive' },
                  },
                },
              ],
            }),
      },
      include: {
        room: {
          select: { roomNumber: true, name: true, type: true },
        },
      },
    })

    if (overlappingBlock) {
      const reason = overlappingBlock.reason.trim() || 'House Unavailable'
      if (
        !overlappingBlock.roomId ||
        isWholeHouseRoom(overlappingBlock.room)
      ) {
        throw new Error(
          `${prefix}Cannot book Room ${targetRoom.roomNumber} because the entire house is blocked for ${datePhrase} (${reason}).`,
        )
      }
      if (isWholeHouse && overlappingBlock.roomId !== targetRoom.id) {
        throw new Error(
          `${prefix}Cannot book Whole House (${targetRoom.roomNumber}) because Room ${overlappingBlock.room?.roomNumber ?? ''} is blocked for ${datePhrase} (${reason}).`,
        )
      }
      throw new Error(
        `${prefix}Room ${targetRoom.roomNumber} is blocked for ${datePhrase} (${reason}).`,
      )
    }
  }

  if (tx.roomDateOverride?.findFirst) {
    const unavailableOverride = await tx.roomDateOverride.findFirst({
      where: {
        date: { gte: bounds.startDay, lt: bounds.endDay },
        status: { in: ['OCCUPIED', 'MAINTENANCE', 'CLEANING', 'BLOCKED'] },
        ...(isWholeHouse
          ? { room: { deletedAt: null } }
          : {
              OR: [
                { roomId: targetRoom.id },
                {
                  room: {
                    deletedAt: null,
                    type: { equals: 'Whole House', mode: 'insensitive' },
                  },
                },
              ],
            }),
      },
      include: {
        room: { select: { roomNumber: true, name: true, type: true } },
      },
      orderBy: { date: 'asc' },
    })

    if (unavailableOverride) {
      const noteSuffix = unavailableOverride.note
        ? ` — ${unavailableOverride.note}`
        : ''
      throw new Error(
        `${prefix}Room ${unavailableOverride.room.roomNumber} is marked ${unavailableOverride.status.toLowerCase()} on ${unavailableOverride.date}${noteSuffix}.`,
      )
    }
  }

  const overlapping = await tx.booking.findFirst({
    where: {
      ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
      deletedAt: null,
      status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
      checkIn: { lt: bounds.ltUpperBound },
      checkOut: { gt: bounds.gtLowerBound },
      ...(isWholeHouse
        ? { room: { deletedAt: null } }
        : {
            OR: [
              { roomId: targetRoom.id },
              {
                room: {
                  deletedAt: null,
                  type: { equals: 'Whole House', mode: 'insensitive' },
                },
              },
            ],
          }),
    },
    include: {
      room: {
        select: { roomNumber: true, name: true, type: true },
      },
    },
  })

  if (!overlapping) return

  if (isWholeHouse && overlapping.roomId !== targetRoom.id) {
    throw new Error(
      `${prefix}Cannot book Whole House (${targetRoom.roomNumber}) because Room ${overlapping.room.roomNumber} (${overlapping.room.name}) is already booked for ${datePhrase} (${overlapping.bookingReference}).`,
    )
  }

  if (
    !isWholeHouse &&
    overlapping.roomId !== targetRoom.id &&
    isWholeHouseRoom(overlapping.room)
  ) {
    throw new Error(
      `${prefix}Cannot book Room ${targetRoom.roomNumber} because Whole House (${overlapping.room.roomNumber}) is already reserved for ${datePhrase} (${overlapping.bookingReference}).`,
    )
  }

  throw new Error(
    `${prefix}Room ${targetRoom.roomNumber} is already booked for ${datePhrase} (${overlapping.bookingReference}).`,
  )
}

// --- 1. GET BOOKINGS LIST ---
export async function getBookingsListHandler() {
  await requirePermission('view:bookings')

  const paymentProofClient = (
    prisma as { paymentProof?: typeof prisma.paymentProof }
  ).paymentProof
  const pendingProofRows = paymentProofClient?.findMany
    ? await paymentProofClient.findMany({
        where: { status: 'PENDING' },
        select: { bookingId: true },
      })
    : []
  const pendingProofCounts = new Map<string, number>()
  for (const row of pendingProofRows) {
    pendingProofCounts.set(
      row.bookingId,
      (pendingProofCounts.get(row.bookingId) ?? 0) + 1,
    )
  }

  const overrideClient = (
    prisma as { roomDateOverride?: typeof prisma.roomDateOverride }
  ).roomDateOverride
  const discountClient = (
    prisma as { discount?: typeof prisma.discount }
  ).discount

  const [bookings, rooms, guests, blockedDates, roomDateOverrides, discounts] =
    await Promise.all([
      prisma.booking.findMany({
        include: {
          room: true,
          guest: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.room.findMany({
        where: { deletedAt: null },
        orderBy: { roomNumber: 'asc' },
      }),
      prisma.guest.findMany({
        where: { deletedAt: null },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      }),
      prisma.blockedDate.findMany({
        where: {
          OR: [{ roomId: null }, { room: { deletedAt: null } }],
        },
        include: {
          room: {
            select: {
              id: true,
              roomNumber: true,
              name: true,
              type: true,
            },
          },
        },
        orderBy: { startDate: 'asc' },
      }),
      overrideClient?.findMany
        ? overrideClient.findMany({
            where: { room: { deletedAt: null } },
            orderBy: { date: 'asc' },
          })
        : Promise.resolve([]),
      discountClient?.findMany
        ? discountClient.findMany({
            where: {
              OR: [{ roomId: null }, { room: { deletedAt: null } }],
            },
            include: {
              room: {
                select: { id: true, roomNumber: true, name: true },
              },
            },
            orderBy: [{ isActive: 'desc' }, { startDate: 'asc' }],
          })
        : Promise.resolve([]),
    ])

  return {
    bookings: bookings.map((b) => ({
      ...b,
      totalAmount: Number(b.totalAmount),
      amountPaid: Number(b.amountPaid),
      room: {
        ...b.room,
        pricePerNight: Number(b.room.pricePerNight),
        extraPersonFee: Number(
          (b.room as { extraPersonFee?: unknown }).extraPersonFee ??
            DEFAULT_EXTRA_PERSON_FEE,
        ),
        extraChildFee: Number(
          (b.room as { extraChildFee?: unknown }).extraChildFee ??
            DEFAULT_EXTRA_CHILD_FEE,
        ),
      },
      pendingProofCount: pendingProofCounts.get(b.id) ?? 0,
    })),
    rooms: rooms.map((r) => ({
      ...r,
      pricePerNight: Number(r.pricePerNight),
      extraPersonFee: Number(
        (r as { extraPersonFee?: unknown }).extraPersonFee ??
          DEFAULT_EXTRA_PERSON_FEE,
      ),
      extraChildFee: Number(
        (r as { extraChildFee?: unknown }).extraChildFee ??
          DEFAULT_EXTRA_CHILD_FEE,
      ),
    })),
    guests,
    blockedDates,
    roomDateOverrides: roomDateOverrides.map((ov) => ({
      ...ov,
      pricePerNight: ov.pricePerNight !== null ? Number(ov.pricePerNight) : null,
      extraPersonFee:
        ov.extraPersonFee !== null ? Number(ov.extraPersonFee) : null,
      extraChildFee:
        ov.extraChildFee !== null ? Number(ov.extraChildFee) : null,
    })),
    discounts: discounts.map((d) => ({
      ...d,
      value: Number(d.value),
    })),
  }
}

export const getBookingsList = createServerFn({ method: 'GET' }).handler(
  getBookingsListHandler,
)

// --- 2. CREATE BOOKING ---
export interface CreateBookingInput {
  roomId: string
  guestId: string
  checkIn: string
  checkOut: string
  guestsCount: number
  totalAmount?: number
  amountPaid?: number
  paymentStatus?: PaymentStatus
  paymentMethod?: string
  status?: BookingStatus
  specialRequests?: string
}

export function validateCreateBooking(data: CreateBookingInput) {
  return data
}

export async function createBookingHandler({
  data,
}: {
  data: CreateBookingInput
}) {
  const admin = await requirePermission('create:bookings')

  const nights = calculateNights(data.checkIn, data.checkOut)
  const checkInDate = new Date(data.checkIn)
  const checkOutDate = new Date(data.checkOut)
  const guestsCount = Number(data.guestsCount)

  const { booking, room, guest, totalAmount } = await prisma.$transaction(
    async (tx) => {
      const targetRoom = await tx.room.findUnique({
        where: { id: data.roomId },
      })
      if (!targetRoom || targetRoom.deletedAt) {
        throw new Error('Selected room is not available.')
      }

      const targetGuest = await tx.guest.findUnique({
        where: { id: data.guestId },
      })
      if (!targetGuest || targetGuest.deletedAt) {
        throw new Error('Selected guest was not found.')
      }

      const computedTotal =
        data.totalAmount !== undefined
          ? Number(data.totalAmount)
          : nights * Number(targetRoom.pricePerNight)
      const amountPaid =
        data.amountPaid !== undefined ? Number(data.amountPaid) : 0

      validateBookingNumbers(guestsCount, computedTotal, amountPaid)

      if (guestsCount > targetRoom.capacity) {
        throw new Error(
          `Room ${targetRoom.roomNumber} has a maximum capacity of ${targetRoom.capacity} guests.`,
        )
      }

      const status: BookingStatus = data.status || 'PENDING'
      if (status !== 'CANCELLED' && status !== 'CHECKED_OUT') {
        await assertNoBookingOverlap(tx, {
          targetRoom,
          checkInDate,
          checkOutDate,
        })
      }

      const paymentStatus: PaymentStatus = data.paymentStatus || 'UNPAID'
      const paymentMethod = data.paymentMethod?.trim() || null
      const specialRequests = data.specialRequests?.trim() || null
      if (specialRequests) {
        const reqErr = validateTextField(specialRequests, {
          label: 'Special requests',
          required: false,
          maxLength: 500,
        })
        if (reqErr) {
          throw new Error(reqErr)
        }
      }

      const createdBooking = await tx.booking.create({
        data: {
          bookingReference: generateBookingReference(),
          roomId: data.roomId,
          guestId: data.guestId,
          checkIn: checkInDate,
          checkOut: checkOutDate,
          nights,
          guestsCount,
          totalAmount: computedTotal,
          amountPaid,
          paymentStatus,
          paymentMethod,
          status,
          specialRequests,
        },
      })

      if (amountPaid > 0) {
        await tx.payment.create({
          data: {
            bookingId: createdBooking.id,
            amount: amountPaid,
            method: paymentMethod || 'CASH',
            notes: 'Initial payment at booking creation',
            receivedById: admin.id,
          },
        })
      }

      if (status === 'CHECKED_IN') {
        await tx.room.update({
          where: { id: targetRoom.id },
          data: { status: 'OCCUPIED' },
        })
      }

      return {
        booking: createdBooking,
        room: targetRoom,
        guest: targetGuest,
        totalAmount: computedTotal,
      }
    },
    { isolationLevel: 'Serializable' },
  )

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'BOOKING_CREATED',
    description: `Created booking ${booking.bookingReference} for ${guest.firstName} ${guest.lastName} in Room ${room.roomNumber} (${nights} night(s), ${formatPeso(totalAmount)})`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  await createNotification({
    type: 'BOOKING_CREATED',
    title: `New Booking: ${booking.bookingReference}`,
    message: `${guest.firstName} ${guest.lastName} · Room ${room.roomNumber} (${nights} night(s))`,
    href: '/admin/bookings',
  })

  return {
    success: true,
    booking: {
      ...booking,
      totalAmount: Number(booking.totalAmount),
      amountPaid: Number(booking.amountPaid),
    },
  }
}

export const createBooking = createServerFn({ method: 'POST' })
  .validator(validateCreateBooking)
  .handler(createBookingHandler)

// --- 3. UPDATE BOOKING ---
export interface UpdateBookingInput {
  id: string
  roomId: string
  guestId: string
  checkIn: string
  checkOut: string
  guestsCount: number
  totalAmount: number
  amountPaid: number
  paymentStatus: PaymentStatus
  paymentMethod?: string
  status: BookingStatus
  specialRequests?: string
}

export function validateUpdateBooking(data: UpdateBookingInput) {
  return data
}

export async function updateBookingHandler({
  data,
}: {
  data: UpdateBookingInput
}) {
  const admin = await requirePermission('update:bookings')

  const nights = calculateNights(data.checkIn, data.checkOut)
  const checkInDate = new Date(data.checkIn)
  const checkOutDate = new Date(data.checkOut)
  const guestsCount = Number(data.guestsCount)
  const totalAmount = Number(data.totalAmount)
  const amountPaid = Number(data.amountPaid)

  validateBookingNumbers(guestsCount, totalAmount, amountPaid)

  const {
    existingBooking,
    updatedBooking,
    room,
    guest,
    nextPaymentMethod,
    nextSpecialRequests,
  } = await prisma.$transaction(async (tx) => {
    const existing = await tx.booking.findUnique({
      where: { id: data.id },
      include: { room: true, guest: true },
    })

    if (!existing) {
      throw new Error('Booking not found.')
    }

    const targetRoom = await tx.room.findUnique({
      where: { id: data.roomId },
    })
    if (!targetRoom || targetRoom.deletedAt) {
      throw new Error('Selected room is not available.')
    }

    const targetGuest = await tx.guest.findUnique({
      where: { id: data.guestId },
    })
    if (!targetGuest || targetGuest.deletedAt) {
      throw new Error('Selected guest was not found.')
    }

    if (guestsCount > targetRoom.capacity) {
      throw new Error(
        `Room ${targetRoom.roomNumber} has a maximum capacity of ${targetRoom.capacity} guests.`,
      )
    }

    if (data.status !== 'CANCELLED' && data.status !== 'CHECKED_OUT') {
      await assertNoBookingOverlap(tx, {
        targetRoom,
        checkInDate,
        checkOutDate,
        excludeBookingId: data.id,
      })
    }

    const resolvedPaymentMethod =
      data.paymentMethod !== undefined
        ? data.paymentMethod.trim() || null
        : existing.paymentMethod
    const resolvedSpecialRequests =
      data.specialRequests !== undefined
        ? data.specialRequests.trim() || null
        : existing.specialRequests
    if (resolvedSpecialRequests && data.specialRequests !== undefined) {
      const reqErr = validateTextField(resolvedSpecialRequests, {
        label: 'Special requests',
        required: false,
        maxLength: 500,
      })
      if (reqErr) {
        throw new Error(reqErr)
      }
    }

    const updated = await tx.booking.update({
      where: { id: data.id },
      data: {
        roomId: data.roomId,
        guestId: data.guestId,
        checkIn: checkInDate,
        checkOut: checkOutDate,
        nights,
        guestsCount,
        totalAmount,
        amountPaid,
        paymentStatus: data.paymentStatus,
        paymentMethod: resolvedPaymentMethod,
        status: data.status,
        specialRequests: resolvedSpecialRequests,
      },
    })

    const paymentDelta = amountPaid - Number(existing.amountPaid)
    if (paymentDelta > 0) {
      await tx.payment.create({
        data: {
          bookingId: data.id,
          amount: paymentDelta,
          method: resolvedPaymentMethod || 'CASH',
          notes: 'Payment adjustment via booking edit',
          receivedById: admin.id,
        },
      })
    }

    // If booking was previously CHECKED_IN and moved rooms or left CHECKED_IN without checking out, release old room if no other active CHECKED_IN exists
    if (
      existing.status === 'CHECKED_IN' &&
      (existing.roomId !== data.roomId ||
        (data.status !== 'CHECKED_IN' && data.status !== 'CHECKED_OUT'))
    ) {
      const otherCheckedIn = await tx.booking.findFirst({
        where: {
          id: { not: data.id },
          roomId: existing.roomId,
          deletedAt: null,
          status: 'CHECKED_IN',
        },
      })
      if (!otherCheckedIn) {
        await tx.room.update({
          where: { id: existing.roomId },
          data: { status: 'AVAILABLE' },
        })
      }
    }

    if (data.status === 'CHECKED_IN') {
      await tx.room.update({
        where: { id: targetRoom.id },
        data: { status: 'OCCUPIED' },
      })
    } else if (
      data.status === 'CHECKED_OUT' &&
      existing.status !== 'CHECKED_OUT'
    ) {
      await tx.room.update({
        where: { id: targetRoom.id },
        data: { status: 'CLEANING' },
      })
    }

    return {
      existingBooking: existing,
      updatedBooking: updated,
      room: targetRoom,
      guest: targetGuest,
      nextPaymentMethod: resolvedPaymentMethod,
      nextSpecialRequests: resolvedSpecialRequests,
    }
  }, { isolationLevel: 'Serializable' })

  const changes: string[] = []
  if (data.roomId !== existingBooking.roomId) {
    changes.push(
      `Room: "${existingBooking.room.roomNumber}" → "${room.roomNumber}"`,
    )
  }
  if (data.guestId !== existingBooking.guestId) {
    changes.push(
      `Guest: "${existingBooking.guest.firstName} ${existingBooking.guest.lastName}" → "${guest.firstName} ${guest.lastName}"`,
    )
  }
  if (data.status !== existingBooking.status) {
    changes.push(`Status: ${existingBooking.status} → ${data.status}`)
  }
  if (data.paymentStatus !== existingBooking.paymentStatus) {
    changes.push(
      `Payment Status: ${existingBooking.paymentStatus} → ${data.paymentStatus}`,
    )
  }
  if (amountPaid !== Number(existingBooking.amountPaid)) {
    changes.push(
      `Amount Paid: ₱${Number(existingBooking.amountPaid)} → ₱${amountPaid}`,
    )
  }
  if (totalAmount !== Number(existingBooking.totalAmount)) {
    changes.push(
      `Total: ₱${Number(existingBooking.totalAmount)} → ₱${totalAmount}`,
    )
  }
  if (nights !== existingBooking.nights) {
    changes.push(`Nights: ${existingBooking.nights} → ${nights}`)
  }
  if (guestsCount !== existingBooking.guestsCount) {
    changes.push(`Guests: ${existingBooking.guestsCount} → ${guestsCount}`)
  }
  if (nextPaymentMethod !== existingBooking.paymentMethod) {
    changes.push(
      `Payment Method: "${existingBooking.paymentMethod || 'None'}" → "${nextPaymentMethod || 'None'}"`,
    )
  }
  if (nextSpecialRequests !== existingBooking.specialRequests) {
    changes.push(
      `Special Requests: "${existingBooking.specialRequests || 'None'}" → "${nextSpecialRequests || 'None'}"`,
    )
  }

  const logDetails =
    changes.length > 0
      ? `Updated booking ${existingBooking.bookingReference}: [ ${changes.join(' | ')} ]`
      : `Saved booking ${existingBooking.bookingReference} with no field changes.`

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'BOOKING_UPDATED',
    description: logDetails,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return {
    success: true,
    booking: {
      ...updatedBooking,
      totalAmount: Number(updatedBooking.totalAmount),
      amountPaid: Number(updatedBooking.amountPaid),
    },
  }
}

export const updateBooking = createServerFn({ method: 'POST' })
  .validator(validateUpdateBooking)
  .handler(updateBookingHandler)

// --- 4. SOFT DELETE BOOKING ---
export function validateBookingId(data: { id: string }) {
  return data
}

export async function deleteBookingHandler({
  data,
}: {
  data: { id: string }
}) {
  const admin = await requirePermission('delete:bookings')

  const booking = await prisma.$transaction(async (tx) => {
    const target = await tx.booking.findUnique({
      where: { id: data.id },
      include: { room: true, guest: true },
    })
    if (!target) {
      throw new Error('Booking not found.')
    }

    await tx.booking.update({
      where: { id: data.id },
      data: { deletedAt: new Date() },
    })

    if (target.status === 'CHECKED_IN') {
      const otherCheckedIn = await tx.booking.findFirst({
        where: {
          id: { not: data.id },
          roomId: target.roomId,
          deletedAt: null,
          status: 'CHECKED_IN',
        },
      })
      if (!otherCheckedIn) {
        await tx.room.update({
          where: { id: target.roomId },
          data: { status: 'AVAILABLE' },
        })
      }
    }

    return target
  })

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'BOOKING_DELETED',
    description: `Archived booking ${booking.bookingReference} (${booking.guest.firstName} ${booking.guest.lastName} - Room ${booking.room.roomNumber})`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return { success: true }
}

export const deleteBooking = createServerFn({ method: 'POST' })
  .validator(validateBookingId)
  .handler(deleteBookingHandler)

// --- 5. RESTORE ARCHIVED BOOKING ---
export async function restoreBookingHandler({
  data,
}: {
  data: { id: string }
}) {
  const admin = await requirePermission('delete:bookings')

  const booking = await prisma.$transaction(async (tx) => {
    const target = await tx.booking.findUnique({
      where: { id: data.id },
      include: { room: true, guest: true },
    })
    if (!target) {
      throw new Error('Booking not found.')
    }
    if (target.room.deletedAt) {
      throw new Error('Selected room is not available.')
    }
    if (target.guest.deletedAt) {
      throw new Error('Selected guest was not found.')
    }

    if (target.status !== 'CANCELLED' && target.status !== 'CHECKED_OUT') {
      await assertNoBookingOverlap(tx, {
        targetRoom: target.room,
        checkInDate: target.checkIn,
        checkOutDate: target.checkOut,
        excludeBookingId: data.id,
        actionPrefix: 'Cannot restore booking',
      })
    }

    await tx.booking.update({
      where: { id: data.id },
      data: { deletedAt: null },
    })

    if (target.status === 'CHECKED_IN') {
      await tx.room.update({
        where: { id: target.roomId },
        data: { status: 'OCCUPIED' },
      })
    }

    return target
  }, { isolationLevel: 'Serializable' })

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'BOOKING_RESTORED',
    description: `Restored booking ${booking.bookingReference} (${booking.guest.firstName} ${booking.guest.lastName} - Room ${booking.room.roomNumber}) from archive`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return { success: true }
}

export const restoreBooking = createServerFn({ method: 'POST' })
  .validator(validateBookingId)
  .handler(restoreBookingHandler)

// --- 6. BLOCKED / BLACKOUT DATES ---
export interface CreateBlockedDateInput {
  roomId?: string | null
  startDate: string
  endDate: string
  reason: string
}

export function validateCreateBlockedDate(data: CreateBlockedDateInput) {
  return data
}

export async function createBlockedDateHandler({
  data,
}: {
  data: CreateBlockedDateInput
}) {
  const admin = await requirePermission('create:bookings')

  const nights = calculateNights(data.startDate, data.endDate)
  const bounds = getStayOverlapBounds(data.startDate, data.endDate)
  const startDate = bounds.checkInTimestamp
  const endDate = bounds.checkOutTimestamp
  const reason = data.reason.trim() || 'Personal / Family Use'
  const reasonErr = validateTextField(reason, {
    label: 'Reason',
    required: true,
    minLength: 2,
    maxLength: 120,
  })
  if (reasonErr) {
    throw new Error(reasonErr)
  }
  const roomId = data.roomId?.trim() || null

  const { created, scopeLabel } = await prisma.$transaction(
    async (tx) => {
      let targetRoom: {
        id: string
        roomNumber: string
        name: string
        type: string
        deletedAt: Date | null
      } | null = null

      if (roomId) {
        targetRoom = await tx.room.findUnique({
          where: { id: roomId },
          select: {
            id: true,
            roomNumber: true,
            name: true,
            type: true,
            deletedAt: true,
          },
        })
        if (!targetRoom || targetRoom.deletedAt) {
          throw new Error('Selected room is not available.')
        }
      }

      const blocksEntireProperty =
        !targetRoom || isWholeHouseRoom(targetRoom)

      const conflictingBooking = await tx.booking.findFirst({
        where: {
          deletedAt: null,
          status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
          checkIn: { lt: bounds.ltUpperBound },
          checkOut: { gt: bounds.gtLowerBound },
          ...(blocksEntireProperty
            ? { room: { deletedAt: null } }
            : {
                OR: [
                  { roomId: targetRoom!.id },
                  {
                    room: {
                      deletedAt: null,
                      type: { equals: 'Whole House', mode: 'insensitive' },
                    },
                  },
                ],
              }),
        },
        include: {
          room: { select: { roomNumber: true, name: true } },
        },
      })

      if (conflictingBooking) {
        throw new Error(
          `Cannot block these dates because Room ${conflictingBooking.room.roomNumber} (${conflictingBooking.room.name}) already has an active reservation (${conflictingBooking.bookingReference}).`,
        )
      }

      const record = await tx.blockedDate.create({
        data: {
          roomId: targetRoom ? targetRoom.id : null,
          startDate,
          endDate,
          reason,
          createdById: admin.id,
        },
        include: {
          room: {
            select: {
              id: true,
              roomNumber: true,
              name: true,
              type: true,
            },
          },
        },
      })

      return {
        created: record,
        scopeLabel: targetRoom
          ? `Room ${targetRoom.roomNumber} (${targetRoom.name})`
          : 'Entire Property (All Rooms)',
      }
    },
    { isolationLevel: 'Serializable' },
  )

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'BLOCKED_DATE_CREATED',
    description: `Blocked dates ${data.startDate} to ${data.endDate} (${nights} night(s)) for ${scopeLabel} — Reason: "${reason}"`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return {
    success: true,
    blockedDate: created,
  }
}

export const createBlockedDate = createServerFn({ method: 'POST' })
  .validator(validateCreateBlockedDate)
  .handler(createBlockedDateHandler)

export async function deleteBlockedDateHandler({
  data,
}: {
  data: { id: string }
}) {
  const admin = await requirePermission('delete:bookings')

  const existing = await prisma.blockedDate.findUnique({
    where: { id: data.id },
    include: {
      room: { select: { roomNumber: true, name: true } },
    },
  })
  if (!existing) {
    throw new Error('Blocked date entry not found.')
  }

  await prisma.blockedDate.delete({
    where: { id: data.id },
  })

  const scopeLabel = existing.room
    ? `Room ${existing.room.roomNumber} (${existing.room.name})`
    : 'Entire Property (All Rooms)'

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'BLOCKED_DATE_DELETED',
    description: `Unblocked dates (${existing.startDate.toISOString().slice(0, 10)} → ${existing.endDate.toISOString().slice(0, 10)}) for ${scopeLabel} ("${existing.reason}")`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return { success: true }
}

export const deleteBlockedDate = createServerFn({ method: 'POST' })
  .validator(validateBookingId)
  .handler(deleteBlockedDateHandler)
