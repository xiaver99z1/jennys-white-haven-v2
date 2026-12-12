import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  clearPublicCmsCache,
  getPublicCmsSectionsHandler,
  getAdminCmsSectionsHandler,
  upsertCmsSectionHandler,
  resetCmsSectionHandler,
  validateUpsertCmsSection,
  validateResetCmsSection,
} from './cms-actions'
import {
  DEFAULT_CMS_SECTIONS,
  DEFAULT_HERO_CONFIG,
  serializeHeroConfig,
  serializeTouristSpots,
} from '#/lib/constants/cms'

const {
  mockRequirePermission,
  mockAuthSession,
  mockLogActivity,
  mockFindMany,
  mockUpsert,
  mockDeleteMany,
} = vi.hoisted(() => ({
  mockRequirePermission: vi.fn(),
  mockAuthSession: vi.fn(),
  mockLogActivity: vi.fn(),
  mockFindMany: vi.fn(),
  mockUpsert: vi.fn(),
  mockDeleteMany: vi.fn(),
}))

vi.mock('#/lib/require-permission', () => ({
  requirePermission: mockRequirePermission,
}))

vi.mock('#/lib/auth-helpers', () => ({
  authSession: mockAuthSession,
}))

vi.mock('#/lib/logger', () => ({
  logActivity: mockLogActivity,
}))

vi.mock('#/lib/prisma', () => {
  const client = {
    siteSection: {
      findMany: mockFindMany,
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: mockUpsert,
      deleteMany: mockDeleteMany,
    },
    media: {
      upsert: vi.fn().mockResolvedValue({ id: 'm1' }),
    },
    businessMedia: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn().mockResolvedValue({ id: 'bm1' }),
    },
  }
  return {
    prisma: {
      ...client,
      $transaction: vi.fn((cb: (tx: typeof client) => unknown) => cb(client)),
    },
  }
})

describe('cms-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearPublicCmsCache()
    mockRequirePermission.mockResolvedValue({ id: 'admin-1', role: 'owner' })
    mockAuthSession.mockResolvedValue({
      session: { ipAddress: '127.0.0.1', userAgent: 'vitest' },
    })
  })

  it('merges DB overrides with defaults and hides unpublished sections on public site', async () => {
    mockFindMany.mockResolvedValue([
      {
        key: 'hero',
        title: 'Custom Hero Title',
        subtitle: 'Custom Sub',
        body: null,
        ctaLabel: 'Book Now',
        ctaHref: '/rooms',
        images: ['https://example.com/hero.jpg'],
        metadata: { eyebrow: 'Custom Island' },
        isPublished: true,
        sortOrder: 0,
        updatedAt: new Date('2026-03-01T00:00:00Z'),
      },
      {
        key: 'gallery',
        title: 'Hidden Gallery',
        subtitle: null,
        body: null,
        ctaLabel: null,
        ctaHref: null,
        images: [],
        metadata: {},
        isPublished: false,
        sortOrder: 4,
        updatedAt: new Date('2026-03-01T00:00:00Z'),
      },
    ])

    const sections = await getPublicCmsSectionsHandler()

    const heroSection = sections.find((s) => s.key === 'hero')
    expect(heroSection?.title).toBe('')
    expect(heroSection?.metadata.heroConfigJson).toContain('Custom Hero Title')
    expect(sections.find((s) => s.key === 'gallery')).toBeUndefined()
    expect(sections).toHaveLength(DEFAULT_CMS_SECTIONS.length - 1)
  })

  it('returns all sections including hidden ones for admin', async () => {
    mockFindMany.mockResolvedValue([
      {
        key: 'gallery',
        title: 'Hidden Gallery',
        subtitle: null,
        body: null,
        ctaLabel: null,
        ctaHref: null,
        images: [],
        metadata: {},
        isPublished: false,
        sortOrder: 4,
        updatedAt: new Date('2026-03-01T00:00:00Z'),
        updatedBy: { name: 'Jenny Owner' },
      },
    ])

    const sections = await getAdminCmsSectionsHandler()

    expect(mockRequirePermission).toHaveBeenCalledWith('manage:cms')
    expect(sections).toHaveLength(DEFAULT_CMS_SECTIONS.length)
    const gallery = sections.find((s) => s.key === 'gallery')
    expect(gallery?.isPublished).toBe(false)
    expect(gallery?.updatedByName).toBe('Jenny Owner')
  })

  it('validates and upserts a CMS section and strips legacy hero title', async () => {
    const input = validateUpsertCmsSection({
      key: 'hero',
      title: '  J  ',
      subtitle: '  By the sea  ',
      body: '',
      ctaLabel: 'Explore',
      ctaHref: '/rooms',
      images: [' https://example.com/1.jpg ', ''],
      metadata: { eyebrow: ' Camotes ' },
      isPublished: true,
    })

    mockUpsert.mockResolvedValue({
      key: 'hero',
      title: '',
      subtitle: null,
      body: null,
      ctaLabel: 'Explore',
      ctaHref: '/rooms',
      images: ['https://example.com/1.jpg'],
      metadata: { eyebrow: 'Camotes' },
      isPublished: true,
      sortOrder: 0,
      updatedAt: new Date('2026-03-02T00:00:00Z'),
      updatedBy: { name: 'Jenny Owner' },
    })

    const res = await upsertCmsSectionHandler({ data: input })

    expect(res.success).toBe(true)
    expect(res.section.title).toBe('')
    expect(res.section.subtitle).toBe('')
    expect(res.section.metadata.heroConfigJson).toContain('By the sea')
    expect(res.section.images).toEqual(['https://example.com/1.jpg'])
    expect(mockLogActivity).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CMS_SECTION_UPDATED' }),
    )
  })

  it('rejects invalid key and allows blank section title on upsert', async () => {
    await expect(
      upsertCmsSectionHandler({
        data: {
          key: 'invalid' as 'hero',
          title: 'Test',
          images: [],
          metadata: {},
          isPublished: true,
        },
      }),
    ).rejects.toThrow('Invalid CMS section key.')

    mockUpsert.mockResolvedValueOnce({
      id: 'sec-hero',
      key: 'hero',
      title: '',
      subtitle: null,
      body: null,
      ctaLabel: null,
      ctaHref: null,
      images: [],
      metadata: {
        heroConfigJson: serializeHeroConfig({
          ...DEFAULT_HERO_CONFIG,
          slides: [
            {
              ...DEFAULT_HERO_CONFIG.slides[0],
              image: 'cms/hero-slide.webp',
            },
          ],
        }),
      },
      isPublished: true,
      sortOrder: 0,
      updatedAt: new Date('2026-03-04T00:00:00Z'),
      updatedBy: { name: 'Jenny Owner' },
    })

    const saved = await upsertCmsSectionHandler({
      data: {
        key: 'hero',
        title: '   ',
        images: [],
        metadata: {
          eyebrow: 'Should be stripped',
          heroConfigJson: serializeHeroConfig({
            ...DEFAULT_HERO_CONFIG,
            slides: [
              {
                ...DEFAULT_HERO_CONFIG.slides[0],
                image: '/api/media/view?key=cms/hero-slide.webp',
              },
            ],
          }),
        },
        isPublished: true,
      },
    })

    expect(saved.success).toBe(true)
    expect(saved.section.title).toBe('')
    expect(saved.section.metadata.eyebrow).toBeUndefined()
    expect(saved.section.metadata.heroConfigJson).toContain(
      'cms/hero-slide.webp',
    )

    // Rejects base64 images inside hero carousel slides
    await expect(
      upsertCmsSectionHandler({
        data: {
          key: 'hero',
          title: '',
          images: [],
          metadata: {
            heroConfigJson: serializeHeroConfig({
              ...DEFAULT_HERO_CONFIG,
              slides: [
                {
                  ...DEFAULT_HERO_CONFIG.slides[0],
                  image: 'data:image/png;base64,abc123',
                },
              ],
            }),
          },
          isPublished: true,
        },
      }),
    ).rejects.toThrow(
      'Binary Base64 image data is not allowed in PostgreSQL. Upload via Cloudflare R2 instead.',
    )
  })

  it('resets a CMS section to defaults', async () => {
    const input = validateResetCmsSection({ key: 'story' })
    mockDeleteMany.mockResolvedValue({ count: 1 })

    const res = await resetCmsSectionHandler({ data: input })

    expect(mockDeleteMany).toHaveBeenCalledWith({ where: { key: 'story' } })
    expect(mockLogActivity).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CMS_SECTION_RESET' }),
    )
    expect(res.section.key).toBe('story')
  })

  it('normalizes explore tourist spot images, rejects base64 spot images, and resolves URLs on read', async () => {
    const spotsWithBase64 = serializeTouristSpots([
      {
        id: 'spot-1',
        name: 'Santiago Bay',
        category: 'Beach',
        location: 'San Francisco',
        travelTime: '10 mins',
        bestTime: 'Sunset',
        entranceFee: 'Free',
        description: 'White sand.',
        tips: 'Go late afternoon.',
        image: 'data:image/png;base64,iVBORw0KGgo=',
      },
    ])

    await expect(
      upsertCmsSectionHandler({
        data: {
          key: 'explore',
          title: 'Explore Camotes Island',
          images: [],
          metadata: { spotsJson: spotsWithBase64 },
          isPublished: true,
        },
      }),
    ).rejects.toThrow(
      'Binary Base64 image data is not allowed in PostgreSQL. Upload via Cloudflare R2 instead.',
    )

    const spotsWithExternalUrl = serializeTouristSpots([
      {
        id: 'spot-1',
        name: 'Santiago Bay',
        category: 'Beach',
        location: 'San Francisco',
        travelTime: '10 mins',
        bestTime: 'Sunset',
        entranceFee: 'Free',
        description: 'White sand.',
        tips: 'Go late afternoon.',
        image: 'https://external.example.com/santiago.webp',
        images: ['https://external.example.com/santiago.webp'],
      },
    ])

    await expect(
      upsertCmsSectionHandler({
        data: {
          key: 'explore',
          title: 'Explore Camotes Island',
          images: [],
          metadata: { spotsJson: spotsWithExternalUrl },
          isPublished: true,
        },
      }),
    ).rejects.toThrow(
      'External image URLs are not allowed for tourist spots. Upload photos via Cloudflare R2 instead.',
    )

    const validSpots = serializeTouristSpots([
      {
        id: 'spot-1',
        name: 'Santiago Bay',
        category: 'Beach',
        location: 'San Francisco',
        travelTime: '10 mins',
        bestTime: 'Sunset',
        entranceFee: 'Free',
        description: 'White sand.',
        tips: 'Go late afternoon.',
        image: '/api/media/view?key=cms/santiago.webp',
        images: [
          '/api/media/view?key=cms/santiago.webp',
          '/api/media/view?key=cms/santiago-2.webp',
        ],
      },
    ])

    mockUpsert.mockResolvedValueOnce({
      id: 'sec-explore',
      key: 'explore',
      title: 'Explore Camotes Island',
      subtitle: null,
      body: null,
      ctaLabel: null,
      ctaHref: null,
      images: [],
      metadata: {
        spotsJson: serializeTouristSpots([
          {
            id: 'spot-1',
            name: 'Santiago Bay',
            category: 'Beach',
            location: 'San Francisco',
            travelTime: '10 mins',
            bestTime: 'Sunset',
            entranceFee: 'Free',
            description: 'White sand.',
            tips: 'Go late afternoon.',
            image: 'cms/santiago.webp',
            images: ['cms/santiago.webp', 'cms/santiago-2.webp'],
          },
        ]),
      },
      isPublished: true,
      sortOrder: 5,
      updatedAt: new Date('2026-03-03T00:00:00Z'),
      updatedBy: { name: 'Jenny Owner' },
    })

    const saved = await upsertCmsSectionHandler({
      data: {
        key: 'explore',
        title: 'Explore Camotes Island',
        images: [],
        metadata: { spotsJson: validSpots },
        isPublished: true,
      },
    })

    expect(saved.success).toBe(true)
    expect(saved.section.metadata.spotsJson).toContain('cms/santiago.webp')
    expect(saved.section.metadata.spotsJson).toContain('cms/santiago-2.webp')
  })

  it('stores object keys in DB and resolves branding metadata URLs in save response', async () => {
    mockUpsert.mockResolvedValueOnce({
      id: 'sec-branding',
      key: 'branding',
      title: 'Brand Logos',
      subtitle: null,
      body: null,
      ctaLabel: null,
      ctaHref: null,
      images: ['cms/custom-logo.webp'],
      metadata: {
        adminIconLogo: 'cms/custom-logo.webp',
        adminAuthLogo: '',
        publicBrandLogo: 'cms/public-logo.webp',
      },
      isPublished: true,
      sortOrder: 7,
      updatedAt: new Date('2026-03-04T00:00:00Z'),
      updatedBy: { name: 'Jenny Owner' },
    })

    const saved = await upsertCmsSectionHandler({
      data: {
        key: 'branding',
        title: 'Brand Logos',
        images: [],
        metadata: {
          adminIconLogo: '/api/media/view?key=cms%2Fcustom-logo.webp',
          adminAuthLogo: '',
          publicBrandLogo: '/api/media/view?key=cms%2Fpublic-logo.webp',
        },
        isPublished: true,
      },
    })

    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          metadata: {
            adminIconLogo: 'cms/custom-logo.webp',
            adminAuthLogo: '',
            publicBrandLogo: 'cms/public-logo.webp',
          },
        }),
      }),
    )
    expect(saved.section.metadata.adminIconLogo).toBe(
      '/uploads/cms/custom-logo.webp',
    )
    expect(saved.section.metadata.publicBrandLogo).toBe(
      '/uploads/cms/public-logo.webp',
    )
    expect(saved.section.metadata.adminAuthLogo).toBe('')
  })

  it('normalizes aboutConfigJson and keeps a single R2 image key for the About Us section', async () => {
    mockUpsert.mockResolvedValueOnce({
      id: 'sec-about',
      key: 'about',
      title: 'About Our Haven',
      subtitle: 'Camotes shores',
      body: 'Para one.\n\nPara two.',
      ctaLabel: 'Explore Rooms',
      ctaHref: '/rooms',
      images: ['cms/about-photo.webp'],
      metadata: {
        eyebrow: 'About Us',
        aboutConfigJson:
          '{"placement":"left","paragraphIndex":1,"imageWidth":"md","imageCaption":"Shoreline"}',
      },
      isPublished: true,
      sortOrder: 6,
      updatedAt: new Date('2026-03-04T00:00:00Z'),
      updatedBy: { name: 'Jenny Owner' },
    })

    const saved = await upsertCmsSectionHandler({
      data: {
        key: 'about',
        title: 'About Our Haven',
        subtitle: 'Camotes shores',
        body: 'Para one.\n\nPara two.',
        ctaLabel: 'Explore Rooms',
        ctaHref: '/rooms',
        images: [
          '/api/media/view?key=cms%2Fabout-photo.webp',
          '/api/media/view?key=cms%2Fignored-second.webp',
        ],
        metadata: {
          eyebrow: 'About Us',
          aboutConfigJson: JSON.stringify({
            placement: 'left',
            paragraphIndex: 99,
            imageWidth: 'md',
            imageCaption: '  Shoreline  ',
          }),
        },
        isPublished: true,
      },
    })

    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          images: ['cms/about-photo.webp'],
          metadata: expect.objectContaining({
            aboutConfigJson:
              '{"placement":"left","paragraphIndex":1,"imageWidth":"md","imageCaption":"Shoreline"}',
          }),
        }),
      }),
    )
    expect(saved.section.images).toEqual(['/uploads/cms/about-photo.webp'])
  })

  it('caches public CMS sections briefly and invalidates immediately when updated', async () => {
    mockFindMany.mockResolvedValueOnce([])
    const first = await getPublicCmsSectionsHandler()
    const second = await getPublicCmsSectionsHandler()

    expect(mockFindMany).toHaveBeenCalledTimes(1)
    expect(second).toBe(first)

    mockUpsert.mockResolvedValueOnce({
      id: 'sec-about',
      key: 'about',
      title: 'Freshly Saved Title',
      subtitle: null,
      body: null,
      ctaLabel: null,
      ctaHref: null,
      images: [],
      metadata: {},
      isPublished: true,
      sortOrder: 6,
      updatedAt: new Date('2026-03-05T00:00:00Z'),
      updatedBy: { name: 'Jenny Owner' },
    })

    await upsertCmsSectionHandler({
      data: {
        key: 'about',
        title: 'Freshly Saved Title',
        images: [],
        metadata: {},
        isPublished: true,
      },
    })

    mockFindMany.mockResolvedValueOnce([])
    await getPublicCmsSectionsHandler()
    expect(mockFindMany).toHaveBeenCalledTimes(2)
  })

  it('does not populate cache from an in-flight read after a save, and clears cache even if media purge fails', async () => {
    let resolveInFlightRead!: (rows: unknown[]) => void
    mockFindMany.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveInFlightRead = resolve
        }),
    )

    const staleReadPromise = getPublicCmsSectionsHandler()

    const uploadModule = await import('#/server/upload')
    const purgeSpy = vi
      .spyOn(uploadModule, 'purgeReplacedR2Objects')
      .mockRejectedValueOnce(new Error('R2 purge error'))

    mockUpsert.mockResolvedValueOnce({
      id: 'sec-about',
      key: 'about',
      title: 'Saved Title',
      subtitle: null,
      body: null,
      ctaLabel: null,
      ctaHref: null,
      images: [],
      metadata: {},
      isPublished: true,
      sortOrder: 6,
      updatedAt: new Date('2026-03-05T00:00:00Z'),
      updatedBy: { name: 'Jenny Owner' },
    })

    await expect(
      upsertCmsSectionHandler({
        data: {
          key: 'about',
          title: 'Saved Title',
          images: [],
          metadata: {},
          isPublished: true,
        },
      }),
    ).rejects.toThrow('R2 purge error')

    purgeSpy.mockRestore()

    // Old in-flight read resolves after save -> must NOT seed the cache
    resolveInFlightRead([])
    await staleReadPromise

    mockFindMany.mockResolvedValueOnce([])
    await getPublicCmsSectionsHandler()
    expect(mockFindMany).toHaveBeenCalledTimes(2)
  })

  it('rejects Base64 hero videoUrl, normalizes R2 videoUrl to object key, and retains it in purgeReplacedR2Objects', async () => {
    const heroWithBase64Video = serializeHeroConfig({
      ...DEFAULT_HERO_CONFIG,
      slides: [
        {
          ...DEFAULT_HERO_CONFIG.slides[0],
          mediaType: 'video',
          image: '',
          videoUrl: 'data:video/mp4;base64,AAAA',
        },
      ],
    })

    await expect(
      upsertCmsSectionHandler({
        data: {
          key: 'hero',
          title: '',
          images: [],
          metadata: { heroConfigJson: heroWithBase64Video },
          isPublished: true,
        },
      }),
    ).rejects.toThrow(
      'Binary Base64 video data is not allowed in PostgreSQL. Upload via Cloudflare R2 instead.',
    )

    const { prisma } = await import('#/lib/prisma')
    const uploadModule = await import('#/server/upload')
    const purgeSpy = vi
      .spyOn(uploadModule, 'purgeReplacedR2Objects')
      .mockResolvedValueOnce(undefined)

    vi.mocked(prisma.siteSection.findUnique).mockResolvedValueOnce({
      images: [],
      metadata: {
        heroConfigJson: serializeHeroConfig({
          ...DEFAULT_HERO_CONFIG,
          slides: [
            {
              ...DEFAULT_HERO_CONFIG.slides[0],
              mediaType: 'video',
              image: 'cms/poster.webp',
              videoUrl: 'cms/loop.mp4',
            },
          ],
        }),
      },
    } as never)

    const validHeroWithVideo = serializeHeroConfig({
      ...DEFAULT_HERO_CONFIG,
      slides: [
        {
          ...DEFAULT_HERO_CONFIG.slides[0],
          mediaType: 'video',
          image: '/api/media/view?key=cms%2Fposter.webp',
          videoUrl: '/api/media/view?key=cms%2Floop.mp4',
        },
      ],
    })

    mockUpsert.mockResolvedValueOnce({
      id: 'sec-hero',
      key: 'hero',
      title: '',
      subtitle: null,
      body: null,
      ctaLabel: 'Explore Rooms',
      ctaHref: '/rooms',
      images: ['cms/poster.webp'],
      metadata: {
        heroConfigJson: serializeHeroConfig({
          ...DEFAULT_HERO_CONFIG,
          slides: [
            {
              ...DEFAULT_HERO_CONFIG.slides[0],
              mediaType: 'video',
              image: 'cms/poster.webp',
              videoUrl: 'cms/loop.mp4',
            },
          ],
        }),
      },
      isPublished: true,
      sortOrder: 0,
      updatedAt: new Date('2026-03-06T00:00:00Z'),
      updatedBy: { name: 'Jenny Owner' },
    })

    const saved = await upsertCmsSectionHandler({
      data: {
        key: 'hero',
        title: '',
        images: [],
        metadata: { heroConfigJson: validHeroWithVideo },
        isPublished: true,
      },
    })

    expect(saved.success).toBe(true)
    // DB payload stores normalized object key (not resolved /api/media/view URL)
    const upsertArg = mockUpsert.mock.lastCall?.[0] as {
      update: { metadata: { heroConfigJson: string } }
    }
    expect(upsertArg.update.metadata.heroConfigJson).toContain(
      '"videoUrl":"cms/loop.mp4"',
    )
    // Both poster and video keys are retained in purgeReplacedR2Objects
    expect(purgeSpy).toHaveBeenCalledWith(
      expect.arrayContaining(['cms/poster.webp', 'cms/loop.mp4']),
      expect.arrayContaining(['cms/poster.webp', 'cms/loop.mp4']),
    )
    purgeSpy.mockRestore()
  })
})
