import {
  DEFAULT_EXTRA_CHILD_FEE,
  DEFAULT_EXTRA_PERSON_FEE,
} from '#/lib/constants/rooms'
import { formatPeso, formatPhDate, isValidCalendarDate } from '#/lib/formatters'
import type {
  DiscountItem,
  RoomDateOverrideItem,
  RoomDayStatus,
} from '#/types'

export interface PricingRoomBase {
  id: string
  pricePerNight: number
  extraPersonFee?: number
  extraChildFee?: number
}

export interface ResolvedDayPricing {
  dateIso: string
  basePrice: number
  finalPrice: number
  discountAmount: number
  extraPersonFee: number
  extraChildFee: number
  appliedDiscount: DiscountItem | null
  override: RoomDateOverrideItem | null
  hasCustomOverride: boolean
  overrideStatus: RoomDayStatus
}

export type DiscountLifecycleStatus =
  | 'ACTIVE'
  | 'UPCOMING'
  | 'EXPIRED'
  | 'INACTIVE'

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Maximum inclusive days that can be bulk-updated or reset at once on the rate calendar. */
export const MAX_ROOM_RATE_RANGE_DAYS = 90

export const UNAVAILABLE_ROOM_DAY_STATUSES: RoomDayStatus[] = [
  'OCCUPIED',
  'MAINTENANCE',
  'CLEANING',
  'BLOCKED',
]

export interface PrecomputedDiscount {
  discount: DiscountItem
  startIso: string
  endIso: string
}

/**
 * Pre-filters active discounts applicable to a room and pre-normalizes their
 * Philippine YYYY-MM-DD date bounds once per render so monthly calendar cells
 * avoid repeated Date parsing.
 */
export function prepareDiscountsForRoom(
  discounts: readonly DiscountItem[],
  roomId: string,
): PrecomputedDiscount[] {
  const out: PrecomputedDiscount[] = []
  for (const discount of discounts) {
    if (!discount.isActive) continue
    if (discount.roomId !== null && discount.roomId !== roomId) continue
    const startIso = toIsoDayString(discount.startDate)
    const endIso = toIsoDayString(discount.endDate)
    if (!startIso || !endIso) continue
    out.push({ discount, startIso, endIso })
  }
  return out
}

/**
 * Converts a YYYY-MM-DD string or timestamp into a canonical Philippine (UTC+8)
 * YYYY-MM-DD calendar day string so midnight +08:00 dates never shift backward.
 */
export function toIsoDayString(input: Date | string): string {
  if (typeof input === 'string' && ISO_DATE_RE.test(input.trim())) {
    return input.trim()
  }
  return formatPhDate(input)
}

/**
 * Returns the next YYYY-MM-DD calendar day after a valid ISO date string.
 */
export function nextIsoDay(isoDate: string): string {
  if (!isValidCalendarDate(isoDate)) return isoDate
  const [y, m, d] = isoDate.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + 1))
  const yyyy = next.getUTCFullYear()
  const mm = String(next.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(next.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/**
 * Enumerates inclusive YYYY-MM-DD calendar days between `startIso` and `endIso`.
 * Returns an empty array if `startIso > endIso` or either input is not a real calendar date.
 */
export function expandIsoDateRange(
  startIso: string,
  endIso: string,
  maxDays = 90,
): string[] {
  if (!isValidCalendarDate(startIso) || !isValidCalendarDate(endIso)) return []
  if (startIso > endIso) return []

  const [sy, sm, sd] = startIso.split('-').map(Number)
  const [ey, em, ed] = endIso.split('-').map(Number)
  const cur = new Date(Date.UTC(sy, sm - 1, sd))
  const end = new Date(Date.UTC(ey, em - 1, ed))

  const out: string[] = []
  while (cur <= end && out.length < maxDays) {
    const yyyy = cur.getUTCFullYear()
    const mm = String(cur.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(cur.getUTCDate()).padStart(2, '0')
    out.push(`${yyyy}-${mm}-${dd}`)
    cur.setUTCDate(cur.getUTCDate() + 1)
  }
  return out
}

export function formatDiscountBadge(
  discount: Pick<DiscountItem, 'discountType' | 'value'>,
): string {
  if (discount.discountType === 'PERCENTAGE') {
    const pct = Number.isInteger(discount.value)
      ? String(discount.value)
      : discount.value.toFixed(1)
    return `-${pct}%`
  }
  return `-${formatPeso(discount.value)}`
}

export function getDiscountLifecycleStatus(
  discount: Pick<DiscountItem, 'isActive' | 'startDate' | 'endDate'>,
  todayIso: string,
): DiscountLifecycleStatus {
  if (!discount.isActive) return 'INACTIVE'
  const startIso = toIsoDayString(discount.startDate)
  const endIso = toIsoDayString(discount.endDate)
  if (todayIso < startIso) return 'UPCOMING'
  if (todayIso > endIso) return 'EXPIRED'
  return 'ACTIVE'
}

export function computeDiscountSavings(
  basePrice: number,
  discount: Pick<DiscountItem, 'discountType' | 'value'>,
): number {
  if (basePrice <= 0 || discount.value <= 0) return 0
  if (discount.discountType === 'PERCENTAGE') {
    const pct = Math.min(100, Math.max(0, discount.value))
    return Math.round(((basePrice * pct) / 100) * 100) / 100
  }
  return Math.min(basePrice, Math.round(discount.value * 100) / 100)
}

/**
 * Resolves effective nightly rate, extra guest fees, override status, and the
 * best active discount for a single room on a single canonical YYYY-MM-DD date.
 */
export function resolveDayPricing(params: {
  dateIso: string
  room: PricingRoomBase
  override?: RoomDateOverrideItem | null
  discounts?: readonly DiscountItem[]
  precomputedDiscounts?: readonly PrecomputedDiscount[]
}): ResolvedDayPricing {
  const {
    dateIso,
    room,
    override = null,
    discounts = [],
    precomputedDiscounts,
  } = params

  const basePrice =
    override?.pricePerNight !== null && override?.pricePerNight !== undefined
      ? Number(override.pricePerNight)
      : Number(room.pricePerNight)

  const extraPersonFee =
    override?.extraPersonFee !== null && override?.extraPersonFee !== undefined
      ? Number(override.extraPersonFee)
      : Number(room.extraPersonFee ?? DEFAULT_EXTRA_PERSON_FEE)

  const extraChildFee =
    override?.extraChildFee !== null && override?.extraChildFee !== undefined
      ? Number(override.extraChildFee)
      : Number(room.extraChildFee ?? DEFAULT_EXTRA_CHILD_FEE)

  let bestDiscount: DiscountItem | null = null
  let bestSavings = 0

  if (precomputedDiscounts) {
    for (const entry of precomputedDiscounts) {
      if (dateIso < entry.startIso || dateIso > entry.endIso) continue
      const savings = computeDiscountSavings(basePrice, entry.discount)
      if (savings > bestSavings) {
        bestSavings = savings
        bestDiscount = entry.discount
      }
    }
  } else {
    for (const discount of discounts) {
      if (!discount.isActive) continue
      if (discount.roomId !== null && discount.roomId !== room.id) continue
      const startIso = toIsoDayString(discount.startDate)
      const endIso = toIsoDayString(discount.endDate)
      if (dateIso < startIso || dateIso > endIso) continue

      const savings = computeDiscountSavings(basePrice, discount)
      if (savings > bestSavings) {
        bestSavings = savings
        bestDiscount = discount
      }
    }
  }

  const finalPrice = Math.max(
    0,
    Math.round((basePrice - bestSavings) * 100) / 100,
  )

  return {
    dateIso,
    basePrice,
    finalPrice,
    discountAmount: bestSavings,
    extraPersonFee,
    extraChildFee,
    appliedDiscount: bestDiscount,
    override,
    hasCustomOverride: Boolean(override),
    overrideStatus: override?.status ?? 'AVAILABLE',
  }
}

export function isUnavailableOverrideStatus(
  status?: RoomDayStatus | null,
): boolean {
  return Boolean(status && status !== 'AVAILABLE')
}

export const ROOM_DAY_STATUS_OPTIONS: ReadonlyArray<{
  value: RoomDayStatus
  label: string
  shortLabel: string
  isUnavailable: boolean
}> = [
  {
    value: 'AVAILABLE',
    label: 'Available',
    shortLabel: 'Available',
    isUnavailable: false,
  },
  {
    value: 'OCCUPIED',
    label: 'Occupied',
    shortLabel: 'Occupied',
    isUnavailable: true,
  },
  {
    value: 'BLOCKED',
    label: 'Blocked Date',
    shortLabel: 'Blocked',
    isUnavailable: true,
  },
  {
    value: 'MAINTENANCE',
    label: 'Maintenance',
    shortLabel: 'Maint.',
    isUnavailable: true,
  },
  {
    value: 'CLEANING',
    label: 'Cleaning',
    shortLabel: 'Cleaning',
    isUnavailable: true,
  },
] as const
