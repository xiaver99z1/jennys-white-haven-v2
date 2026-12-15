import { parseHeroConfig } from '#/lib/constants/cms'
import { APP_AUTHOR } from '#/lib/constants/releases'
import type { CmsSectionData, CmsSectionKey } from '#/types'

export const PUBLIC_SITE_ORIGIN = 'https://www.jennyswhitehaven.com'
export const PUBLIC_SITE_NAME = "Jenny's White Haven"
export const DEFAULT_SITE_TITLE = "Jenny's White Haven | Camotes Island, Cebu"
export const DEFAULT_SITE_DESCRIPTION =
  "Boutique coastal staycation rooms on Camotes Island, Cebu. Explore serene private accommodations, island attractions, guest reviews, and direct booking inquiries."
export const DEFAULT_OG_IMAGE_URL = `${PUBLIC_SITE_ORIGIN}/brand-logo.png`

export interface PublicSeoHeadOptions {
  title?: string
  description?: string
  path?: string
  image?: string | null
  imageAlt?: string
  noIndex?: boolean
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
      : []),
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

  return { meta, links }
}
