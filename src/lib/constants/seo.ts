import { parseHeroConfig, resolveSafeFacebookUrl } from '#/lib/constants/cms'
import { APP_AUTHOR } from '#/lib/constants/releases'
import { formatInteger } from '#/lib/formatters'
import type { CmsSectionData, CmsSectionKey } from '#/types'

export const PUBLIC_SITE_ORIGIN = 'https://www.jennyswhitehaven.com'
export const PUBLIC_SITE_NAME = "Jenny's White Haven"
export const DEFAULT_SITE_TITLE =
  "Jenny's White Haven | Staycation Rooms in Santiago Bay, Camotes Island, Cebu"
export const DEFAULT_SITE_DESCRIPTION =
  "Boutique rooms-only coastal staycation in Santiago Bay, San Francisco, Camotes Island, Cebu. Book private rooms or whole-house stays near Santiago White Beach with online availability."
export const DEFAULT_OG_IMAGE_URL = `${PUBLIC_SITE_ORIGIN}/brand-logo.png`

export const RESORT_GEO_COORDS = {
  latitude: 10.6012,
  longitude: 124.3435,
  region: 'PH-CEB',
  placename: 'Santiago Bay, San Francisco, Camotes Island, Cebu',
} as const

export interface PublicSeoHeadOptions {
  title?: string
  description?: string
  path?: string
  image?: string | null
  imageAlt?: string
  noIndex?: boolean
  jsonLd?: ReadonlyArray<Record<string, unknown>>
}

export interface BreadcrumbSchemaItem {
  name: string
  path: string
}

export interface FaqSchemaItem {
  question: string
  answer: string
}

export interface LodgingSchemaInput {
  sections?: readonly CmsSectionData[] | null
  rooms?: ReadonlyArray<{ pricePerNight: number }> | null
  roomPriceRange?: { minPrice: number; maxPrice: number } | null
  reviewsSummary?: {
    averageRating: number
    totalCount: number
  } | null
}

export interface RoomOfferSchemaInput {
  room: {
    id: string
    name: string
    roomNumber: string
    type: string
    description?: string | null
    pricePerNight: number
    capacity: number
    status?: string | null
    amenities?: readonly string[]
    images?: readonly string[]
  }
  sections?: readonly CmsSectionData[] | null
}

export function buildCanonicalUrl(path?: string): string | undefined {
  if (!path) return undefined
  const trimmed = path.trim()
  if (!trimmed || trimmed === '/') return `${PUBLIC_SITE_ORIGIN}/`
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return `${PUBLIC_SITE_ORIGIN}${withLeadingSlash.replace(/\/+$/, '')}`
}

export function resolveOgImageUrl(image?: string | null): string {
  const trimmed = image?.trim()
  if (!trimmed || trimmed.startsWith('data:')) return DEFAULT_OG_IMAGE_URL
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `${PUBLIC_SITE_ORIGIN}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`
}

/**
 * Safely serializes JSON-LD payloads for inline `<script type="application/ld+json">`
 * tags, escaping `<`, `>`, `&`, and JS line separators so CMS values cannot break out.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function extractFirstSectionImage(section?: CmsSectionData): string | null {
  if (!section) return null
  if (section.key === 'hero') {
    const config = parseHeroConfig(section.metadata.heroConfigJson, {
      title: section.title,
      subtitle: section.subtitle,
      images: section.images,
    })
    for (const slide of config.slides) {
      const img = slide.image.trim()
      if (img && !img.startsWith('data:')) return img
    }
  }
  for (const img of section.images) {
    const trimmed = img.trim()
    if (trimmed && !trimmed.startsWith('data:')) return trimmed
  }
  return null
}

/**
 * Picks the best real resort photograph from loaded CMS sections for social
 * share cards (`og:image` / `twitter:image`), preferring section-specific
 * photography before falling back to Hero → Sanctuary → Gallery → logo.
 */
export function resolveCmsShareImage(
  sections?: readonly CmsSectionData[] | null,
  preferredKeys: readonly CmsSectionKey[] = [],
): string | null {
  if (!sections || sections.length === 0) return null
  const byKey = new Map(sections.map((s) => [s.key, s]))
  const lookupOrder: CmsSectionKey[] = [
    ...preferredKeys,
    'hero',
    'story',
    'gallery',
    'about',
  ]
  const seen = new Set<CmsSectionKey>()
  for (const key of lookupOrder) {
    if (seen.has(key)) continue
    seen.add(key)
    const found = extractFirstSectionImage(byKey.get(key))
    if (found) return found
  }
  return null
}

/**
 * Normalizes a human-readable check-in/check-out time (e.g. `"2:00 PM"`, `"12:00 PM"`,
 * `"14:00"`, `"14:00:00+08:00"`) into an ISO 8601 `Time` string with Philippines
 * timezone offset (`HH:MM:SS+08:00`) for `schema.org/LodgingBusiness`.
 */
export function formatSchemaIsoTime(
  raw?: string | null,
  fallback = '14:00:00+08:00',
): string {
  const trimmed = raw?.trim()
  if (!trimmed) return fallback

  // Already ISO 8601 time with optional seconds and timezone offset
  const isoMatch =
    /^(\d{1,2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})?$/.exec(trimmed)
  if (isoMatch) {
    const hours = Number(isoMatch[1])
    const minutes = Number(isoMatch[2])
    const seconds = isoMatch[3] ? Number(isoMatch[3]) : 0
    const tz = isoMatch[4] || '+08:00'
    if (
      hours >= 0 &&
      hours <= 23 &&
      minutes >= 0 &&
      minutes <= 59 &&
      seconds >= 0 &&
      seconds <= 59
    ) {
      const hh = String(hours).padStart(2, '0')
      const mm = String(minutes).padStart(2, '0')
      const ss = String(seconds).padStart(2, '0')
      return `${hh}:${mm}:${ss}${tz}`
    }
  }

  // 12-hour AM/PM display time (e.g. "2:00 PM", "12:00 PM", "12:30 AM", "2pm")
  const ampmMatch = /^(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])$/.exec(trimmed)
  if (ampmMatch) {
    const rawHour = Number(ampmMatch[1])
    const minutes = ampmMatch[2] ? Number(ampmMatch[2]) : 0
    const meridiem = ampmMatch[3].toUpperCase()
    if (rawHour >= 1 && rawHour <= 12 && minutes >= 0 && minutes <= 59) {
      let hours24 = rawHour % 12
      if (meridiem === 'PM') hours24 += 12
      const hh = String(hours24).padStart(2, '0')
      const mm = String(minutes).padStart(2, '0')
      return `${hh}:${mm}:00+08:00`
    }
  }

  return fallback
}

function computePriceRange(
  rooms?: ReadonlyArray<{ pricePerNight: number }> | null,
  roomPriceRange?: { minPrice: number; maxPrice: number } | null,
): string {
  const fmt = (val: number) => `₱${formatInteger(Math.round(val))}`
  if (
    roomPriceRange &&
    Number.isFinite(roomPriceRange.minPrice) &&
    Number.isFinite(roomPriceRange.maxPrice) &&
    roomPriceRange.minPrice > 0 &&
    roomPriceRange.maxPrice >= roomPriceRange.minPrice
  ) {
    return roomPriceRange.minPrice === roomPriceRange.maxPrice
      ? fmt(roomPriceRange.minPrice)
      : `${fmt(roomPriceRange.minPrice)}–${fmt(roomPriceRange.maxPrice)}`
  }
  if (!rooms || rooms.length === 0) return '₱₱'
  const prices = rooms
    .map((r) => Number(r.pricePerNight))
    .filter((n) => Number.isFinite(n) && n > 0)
  if (prices.length === 0) return '₱₱'
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return min === max ? fmt(min) : `${fmt(min)}–${fmt(max)}`
}

export function buildLodgingBusinessJsonLd({
  sections,
  rooms,
  roomPriceRange,
  reviewsSummary,
}: LodgingSchemaInput = {}): Record<string, unknown> {
  const contactSection = sections?.find((s) => s.key === 'contact')
  const meta = contactSection?.metadata ?? {}
  const facebookUrl = resolveSafeFacebookUrl(meta.facebookUrl)
  const shareImage = resolveOgImageUrl(
    resolveCmsShareImage(sections, ['hero', 'story', 'gallery']),
  )

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LodgingBusiness',
    '@id': `${PUBLIC_SITE_ORIGIN}/#lodging`,
    name: PUBLIC_SITE_NAME,
    description: DEFAULT_SITE_DESCRIPTION,
    url: `${PUBLIC_SITE_ORIGIN}/`,
    image: shareImage,
    logo: DEFAULT_OG_IMAGE_URL,
    priceRange: computePriceRange(rooms, roomPriceRange),
    checkinTime: formatSchemaIsoTime(meta.checkInTime, '14:00:00+08:00'),
    checkoutTime: formatSchemaIsoTime(meta.checkOutTime, '12:00:00+08:00'),
    address: {
      '@type': 'PostalAddress',
      streetAddress:
        (meta.address || '').trim() ||
        'Santiago Bay, San Francisco, Camotes Island, Cebu',
      addressLocality: 'San Francisco',
      addressRegion: 'Cebu',
      addressCountry: 'PH',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: RESORT_GEO_COORDS.latitude,
      longitude: RESORT_GEO_COORDS.longitude,
    },
    areaServed: {
      '@type': 'Place',
      name: 'Camotes Islands, Cebu, Philippines',
    },
  }

  if ((meta.phone || '').trim()) {
    schema.telephone = meta.phone.trim()
  }
  if ((meta.email || '').trim()) {
    schema.email = meta.email.trim()
  }
  if (facebookUrl) {
    schema.sameAs = [facebookUrl]
  }
  if (
    reviewsSummary &&
    reviewsSummary.totalCount > 0 &&
    reviewsSummary.averageRating > 0
  ) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(reviewsSummary.averageRating.toFixed(1)),
      reviewCount: reviewsSummary.totalCount,
      bestRating: 5,
      worstRating: 1,
    }
  }

  return schema
}

export function buildRoomOfferJsonLd({
  room,
  sections,
}: RoomOfferSchemaInput): Record<string, unknown> {
  const roomUrl =
    buildCanonicalUrl(`/rooms/${room.id}`) ?? `${PUBLIC_SITE_ORIGIN}/rooms`
  const primaryImage = resolveOgImageUrl(
    room.images?.[0] ?? resolveCmsShareImage(sections, ['rooms', 'hero']),
  )

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'HotelRoom',
    '@id': `${roomUrl}#room`,
    name: room.name,
    description:
      room.description?.trim() ||
      `${room.name} (${room.type}) at ${PUBLIC_SITE_NAME} in Santiago Bay, Camotes Island, Cebu. Sleeps up to ${room.capacity} guests.`,
    url: roomUrl,
    image: primaryImage,
    occupancy: {
      '@type': 'QuantitativeValue',
      minValue: 1,
      maxValue: Math.max(1, room.capacity),
    },
    containedInPlace: {
      '@type': 'LodgingBusiness',
      '@id': `${PUBLIC_SITE_ORIGIN}/#lodging`,
      name: PUBLIC_SITE_NAME,
    },
    offers: {
      '@type': 'Offer',
      url: roomUrl,
      priceCurrency: 'PHP',
      price: room.pricePerNight,
      availability:
        room.status === 'MAINTENANCE'
          ? 'https://schema.org/OutOfStock'
          : 'https://schema.org/InStock',
    },
  }

  if (room.amenities && room.amenities.length > 0) {
    schema.amenityFeature = room.amenities.slice(0, 20).map((amenity) => ({
      '@type': 'LocationFeatureSpecification',
      name: amenity,
      value: true,
    }))
  }

  return schema
}

export function buildFaqPageJsonLd(
  items: readonly FaqSchemaItem[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  }
}

export function buildBreadcrumbJsonLd(
  items: readonly BreadcrumbSchemaItem[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path) ?? `${PUBLIC_SITE_ORIGIN}/`,
    })),
  }
}

export function buildPublicSeoHead(options: PublicSeoHeadOptions = {}) {
  const title = options.title?.trim() || DEFAULT_SITE_TITLE
  const description = options.description?.trim() || DEFAULT_SITE_DESCRIPTION
  const ogImage = resolveOgImageUrl(options.image)
  const imageAlt = options.imageAlt?.trim() || title
  const canonicalUrl = options.noIndex
    ? undefined
    : buildCanonicalUrl(options.path)

  const meta: Array<
    | { title: string }
    | { name: string; content: string }
    | { property: string; content: string }
  > = [
    { title },
    { name: 'description', content: description },
    { name: 'author', content: APP_AUTHOR.name },
    { name: 'creator', content: APP_AUTHOR.name },
    ...(options.noIndex
      ? [{ name: 'robots', content: 'noindex, nofollow' }]
      : [
          { name: 'geo.region', content: RESORT_GEO_COORDS.region },
          { name: 'geo.placename', content: RESORT_GEO_COORDS.placename },
          {
            name: 'geo.position',
            content: `${RESORT_GEO_COORDS.latitude};${RESORT_GEO_COORDS.longitude}`,
          },
        ]),
    { property: 'og:type', content: 'website' },
    { property: 'og:locale', content: 'en_US' },
    { property: 'og:site_name', content: PUBLIC_SITE_NAME },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    ...(canonicalUrl ? [{ property: 'og:url', content: canonicalUrl }] : []),
    { property: 'og:image', content: ogImage },
    { property: 'og:image:alt', content: imageAlt },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: ogImage },
    { name: 'twitter:image:alt', content: imageAlt },
  ]

  const links = canonicalUrl
    ? [{ rel: 'canonical', href: canonicalUrl }]
    : []

  const scripts =
    !options.noIndex && options.jsonLd && options.jsonLd.length > 0
      ? options.jsonLd.map((schema) => ({
          type: 'application/ld+json',
          children: serializeJsonLd(schema),
        }))
      : []

  return {
    meta,
    links,
    ...(scripts.length > 0 ? { scripts } : {}),
  }
}
