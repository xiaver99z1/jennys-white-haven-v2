import type {
  AboutImagePlacement,
  AboutImageWidth,
  AboutLayoutConfig,
  BrandLogosConfig,
  CmsSectionData,
  CmsSectionKey,
  HeroCarouselConfig,
  HeroElementPosition,
  HeroImageFit,
  HeroMediaType,
  HeroSlideItem,
  TouristSpotCategory,
  TouristSpotItem,
} from '#/types'
import {
  DEFAULT_LUXURY_HERO_HTML,
  buildDefaultHeroContentHtml,
  sanitizeHeroRichText,
} from '#/lib/hero-rich-text'
import { normalizeAmenitiesList } from '#/lib/constants/rooms'

export const DEFAULT_ADMIN_ICON_LOGO = '/logo.png'
export const DEFAULT_ADMIN_AUTH_LOGO = '/admin-login-logo.png'
export const DEFAULT_PUBLIC_BRAND_LOGO = '/brand-logo.png'
export const DEFAULT_FACEBOOK_URL =
  'https://www.facebook.com/profile.php?id=61573592771682'

const ALLOWED_FACEBOOK_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'fb.com',
  'www.fb.com',
  'fb.me',
])

/**
 * Validates a CMS-configured Facebook URL (`https:` on official Facebook domains).
 * Returns `DEFAULT_FACEBOOK_URL` when unset (`undefined`), or `null` when explicitly cleared or invalid.
 */
export function resolveSafeFacebookUrl(raw?: string): string | null {
  if (raw === undefined) return DEFAULT_FACEBOOK_URL
  const candidate = raw.trim()
  if (!candidate) return null
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'https:') return null
    const host = parsed.hostname.toLowerCase()
    return ALLOWED_FACEBOOK_HOSTS.has(host) ? parsed.toString() : null
  } catch {
    return null
  }
}

export function resolveBrandLogos(
  brandingSection?: Pick<CmsSectionData, 'metadata'> | null,
): BrandLogosConfig {
  const meta = brandingSection?.metadata ?? {}
  return {
    adminIconLogo:
      (meta.adminIconLogo || '').trim() || DEFAULT_ADMIN_ICON_LOGO,
    adminAuthLogo:
      (meta.adminAuthLogo || '').trim() || DEFAULT_ADMIN_AUTH_LOGO,
    publicBrandLogo:
      (meta.publicBrandLogo || '').trim() || DEFAULT_PUBLIC_BRAND_LOGO,
  }
}

export const HERO_CANVAS_WIDTH = 1280
export const HERO_CANVAS_HEIGHT = 720
export const HERO_MOBILE_CANVAS_WIDTH = 390
export const HERO_MOBILE_CANVAS_HEIGHT = 520
export const DEFAULT_HERO_TEXT_WIDTH = 72
export const DEFAULT_HERO_MOBILE_TEXT_WIDTH = 86
export const DEFAULT_HERO_MOBILE_TEXT_SCALE = 0.55
export const DEFAULT_HERO_IMAGE_FOCAL_X = 50
export const DEFAULT_HERO_IMAGE_FOCAL_Y = 50
export const DEFAULT_HERO_IMAGE_ZOOM = 1
export const MIN_HERO_IMAGE_ZOOM = 0.5
export const MAX_HERO_IMAGE_ZOOM = 1.6
export const DEFAULT_HERO_IMAGE_FIT: HeroImageFit = 'cover'
export const MIN_HERO_TEXT_WIDTH = 20
export const MAX_HERO_TEXT_WIDTH = 95

export const DEFAULT_HERO_POSITIONS: Readonly<
  Record<'text' | 'cta' | 'bookingBar', HeroElementPosition>
> = {
  text: { x: 50, y: 40 },
  cta: { x: 50, y: 58 },
  bookingBar: { x: 50, y: 80 },
}

export const DEFAULT_HERO_MOBILE_POSITIONS: Readonly<
  Record<'text' | 'cta' | 'bookingBar', HeroElementPosition>
> = {
  text: { x: 50, y: 26 },
  cta: { x: 50, y: 47 },
  bookingBar: { x: 50, y: 76 },
}

export const DEFAULT_HERO_SLIDES: HeroSlideItem[] = [
  {
    id: 'hero-slide-1',
    mediaType: 'image',
    image: '',
    videoUrl: '',
    contentHtml: DEFAULT_LUXURY_HERO_HTML,
    showText: true,
    textPosition: { ...DEFAULT_HERO_POSITIONS.text },
    textWidth: DEFAULT_HERO_TEXT_WIDTH,
    imageZoom: DEFAULT_HERO_IMAGE_ZOOM,
    imageFit: DEFAULT_HERO_IMAGE_FIT,
    imageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
    imageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
    mobileTextPosition: { ...DEFAULT_HERO_MOBILE_POSITIONS.text },
    mobileTextWidth: DEFAULT_HERO_MOBILE_TEXT_WIDTH,
    mobileTextScale: DEFAULT_HERO_MOBILE_TEXT_SCALE,
    mobileImageZoom: DEFAULT_HERO_IMAGE_ZOOM,
    mobileImageFit: DEFAULT_HERO_IMAGE_FIT,
    mobileImageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
    mobileImageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
  },
]

export const DEFAULT_HERO_CONFIG: HeroCarouselConfig = {
  slides: DEFAULT_HERO_SLIDES,
  autoplay: true,
  intervalMs: 6000,
  showCta: true,
  ctaPosition: { ...DEFAULT_HERO_POSITIONS.cta },
  mobileCtaPosition: { ...DEFAULT_HERO_MOBILE_POSITIONS.cta },
  showBookingBar: true,
  bookingBarPosition: { ...DEFAULT_HERO_POSITIONS.bookingBar },
  mobileBookingBarPosition: { ...DEFAULT_HERO_MOBILE_POSITIONS.bookingBar },
}

function clampPosition(
  raw: unknown,
  fallback: HeroElementPosition,
): HeroElementPosition {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...fallback }
  }
  const obj = raw as Record<string, unknown>
  const x =
    typeof obj.x === 'number' && Number.isFinite(obj.x)
      ? Math.min(100, Math.max(0, Math.round(obj.x * 10) / 10))
      : fallback.x
  const y =
    typeof obj.y === 'number' && Number.isFinite(obj.y)
      ? Math.min(100, Math.max(0, Math.round(obj.y * 10) / 10))
      : fallback.y
  return { x, y }
}

function clampTextWidth(
  raw: unknown,
  fallback: number = DEFAULT_HERO_TEXT_WIDTH,
): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback
  }
  return Math.min(
    MAX_HERO_TEXT_WIDTH,
    Math.max(MIN_HERO_TEXT_WIDTH, Math.round(raw * 10) / 10),
  )
}

function clampMobileTextScale(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_HERO_MOBILE_TEXT_SCALE
  }
  return Math.min(1, Math.max(0.35, Math.round(raw * 100) / 100))
}

function clampFocalPercentage(
  raw: unknown,
  fallback: number = DEFAULT_HERO_IMAGE_FOCAL_X,
): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback
  }
  return Math.min(100, Math.max(0, Math.round(raw)))
}

function clampImageZoom(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_HERO_IMAGE_ZOOM
  }
  return Math.min(
    MAX_HERO_IMAGE_ZOOM,
    Math.max(MIN_HERO_IMAGE_ZOOM, Math.round(raw * 100) / 100),
  )
}

function clampImageFit(raw: unknown): HeroImageFit {
  return raw === 'contain' ? 'contain' : DEFAULT_HERO_IMAGE_FIT
}

function clampMediaType(raw: unknown): HeroMediaType {
  return raw === 'video' ? 'video' : 'image'
}

export function serializeHeroConfig(config: HeroCarouselConfig): string {
  return JSON.stringify(config)
}

export function parseHeroConfig(
  rawJson?: string | null,
  fallback?: { title?: string; subtitle?: string; images?: string[] },
): HeroCarouselConfig {
  const buildFallbackConfig = (): HeroCarouselConfig => {
    const legacyImages = (fallback?.images ?? []).filter(Boolean)
    const legacyHtml = buildDefaultHeroContentHtml(
      fallback?.title ?? "Jenny's White Haven",
      fallback?.subtitle ??
        'An intimate rooms-only island sanctuary on the quiet shores of Camotes Island, Cebu.',
    )
    const slides: HeroSlideItem[] =
      legacyImages.length > 0
        ? legacyImages.map((img, idx) => ({
            id: `hero-slide-${idx + 1}`,
            mediaType: 'image' as const,
            image: img,
            videoUrl: '',
            contentHtml: idx === 0 ? legacyHtml : '',
            showText: idx === 0,
            textPosition: { ...DEFAULT_HERO_POSITIONS.text },
            textWidth: DEFAULT_HERO_TEXT_WIDTH,
            imageZoom: DEFAULT_HERO_IMAGE_ZOOM,
            imageFit: DEFAULT_HERO_IMAGE_FIT,
            imageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
            imageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
            mobileTextPosition: { ...DEFAULT_HERO_MOBILE_POSITIONS.text },
            mobileTextWidth: DEFAULT_HERO_MOBILE_TEXT_WIDTH,
            mobileTextScale: DEFAULT_HERO_MOBILE_TEXT_SCALE,
            mobileImageZoom: DEFAULT_HERO_IMAGE_ZOOM,
            mobileImageFit: DEFAULT_HERO_IMAGE_FIT,
            mobileImageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
            mobileImageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
          }))
        : [
            {
              id: 'hero-slide-1',
              mediaType: 'image' as const,
              image: '',
              videoUrl: '',
              contentHtml: legacyHtml,
              showText: true,
              textPosition: { ...DEFAULT_HERO_POSITIONS.text },
              textWidth: DEFAULT_HERO_TEXT_WIDTH,
              imageZoom: DEFAULT_HERO_IMAGE_ZOOM,
              imageFit: DEFAULT_HERO_IMAGE_FIT,
              imageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
              imageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
              mobileTextPosition: { ...DEFAULT_HERO_MOBILE_POSITIONS.text },
              mobileTextWidth: DEFAULT_HERO_MOBILE_TEXT_WIDTH,
              mobileTextScale: DEFAULT_HERO_MOBILE_TEXT_SCALE,
              mobileImageZoom: DEFAULT_HERO_IMAGE_ZOOM,
              mobileImageFit: DEFAULT_HERO_IMAGE_FIT,
              mobileImageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
              mobileImageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
            },
          ]
    return {
      ...DEFAULT_HERO_CONFIG,
      slides,
      ctaPosition: { ...DEFAULT_HERO_POSITIONS.cta },
      mobileCtaPosition: { ...DEFAULT_HERO_MOBILE_POSITIONS.cta },
      bookingBarPosition: { ...DEFAULT_HERO_POSITIONS.bookingBar },
      mobileBookingBarPosition: {
        ...DEFAULT_HERO_MOBILE_POSITIONS.bookingBar,
      },
    }
  }

  if (!rawJson || !rawJson.trim()) {
    return buildFallbackConfig()
  }

  try {
    const parsed: unknown = JSON.parse(rawJson)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return buildFallbackConfig()
    }
    const obj = parsed as Record<string, unknown>
    const rawSlides = Array.isArray(obj.slides) ? obj.slides : []
    const slides: HeroSlideItem[] = rawSlides
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object' && !Array.isArray(item),
      )
      .map((item, idx) => ({
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim()
            : `hero-slide-${idx + 1}`,
        mediaType: clampMediaType(item.mediaType),
        image: typeof item.image === 'string' ? item.image.trim() : '',
        videoUrl: typeof item.videoUrl === 'string' ? item.videoUrl.trim() : '',
        contentHtml:
          typeof item.contentHtml === 'string'
            ? sanitizeHeroRichText(item.contentHtml)
            : '',
        showText: typeof item.showText === 'boolean' ? item.showText : true,
        textPosition: clampPosition(
          item.textPosition,
          DEFAULT_HERO_POSITIONS.text,
        ),
        textWidth: clampTextWidth(item.textWidth, DEFAULT_HERO_TEXT_WIDTH),
        imageZoom: clampImageZoom(item.imageZoom),
        imageFit: clampImageFit(item.imageFit),
        imageFocalX: clampFocalPercentage(
          item.imageFocalX,
          DEFAULT_HERO_IMAGE_FOCAL_X,
        ),
        imageFocalY: clampFocalPercentage(
          item.imageFocalY,
          DEFAULT_HERO_IMAGE_FOCAL_Y,
        ),
        mobileTextPosition: clampPosition(
          item.mobileTextPosition,
          DEFAULT_HERO_MOBILE_POSITIONS.text,
        ),
        mobileTextWidth: clampTextWidth(
          item.mobileTextWidth,
          DEFAULT_HERO_MOBILE_TEXT_WIDTH,
        ),
        mobileTextScale: clampMobileTextScale(item.mobileTextScale),
        mobileImageZoom: clampImageZoom(item.mobileImageZoom),
        mobileImageFit: clampImageFit(item.mobileImageFit),
        mobileImageFocalX: clampFocalPercentage(
          item.mobileImageFocalX,
          DEFAULT_HERO_IMAGE_FOCAL_X,
        ),
        mobileImageFocalY: clampFocalPercentage(
          item.mobileImageFocalY,
          DEFAULT_HERO_IMAGE_FOCAL_Y,
        ),
      }))

    const rawInterval =
      typeof obj.intervalMs === 'number' && Number.isFinite(obj.intervalMs)
        ? obj.intervalMs
        : DEFAULT_HERO_CONFIG.intervalMs

    return {
      slides: slides.length > 0 ? slides : buildFallbackConfig().slides,
      autoplay:
        typeof obj.autoplay === 'boolean'
          ? obj.autoplay
          : DEFAULT_HERO_CONFIG.autoplay,
      intervalMs: Math.min(20000, Math.max(2000, Math.round(rawInterval))),
      showCta:
        typeof obj.showCta === 'boolean'
          ? obj.showCta
          : DEFAULT_HERO_CONFIG.showCta,
      ctaPosition: clampPosition(obj.ctaPosition, DEFAULT_HERO_POSITIONS.cta),
      mobileCtaPosition: clampPosition(
        obj.mobileCtaPosition,
        DEFAULT_HERO_MOBILE_POSITIONS.cta,
      ),
      showBookingBar:
        typeof obj.showBookingBar === 'boolean'
          ? obj.showBookingBar
          : DEFAULT_HERO_CONFIG.showBookingBar,
      bookingBarPosition: clampPosition(
        obj.bookingBarPosition,
        DEFAULT_HERO_POSITIONS.bookingBar,
      ),
      mobileBookingBarPosition: clampPosition(
        obj.mobileBookingBarPosition,
        DEFAULT_HERO_MOBILE_POSITIONS.bookingBar,
      ),
    }
  } catch {
    return buildFallbackConfig()
  }
}

export const TOURIST_SPOT_CATEGORIES: readonly TouristSpotCategory[] = [
  'Beach',
  'Cave & Lagoon',
  'Lake & Nature',
  'Cliff & Viewpoint',
  'Heritage & Culture',
  'Food & Local Life',
] as const

const VALID_SPOT_CATEGORIES = new Set<string>(TOURIST_SPOT_CATEGORIES)

export const DEFAULT_TOURIST_SPOTS: TouristSpotItem[] = [
  {
    id: 'santiago-bay-beach',
    name: 'Santiago Bay White Beach',
    category: 'Beach',
    location: 'Brgy. Santiago, San Francisco, Camotes',
    travelTime: '5–10 mins from resort',
    bestTime: 'Early morning & sunset',
    entranceFee: 'Free public access',
    description:
      'A sweeping crescent of powdery white sand and calm, crystal-clear shallows that reveal a wide sandbar at low tide—ideal for unhurried swims and golden-hour walks.',
    tips: 'Visit around 4:30 PM for calm water and sunset views, then enjoy fresh grilled seafood at the beachfront eateries nearby.',
    image: '',
  },
  {
    id: 'lake-danao-park',
    name: 'Lake Danao Park',
    category: 'Lake & Nature',
    location: 'Brgy. Union & Esperanza, San Francisco',
    travelTime: '15–20 mins from resort',
    bestTime: 'Morning to mid-afternoon',
    entranceFee: '₱30–₱50 entrance · boat rentals available',
    description:
      "Cebu's largest natural freshwater lake, shaped like a figure eight and framed by quiet hills and palms. Guests can rent kayaks, board a slow sakanaw cruise, or unwind at the lakeside pavilions.",
    tips: 'Bring sun protection and enjoy lunch by the water—boat cruises to Lovers Islet take about 30 minutes.',
    image: '',
  },
  {
    id: 'bukilat-cave',
    name: 'Bukilat Cave',
    category: 'Cave & Lagoon',
    location: 'Brgy. McArthur, Tudela, Camotes',
    travelTime: '35–40 mins from resort',
    bestTime: '10:00 AM – 2:00 PM (overhead light)',
    entranceFee: '₱50 entrance',
    description:
      'A vast limestone cavern lit by natural skylights overhead, filled with cool, clear spring water and dramatic stalactite formations.',
    tips: 'Midday sunlight pours directly through the ceiling openings, illuminating the turquoise cave pool for photos.',
    image: '',
  },
  {
    id: 'buho-rock',
    name: 'Buho Rock Cliff & Viewpoint',
    category: 'Cliff & Viewpoint',
    location: 'Brgy. Eastern Poblacion, Poro, Camotes',
    travelTime: '25–30 mins from resort',
    bestTime: 'High tide afternoons',
    entranceFee: '₱50 entrance',
    description:
      'A sculpted coral-rock promontory jutting into deep turquoise water, famous for panoramic sea views, coastal walkways, and cliff-diving platforms.',
    tips: 'Check tide timing with our front desk before heading out if you plan to swim or jump from the lower decks.',
    image: '',
  },
  {
    id: 'mangodlong-rock',
    name: 'Mangodlong Rock & Paradise Cove',
    category: 'Beach',
    location: 'Brgy. Heminsulan, San Francisco',
    travelTime: '10–15 mins from resort',
    bestTime: '8:00 AM – 11:00 AM',
    entranceFee: '₱50–₱100 day use',
    description:
      'A sheltered cove with emerald waters, smooth limestone rock formations, and vibrant shallow reefs perfect for relaxed snorkeling.',
    tips: 'Bring water shoes or snorkel gear; morning tides keep the cove glassy and clear.',
    image: '',
  },
  {
    id: 'paraiso-timubo-caves',
    name: 'Paraiso & Timubo Caves',
    category: 'Cave & Lagoon',
    location: 'Brgy. Sonog & San Francisco, Camotes',
    travelTime: '15–20 mins from resort',
    bestTime: 'Morning to early afternoon',
    entranceFee: '₱50–₱100 per cave',
    description:
      'Refreshing underground freshwater pools tucked inside serene limestone caverns—a cool midday escape after exploring the beaches.',
    tips: 'Both caves are close to each other and pair easily into a single half-day island loop with Lake Danao.',
    image: '',
  },
]

export function getSpotImages(
  spot: Pick<TouristSpotItem, 'image' | 'images'>,
): string[] {
  const combined: string[] = []
  if (Array.isArray(spot.images)) {
    for (const img of spot.images) {
      if (typeof img === 'string') {
        const trimmed = img.trim()
        if (trimmed && !combined.includes(trimmed)) {
          combined.push(trimmed)
        }
      }
    }
  }
  const primary = typeof spot.image === 'string' ? spot.image.trim() : ''
  if (primary && !combined.includes(primary)) {
    combined.unshift(primary)
  }
  return combined
}

export interface SectionPhotoItem {
  url: string
  caption: string
}

export function parseImageCaptions(rawJson?: string | null): string[] {
  if (!rawJson || !rawJson.trim()) return []
  try {
    const parsed: unknown = JSON.parse(rawJson)
    if (!Array.isArray(parsed)) return []
    return parsed.map((item) => (typeof item === 'string' ? item : ''))
  } catch {
    return []
  }
}

export function serializeImageCaptions(captions: string[]): string {
  return JSON.stringify(captions)
}

export function getSectionPhotoItems(
  images: string[],
  rawCaptionsJson?: string | null,
): SectionPhotoItem[] {
  const captions = parseImageCaptions(rawCaptionsJson)
  const items: SectionPhotoItem[] = []
  images.forEach((rawUrl, idx) => {
    const url = rawUrl.trim()
    if (url) {
      items.push({
        url,
        caption: (captions[idx] ?? '').trim(),
      })
    }
  })
  return items
}

export const MAX_HOME_FEATURED_GALLERY_PHOTOS = 6

export function parseFeaturedGalleryFlags(rawJson?: string | null): boolean[] {
  if (!rawJson || !rawJson.trim()) return []
  try {
    const parsed: unknown = JSON.parse(rawJson)
    if (!Array.isArray(parsed)) return []
    return parsed.map((item) => item === true)
  } catch {
    return []
  }
}

export function serializeFeaturedGalleryFlags(flags: boolean[]): string {
  return JSON.stringify(flags)
}

export function getFeaturedGalleryPhotos(
  images: string[],
  rawCaptionsJson?: string | null,
  rawFeaturedFlagsJson?: string | null,
  maxCount: number = MAX_HOME_FEATURED_GALLERY_PHOTOS,
): SectionPhotoItem[] {
  const captions = parseImageCaptions(rawCaptionsJson)
  const flags = parseFeaturedGalleryFlags(rawFeaturedFlagsJson)
  const pinned: SectionPhotoItem[] = []
  const unpinned: SectionPhotoItem[] = []

  images.forEach((rawUrl, idx) => {
    const url = rawUrl.trim()
    if (!url) return
    const item: SectionPhotoItem = {
      url,
      caption: (captions[idx] ?? '').trim(),
    }
    if (flags[idx] === true && pinned.length < maxCount) {
      pinned.push(item)
    } else {
      unpinned.push(item)
    }
  })

  if (pinned.length >= maxCount) {
    return pinned.slice(0, maxCount)
  }
  return [...pinned, ...unpinned].slice(0, maxCount)
}

export function serializeTouristSpots(spots: TouristSpotItem[]): string {
  return JSON.stringify(spots)
}

export interface ParseTouristSpotsOptions {
  preserveDrafts?: boolean
}

export function parseTouristSpots(
  rawJson?: string | null,
  options?: ParseTouristSpotsOptions,
): TouristSpotItem[] {
  if (!rawJson || !rawJson.trim()) {
    return DEFAULT_TOURIST_SPOTS
  }

  const preserveDrafts = options?.preserveDrafts ?? false
  const normalizeText = (value: unknown): string => {
    if (typeof value !== 'string') return ''
    return preserveDrafts ? value : value.trim()
  }

  try {
    const parsed: unknown = JSON.parse(rawJson)
    if (!Array.isArray(parsed)) return DEFAULT_TOURIST_SPOTS

    return parsed
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object' && !Array.isArray(item),
      )
      .map((item, idx) => {
        const rawCategory =
          typeof item.category === 'string' ? item.category : 'Beach'
        const category = VALID_SPOT_CATEGORIES.has(rawCategory)
          ? (rawCategory as TouristSpotCategory)
          : 'Beach'
        const rawImage = normalizeText(item.image)
        const rawImagesList = Array.isArray(item.images)
          ? item.images
              .filter((img): img is string => typeof img === 'string')
              .map((img) => img.trim())
              .filter(Boolean)
          : []
        const dedupedImages = Array.from(
          new Set([
            ...rawImagesList,
            ...(rawImage.trim() ? [rawImage.trim()] : []),
          ]),
        )
        const primaryImage = dedupedImages[0] ?? rawImage
        return {
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim()
              : `spot-${idx + 1}`,
          name: normalizeText(item.name),
          category,
          location: normalizeText(item.location),
          travelTime: normalizeText(item.travelTime),
          bestTime: normalizeText(item.bestTime),
          entranceFee: normalizeText(item.entranceFee),
          description: normalizeText(item.description),
          tips: normalizeText(item.tips),
          image: primaryImage,
          images: dedupedImages,
        }
      })
      .filter((spot) => preserveDrafts || Boolean(spot.name))
  } catch {
    return DEFAULT_TOURIST_SPOTS
  }
}

export const ABOUT_IMAGE_PLACEMENTS: readonly AboutImagePlacement[] = [
  'left',
  'right',
  'top',
  'bottom',
]

export const ABOUT_IMAGE_WIDTHS: readonly AboutImageWidth[] = ['sm', 'md', 'lg']

export const ABOUT_FLOAT_WIDTH_CLASSES: Readonly<
  Record<AboutImageWidth, string>
> = {
  sm: 'md:w-[34%]',
  md: 'md:w-[44%]',
  lg: 'md:w-[54%]',
}

export const DEFAULT_ABOUT_CONFIG: AboutLayoutConfig = {
  placement: 'right',
  paragraphIndex: 0,
  imageWidth: 'md',
  imageCaption: '',
}

export function splitAboutParagraphs(body: string): string[] {
  return body
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}

export function serializeAboutConfig(config: AboutLayoutConfig): string {
  return JSON.stringify(config)
}

export function parseCmsAmenities(rawJson?: string | null): string[] {
  if (!rawJson || !rawJson.trim()) return []
  try {
    const parsed: unknown = JSON.parse(rawJson)
    if (!Array.isArray(parsed)) return []
    return normalizeAmenitiesList(
      parsed.filter((item): item is string => typeof item === 'string'),
    )
  } catch {
    return []
  }
}

export function serializeCmsAmenities(items: readonly string[]): string {
  return JSON.stringify(normalizeAmenitiesList(items))
}

export function parseAboutConfig(
  rawJson?: string | null,
  options?: { totalParagraphs?: number; preserveDrafts?: boolean },
): AboutLayoutConfig {
  if (!rawJson || !rawJson.trim()) {
    return { ...DEFAULT_ABOUT_CONFIG }
  }
  try {
    const parsed = JSON.parse(rawJson)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_ABOUT_CONFIG }
    }
    const obj = parsed as Record<string, unknown>
    const placement = ABOUT_IMAGE_PLACEMENTS.includes(
      obj.placement as AboutImagePlacement,
    )
      ? (obj.placement as AboutImagePlacement)
      : DEFAULT_ABOUT_CONFIG.placement
    const imageWidth = ABOUT_IMAGE_WIDTHS.includes(
      obj.imageWidth as AboutImageWidth,
    )
      ? (obj.imageWidth as AboutImageWidth)
      : DEFAULT_ABOUT_CONFIG.imageWidth

    const rawIndex =
      typeof obj.paragraphIndex === 'number' &&
      Number.isFinite(obj.paragraphIndex)
        ? Math.max(0, Math.floor(obj.paragraphIndex))
        : DEFAULT_ABOUT_CONFIG.paragraphIndex
    const maxIndex =
      typeof options?.totalParagraphs === 'number' &&
      options.totalParagraphs > 0
        ? options.totalParagraphs - 1
        : undefined
    const paragraphIndex =
      maxIndex !== undefined ? Math.min(rawIndex, maxIndex) : rawIndex

    const rawCaption =
      typeof obj.imageCaption === 'string' ? obj.imageCaption : ''
    const imageCaption = (
      options?.preserveDrafts ? rawCaption : rawCaption.trim()
    ).slice(0, 140)

    return {
      placement,
      paragraphIndex,
      imageWidth,
      imageCaption,
    }
  } catch {
    return { ...DEFAULT_ABOUT_CONFIG }
  }
}

export const CMS_SECTION_META: Record<
  CmsSectionKey,
  {
    label: string
    description: string
    showTitle?: boolean
    showSubtitle?: boolean
    showBody?: boolean
    showCta?: boolean
    showImages?: boolean
    metadataFields: Array<{ key: string; label: string; placeholder: string }>
  }
> = {
  branding: {
    label: 'Brand Logos',
    description:
      'Manage and optimize logos for the Admin Navbar, Admin Login, and Public Website Header.',
    showTitle: false,
    showSubtitle: false,
    showBody: false,
    showCta: false,
    showImages: false,
    metadataFields: [],
  },
  hero: {
    label: 'Hero Banner',
    description:
      'Customizable hero carousel slides, rich-text styling, visibility toggles, and draggable overlays.',
    metadataFields: [],
  },
  story: {
    label: 'Our Sanctuary (Story)',
    description:
      'Sanctuary eyebrow label and right-hand cover photo on the home page.',
    showTitle: false,
    showSubtitle: false,
    showBody: false,
    showCta: false,
    showImages: true,
    metadataFields: [
      {
        key: 'eyebrow',
        label: 'Section Eyebrow',
        placeholder: 'The Sanctuary',
      },
    ],
  },
  rooms: {
    label: 'Rooms Showcase',
    description: 'Heading and intro copy above the rooms grid.',
    showTitle: true,
    showSubtitle: true,
    showBody: false,
    showCta: false,
    showImages: false,
    metadataFields: [
      {
        key: 'eyebrow',
        label: 'Section Eyebrow',
        placeholder: 'Accommodations',
      },
    ],
  },
  amenities: {
    label: 'Amenities & Experience',
    description:
      'Signature "Included With Every Stay" highlights (up to 6 shown inline) and full Resort Amenities for the "See More Amenities" modal.',
    showTitle: false,
    showSubtitle: false,
    showBody: false,
    showCta: false,
    showImages: false,
    metadataFields: [
      {
        key: 'items',
        label: 'Featured Stay Highlights (comma-separated, up to 6 shown inline)',
        placeholder:
          'Air-Conditioned Coastal Rooms, High-Speed Fiber Wi-Fi, Private En-Suite Bath, Fresh Linens & Bath Essentials, Port Transfer Assistance, Curated Island Tour Tips',
      },
    ],
  },
  gallery: {
    label: 'Photo Gallery',
    description:
      'Visual showcase on /gallery and Top 6 pinned highlight photos on the Home page.',
    showTitle: true,
    showSubtitle: true,
    showBody: true,
    showCta: false,
    showImages: true,
    metadataFields: [
      {
        key: 'eyebrow',
        label: 'Section Eyebrow',
        placeholder: 'Atmosphere',
      },
    ],
  },
  explore: {
    label: 'Explore Camotes (Tourist Spots)',
    description:
      'Curated island destinations, photos, travel times, and local tips shown on the /explore visitor page.',
    showTitle: true,
    showSubtitle: true,
    showBody: true,
    showCta: true,
    showImages: true,
    metadataFields: [
      {
        key: 'eyebrow',
        label: 'Page Eyebrow',
        placeholder: 'Island Guide · Camotes, Cebu',
      },
      {
        key: 'travelNote',
        label: 'Island Tour & Transport Note',
        placeholder:
          'Ask our front desk to arrange private multicab tours or motorbike rentals right from the resort.',
      },
    ],
  },
  about: {
    label: 'About Us',
    description:
      'Story, hospitality philosophy, multi-paragraph editorial prose, and draggable photo placement for /about and the home preview.',
    showTitle: true,
    showSubtitle: true,
    showBody: true,
    showCta: true,
    showImages: true,
    metadataFields: [],
  },
  contact: {
    label: 'Contact, Location & Policies',
    description:
      'Resort address, Google Map links, contact details, check-in/out hours, and payment instructions.',
    showTitle: true,
    showSubtitle: true,
    showBody: true,
    showCta: false,
    showImages: false,
    metadataFields: [
      {
        key: 'address',
        label: 'Address',
        placeholder: 'Santiago Bay, San Francisco, Camotes Island, Cebu',
      },
      {
        key: 'phone',
        label: 'Phone / Mobile',
        placeholder: '+63 917 000 0000',
      },
      {
        key: 'email',
        label: 'Email',
        placeholder: 'stay@jennyswhitehaven.com',
      },
      {
        key: 'facebookUrl',
        label: 'Facebook Page URL',
        placeholder: DEFAULT_FACEBOOK_URL,
      },
      {
        key: 'checkInTime',
        label: 'Check-In Time',
        placeholder: '2:00 PM',
      },
      {
        key: 'checkOutTime',
        label: 'Check-Out Time',
        placeholder: '12:00 PM',
      },
      {
        key: 'paymentInfo',
        label: 'Payment / GCash Instructions',
        placeholder:
          'GCash: 0917-000-0000 (Jenny White Haven) · 50% deposit confirms your stay.',
      },
      {
        key: 'mapEmbedUrl',
        label: 'Google Maps Embed URL',
        placeholder:
          'https://maps.google.com/maps?q=Santiago+Bay+San+Francisco+Camotes+Island+Cebu&output=embed',
      },
      {
        key: 'mapDirectionsUrl',
        label: 'Google Maps Directions Link',
        placeholder:
          'https://www.google.com/maps/search/?api=1&query=Santiago+Bay+San+Francisco+Camotes+Island+Cebu',
      },
    ],
  },
}

export const DEFAULT_CMS_SECTIONS: CmsSectionData[] = [
  {
    key: 'hero',
    title: '',
    subtitle: '',
    body: '',
    ctaLabel: 'Explore Rooms',
    ctaHref: '/rooms',
    images: [],
    metadata: {
      heroConfigJson: serializeHeroConfig(DEFAULT_HERO_CONFIG),
    },
    isPublished: true,
    sortOrder: 0,
  },
  {
    key: 'story',
    title: 'Designed for stillness, warmth, and effortless rest.',
    subtitle: 'A boutique staycation shaped by sea breeze and natural light.',
    body: "Tucked away in Camotes Island, Jenny's White Haven pairs serene minimalist architecture with genuine Filipino warmth. Wake up to soft coastal light, spend your afternoon by the shore, and return to crisp linens and quiet comfort.",
    ctaLabel: 'Check Availability',
    ctaHref: '/rooms',
    images: [],
    metadata: {
      eyebrow: 'The Sanctuary',
      highlight: 'Quiet mornings by the sea, unhurried island afternoons.',
    },
    isPublished: true,
    sortOrder: 1,
  },
  {
    key: 'rooms',
    title: 'Private Suites & Island Rooms',
    subtitle:
      'Each room is crafted as a calm coastal retreat with modern essentials and generous space.',
    body: '',
    ctaLabel: 'View All Rooms',
    ctaHref: '/rooms',
    images: [],
    metadata: {
      eyebrow: 'Accommodations',
    },
    isPublished: true,
    sortOrder: 2,
  },
  {
    key: 'amenities',
    title: 'Simple luxuries for an unhurried stay.',
    subtitle: 'Everything you need for a restorative island getaway.',
    body: 'From seamless port-to-haven transfers to curated local recommendations across Camotes Island, our team takes care of the details so you can simply unwind.',
    ctaLabel: 'Book Your Stay',
    ctaHref: '/rooms',
    images: [],
    metadata: {
      items:
        'Air-Conditioned Coastal Rooms, High-Speed Fiber Wi-Fi, Private En-Suite Bath, Fresh Linens & Bath Essentials, Port Transfer Assistance, Curated Island Tour Tips',
    },
    isPublished: true,
    sortOrder: 3,
  },
  {
    key: 'gallery',
    title: 'Spaces bathed in tropical light.',
    subtitle: 'A glimpse into daily life at the haven.',
    body: '',
    ctaLabel: '',
    ctaHref: '',
    images: [],
    metadata: {
      eyebrow: 'Atmosphere',
    },
    isPublished: true,
    sortOrder: 4,
  },
  {
    key: 'explore',
    title: 'Explore Camotes Island',
    subtitle:
      'White-sand coves, limestone cave pools, and tranquil freshwater lakes—all within easy reach of your stay.',
    body: "Whether you have a quiet afternoon or a full island-hopping day, these are our favorite destinations across San Francisco, Poro, and Tudela. Ask our team anytime to arrange a local multicab driver or motorbike rental.",
    ctaLabel: 'Browse Rooms & Rates',
    ctaHref: '/rooms',
    images: [],
    metadata: {
      eyebrow: 'Island Guide · Camotes, Cebu',
      travelNote:
        'Need transport? Our front desk can coordinate trusted local multicab day tours or scooter rentals straight from the resort.',
      spotsJson: serializeTouristSpots(DEFAULT_TOURIST_SPOTS),
    },
    isPublished: true,
    sortOrder: 5,
  },
  {
    key: 'about',
    title: 'A quiet island sanctuary shaped by Filipino warmth.',
    subtitle:
      "Born on the peaceful shores of Camotes Island, Jenny's White Haven was created as a tranquil retreat where unhurried coastal living meets thoughtful comfort.",
    body: [
      "What began as a family dream along the white sands of Santiago Bay grew into an intimate, rooms-only haven designed for travelers seeking genuine rest away from crowded tourist strips. Every pathway, shaded terrace, and sunlit room reflects our belief that great hospitality feels effortless and unhurried.",
      'Thoughtfully proportioned suites feature natural woven accents, crisp linens, quiet air-conditioning, and dependable fiber Wi-Fi—offering modern ease without losing the gentle rhythm of island mornings. From fresh coffee overlooking calm palms to quiet evenings beneath clear coastal skies, every detail invites you to slow down.',
      'Guided by our local Camotes hospitality team, guests enjoy personal assistance from Consuelo or Poro port transfers to curated recommendations for secluded coves, limestone caves, and favorite neighborhood kitchens across the island.',
    ].join('\n\n'),
    ctaLabel: 'Explore Our Rooms',
    ctaHref: '/rooms',
    images: [],
    metadata: {
      eyebrow: 'About Us',
      quote:
        'True rest comes from quiet spaces, warm welcomes, and time moving at the pace of the tide.',
      aboutConfigJson: serializeAboutConfig(DEFAULT_ABOUT_CONFIG),
    },
    isPublished: true,
    sortOrder: 6,
  },
  {
    key: 'contact',
    title: 'Plan your visit to Camotes Island.',
    subtitle:
      'Have questions about ferry schedules, room requests, or group stays? Reach out anytime.',
    body: 'We welcome guests daily with flexible check-in coordination based on Consuelo or Poro port arrivals.',
    ctaLabel: 'Check Booking Status',
    ctaHref: '/booking-status',
    images: [],
    metadata: {
      address: 'Santiago Bay, San Francisco, Camotes Island, Cebu',
      phone: '+63 917 000 0000',
      email: 'stay@jennyswhitehaven.com',
      facebookUrl: DEFAULT_FACEBOOK_URL,
      checkInTime: '2:00 PM',
      checkOutTime: '12:00 PM',
      paymentInfo:
        'GCash / Bank Transfer accepted. A 50% deposit confirms your reservation.',
      mapEmbedUrl:
        'https://maps.google.com/maps?q=Santiago+Bay+San+Francisco+Camotes+Island+Cebu&t=&z=14&ie=UTF8&iwloc=&output=embed',
      mapDirectionsUrl:
        'https://www.google.com/maps/search/?api=1&query=Santiago+Bay+San+Francisco+Camotes+Island+Cebu',
    },
    isPublished: true,
    sortOrder: 7,
  },
  {
    key: 'branding',
    title: 'Brand Logos',
    subtitle: '',
    body: '',
    ctaLabel: '',
    ctaHref: '',
    images: [],
    metadata: {
      adminIconLogo: '',
      adminAuthLogo: '',
      publicBrandLogo: '',
    },
    isPublished: true,
    sortOrder: 8,
  },
]
