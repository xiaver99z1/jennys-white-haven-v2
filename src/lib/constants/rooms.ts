// ==========================================
// 1. DOMAIN TYPES (centralized in #/types)
// ==========================================

import { formatDateInput, formatPeso } from '#/lib/formatters'
import type {
  AmenityCategory,
  BlockedDateItem,
  BookedDateRange,
  BookingItem,
  BookingStatus,
  GuestIdType,
  PaymentMethod,
  PaymentProofMethod,
  PaymentScheduleOption,
  PaymentStatus,
  RoomStatus,
  RoomType,
} from '#/types'

export type {
  AmenityCategory,
  BookingStatus,
  GuestIdType,
  PaymentMethod,
  PaymentProofMethod,
  PaymentScheduleOption,
  PaymentStatus,
  RoomStatus,
  RoomType,
}

// ==========================================
// 2. CONSTANTS & PRESETS
// ==========================================

export const ROOM_TYPES: readonly RoomType[] = [
  'Standard',
  'Deluxe',
  'Whole House',
] as const

export const ACTIVE_BOOKING_STATUSES: ReadonlySet<string> = new Set([
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
])

export const BLOCKED_DATE_REASON_PRESETS = [
  'New Year — Family Use',
  'Holiday / Family Stay',
  'Personal / Owner Use',
  'Property Maintenance',
  'Private Event',
] as const

export const DEFAULT_WHOLE_HOUSE_PRICE = 15000
export const DEFAULT_EXTRA_PERSON_FEE = 500
export const DEFAULT_EXTRA_CHILD_FEE = 300

export interface ExtraGuestsCounts {
  extraChildren: number
  extraAdults: number
}

export interface ExtraGuestsRates {
  extraAdultFee: number
  extraChildFee?: number
}

function resolveExtraGuestsRates(rates: number | ExtraGuestsRates): {
  adultRate: number
  childRate: number
} {
  if (typeof rates === 'number') {
    const rate = Math.max(0, Number(rates) || 0)
    return { adultRate: rate, childRate: rate }
  }
  return {
    adultRate: Math.max(0, Number(rates.extraAdultFee) || 0),
    childRate: Math.max(
      0,
      Number(rates.extraChildFee ?? DEFAULT_EXTRA_CHILD_FEE) || 0,
    ),
  }
}

export function getTotalExtraGuests(counts?: Partial<ExtraGuestsCounts>): number {
  const children = Math.max(0, Math.floor(Number(counts?.extraChildren ?? 0)))
  const adults = Math.max(0, Math.floor(Number(counts?.extraAdults ?? 0)))
  return children + adults
}

export function calculateExtraGuestsFee(
  counts: Partial<ExtraGuestsCounts> | undefined,
  rates: number | ExtraGuestsRates,
  nights: number,
): number {
  const children = Math.max(0, Math.floor(Number(counts?.extraChildren ?? 0)))
  const adults = Math.max(0, Math.floor(Number(counts?.extraAdults ?? 0)))
  const { adultRate, childRate } = resolveExtraGuestsRates(rates)
  const validNights = Math.max(0, Math.floor(Number(nights) || 0))
  return (adults * adultRate + children * childRate) * validNights
}

export function formatExtraGuestsNote(
  counts: Partial<ExtraGuestsCounts> | undefined,
  rates: number | ExtraGuestsRates,
  nights: number,
): string {
  const children = Math.max(0, Math.floor(Number(counts?.extraChildren ?? 0)))
  const adults = Math.max(0, Math.floor(Number(counts?.extraAdults ?? 0)))
  const { adultRate, childRate } = resolveExtraGuestsRates(rates)
  const parts: string[] = []
  if (adults > 0) {
    parts.push(
      `${adults} Adult${adults > 1 ? 's' : ''} (${formatPeso(adultRate)}/night)`,
    )
  }
  if (children > 0) {
    parts.push(
      `${children} Child${children > 1 ? 'ren' : ''} (${formatPeso(childRate)}/night)`,
    )
  }
  if (parts.length === 0) return ''
  const feeTotal = calculateExtraGuestsFee(counts, rates, nights)
  return `[Additional Persons: ${parts.join(', ')} · +${formatPeso(feeTotal)}]`
}

const EXTRA_GUESTS_NOTE_REGEX = /\[Additional Persons:\s*([^\]]+)\]/gi

export function parseExtraGuestsFromSpecialRequests(
  rawSpecialRequests?: string | null,
): {
  extraAdults: number
  extraChildren: number
  appliedExtraFee: number
  cleanSpecialRequests: string
} {
  const raw = rawSpecialRequests ?? ''
  let extraAdults = 0
  let extraChildren = 0
  let appliedExtraFee = 0

  const matches = Array.from(raw.matchAll(EXTRA_GUESTS_NOTE_REGEX))
  if (matches.length > 0) {
    const lastMatchBody = matches[matches.length - 1][1]
    const adultMatch = lastMatchBody.match(/(\d+)\s+Adults?/i)
    const childMatch = lastMatchBody.match(/(\d+)\s+Child(?:ren)?/i)
    const feeMatch = lastMatchBody.match(/\+₱([\d,]+(?:\.\d+)?)/)

    if (adultMatch) {
      extraAdults = Math.max(0, Number.parseInt(adultMatch[1], 10) || 0)
    }
    if (childMatch) {
      extraChildren = Math.max(0, Number.parseInt(childMatch[1], 10) || 0)
    }
    if (feeMatch) {
      appliedExtraFee = Math.max(
        0,
        Number(feeMatch[1].replace(/,/g, '')) || 0,
      )
    }
  }

  const cleanSpecialRequests = raw
    .replace(EXTRA_GUESTS_NOTE_REGEX, '')
    .replace(/\s{2,}/g, ' ')
    .trim()

  return {
    extraAdults,
    extraChildren,
    appliedExtraFee,
    cleanSpecialRequests,
  }
}

export function isWholeHouseRoom(
  room?: { type?: string | null } | null,
): boolean {
  return room?.type?.trim().toLowerCase() === 'whole house'
}

export function buildOccupiedBookedRanges({
  existingBookings = [],
  blockedDates = [],
  roomId,
  targetRoom,
  blocksAllRooms = false,
  excludeBookingId,
}: {
  existingBookings?: readonly BookingItem[]
  blockedDates?: readonly BlockedDateItem[]
  roomId?: string | null
  targetRoom?: { type?: string | null } | null
  blocksAllRooms?: boolean
  excludeBookingId?: string | null
}): BookedDateRange[] {
  const effectiveBlocksAll = blocksAllRooms || isWholeHouseRoom(targetRoom)

  const fromBookings = existingBookings
    .filter(
      (b) =>
        (!excludeBookingId || b.id !== excludeBookingId) &&
        !b.deletedAt &&
        ACTIVE_BOOKING_STATUSES.has(b.status) &&
        (effectiveBlocksAll ||
          b.roomId === roomId ||
          isWholeHouseRoom(b.room)),
    )
    .map((b) => ({
      checkIn: formatDateInput(b.checkIn),
      checkOut: formatDateInput(b.checkOut),
    }))

  const fromBlocked = blockedDates
    .filter(
      (bd) =>
        effectiveBlocksAll ||
        !bd.roomId ||
        bd.roomId === roomId ||
        isWholeHouseRoom(bd.room),
    )
    .map((bd) => ({
      checkIn: formatDateInput(bd.startDate),
      checkOut: formatDateInput(bd.endDate),
    }))

  return [...fromBookings, ...fromBlocked].filter(
    (r) => Boolean(r.checkIn) && Boolean(r.checkOut),
  )
}

export const ROOM_STATUSES: readonly {
  label: string
  value: RoomStatus
  colorClass: string
}[] = [
  {
    label: 'Available',
    value: 'AVAILABLE',
    colorClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  {
    label: 'Occupied',
    value: 'OCCUPIED',
    colorClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  {
    label: 'Maintenance',
    value: 'MAINTENANCE',
    colorClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  {
    label: 'Cleaning',
    value: 'CLEANING',
    colorClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
] as const

export const GUEST_ID_TYPES: readonly GuestIdType[] = [
  'National ID',
  "Driver's License",
  'Passport',
  'SSS / GSIS ID',
  'Postal ID',
  'Voter ID',
  'Other',
] as const

export const DEFAULT_NATIONALITY = 'Filipino'

export const BOOKING_STATUSES: readonly {
  label: string
  value: BookingStatus
  colorClass: string
}[] = [
  {
    label: 'Pending',
    value: 'PENDING',
    colorClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  {
    label: 'Confirmed',
    value: 'CONFIRMED',
    colorClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  {
    label: 'Checked In',
    value: 'CHECKED_IN',
    colorClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  {
    label: 'Checked Out',
    value: 'CHECKED_OUT',
    colorClass: 'bg-stone-100 text-stone-700 border-stone-200',
  },
  {
    label: 'Cancelled',
    value: 'CANCELLED',
    colorClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
] as const

export const PAYMENT_STATUSES: readonly {
  label: string
  value: PaymentStatus
  colorClass: string
}[] = [
  {
    label: 'Unpaid',
    value: 'UNPAID',
    colorClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  {
    label: 'Partial',
    value: 'PARTIAL',
    colorClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    label: 'Paid',
    value: 'PAID',
    colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    label: 'Refunded',
    value: 'REFUNDED',
    colorClass: 'bg-stone-100 text-stone-600 border-stone-200',
  },
] as const

export const PAYMENT_METHODS: readonly {
  label: string
  value: PaymentMethod
}[] = [
  { label: 'Cash', value: 'CASH' },
  { label: 'GCash', value: 'GCASH' },
  { label: 'Bank Transfer', value: 'BANK_TRANSFER' },
  { label: 'QR Ph', value: 'QR_PH' },
  { label: 'Credit / Debit Card', value: 'CARD' },
] as const

export const ONLINE_PROOF_METHODS: readonly {
  label: string
  value: PaymentProofMethod
}[] = [
  { label: 'GCash', value: 'GCASH' },
  { label: 'Bank Transfer', value: 'BANK_TRANSFER' },
  { label: 'QR Ph', value: 'QR_PH' },
] as const

/**
 * Computes the exact server-authoritative PHP payment amount for a guest's
 * chosen online payment option (`DEPOSIT_50`, `FULL_100`, or `BALANCE`).
 */
export function computeOnlinePaymentOptionAmount(
  totalAmount: number,
  amountPaid: number,
  option: PaymentScheduleOption,
): number {
  const balance = Math.max(0, Math.round((totalAmount - amountPaid) * 100) / 100)
  if (balance <= 0) return 0

  if (option === 'DEPOSIT_50') {
    if (amountPaid > 0) return balance
    return Math.round(totalAmount * 0.5 * 100) / 100
  }

  return balance
}

/**
 * Returns the guest-selectable online payment schedule options given a
 * booking's current total and amount paid.
 */
export function resolveAvailablePaymentOptions(
  totalAmount: number,
  amountPaid: number,
): PaymentScheduleOption[] {
  const balance = Math.max(0, Math.round((totalAmount - amountPaid) * 100) / 100)
  if (balance <= 0) return []
  if (amountPaid <= 0) return ['DEPOSIT_50', 'FULL_100']
  return ['BALANCE']
}

export const RESORT_AMENITY_PRESETS: readonly string[] = [
  'Queen Bed',
  'King Bed',
  'Fully Air-Conditioned',
  'Free Wi-Fi',
  'Smart TV',
  'Videoke / Karaoke',
  'Living Room Area',
  'Dining Area',
  'Dirty Kitchen / Outdoor Cooking',
  'Laundry Kitchen / Outdoor Cooking',
  'Refrigerator',
  'Hot & Cold Shower',
  'Balcony / Terrace',
] as const

// Default values for form initializations
export const INITIAL_ROOM_FORM_STATE = {
  roomNumber: '',
  name: '',
  type: 'Standard' as RoomType,
  description: '',
  capacity: 2,
  pricePerNight: 3500,
  status: 'AVAILABLE' as RoomStatus,
  amenityInput: '',
  amenities: ['Wi-Fi', 'Air Conditioning', 'Hot Shower'] as string[],
}

export const RESORT_AMENITY_CATEGORIES: readonly AmenityCategory[] = [
  {
    category: 'Bathroom',
    headerBg: 'bg-teal-700 text-white',
    borderColor: 'border-teal-200',
    items: [
      'Towels (bath, hand, face)',
      'Washcloths',
      'Hand soap',
      'Body wash / soap',
      'Shampoo',
      'Conditioner',
      'Toilet paper',
      'Toilet brush',
      'Hair dryer',
      'Bath mat',
      'Trash can',
      'Cleaning supplies',
    ],
  },
  {
    category: 'Bedroom',
    headerBg: 'bg-rose-700 text-white',
    borderColor: 'border-rose-200',
    items: [
      'Bed with mattress',
      'Pillows',
      'Bed sheets',
      'Blankets / duvet',
      'Extra blankets',
      'Nightstands',
      'Lamps',
      'Hangers',
      'Closet or wardrobe',
      'Iron',
      'Area rug',
      'Ironing board',
      'Extra bed pillows',
    ],
  },
  {
    category: 'Kitchen',
    headerBg: 'bg-sky-700 text-white',
    borderColor: 'border-sky-200',
    items: [
      'Refrigerator',
      'Stove / cooktop',
      'Microwave',
      'Oven',
      'Rice Cooker',
      'Blender',
      'Coffee maker',
      'Electric kettle',
      'Toaster',
      'Pots and pans',
      'Dishes and bowls',
      'Glasses and mugs',
      'Utensils and cutlery',
      'Basic cooking essentials (oil, salt, pepper)',
      'Trash can',
    ],
  },
  {
    category: 'Living Room',
    headerBg: 'bg-indigo-700 text-white',
    borderColor: 'border-indigo-200',
    items: [
      'Wooden Sofa / Wooden Seating',
      'Coffee table',
      'Dining table and Chairs',
      'Ceiling fan',
      'Flat Screen TV',
      'Audio mixer',
      'Area rugs',
      'Speaker cabinets',
      'Karaoke',
      'Extension cords',
      'TV remote',
      'Throw blankets',
      'Books / games',
      'Decor',
      'Extra pillows',
    ],
  },
  {
    category: 'Essentials',
    headerBg: 'bg-amber-700 text-white',
    borderColor: 'border-amber-200',
    items: [
      'Wi-Fi',
      'Air conditioning / heating',
      'First aid kit',
      'Fire extinguisher',
      'Smoke detector',
      'Carbon monoxide detector',
      'Flashlight',
      'Extra batteries',
      'Basic cleaning supplies',
      'Laundry detergent',
      'Trash bags',
      'House rules guide',
    ],
  },
  {
    category: 'Outdoor / Misc.',
    headerBg: 'bg-emerald-700 text-white',
    borderColor: 'border-emerald-200',
    items: [
      'Outdoor seating',
      'Table',
      'Outdoor lighting',
      'BBQ grill (if applicable)',
      'Trash / recycling bins',
      'Welcome guide / manual',
      'Lockbox or smart lock',
      'Parking information',
      'Local recommendations',
      'Umbrella',
      'Shoes off mat',
    ],
  },
] as const
