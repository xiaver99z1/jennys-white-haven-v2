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

export const LAST_SAVED_ROOM_AMENITIES_STORAGE_KEY = 'jwh_last_room_amenities'

export const DEFAULT_ROOM_AMENITIES: readonly string[] = [
  'Wi-Fi',
  'Air conditioning / heating',
  'Towels (bath, hand, face)',
] as const

const AMENITY_LEGACY_ALIASES: ReadonlyMap<string, string> = new Map([
  ['rice cooker', 'Rice cooker'],
  ['area rugs', 'Area rug'],
  ['extra bed pillows', 'Extra pillows'],
  ['basic cleaning supplies', 'Cleaning supplies'],
  ['wooden sofa / wooden seating', 'Wooden sofa / seating'],
  ['dining table and chairs', 'Dining table and chairs'],
  ['flat screen tv', 'Flat-screen TV'],
  ['trash / recycling bins', 'Outdoor trash & recycling bins'],
  ['bbq grill (if applicable)', 'BBQ grill'],
  ['table', 'Outdoor dining table'],
  ['shoes off mat', 'Shoes-off mat'],
  ['air conditioning', 'Air conditioning / heating'],
  ['free wi-fi', 'Wi-Fi'],
])

let canonicalAmenityByLowerCache: ReadonlyMap<string, string> | null = null

function getCanonicalAmenityByLower(): ReadonlyMap<string, string> {
  if (!canonicalAmenityByLowerCache) {
    canonicalAmenityByLowerCache = new Map(
      RESORT_AMENITY_CATEGORIES.flatMap((group) =>
        group.items.map((item) => [item.toLowerCase(), item] as const),
      ),
    )
  }
  return canonicalAmenityByLowerCache
}

/**
 * Normalizes legacy amenity aliases, resolves canonical category casing, and
 * removes exact/case-insensitive duplicates while preserving order.
 */
export function normalizeAmenitiesList(items: readonly string[]): string[] {
  const canonicalByLower = getCanonicalAmenityByLower()
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of items) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    const lower = trimmed.toLowerCase()
    const canonical =
      AMENITY_LEGACY_ALIASES.get(lower) ??
      canonicalByLower.get(lower) ??
      trimmed
    const dedupeKey = canonical.toLowerCase()
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    result.push(canonical)
  }
  return result
}

export function hasSavedRoomAmenities(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = window.localStorage.getItem(
      LAST_SAVED_ROOM_AMENITIES_STORAGE_KEY,
    )
    if (raw === null) return false
    return Array.isArray(JSON.parse(raw))
  } catch {
    return false
  }
}

export function loadLastSavedRoomAmenities(): string[] {
  if (typeof window === 'undefined') {
    return [...DEFAULT_ROOM_AMENITIES]
  }
  try {
    const raw = window.localStorage.getItem(
      LAST_SAVED_ROOM_AMENITIES_STORAGE_KEY,
    )
    if (raw === null) {
      return [...DEFAULT_ROOM_AMENITIES]
    }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_ROOM_AMENITIES]
    }
    return normalizeAmenitiesList(
      parsed.filter((item): item is string => typeof item === 'string'),
    )
  } catch {
    return [...DEFAULT_ROOM_AMENITIES]
  }
}

export function saveLastRoomAmenities(amenities: readonly string[]): void {
  if (typeof window === 'undefined') return
  try {
    const cleaned = normalizeAmenitiesList(amenities)
    window.localStorage.setItem(
      LAST_SAVED_ROOM_AMENITIES_STORAGE_KEY,
      JSON.stringify(cleaned),
    )
  } catch {
    // Ignore storage quota or private-mode access errors
  }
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
  amenities: [...DEFAULT_ROOM_AMENITIES] as string[],
}

export const RESORT_AMENITY_CATEGORIES: readonly AmenityCategory[] = [
  {
    category: 'Essentials',
    headerBg: 'bg-amber-700 text-white',
    borderColor: 'border-amber-200',
    items: [
      'Wi-Fi',
      'Air conditioning / heating',
      'Lockbox or smart lock',
      'Trash can',
      'Trash bags',
      'Cleaning supplies',
      'Laundry detergent',
      'First aid kit',
      'Fire extinguisher',
      'Smoke detector',
      'Carbon monoxide detector',
      'Flashlight',
      'Extra batteries',
      'House rules guide',
    ],
  },
  {
    category: 'Bedroom',
    headerBg: 'bg-rose-700 text-white',
    borderColor: 'border-rose-200',
    items: [
      'Bed with mattress',
      'Bed sheets',
      'Blankets / duvet',
      'Extra blankets',
      'Pillows',
      'Extra pillows',
      'Nightstands',
      'Lamps',
      'Closet or wardrobe',
      'Hangers',
      'Iron',
      'Ironing board',
    ],
  },
  {
    category: 'Bathroom',
    headerBg: 'bg-teal-700 text-white',
    borderColor: 'border-teal-200',
    items: [
      'Towels (bath, hand, face)',
      'Washcloths',
      'Bath mat',
      'Hand soap',
      'Body wash / soap',
      'Shampoo',
      'Conditioner',
      'Toilet paper',
      'Toilet brush',
      'Hair dryer',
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
      'Rice cooker',
      'Electric kettle',
      'Coffee maker',
      'Toaster',
      'Blender',
      'Pots and pans',
      'Dishes and bowls',
      'Glasses and mugs',
      'Utensils and cutlery',
      'Basic cooking essentials (oil, salt, pepper)',
    ],
  },
  {
    category: 'Living Room',
    headerBg: 'bg-indigo-700 text-white',
    borderColor: 'border-indigo-200',
    items: [
      'Wooden sofa / seating',
      'Coffee table',
      'Dining table and chairs',
      'Area rug',
      'Throw blankets',
      'Ceiling fan',
      'Flat-screen TV',
      'TV remote',
      'Karaoke',
      'Speaker cabinets',
      'Audio mixer',
      'Extension cords',
      'Books / games',
      'Decor',
    ],
  },
  {
    category: 'Outdoor / Misc.',
    headerBg: 'bg-emerald-700 text-white',
    borderColor: 'border-emerald-200',
    items: [
      'Outdoor seating',
      'Outdoor dining table',
      'Outdoor lighting',
      'Umbrella',
      'BBQ grill',
      'Outdoor trash & recycling bins',
      'Shoes-off mat',
      'Parking information',
      'Welcome guide / manual',
      'Local recommendations',
    ],
  },
] as const

export interface GroupedAmenitySection {
  category: string
  items: string[]
}

/**
 * Groups a flat amenities list into canonical resort amenity categories
 * (`Essentials`, `Bedroom`, `Bathroom`, `Kitchen`, `Living Room`, `Outdoor / Misc.`),
 * placing any custom amenities into a trailing fallback group.
 */
export function groupAmenitiesByCategory(
  items: readonly string[],
  customCategoryLabel = 'More Amenities',
): GroupedAmenitySection[] {
  const normalized = normalizeAmenitiesList(items)
  if (normalized.length === 0) return []

  const lowerSet = new Set(normalized.map((item) => item.toLowerCase()))
  const matchedLower = new Set<string>()
  const groups: GroupedAmenitySection[] = []

  for (const cat of RESORT_AMENITY_CATEGORIES) {
    const catItems = cat.items.filter((item) => {
      const lower = item.toLowerCase()
      if (!lowerSet.has(lower)) return false
      matchedLower.add(lower)
      return true
    })
    if (catItems.length > 0) {
      groups.push({ category: cat.category, items: catItems })
    }
  }

  const customItems = normalized.filter(
    (item) => !matchedLower.has(item.toLowerCase()),
  )
  if (customItems.length > 0) {
    groups.push({ category: customCategoryLabel, items: customItems })
  }

  return groups
}
