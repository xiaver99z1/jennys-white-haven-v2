import { createServerFn } from '@tanstack/react-start'
import { prisma } from '#/lib/prisma'
import {
  DEFAULT_EXTRA_CHILD_FEE,
  DEFAULT_EXTRA_PERSON_FEE,
  calculateExtraGuestsFee,
  formatExtraGuestsNote,
  isWholeHouseRoom,
} from '#/lib/constants/rooms'
import {
  formatPeso,
  formatPhDate,
  isValidCalendarDate,
} from '#/lib/formatters'
import { nextIsoDay, UNAVAILABLE_ROOM_DAY_STATUSES } from '#/lib/pricing'
import { normalizePhoneForStorage, phonesMatch } from '#/lib/phone'
import { isBase64DataUrl, resolvePublicMediaUrl } from '#/lib/r2'
import {
  validateBookingReferenceField,
  validateEmailField,
  validateLookupContactField,
  validatePersonName,
  validatePhoneField,
  validateTextField,
} from '#/lib/validation'
import {
  calculateNights,
  generateBookingReference,
  getStayOverlapBounds,
} from '#/server/booking-actions'
import { sendBookingConfirmationEmail } from '#/lib/email'
import { createNotification } from '#/server/notification-actions'
import type {
  PublicBookingLookupResult,
  PublicRoomItem,
  RoomType,
} from '#/types'

export interface PublicRoomsSearchInput {
  checkIn?: string
  checkOut?: string
  guests?: number
  type?: string
  limit?: number
}

export function validatePublicRoomsSearch(data?: PublicRoomsSearchInput) {
  return data ?? {}
}

function serializeRoom(r: {
  id: string
  roomNumber: string
  name: string
  type: string
  description: string | null
  capacity: number
  pricePerNight: unknown
  extraPersonFee?: unknown
  extraChildFee?: unknown
  amenities: string[]
  images: string[]
  status: PublicRoomItem['status']
}): PublicRoomItem {
  return {
    id: r.id,
    roomNumber: r.roomNumber,
    name: r.name,
    type: r.type as RoomType,
    description: r.description,
    capacity: r.capacity,
    pricePerNight: Number(r.pricePerNight),
    extraPersonFee: Number(r.extraPersonFee ?? DEFAULT_EXTRA_PERSON_FEE),
    extraChildFee: Number(r.extraChildFee ?? DEFAULT_EXTRA_CHILD_FEE),
    amenities: r.amenities,
    images: r.images
      .filter((img) => Boolean(img.trim()) && !isBase64DataUrl(img))
      .map((img) => resolvePublicMediaUrl(img)),
    status: r.status,
  }
}

export async function getPublicRoomsHandler({
  data,
}: {
  data?: PublicRoomsSearchInput
}): Promise<PublicRoomItem[]> {
  const guests =
    data?.guests && Number.isFinite(data.guests) && data.guests > 0
      ? data.guests
      : undefined
  const type = data?.type && data.type !== 'ALL' ? data.type : undefined
  const limit =
    typeof data?.limit === 'number' &&
    Number.isInteger(data.limit) &&
    data.limit > 0
      ? Math.min(data.limit, 50)
      : undefined

  const hasValidDates =
    isValidCalendarDate(data?.checkIn) &&
    isValidCalendarDate(data.checkOut) &&
    data.checkIn < data.checkOut

  const unavailableRoomIds = new Set<string>()
  let wholeHouseBooked = false
  let anyRoomBooked = false
  if (hasValidDates) {
    const bounds = getStayOverlapBounds(data.checkIn!, data.checkOut!)
    const overrideClient = (
      prisma as { roomDateOverride?: typeof prisma.roomDateOverride }
    ).roomDateOverride
    const [overlapping, overlappingBlocks, overlappingOverrides] =
      await Promise.all([
        prisma.booking.findMany({
          where: {
            deletedAt: null,
            room: { deletedAt: null },
            status: { in: ['CONFIRMED', 'CHECKED_IN'] },
            checkIn: { lt: bounds.ltUpperBound },
            checkOut: { gt: bounds.gtLowerBound },
          },
          select: {
            roomId: true,
            room: { select: { type: true } },
          },
        }),
        prisma.blockedDate.findMany({
          where: {
            startDate: { lt: bounds.ltUpperBound },
            endDate: { gt: bounds.gtLowerBound },
            OR: [{ roomId: null }, { room: { deletedAt: null } }],
          },
          select: {
            roomId: true,
            room: { select: { type: true, deletedAt: true } },
          },
        }),
        overrideClient?.findMany
          ? overrideClient.findMany({
              where: {
                date: { gte: bounds.startDay, lt: bounds.endDay },
                status: { in: UNAVAILABLE_ROOM_DAY_STATUSES },
                room: { deletedAt: null },
              },
              select: {
                roomId: true,
                room: { select: { type: true } },
              },
            })
          : Promise.resolve([]),
      ])
    for (const b of overlapping) {
      anyRoomBooked = true
      unavailableRoomIds.add(b.roomId)
      if (isWholeHouseRoom(b.room)) {
        wholeHouseBooked = true
      }
    }
    for (const block of overlappingBlocks) {
      if (block.room?.deletedAt) continue
      anyRoomBooked = true
      if (!block.roomId || isWholeHouseRoom(block.room)) {
        wholeHouseBooked = true
      } else {
        unavailableRoomIds.add(block.roomId)
      }
    }
    for (const ov of overlappingOverrides) {
      anyRoomBooked = true
      unavailableRoomIds.add(ov.roomId)
      if (isWholeHouseRoom(ov.room)) {
        wholeHouseBooked = true
      }
    }
  }

  if (wholeHouseBooked) {
    return []
  }

  const rooms = await prisma.room.findMany({
    where: {
      deletedAt: null,
      status: { not: 'MAINTENANCE' },
      ...(guests ? { capacity: { gte: guests } } : {}),
      ...(type ? { type: { equals: type, mode: 'insensitive' } } : {}),
    },
    orderBy: { pricePerNight: 'asc' },
    ...(!hasValidDates && limit ? { take: limit } : {}),
  })

  const filtered = rooms
    .filter(
      (r) =>
        !unavailableRoomIds.has(r.id) &&
        !(anyRoomBooked && isWholeHouseRoom(r)),
    )
    .map(serializeRoom)

  return limit ? filtered.slice(0, limit) : filtered
}

export const getPublicRooms = createServerFn({ method: 'GET' })
  .validator(validatePublicRoomsSearch)
  .handler(getPublicRoomsHandler)

export async function getPublicRoomPriceRangeHandler(): Promise<{
  minPrice: number
  maxPrice: number
} | null> {
  const agg = await prisma.room.aggregate({
    where: {
      deletedAt: null,
      status: { not: 'MAINTENANCE' },
    },
    _min: { pricePerNight: true },
    _max: { pricePerNight: true },
  })
  const minPrice =
    agg._min.pricePerNight !== null ? Number(agg._min.pricePerNight) : null
  const maxPrice =
    agg._max.pricePerNight !== null ? Number(agg._max.pricePerNight) : null
  if (
    minPrice === null ||
    maxPrice === null ||
    !Number.isFinite(minPrice) ||
    !Number.isFinite(maxPrice) ||
    minPrice <= 0
  ) {
    return null
  }
  return { minPrice, maxPrice }
}

export const getPublicRoomPriceRange = createServerFn({ method: 'GET' }).handler(
  getPublicRoomPriceRangeHandler,
)

export function validatePublicRoomId(data: { id: string }) {
  return data
}

export async function getPublicRoomByIdHandler({
  data,
}: {
  data: { id: string }
}): Promise<PublicRoomItem | null> {
  const room = await prisma.room.findFirst({
    where: { id: data.id, deletedAt: null },
  })
  if (!room) return null

  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)

  let bookedRanges: Array<{ checkIn: string; checkOut: string }> = []
  try {
    const isWholeHouse = isWholeHouseRoom(room)
    const todayPhIso = formatPhDate(startOfToday)
    const overrideClient = (
      prisma as { roomDateOverride?: typeof prisma.roomDateOverride }
    ).roomDateOverride
    const [activeBookings, activeBlockedDates, activeOverrides] =
      await Promise.all([
        prisma.booking.findMany({
          where: {
            deletedAt: null,
            status: { in: ['CONFIRMED', 'CHECKED_IN'] },
            checkOut: { gt: startOfToday },
            ...(isWholeHouse
              ? { room: { deletedAt: null } }
              : {
                  OR: [
                    { roomId: room.id },
                    {
                      room: {
                        deletedAt: null,
                        type: { equals: 'Whole House', mode: 'insensitive' },
                      },
                    },
                  ],
                }),
          },
          select: { checkIn: true, checkOut: true },
          orderBy: { checkIn: 'asc' },
        }),
        prisma.blockedDate.findMany({
          where: {
            endDate: { gt: startOfToday },
            ...(isWholeHouse
              ? {
                  OR: [{ roomId: null }, { room: { deletedAt: null } }],
                }
              : {
                  OR: [
                    { roomId: null },
                    { roomId: room.id, room: { deletedAt: null } },
                    {
                      room: {
                        deletedAt: null,
                        type: { equals: 'Whole House', mode: 'insensitive' },
                      },
                    },
                  ],
                }),
          },
          select: { startDate: true, endDate: true },
          orderBy: { startDate: 'asc' },
        }),
        overrideClient?.findMany
          ? overrideClient.findMany({
              where: {
                date: { gte: todayPhIso },
                status: { in: UNAVAILABLE_ROOM_DAY_STATUSES },
                ...(isWholeHouse
                  ? { room: { deletedAt: null } }
                  : {
                      OR: [
                        { roomId: room.id },
                        {
                          room: {
                            deletedAt: null,
                            type: {
                              equals: 'Whole House',
                              mode: 'insensitive',
                            },
                          },
                        },
                      ],
                    }),
              },
              select: { date: true },
              orderBy: { date: 'asc' },
            })
          : Promise.resolve([]),
      ])
    bookedRanges = [
      ...activeBookings.map((b) => ({
        checkIn: formatPhDate(b.checkIn),
        checkOut: formatPhDate(b.checkOut),
      })),
      ...activeBlockedDates.map((b) => ({
        checkIn: formatPhDate(b.startDate),
        checkOut: formatPhDate(b.endDate),
      })),
      ...activeOverrides.map((ov) => ({
        checkIn: ov.date,
        checkOut: nextIsoDay(ov.date),
      })),
    ]
  } catch {
    bookedRanges = []
  }

  return {
    ...serializeRoom(room),
    bookedRanges,
  }
}

export const getPublicRoomById = createServerFn({ method: 'GET' })
  .validator(validatePublicRoomId)
  .handler(getPublicRoomByIdHandler)

export interface CreatePublicBookingInput {
  roomId: string
  checkIn: string
  checkOut: string
  guestsCount: number
  extraChildren?: number
  extraAdults?: number
  firstName: string
  lastName: string
  phone: string
  email?: string
  specialRequests?: string
}

export function validateCreatePublicBooking(data: CreatePublicBookingInput) {
  return data
}

export async function createPublicBookingHandler({
  data,
}: {
  data: CreatePublicBookingInput
}): Promise<{
  success: true
  bookingReference: string
  totalAmount: number
  nights: number
}> {
  if (!isValidCalendarDate(data.checkIn) || !isValidCalendarDate(data.checkOut)) {
    throw new Error('Please provide valid check-in and check-out dates.')
  }

  const bounds = getStayOverlapBounds(data.checkIn, data.checkOut)
  const checkInDate = bounds.checkInTimestamp
  const checkOutDate = bounds.checkOutTimestamp
  const nights = calculateNights(checkInDate, checkOutDate)

  const firstName = data.firstName.trim()
  const lastName = data.lastName.trim()
  const phone = normalizePhoneForStorage(data.phone)
  const email = data.email?.trim() || null

  const firstNameErr = validatePersonName(firstName, { label: 'First name' })
  const lastNameErr = validatePersonName(lastName, { label: 'Last name' })
  const phoneErr = validatePhoneField(data.phone, { required: true })
  const emailErr = validateEmailField(email, { required: false })
  const requestErr = validateTextField(data.specialRequests, {
    label: 'Special requests',
    required: false,
    maxLength: 500,
  })
  const firstValidationError =
    firstNameErr || lastNameErr || phoneErr || emailErr || requestErr
  if (firstValidationError) {
    throw new Error(firstValidationError)
  }

  if (!firstName || !lastName || !phone) {
    throw new Error('First name, last name, and phone number are required.')
  }

  const guestsCount = Number(data.guestsCount)
  if (!Number.isInteger(guestsCount) || guestsCount < 1) {
    throw new Error('Number of guests must be at least 1.')
  }

  const extraChildren = Number(data.extraChildren ?? 0)
  const extraAdults = Number(data.extraAdults ?? 0)
  if (
    !Number.isInteger(extraChildren) ||
    extraChildren < 0 ||
    extraChildren > 15 ||
    !Number.isInteger(extraAdults) ||
    extraAdults < 0 ||
    extraAdults > 15
  ) {
    throw new Error(
      'Additional person counts must be whole numbers between 0 and 15.',
    )
  }

  const { booking, room, totalAmount, emailMatchesGuestRecord: hasMatchingGuestEmail } =
    await prisma.$transaction(
    async (tx) => {
      const targetRoom = await tx.room.findUnique({
        where: { id: data.roomId },
      })
      if (!targetRoom || targetRoom.deletedAt || targetRoom.status === 'MAINTENANCE') {
        throw new Error('Selected room is not available for booking.')
      }

      if (guestsCount > targetRoom.capacity) {
        throw new Error(
          `Room ${targetRoom.roomNumber} accommodates up to ${targetRoom.capacity} guests.`,
        )
      }

      const isWholeHouse = isWholeHouseRoom(targetRoom)

      if ((tx as { blockedDate?: typeof prisma.blockedDate }).blockedDate?.findFirst) {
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
                    { roomId: data.roomId, room: { deletedAt: null } },
                    {
                      room: {
                        deletedAt: null,
                        type: { equals: 'Whole House', mode: 'insensitive' },
                      },
                    },
                  ],
                }),
          },
        })
        if (overlappingBlock) {
          throw new Error(
            'Sorry, the property is unavailable for the selected dates.',
          )
        }
      }

      const txOverrideClient = (
        tx as { roomDateOverride?: typeof prisma.roomDateOverride }
      ).roomDateOverride
      if (txOverrideClient?.findFirst) {
        const overlappingOverride = await txOverrideClient.findFirst({
          where: {
            date: { gte: bounds.startDay, lt: bounds.endDay },
            status: { in: UNAVAILABLE_ROOM_DAY_STATUSES },
            ...(isWholeHouse
              ? { room: { deletedAt: null } }
              : {
                  OR: [
                    { roomId: data.roomId },
                    {
                      room: {
                        deletedAt: null,
                        type: { equals: 'Whole House', mode: 'insensitive' },
                      },
                    },
                  ],
                }),
          },
          select: { id: true },
        })
        if (overlappingOverride) {
          throw new Error(
            'Sorry, this room is unavailable for the selected dates.',
          )
        }
      }

      const overlapping = await tx.booking.findFirst({
        where: {
          deletedAt: null,
          status: { in: ['CONFIRMED', 'CHECKED_IN'] },
          checkIn: { lt: bounds.ltUpperBound },
          checkOut: { gt: bounds.gtLowerBound },
          ...(isWholeHouse
            ? { room: { deletedAt: null } }
            : {
                OR: [
                  { roomId: data.roomId },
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
          room: { select: { type: true } },
        },
      })
      if (overlapping) {
        if (isWholeHouse && !isWholeHouseRoom(overlapping.room)) {
          throw new Error(
            'Sorry, the Whole House cannot be reserved for the selected dates because one or more rooms are already booked.',
          )
        }
        if (!isWholeHouse && isWholeHouseRoom(overlapping.room)) {
          throw new Error(
            'Sorry, the entire house is already reserved for an exclusive stay on the selected dates.',
          )
        }
        throw new Error(
          'Sorry, this room is already reserved for the selected dates.',
        )
      }

      // Resolve guest safely without attaching to an unrelated guest profile
      let guest = null as { id: string; email?: string | null } | null
      let emailMatchesGuestRecord = Boolean(email)
      if (email) {
        const byEmail = await tx.guest.findFirst({
          where: { email: { equals: email, mode: 'insensitive' } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            phone: true,
            email: true,
            deletedAt: true,
          },
        })
        if (byEmail) {
          const samePerson =
            byEmail.deletedAt === null &&
            phonesMatch(byEmail.phone, phone) &&
            byEmail.firstName.trim().toLowerCase() === firstName.toLowerCase() &&
            byEmail.lastName.trim().toLowerCase() === lastName.toLowerCase()
          if (!samePerson) {
            throw new Error(
              'A guest profile with this email already exists with different details. Please verify your name and phone number, or leave email blank.',
            )
          }
          guest = { id: byEmail.id, email: byEmail.email }
        }
      }

      if (!guest) {
        if (
          typeof (tx.guest as { findMany?: typeof prisma.guest.findMany })
            .findMany === 'function'
        ) {
          const sameNameGuests = await tx.guest.findMany({
            where: {
              deletedAt: null,
              firstName: { equals: firstName, mode: 'insensitive' },
              lastName: { equals: lastName, mode: 'insensitive' },
            },
            select: { id: true, phone: true, email: true },
          })
          const matchedByPhone = sameNameGuests.find((candidate) =>
            phonesMatch(candidate.phone, phone),
          )
          if (matchedByPhone) {
            guest = { id: matchedByPhone.id, email: matchedByPhone.email }
          }
        } else {
          guest = await tx.guest.findFirst({
            where: {
              deletedAt: null,
              phone,
              firstName: { equals: firstName, mode: 'insensitive' },
              lastName: { equals: lastName, mode: 'insensitive' },
            },
            select: { id: true, email: true },
          })
        }

        if (guest && email) {
          if (
            !guest.email &&
            typeof (tx.guest as { update?: typeof prisma.guest.update })
              .update === 'function'
          ) {
            await tx.guest.update({
              where: { id: guest.id },
              data: { email },
            })
            guest.email = email
            emailMatchesGuestRecord = true
          } else {
            emailMatchesGuestRecord = Boolean(
              guest.email &&
                guest.email.trim().toLowerCase() === email.toLowerCase(),
            )
          }
        }
      }

      if (!guest) {
        guest = await tx.guest.create({
          data: {
            firstName,
            lastName,
            phone,
            email,
          },
          select: { id: true, email: true },
        })
      }

      const duplicatePending = await tx.booking.findFirst({
        where: {
          guestId: guest.id,
          deletedAt: null,
          status: 'PENDING',
          checkIn: { lt: bounds.ltUpperBound },
          checkOut: { gt: bounds.gtLowerBound },
          ...(isWholeHouse
            ? { room: { deletedAt: null } }
            : {
                OR: [
                  { roomId: data.roomId },
                  {
                    room: {
                      deletedAt: null,
                      type: { equals: 'Whole House', mode: 'insensitive' },
                    },
                  },
                ],
              }),
        },
        select: { bookingReference: true },
      })
      if (duplicatePending) {
        throw new Error(
          `You already have a pending reservation request (${duplicatePending.bookingReference}) for these dates.`,
        )
      }

      const extraPersonRate = Number(
        (targetRoom as { extraPersonFee?: unknown }).extraPersonFee ??
          DEFAULT_EXTRA_PERSON_FEE,
      )
      const extraChildRate = Number(
        (targetRoom as { extraChildFee?: unknown }).extraChildFee ??
          DEFAULT_EXTRA_CHILD_FEE,
      )
      const extraCounts = { extraChildren, extraAdults }
      const extraRates = {
        extraAdultFee: extraPersonRate,
        extraChildFee: extraChildRate,
      }
      const extraFeeTotal = calculateExtraGuestsFee(
        extraCounts,
        extraRates,
        nights,
      )
      const computedTotal =
        nights * Number(targetRoom.pricePerNight) + extraFeeTotal
      const extraNote = formatExtraGuestsNote(
        extraCounts,
        extraRates,
        nights,
      )
      const combinedSpecialRequests =
        [data.specialRequests?.trim(), extraNote]
          .filter(Boolean)
          .join(' ') || null

      const created = await tx.booking.create({
        data: {
          bookingReference: generateBookingReference(),
          roomId: targetRoom.id,
          guestId: guest.id,
          checkIn: checkInDate,
          checkOut: checkOutDate,
          nights,
          guestsCount,
          totalAmount: computedTotal,
          amountPaid: 0,
          paymentStatus: 'UNPAID',
          status: 'PENDING',
          specialRequests: combinedSpecialRequests,
        },
      })

      return {
        booking: created,
        room: targetRoom,
        totalAmount: computedTotal,
        emailMatchesGuestRecord,
      }
    },
    { isolationLevel: 'Serializable' },
  )

  await createNotification({
    type: 'BOOKING_CREATED',
    title: `Online Booking Request: ${booking.bookingReference}`,
    message: `${firstName} ${lastName} requested Room ${room.roomNumber} (${nights}n · ${formatPeso(totalAmount)})`,
    href: '/admin/bookings',
  })

  if (email) {
    try {
      await sendBookingConfirmationEmail({
        to: email,
        guestName: `${firstName} ${lastName}`,
        bookingReference: booking.bookingReference,
        guestPhone: phone,
        includeEmailInLookupHint: hasMatchingGuestEmail,
        roomName: room.name || `Room ${room.roomNumber}`,
        roomNumber: room.roomNumber,
        checkIn: checkInDate,
        checkOut: checkOutDate,
        nights,
        totalAmount,
      })
    } catch (sendErr) {
      console.error(
        'Failed to send guest booking confirmation email:',
        sendErr,
      )
    }
  }

  return {
    success: true,
    bookingReference: booking.bookingReference,
    totalAmount,
    nights,
  }
}

export const createPublicBooking = createServerFn({ method: 'POST' })
  .validator(validateCreatePublicBooking)
  .handler(createPublicBookingHandler)

export interface LookupBookingInput {
  bookingReference: string
  contact: string
}

export function validateLookupBooking(data: LookupBookingInput) {
  return data
}

export async function lookupPublicBookingHandler({
  data,
}: {
  data: LookupBookingInput
}): Promise<PublicBookingLookupResult | null> {
  const ref = data.bookingReference.trim().toUpperCase()
  const contact = data.contact.trim().toLowerCase()
  if (!ref || !contact) {
    throw new Error('Booking reference and phone or email are required.')
  }
  const lookupErr =
    validateBookingReferenceField(ref) || validateLookupContactField(contact)
  if (lookupErr) {
    throw new Error(lookupErr)
  }

  const booking = await prisma.booking.findFirst({
    where: {
      bookingReference: ref,
      deletedAt: null,
    },
    include: {
      room: { select: { name: true, roomNumber: true } },
      guest: {
        select: { firstName: true, lastName: true, phone: true, email: true },
      },
    },
  })

  if (!booking) return null

  const matchesPhone = phonesMatch(booking.guest.phone, contact)
  const matchesEmail =
    (booking.guest.email?.trim().toLowerCase() ?? '') === contact

  if (!matchesPhone && !matchesEmail) {
    return null
  }

  const totalAmount = Number(booking.totalAmount)
  const amountPaid = Number(booking.amountPaid)

  let existingReview: PublicBookingLookupResult['existingReview'] = null
  try {
    const foundReview = await prisma.review.findFirst({
      where: { bookingReference: booking.bookingReference },
      select: {
        id: true,
        rating: true,
        title: true,
        comment: true,
        status: true,
        createdAt: true,
      },
    })
    if (foundReview) {
      existingReview = foundReview
    }
  } catch {
    existingReview = null
  }

  const canSubmitReview =
    booking.status === 'CHECKED_OUT' &&
    booking.paymentStatus === 'PAID' &&
    !existingReview

  const paymentProofClient = (
    prisma as { paymentProof?: typeof prisma.paymentProof }
  ).paymentProof
  const rawProofs = paymentProofClient?.findMany
    ? await paymentProofClient.findMany({
        where: { bookingId: booking.id },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          amount: true,
          paymentOption: true,
          method: true,
          referenceNo: true,
          notes: true,
          status: true,
          rejectionReason: true,
          createdAt: true,
        },
      })
    : []

  return {
    bookingReference: booking.bookingReference,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    nights: booking.nights,
    guestsCount: booking.guestsCount,
    totalAmount,
    amountPaid,
    balanceDue: Math.max(totalAmount - amountPaid, 0),
    roomName: booking.room.name,
    roomNumber: booking.room.roomNumber,
    guestName: `${booking.guest.firstName} ${booking.guest.lastName}`,
    canSubmitReview,
    existingReview,
    paymentProofs: rawProofs.map((proof) => ({
      ...proof,
      amount: Number(proof.amount),
      paymentOption: proof.paymentOption as
        | 'DEPOSIT_50'
        | 'FULL_100'
        | 'BALANCE',
    })),
  }
}

export const lookupPublicBooking = createServerFn({ method: 'POST' })
  .validator(validateLookupBooking)
  .handler(lookupPublicBookingHandler)
