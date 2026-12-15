import { describe, it, expect } from 'vitest'
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildFaqPageJsonLd,
  buildLodgingBusinessJsonLd,
  buildPublicSeoHead,
  buildRoomOfferJsonLd,
  DEFAULT_OG_IMAGE_URL,
  PUBLIC_SITE_ORIGIN,
  resolveOgImageUrl,
  serializeJsonLd,
} from './seo'

describe('SEO constants, JSON-LD builders, and metadata helpers', () => {
  it('builds normalized canonical URLs for root and subpaths', () => {
    expect(buildCanonicalUrl()).toBeUndefined()
    expect(buildCanonicalUrl('/')).toBe(`${PUBLIC_SITE_ORIGIN}/`)
    expect(buildCanonicalUrl('/rooms/')).toBe(`${PUBLIC_SITE_ORIGIN}/rooms`)
    expect(buildCanonicalUrl('explore')).toBe(`${PUBLIC_SITE_ORIGIN}/explore`)
  })

  it('resolves OG image URLs safely with domain fallback', () => {
    expect(resolveOgImageUrl(null)).toBe(DEFAULT_OG_IMAGE_URL)
    expect(resolveOgImageUrl('data:image/png;base64,abc')).toBe(
      DEFAULT_OG_IMAGE_URL,
    )
    expect(resolveOgImageUrl('/uploads/room.webp')).toBe(
      `${PUBLIC_SITE_ORIGIN}/uploads/room.webp`,
    )
    expect(resolveOgImageUrl('https://cdn.jennyswhitehaven.com/hero.webp')).toBe(
      'https://cdn.jennyswhitehaven.com/hero.webp',
    )
  })

  it('builds complete Open Graph, Twitter, geo, canonical, JSON-LD, and noindex tags', () => {
    const breadcrumb = buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Rooms', path: '/rooms' },
    ])
    const publicHead = buildPublicSeoHead({
      title: "Rooms | Jenny's White Haven",
      description: 'Coastal suites',
      path: '/rooms',
      jsonLd: [breadcrumb],
    })
    expect(publicHead.links).toEqual([
      { rel: 'canonical', href: `${PUBLIC_SITE_ORIGIN}/rooms` },
    ])
    expect(publicHead.meta).toEqual(
      expect.arrayContaining([
        { title: "Rooms | Jenny's White Haven" },
        { name: 'description', content: 'Coastal suites' },
        { name: 'geo.region', content: 'PH-CEB' },
        { property: 'og:url', content: `${PUBLIC_SITE_ORIGIN}/rooms` },
        { name: 'twitter:card', content: 'summary_large_image' },
      ]),
    )
    expect(publicHead.scripts).toHaveLength(1)
    expect(publicHead.scripts?.[0].type).toBe('application/ld+json')
    expect(JSON.parse(publicHead.scripts?.[0].children ?? '{}')).toEqual(
      breadcrumb,
    )

    const privateHead = buildPublicSeoHead({
      title: 'Admin',
      path: '/admin',
      noIndex: true,
      jsonLd: [breadcrumb],
    })
    expect(privateHead.links).toEqual([])
    expect(privateHead.scripts).toBeUndefined()
    expect(privateHead.meta).toContainEqual({
      name: 'robots',
      content: 'noindex, nofollow',
    })
  })

  it('safely escapes script-breaking characters in serializeJsonLd', () => {
    const serialized = serializeJsonLd({
      name: '</script><script>alert(1)&</script>',
    })
    expect(serialized).not.toContain('</script>')
    expect(serialized).toContain('\\u003c/script\\u003e')
    expect(serialized).toContain('\\u0026')
  })

  it('builds LodgingBusiness, HotelRoom, and FAQPage JSON-LD accurately', () => {
    const lodgingWithRatings = buildLodgingBusinessJsonLd({
      rooms: [{ pricePerNight: 2500 }, { pricePerNight: 12000 }],
      reviewsSummary: { averageRating: 4.86, totalCount: 14 },
    })
    expect(lodgingWithRatings['@type']).toBe('LodgingBusiness')
    expect(lodgingWithRatings.priceRange).toBe('₱2,500–₱12,000')
    expect(lodgingWithRatings.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.9,
      reviewCount: 14,
      bestRating: 5,
      worstRating: 1,
    })

    // Never emit aggregateRating when review count is 0
    const lodgingNoRatings = buildLodgingBusinessJsonLd({
      reviewsSummary: { averageRating: 0, totalCount: 0 },
    })
    expect(lodgingNoRatings.aggregateRating).toBeUndefined()

    const roomSchema = buildRoomOfferJsonLd({
      room: {
        id: 'room_1',
        name: 'Santiago Suite',
        roomNumber: '101',
        type: 'DELUXE',
        pricePerNight: 3500,
        capacity: 4,
        status: 'AVAILABLE',
        amenities: ['Air Conditioning', 'Free Wi-Fi'],
        images: ['/api/media/view?key=public/room1.webp'],
      },
    })
    expect(roomSchema['@type']).toBe('HotelRoom')
    expect(roomSchema.offers).toMatchObject({
      '@type': 'Offer',
      priceCurrency: 'PHP',
      price: 3500,
      availability: 'https://schema.org/InStock',
    })

    const faqSchema = buildFaqPageJsonLd([
      { question: 'Where is it?', answer: 'Santiago Bay, Camotes Island.' },
    ])
    expect(faqSchema['@type']).toBe('FAQPage')
    expect(faqSchema.mainEntity).toHaveLength(1)
  })
})
