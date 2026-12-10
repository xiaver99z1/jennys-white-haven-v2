import { describe, it, expect } from 'vitest'
import {
  CMS_SECTION_META,
  DEFAULT_ABOUT_CONFIG,
  DEFAULT_CMS_SECTIONS,
  DEFAULT_FACEBOOK_URL,
  DEFAULT_HERO_CONFIG,
  DEFAULT_TOURIST_SPOTS,
  TOURIST_SPOT_CATEGORIES,
  getSpotImages,
  parseAboutConfig,
  parseHeroConfig,
  parseTouristSpots,
  resolveSafeFacebookUrl,
  serializeAboutConfig,
  serializeHeroConfig,
  serializeTouristSpots,
  splitAboutParagraphs,
} from './cms'

describe('CMS constants and tourist spot helpers', () => {
  it('defines explore section metadata and default Camotes tourist spots', () => {
    expect(CMS_SECTION_META.explore.label).toBe(
      'Explore Camotes (Tourist Spots)',
    )
    expect(DEFAULT_CMS_SECTIONS.some((s) => s.key === 'explore')).toBe(true)
    expect(DEFAULT_TOURIST_SPOTS.length).toBeGreaterThanOrEqual(6)
    expect(TOURIST_SPOT_CATEGORIES).toContain('Beach')
    expect(TOURIST_SPOT_CATEGORIES).toContain('Cave & Lagoon')
  })

  it('parses valid spots JSON, normalizes unknown categories, and falls back safely on invalid input', () => {
    expect(parseTouristSpots(undefined)).toEqual(DEFAULT_TOURIST_SPOTS)
    expect(parseTouristSpots('   ')).toEqual(DEFAULT_TOURIST_SPOTS)
    expect(parseTouristSpots('not-json')).toEqual(DEFAULT_TOURIST_SPOTS)
    expect(parseTouristSpots('{"not":"array"}')).toEqual(DEFAULT_TOURIST_SPOTS)

    const serialized = serializeTouristSpots([
      {
        id: 'spot-a',
        name: '  Tulang Diot  ',
        category: 'Beach',
        location: 'San Francisco',
        travelTime: '25 mins',
        bestTime: 'Morning',
        entranceFee: '₱30 boat',
        description: 'Sandbar islet.',
        tips: 'Bring sunblock.',
        image: 'https://cdn.example.com/tulang.webp',
      },
    ])

    expect(parseTouristSpots(serialized)).toEqual([
      {
        id: 'spot-a',
        name: 'Tulang Diot',
        category: 'Beach',
        location: 'San Francisco',
        travelTime: '25 mins',
        bestTime: 'Morning',
        entranceFee: '₱30 boat',
        description: 'Sandbar islet.',
        tips: 'Bring sunblock.',
        image: 'https://cdn.example.com/tulang.webp',
        images: ['https://cdn.example.com/tulang.webp'],
      },
    ])

    // Multi-image deduplication & primary image syncing
    expect(
      getSpotImages({
        image: 'https://cdn.example.com/1.webp',
        images: [
          'https://cdn.example.com/1.webp',
          'https://cdn.example.com/2.webp',
        ],
      }),
    ).toEqual([
      'https://cdn.example.com/1.webp',
      'https://cdn.example.com/2.webp',
    ])

    // Handles malformed items, invalid categories, missing optional fields, and blank names
    const mixed = JSON.stringify([
      null,
      'bad-entry',
      { name: '   ' },
      { name: 'Custom Spot', category: 'UnknownCategory' },
    ])
    expect(parseTouristSpots(mixed)).toEqual([
      {
        id: 'spot-2',
        name: 'Custom Spot',
        category: 'Beach',
        location: '',
        travelTime: '',
        bestTime: '',
        entranceFee: '',
        description: '',
        tips: '',
        image: '',
        images: [],
      },
    ])

    // preserveDrafts keeps trailing spaces and temporarily empty names during editing
    const draftJson = JSON.stringify([
      { id: 'draft-1', name: 'Santiago ', location: 'Brgy. ' },
      { id: 'draft-2', name: '' },
    ])
    expect(parseTouristSpots(draftJson, { preserveDrafts: true })).toEqual([
      expect.objectContaining({
        id: 'draft-1',
        name: 'Santiago ',
        location: 'Brgy. ',
      }),
      expect.objectContaining({
        id: 'draft-2',
        name: '',
      }),
    ])
  })

  it('removes hero eyebrow metadata and parses/clamps hero carousel config with legacy fallback', () => {
    expect(CMS_SECTION_META.hero.metadataFields).toEqual([])
    expect(DEFAULT_CMS_SECTIONS.find((s) => s.key === 'hero')?.title).toBe('')

    const fallbackConfig = parseHeroConfig(undefined, {
      title: 'Legacy Title',
      subtitle: 'Legacy Sub',
      images: ['https://cdn.example.com/old.webp'],
    })
    expect(fallbackConfig.slides).toHaveLength(1)
    expect(fallbackConfig.slides[0].image).toBe(
      'https://cdn.example.com/old.webp',
    )
    expect(fallbackConfig.slides[0].contentHtml).toContain('Legacy Title')

    const clamped = parseHeroConfig(
      serializeHeroConfig({
        ...DEFAULT_HERO_CONFIG,
        intervalMs: 500,
        ctaPosition: { x: -20, y: 150 },
        mobileCtaPosition: { x: 140, y: -10 },
        mobileBookingBarPosition: { x: -5, y: 200 },
        slides: [
          {
            id: 's1',
            mediaType: 'video',
            image: '  cms/slide.webp  ',
            videoUrl: '  cms/hero-loop.mp4  ',
            contentHtml: '<p>Hello</p><script>bad()</script>',
            showText: false,
            textPosition: { x: 200, y: -5 },
            textWidth: 150,
            imageZoom: 2.8,
            imageFit: 'contain',
            imageFocalX: -15,
            imageFocalY: 140,
            mobileTextPosition: { x: -10, y: 120 },
            mobileTextWidth: 10,
            mobileTextScale: 0.1,
            mobileImageZoom: 0.2,
            mobileImageFit: 'contain',
            mobileImageFocalX: 180,
            mobileImageFocalY: -20,
          },
        ],
      }),
    )
    expect(clamped.intervalMs).toBe(2000)
    expect(clamped.ctaPosition).toEqual({ x: 0, y: 100 })
    expect(clamped.mobileCtaPosition).toEqual({ x: 100, y: 0 })
    expect(clamped.mobileBookingBarPosition).toEqual({ x: 0, y: 100 })
    expect(clamped.slides[0].mediaType).toBe('video')
    expect(clamped.slides[0].image).toBe('cms/slide.webp')
    expect(clamped.slides[0].videoUrl).toBe('cms/hero-loop.mp4')
    expect(clamped.slides[0].contentHtml).toBe('<p>Hello</p>')
    expect(clamped.slides[0].textPosition).toEqual({ x: 100, y: 0 })
    expect(clamped.slides[0].textWidth).toBe(95)
    expect(clamped.slides[0].imageZoom).toBe(1.6)
    expect(clamped.slides[0].imageFit).toBe('contain')
    expect(clamped.slides[0].imageFocalX).toBe(0)
    expect(clamped.slides[0].imageFocalY).toBe(100)
    expect(clamped.slides[0].mobileTextPosition).toEqual({ x: 0, y: 100 })
    expect(clamped.slides[0].mobileTextWidth).toBe(20)
    expect(clamped.slides[0].mobileTextScale).toBe(0.35)
    expect(clamped.slides[0].mobileImageZoom).toBe(0.5)
    expect(clamped.slides[0].mobileImageFit).toBe('contain')
    expect(clamped.slides[0].mobileImageFocalX).toBe(100)
    expect(clamped.slides[0].mobileImageFocalY).toBe(0)

    // Invalid JSON falls back safely
    expect(parseHeroConfig('invalid-json').slides.length).toBeGreaterThanOrEqual(
      1,
    )
  })

  it('defines About Us placeholder content and parses/clamps about layout config safely', () => {
    const aboutDefault = DEFAULT_CMS_SECTIONS.find((s) => s.key === 'about')
    expect(CMS_SECTION_META.about.label).toBe('About Us')
    expect(aboutDefault).toBeDefined()
    expect(splitAboutParagraphs(aboutDefault!.body).length).toBeGreaterThanOrEqual(
      3,
    )

    expect(parseAboutConfig(undefined)).toEqual(DEFAULT_ABOUT_CONFIG)
    expect(parseAboutConfig('invalid-json')).toEqual(DEFAULT_ABOUT_CONFIG)

    const serialized = serializeAboutConfig({
      placement: 'left',
      paragraphIndex: 4,
      imageWidth: 'lg',
      imageCaption: '  Courtyard view  ',
    })
    expect(parseAboutConfig(serialized, { totalParagraphs: 3 })).toEqual({
      placement: 'left',
      paragraphIndex: 2,
      imageWidth: 'lg',
      imageCaption: 'Courtyard view',
    })
    expect(
      parseAboutConfig(serialized, {
        totalParagraphs: 3,
        preserveDrafts: true,
      }).imageCaption,
    ).toBe('  Courtyard view  ')

    expect(
      parseAboutConfig(
        JSON.stringify({
          placement: 'floating-center',
          paragraphIndex: -5,
          imageWidth: 'huge',
        }),
      ),
    ).toEqual(DEFAULT_ABOUT_CONFIG)
  })

  it('validates and resolves Facebook URLs safely while allowing explicit blanking', () => {
    expect(resolveSafeFacebookUrl(undefined)).toBe(DEFAULT_FACEBOOK_URL)
    expect(resolveSafeFacebookUrl('')).toBeNull()
    expect(resolveSafeFacebookUrl('   ')).toBeNull()
    expect(
      resolveSafeFacebookUrl('https://www.facebook.com/jennyswhitehaven'),
    ).toBe('https://www.facebook.com/jennyswhitehaven')
    expect(
      resolveSafeFacebookUrl('https://fb.me/jennyswhitehaven'),
    ).toBe('https://fb.me/jennyswhitehaven')
    expect(resolveSafeFacebookUrl('http://www.facebook.com/page')).toBeNull()
    expect(resolveSafeFacebookUrl('javascript:alert(1)')).toBeNull()
    expect(resolveSafeFacebookUrl('https://evil.example.com/phish')).toBeNull()
  })
})
