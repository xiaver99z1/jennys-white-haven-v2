import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { prisma } from '#/lib/prisma'
import { authSession } from '#/lib/auth-helpers'
import { logActivity } from '#/lib/logger'
import { requirePermission } from '#/lib/require-permission'
import { canViewResource } from '#/lib/constants/rbac'
import { resolveRoleRbac } from '#/server/rbac'
import {
  DEFAULT_CMS_SECTIONS,
  getSpotImages,
  parseAboutConfig,
  parseCmsAmenities,
  parseFeaturedGalleryFlags,
  parseHeroConfig,
  parseImageCaptions,
  parseTouristSpots,
  resolveBrandLogos,
  serializeAboutConfig,
  serializeCmsAmenities,
  serializeFeaturedGalleryFlags,
  serializeHeroConfig,
  serializeImageCaptions,
  serializeTouristSpots,
  splitAboutParagraphs,
} from '#/lib/constants/cms'
import {
  extractObjectKey,
  isBase64DataUrl,
  isR2ManagedObjectKey,
  resolvePublicMediaUrl,
} from '#/lib/r2'
import {
  normalizeImageMimeType,
  purgeReplacedR2Objects,
} from '#/server/upload'
import { normalizeMediaMimeType } from '#/lib/constants/media'
import {
  MAX_CMS_PLAIN_BODY_LENGTH,
  MAX_CMS_PLAIN_FIELD_LENGTH,
  MAX_CMS_PLAIN_META_LENGTH,
  MAX_CMS_RICH_BODY_HTML_LENGTH,
  MAX_CMS_RICH_META_HTML_LENGTH,
  sanitizeCmsRichHtml,
  stripHtmlToPlainText,
} from '#/lib/cms-rich-text'
import type {
  BrandLogosConfig,
  CmsInlinePatchInput,
  CmsSectionData,
  CmsSectionKey,
  RoomAmenityCopyOption,
} from '#/types'

const VALID_KEYS = new Set<string>(DEFAULT_CMS_SECTIONS.map((s) => s.key))

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return []
  return val
    .filter(
      (item): item is string =>
        typeof item === 'string' &&
        Boolean(item.trim()) &&
        !isBase64DataUrl(item),
    )
    .map((item) => resolvePublicMediaUrl(item))
}

function toStringRecord(val: unknown): Record<string, string> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(val)) {
    if (typeof v === 'string') out[k] = v
  }
  return out
}

function resolveExploreMetadata(
  metadata: Record<string, string>,
): Record<string, string> {
  if (!metadata.spotsJson) return metadata
  const spots = parseTouristSpots(metadata.spotsJson).map((spot) => {
    const resolvedImages = getSpotImages(spot)
      .filter((img) => !isBase64DataUrl(img) && isR2ManagedObjectKey(img))
      .map((img) => resolvePublicMediaUrl(img))
      .filter(Boolean)
    return {
      ...spot,
      image: resolvedImages[0] ?? '',
      images: resolvedImages,
    }
  })
  return {
    ...metadata,
    spotsJson: serializeTouristSpots(spots),
  }
}

function resolveHeroMetadata(
  metadata: Record<string, string>,
  fallback?: { title?: string; subtitle?: string; images?: string[] },
): Record<string, string> {
  const { eyebrow: _removedEyebrow, ...rest } = metadata
  const config = parseHeroConfig(rest.heroConfigJson, fallback)
  const resolvedSlides = config.slides.map((slide) => ({
    ...slide,
    image:
      slide.image && !isBase64DataUrl(slide.image)
        ? resolvePublicMediaUrl(slide.image)
        : '',
    videoUrl:
      slide.videoUrl && !isBase64DataUrl(slide.videoUrl)
        ? resolvePublicMediaUrl(slide.videoUrl)
        : '',
  }))
  return {
    ...rest,
    heroConfigJson: serializeHeroConfig({
      ...config,
      slides: resolvedSlides,
    }),
  }
}

function extractHeroSlideImageKeys(metadata: unknown): string[] {
  const record = toStringRecord(metadata)
  if (!record.heroConfigJson) return []
  return parseHeroConfig(record.heroConfigJson)
    .slides.flatMap((slide) => [
      extractObjectKey(slide.image),
      extractObjectKey(slide.videoUrl ?? ''),
    ])
    .filter(Boolean)
}

function extractSpotImageKeys(metadata: unknown): string[] {
  const record = toStringRecord(metadata)
  if (!record.spotsJson) return []
  return parseTouristSpots(record.spotsJson)
    .flatMap((spot) => getSpotImages(spot))
    .map((img) => extractObjectKey(img))
    .filter(Boolean)
}

const BRAND_LOGO_KEYS = [
  'adminIconLogo',
  'adminAuthLogo',
  'publicBrandLogo',
] as const

function resolveBrandingMetadata(
  metadata: Record<string, string>,
): Record<string, string> {
  const next = { ...metadata }
  for (const field of BRAND_LOGO_KEYS) {
    const raw = (next[field] ?? '').trim()
    next[field] =
      raw && !isBase64DataUrl(raw) ? resolvePublicMediaUrl(raw) : ''
  }
  return next
}

function extractBrandingImageKeys(metadata: unknown): string[] {
  const record = toStringRecord(metadata)
  return BRAND_LOGO_KEYS.map((field) => extractObjectKey(record[field] ?? ''))
    .filter((key) => Boolean(key) && isR2ManagedObjectKey(key))
}

function mergeWithDefaults(
  rows: Array<{
    key: string
    title: string
    subtitle: string | null
    body: string | null
    ctaLabel: string | null
    ctaHref: string | null
    images: unknown
    metadata: unknown
    isPublished: boolean
    sortOrder: number
    updatedAt: Date
    updatedBy?: { name: string } | null
  }>,
): CmsSectionData[] {
  const byKey = new Map(rows.map((r) => [r.key, r]))
  return DEFAULT_CMS_SECTIONS.map((def) => {
    const row = byKey.get(def.key)
    if (!row) return def
    const rowMeta = toStringRecord(row.metadata)
    const rowImages = toStringArray(row.images)
    const mergedMeta =
      def.key === 'hero'
        ? resolveHeroMetadata(rowMeta, {
            title: row.title,
            subtitle: row.subtitle ?? '',
            images: rowImages,
          })
        : { ...def.metadata, ...rowMeta }
    return {
      key: def.key,
      title: def.key === 'hero' ? '' : row.title,
      subtitle: def.key === 'hero' ? '' : (row.subtitle ?? ''),
      body: row.body ?? '',
      ctaLabel: row.ctaLabel ?? '',
      ctaHref: row.ctaHref ?? '',
      images: rowImages,
      metadata:
        def.key === 'explore'
          ? resolveExploreMetadata(mergedMeta)
          : def.key === 'branding'
            ? resolveBrandingMetadata(mergedMeta)
            : mergedMeta,
      isPublished: def.key === 'branding' ? true : row.isPublished,
      sortOrder: row.sortOrder,
      updatedAt: row.updatedAt,
      updatedByName: row.updatedBy?.name ?? null,
    }
  }).sort((a, b) => a.sortOrder - b.sortOrder)
}

export const PUBLIC_CMS_CACHE_TTL_MS = 15_000

let publicCmsCacheGeneration = 0
let publicCmsCache: {
  sections: CmsSectionData[]
  expiresAt: number
} | null = null
let publicBrandLogosCache: {
  logos: BrandLogosConfig
  expiresAt: number
} | null = null

/**
 * Clears the in-memory public CMS cache immediately after admin updates/resets or between tests.
 */
export function clearPublicCmsCache(): void {
  publicCmsCacheGeneration += 1
  publicCmsCache = null
  publicBrandLogosCache = null
}

export const getPublicCmsSectionsHandler = createServerOnlyFn(
  async (): Promise<CmsSectionData[]> => {
    const now = Date.now()
    if (publicCmsCache && now < publicCmsCache.expiresAt) {
      return publicCmsCache.sections
    }
    const readGeneration = publicCmsCacheGeneration
    try {
      const rows = await prisma.siteSection.findMany({
        orderBy: { sortOrder: 'asc' },
      })
      const published = mergeWithDefaults(rows).filter((s) => s.isPublished)
      if (publicCmsCacheGeneration === readGeneration) {
        publicCmsCache = {
          sections: published,
          expiresAt: Date.now() + PUBLIC_CMS_CACHE_TTL_MS,
        }
      }
      return published
    } catch (err) {
      console.warn('Failed to load public CMS sections, using defaults:', err)
      return DEFAULT_CMS_SECTIONS.filter((s) => s.isPublished)
    }
  },
)

export const getPublicCmsSections = createServerFn({ method: 'GET' }).handler(
  getPublicCmsSectionsHandler,
)

export const getPublicBrandLogosHandler = createServerOnlyFn(
  async (): Promise<BrandLogosConfig> => {
    const now = Date.now()
    if (publicBrandLogosCache && now < publicBrandLogosCache.expiresAt) {
      return publicBrandLogosCache.logos
    }
    const readGeneration = publicCmsCacheGeneration
    try {
      const row = await prisma.siteSection.findUnique({
        where: { key: 'branding' },
        select: { metadata: true },
      })
      const logos = row
        ? resolveBrandLogos({
            metadata: resolveBrandingMetadata(toStringRecord(row.metadata)),
          })
        : resolveBrandLogos(null)
      if (publicCmsCacheGeneration === readGeneration) {
        publicBrandLogosCache = {
          logos,
          expiresAt: Date.now() + PUBLIC_CMS_CACHE_TTL_MS,
        }
      }
      return logos
    } catch {
      return resolveBrandLogos(null)
    }
  },
)

export const getPublicBrandLogos = createServerFn({ method: 'GET' }).handler(
  getPublicBrandLogosHandler,
)

export const getAdminCmsSectionsHandler = createServerOnlyFn(
  async (): Promise<CmsSectionData[]> => {
    const admin = await requirePermission('manage:cms')
    const rbac = admin.role ? await resolveRoleRbac(admin.role) : null
    if (rbac && !canViewResource(rbac, 'page.settings')) {
      throw new Error('Unauthorized: Settings page access denied.')
    }
    const rows = await prisma.siteSection.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { updatedBy: { select: { name: true } } },
    })
    const merged = mergeWithDefaults(rows)
    if (!rbac) return merged
    return merged.filter((section) =>
      canViewResource(rbac, `section.settings.${section.key}`),
    )
  },
)

export const getAdminCmsSections = createServerFn({ method: 'GET' }).handler(
  getAdminCmsSectionsHandler,
)

export interface UpsertCmsSectionInput {
  key: CmsSectionKey
  title: string
  subtitle?: string
  body?: string
  ctaLabel?: string
  ctaHref?: string
  images: string[]
  metadata: Record<string, string>
  isPublished: boolean
}

export function validateUpsertCmsSection(data: UpsertCmsSectionInput) {
  return data
}

export const upsertCmsSectionHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: UpsertCmsSectionInput
  }): Promise<{ success: true; section: CmsSectionData }> => {
    const admin = await requirePermission('manage:cms')

    if (!VALID_KEYS.has(data.key)) {
      throw new Error('Invalid CMS section key.')
    }

    const rbac = admin.role ? await resolveRoleRbac(admin.role) : null
    if (rbac && !canViewResource(rbac, `section.settings.${data.key}`)) {
      throw new Error(
        `Unauthorized: Access denied for Settings section "${data.key}".`,
      )
    }

    const rawTitle = data.title.trim()
    const rawSubtitle = data.subtitle?.trim() || ''
    const title = data.key === 'hero' ? '' : rawTitle
    const subtitle = data.key === 'hero' ? null : rawSubtitle || null

    const def = DEFAULT_CMS_SECTIONS.find((s) => s.key === data.key)!
    if (data.images.some((u) => isBase64DataUrl(u))) {
      throw new Error(
        'Binary Base64 image data is not allowed in PostgreSQL. Upload via Cloudflare R2 instead.',
      )
    }

    const rawCaptions = parseImageCaptions(data.metadata.imageCaptionsJson)
    const rawFeaturedFlags = parseFeaturedGalleryFlags(
      data.metadata.featuredHomeFlagsJson,
    )
    const seenImageKeyIndices = new Map<string, number>()
    let cleanImages: string[] = []
    const alignedCaptions: string[] = []
    const alignedFeaturedFlags: boolean[] = []
    data.images.forEach((rawUrl, idx) => {
      const key = extractObjectKey(rawUrl)
      if (!key) return
      const existingIdx = seenImageKeyIndices.get(key)
      if (existingIdx === undefined) {
        seenImageKeyIndices.set(key, cleanImages.length)
        cleanImages.push(key)
        alignedCaptions.push((rawCaptions[idx] ?? '').trim())
        alignedFeaturedFlags.push(rawFeaturedFlags[idx] === true)
      } else if (rawFeaturedFlags[idx] === true) {
        alignedFeaturedFlags[existingIdx] = true
      }
    })
    const cleanMeta: Record<string, string> = {}
    for (const [k, v] of Object.entries(data.metadata)) {
      if (data.key === 'hero' && k === 'eyebrow') continue
      cleanMeta[k] = v.trim()
    }
    if ('imageCaptionsJson' in cleanMeta) {
      cleanMeta.imageCaptionsJson = serializeImageCaptions(alignedCaptions)
    }
    if ('featuredHomeFlagsJson' in cleanMeta) {
      cleanMeta.featuredHomeFlagsJson =
        serializeFeaturedGalleryFlags(alignedFeaturedFlags)
    }

    const extraMediaKeys: string[] = []
    if (data.key === 'hero') {
      const parsedHero = parseHeroConfig(cleanMeta.heroConfigJson, {
        title: rawTitle,
        subtitle: rawSubtitle,
        images: cleanImages,
      })
      if (parsedHero.slides.some((slide) => isBase64DataUrl(slide.image))) {
        throw new Error(
          'Binary Base64 image data is not allowed in PostgreSQL. Upload via Cloudflare R2 instead.',
        )
      }
      if (
        parsedHero.slides.some((slide) => isBase64DataUrl(slide.videoUrl ?? ''))
      ) {
        throw new Error(
          'Binary Base64 video data is not allowed in PostgreSQL. Upload via Cloudflare R2 instead.',
        )
      }
      const heroImageKeys: string[] = []
      const normalizedSlides = parsedHero.slides.map((slide) => {
        const imageKey = extractObjectKey(slide.image)
        const videoKey = extractObjectKey(slide.videoUrl ?? '')
        if (imageKey) {
          heroImageKeys.push(imageKey)
          extraMediaKeys.push(imageKey)
        }
        if (videoKey) {
          extraMediaKeys.push(videoKey)
        }
        return { ...slide, image: imageKey, videoUrl: videoKey }
      })
      cleanMeta.heroConfigJson = serializeHeroConfig({
        ...parsedHero,
        slides: normalizedSlides,
      })
      cleanImages = Array.from(new Set(heroImageKeys))
    }

    if (data.key === 'explore' && cleanMeta.spotsJson) {
      const parsedSpots = parseTouristSpots(cleanMeta.spotsJson)
      if (
        parsedSpots.some((spot) =>
          getSpotImages(spot).some((img) => isBase64DataUrl(img)),
        )
      ) {
        throw new Error(
          'Binary Base64 image data is not allowed in PostgreSQL. Upload via Cloudflare R2 instead.',
        )
      }
      if (
        parsedSpots.some((spot) =>
          getSpotImages(spot).some((img) => !isR2ManagedObjectKey(img)),
        )
      ) {
        throw new Error(
          'External image URLs are not allowed for tourist spots. Upload photos via Cloudflare R2 instead.',
        )
      }
      const normalizedSpots = parsedSpots.map((spot) => {
        const keys = Array.from(
          new Set(
            getSpotImages(spot)
              .map((img) => extractObjectKey(img))
              .filter(Boolean),
          ),
        )
        for (const key of keys) extraMediaKeys.push(key)
        return {
          ...spot,
          image: keys[0] ?? '',
          images: keys,
        }
      })
      cleanMeta.spotsJson = serializeTouristSpots(normalizedSpots)
    }

    if (data.key === 'amenities' && 'selectedAmenitiesJson' in cleanMeta) {
      cleanMeta.selectedAmenitiesJson = serializeCmsAmenities(
        parseCmsAmenities(cleanMeta.selectedAmenitiesJson),
      )
    }

    if (data.key === 'about') {
      const paragraphs = splitAboutParagraphs(data.body ?? '')
      cleanMeta.aboutConfigJson = serializeAboutConfig(
        parseAboutConfig(cleanMeta.aboutConfigJson, {
          totalParagraphs: paragraphs.length,
        }),
      )
      cleanImages = cleanImages.slice(0, 1)
    }

    if (data.key === 'branding') {
      for (const field of BRAND_LOGO_KEYS) {
        const rawVal = cleanMeta[field] ?? ''
        if (!rawVal) {
          cleanMeta[field] = ''
          continue
        }
        if (isBase64DataUrl(rawVal)) {
          throw new Error(
            'Binary Base64 image data is not allowed in PostgreSQL. Upload via Cloudflare R2 instead.',
          )
        }
        const key = extractObjectKey(rawVal)
        cleanMeta[field] = key
        if (key && isR2ManagedObjectKey(key)) {
          extraMediaKeys.push(key)
        }
      }
      cleanImages = Array.from(new Set(extraMediaKeys))
    }

    const allMediaKeys = Array.from(new Set([...cleanImages, ...extraMediaKeys]))

    const session = await authSession()
    const existingRow = await prisma.siteSection.findUnique({
      where: { key: data.key },
      select: { images: true, metadata: true },
    })
    const previousImages = Array.from(
      new Set([
        ...(Array.isArray(existingRow?.images)
          ? existingRow.images.filter((i): i is string => typeof i === 'string')
          : []),
        ...extractHeroSlideImageKeys(existingRow?.metadata),
        ...extractSpotImageKeys(existingRow?.metadata),
        ...extractBrandingImageKeys(existingRow?.metadata),
      ]),
    )

    const saved = await prisma.$transaction(async (tx) => {
      const upserted = await tx.siteSection.upsert({
        where: { key: data.key },
        create: {
          key: data.key,
          title,
          subtitle,
          body: data.body?.trim() || null,
          ctaLabel: data.ctaLabel?.trim() || null,
          ctaHref: data.ctaHref?.trim() || null,
          images: cleanImages,
          metadata: cleanMeta,
          isPublished: data.isPublished,
          sortOrder: def.sortOrder,
          updatedById: admin.id,
        },
        update: {
          title,
          subtitle,
          body: data.body?.trim() || null,
          ctaLabel: data.ctaLabel?.trim() || null,
          ctaHref: data.ctaHref?.trim() || null,
          images: cleanImages,
          metadata: cleanMeta,
          isPublished: data.isPublished,
          updatedById: admin.id,
        },
        include: { updatedBy: { select: { name: true } } },
      })

      await tx.businessMedia.deleteMany({ where: { sectionId: upserted.id } })
      for (const [idx, objectKey] of allMediaKeys.entries()) {
        const mediaRow = await tx.media.upsert({
          where: { objectKey },
          create: {
            objectKey,
            bucket: 'public',
            mimeType:
              normalizeMediaMimeType('', objectKey, { allowVideo: true }) ||
              normalizeImageMimeType('', objectKey) ||
              'image/webp',
            status: 'READY',
            uploadedById: admin.id,
          },
          update: {
            status: 'READY',
            deletedAt: null,
          },
        })
        await tx.businessMedia.create({
          data: {
            sectionId: upserted.id,
            mediaId: mediaRow.id,
            sortOrder: idx,
          },
        })
      }

      return upserted
    })

    clearPublicCmsCache()
    await purgeReplacedR2Objects(previousImages, allMediaKeys)

    await logActivity({
      userId: admin.id,
      action: 'CMS_SECTION_UPDATED',
      description: `Updated website section "${data.key}" (${data.isPublished ? 'published' : 'hidden'})`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    const savedMeta = toStringRecord(saved.metadata)
    const savedImages = toStringArray(saved.images)

    return {
      success: true,
      section: {
        key: data.key,
        title: data.key === 'hero' ? '' : saved.title,
        subtitle: data.key === 'hero' ? '' : (saved.subtitle ?? ''),
        body: saved.body ?? '',
        ctaLabel: saved.ctaLabel ?? '',
        ctaHref: saved.ctaHref ?? '',
        images: savedImages,
        metadata:
          data.key === 'explore'
            ? resolveExploreMetadata(savedMeta)
            : data.key === 'hero'
              ? resolveHeroMetadata(savedMeta, {
                  title: rawTitle,
                  subtitle: rawSubtitle,
                  images: savedImages,
                })
              : data.key === 'branding'
                ? resolveBrandingMetadata(savedMeta)
                : savedMeta,
        isPublished: data.key === 'branding' ? true : saved.isPublished,
        sortOrder: saved.sortOrder,
        updatedAt: saved.updatedAt,
        updatedByName: saved.updatedBy?.name ?? null,
      },
    }
  },
)

export const upsertCmsSection = createServerFn({ method: 'POST' })
  .validator(validateUpsertCmsSection)
  .handler(upsertCmsSectionHandler)

export function validateResetCmsSection(data: { key: CmsSectionKey }) {
  return data
}

export const resetCmsSectionHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: { key: CmsSectionKey }
  }): Promise<{ success: true; section: CmsSectionData }> => {
    const admin = await requirePermission('manage:cms')
    if (!VALID_KEYS.has(data.key)) {
      throw new Error('Invalid CMS section key.')
    }

    const rbac = admin.role ? await resolveRoleRbac(admin.role) : null
    if (rbac && !canViewResource(rbac, `section.settings.${data.key}`)) {
      throw new Error(
        `Unauthorized: Access denied for Settings section "${data.key}".`,
      )
    }

    const session = await authSession()
    const existingRow = await prisma.siteSection.findUnique({
      where: { key: data.key },
      select: { images: true, metadata: true },
    })
    const previousImages = Array.from(
      new Set([
        ...(Array.isArray(existingRow?.images)
          ? existingRow.images.filter((i): i is string => typeof i === 'string')
          : []),
        ...extractHeroSlideImageKeys(existingRow?.metadata),
        ...extractSpotImageKeys(existingRow?.metadata),
        ...extractBrandingImageKeys(existingRow?.metadata),
      ]),
    )

    await prisma.siteSection.deleteMany({ where: { key: data.key } })
    clearPublicCmsCache()
    await purgeReplacedR2Objects(previousImages, [])

    await logActivity({
      userId: admin.id,
      action: 'CMS_SECTION_RESET',
      description: `Reset website section "${data.key}" to defaults`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    const def = DEFAULT_CMS_SECTIONS.find((s) => s.key === data.key)!
    return { success: true, section: def }
  },
)

export const resetCmsSection = createServerFn({ method: 'POST' })
  .validator(validateResetCmsSection)
  .handler(resetCmsSectionHandler)

export const getCmsRoomAmenityOptionsHandler = createServerOnlyFn(
  async (): Promise<RoomAmenityCopyOption[]> => {
    await requirePermission('manage:cms')
    const rooms = await prisma.room.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        roomNumber: true,
        name: true,
        amenities: true,
      },
      orderBy: { roomNumber: 'asc' },
    })
    return rooms
  },
)

export const getCmsRoomAmenityOptions = createServerFn({
  method: 'GET',
}).handler(getCmsRoomAmenityOptionsHandler)

const INLINE_ALLOWED_FIELDS = new Set<string>([
  'title',
  'subtitle',
  'body',
  'ctaLabel',
])

const INLINE_ALLOWED_META_KEYS = new Set<string>([
  'eyebrow',
  'quote',
  'travelNote',
  'address',
  'phone',
  'email',
  'checkInTime',
  'checkOutTime',
  'paymentInfo',
  'publicBrandLogo',
  'adminIconLogo',
  'adminAuthLogo',
  'items',
])

const INLINE_LOGO_META_KEYS = new Set<string>([
  'publicBrandLogo',
  'adminIconLogo',
  'adminAuthLogo',
])

function isSafeCmsImageUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed || isBase64DataUrl(trimmed)) return false
  if (trimmed.startsWith('/api/media/view?key=')) return true
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return isR2ManagedObjectKey(trimmed)
  }
}

export function validatePatchCmsInlineField(data: CmsInlinePatchInput) {
  return data
}

/**
 * Surgical inline edit endpoint used by the public site's Edit Mode WYSIWYG & Image poppers.
 * Preserves all untouched fields and metadata while enforcing full CMS section RBAC.
 */
export const patchCmsInlineFieldHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: CmsInlinePatchInput
  }): Promise<{ success: true; section: CmsSectionData }> => {
    const admin = await requirePermission('manage:cms')
    if (!VALID_KEYS.has(data.sectionKey)) {
      throw new Error('Invalid CMS section key.')
    }

    const rbac = admin.role ? await resolveRoleRbac(admin.role) : null
    if (
      rbac &&
      (!canViewResource(rbac, 'page.settings') ||
        !canViewResource(rbac, `section.settings.${data.sectionKey}`))
    ) {
      throw new Error(
        `Unauthorized: Access denied for Settings section "${data.sectionKey}".`,
      )
    }

    const existingRow = await prisma.siteSection.findUnique({
      where: { key: data.sectionKey },
      include: { updatedBy: { select: { name: true } } },
    })

    const currentSection = mergeWithDefaults(existingRow ? [existingRow] : []).find(
      (s) => s.key === data.sectionKey,
    )!

    let nextTitle = currentSection.title
    let nextSubtitle = currentSection.subtitle
    let nextBody = currentSection.body
    let nextCtaLabel = currentSection.ctaLabel
    const nextCtaHref = currentSection.ctaHref
    let nextImages = [...currentSection.images]
    const nextMetadata: Record<string, string> = { ...currentSection.metadata }

    if (data.sectionKey === 'hero' && data.kind !== 'metadata') {
      throw new Error(
        'Hero carousel slides must be edited from the Hero Visual Editor in Admin Settings.',
      )
    }

    if (data.kind === 'field') {
      if (!INLINE_ALLOWED_FIELDS.has(data.field)) {
        throw new Error('Invalid CMS text field.')
      }
      const isRich = Boolean(data.isRichText) && data.field === 'body'
      const cleaned = isRich
        ? sanitizeCmsRichHtml(data.value)
        : stripHtmlToPlainText(data.value, data.field === 'body')
      const maxLimit = isRich
        ? MAX_CMS_RICH_BODY_HTML_LENGTH
        : data.field === 'body'
          ? MAX_CMS_PLAIN_BODY_LENGTH
          : MAX_CMS_PLAIN_FIELD_LENGTH
      if (cleaned.length > maxLimit) {
        throw new Error(
          `Content exceeds the maximum allowed length of ${maxLimit.toLocaleString()} characters.`,
        )
      }
      if (data.field === 'title') {
        if (!cleaned) {
          throw new Error('Title cannot be empty.')
        }
        nextTitle = cleaned
      } else if (data.field === 'subtitle') {
        nextSubtitle = cleaned
      } else if (data.field === 'body') {
        nextBody = cleaned
      } else {
        nextCtaLabel = cleaned
      }
    } else if (data.kind === 'metadata') {
      if (!INLINE_ALLOWED_META_KEYS.has(data.metaKey)) {
        throw new Error('Invalid CMS metadata key.')
      }
      if (INLINE_LOGO_META_KEYS.has(data.metaKey)) {
        const trimmedUrl = data.value.trim()
        if (trimmedUrl && !isSafeCmsImageUrl(trimmedUrl)) {
          throw new Error('Please provide a valid logo image URL.')
        }
        nextMetadata[data.metaKey] = trimmedUrl
      } else {
        const cleaned = data.isRichText
          ? sanitizeCmsRichHtml(data.value)
          : stripHtmlToPlainText(data.value, false)
        const maxLimit = data.isRichText
          ? MAX_CMS_RICH_META_HTML_LENGTH
          : MAX_CMS_PLAIN_META_LENGTH
        if (cleaned.length > maxLimit) {
          throw new Error(
            `Field exceeds the maximum allowed length of ${maxLimit.toLocaleString()} characters.`,
          )
        }
        nextMetadata[data.metaKey] = cleaned
      }
    } else if (data.kind === 'image') {
      const trimmedUrl = data.imageUrl.trim()
      if (!isSafeCmsImageUrl(trimmedUrl)) {
        throw new Error('Please upload or enter a valid image URL.')
      }
      const idx =
        Number.isInteger(data.imageIndex) && data.imageIndex >= 0
          ? data.imageIndex
          : 0
      if (data.sectionKey === 'gallery') {
        const copy = [...nextImages]
        if (idx < copy.length) {
          copy[idx] = trimmedUrl
        } else {
          copy.push(trimmedUrl)
        }
        nextImages = copy
      } else {
        nextImages = [trimmedUrl]
      }
    } else {
      const spots = parseTouristSpots(nextMetadata.spotsJson, {
        preserveDrafts: true,
      })
      const spotIndex = spots.findIndex((s) => s.id === data.spotId)
      if (spotIndex === -1) {
        throw new Error('Tourist spot not found.')
      }
      const existingSpot = spots[spotIndex]
      const updatedSpot = { ...existingSpot }

      if (typeof data.patch.name === 'string') {
        const cleanName = stripHtmlToPlainText(data.patch.name, false).slice(
          0,
          120,
        )
        if (!cleanName) throw new Error('Destination name cannot be empty.')
        updatedSpot.name = cleanName
      }
      if (typeof data.patch.location === 'string') {
        updatedSpot.location = stripHtmlToPlainText(
          data.patch.location,
          false,
        ).slice(0, 160)
      }
      if (typeof data.patch.description === 'string') {
        updatedSpot.description = stripHtmlToPlainText(
          data.patch.description,
          true,
        ).slice(0, 1_000)
      }
      if (typeof data.patch.travelTime === 'string') {
        updatedSpot.travelTime = stripHtmlToPlainText(
          data.patch.travelTime,
          false,
        ).slice(0, 100)
      }
      if (typeof data.patch.bestTime === 'string') {
        updatedSpot.bestTime = stripHtmlToPlainText(
          data.patch.bestTime,
          false,
        ).slice(0, 100)
      }
      if (typeof data.patch.entranceFee === 'string') {
        updatedSpot.entranceFee = stripHtmlToPlainText(
          data.patch.entranceFee,
          false,
        ).slice(0, 100)
      }
      if (typeof data.patch.tips === 'string') {
        updatedSpot.tips = stripHtmlToPlainText(data.patch.tips, true).slice(
          0,
          600,
        )
      }
      if (typeof data.patch.coverImage === 'string') {
        const trimmedCover = data.patch.coverImage.trim()
        if (!isSafeCmsImageUrl(trimmedCover)) {
          throw new Error('Please upload or enter a valid destination photo.')
        }
        const currentImgs = getSpotImages(existingSpot)
        const nextSpotImgs =
          currentImgs.length > 0
            ? [trimmedCover, ...currentImgs.slice(1)]
            : [trimmedCover]
        updatedSpot.image = trimmedCover
        updatedSpot.images = Array.from(new Set(nextSpotImgs))
      }

      const nextSpots = spots.map((s, idx) =>
        idx === spotIndex ? updatedSpot : s,
      )
      nextMetadata.spotsJson = serializeTouristSpots(nextSpots)
    }

    return upsertCmsSectionHandler({
      data: {
        key: data.sectionKey,
        title: nextTitle,
        subtitle: nextSubtitle,
        body: nextBody,
        ctaLabel: nextCtaLabel,
        ctaHref: nextCtaHref,
        images: nextImages,
        metadata: nextMetadata,
        isPublished: currentSection.isPublished,
      },
    })
  },
)

export const patchCmsInlineField = createServerFn({ method: 'POST' })
  .validator(validatePatchCmsInlineField)
  .handler(patchCmsInlineFieldHandler)
