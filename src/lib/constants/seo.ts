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

export function buildPublicSeoHead(options: PublicSeoHeadOptions = {}) {
  const title = options.title?.trim() || DEFAULT_SITE_TITLE
  const description = options.description?.trim() || DEFAULT_SITE_DESCRIPTION
  const ogImage = resolveOgImageUrl(options.image)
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
    ...(options.noIndex
      ? [{ name: 'robots', content: 'noindex, nofollow' }]
      : []),
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: PUBLIC_SITE_NAME },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    ...(canonicalUrl ? [{ property: 'og:url', content: canonicalUrl }] : []),
    { property: 'og:image', content: ogImage },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: ogImage },
  ]

  const links = canonicalUrl
    ? [{ rel: 'canonical', href: canonicalUrl }]
    : []

  return { meta, links }
}
