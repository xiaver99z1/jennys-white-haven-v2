import { describe, it, expect } from 'vitest'
import {
  buildCanonicalUrl,
  buildPublicSeoHead,
  DEFAULT_OG_IMAGE_URL,
  PUBLIC_SITE_ORIGIN,
  resolveOgImageUrl,
} from './seo'

describe('SEO constants and metadata helpers', () => {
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

  it('builds complete Open Graph, Twitter, canonical, and noindex tags', () => {
    const publicHead = buildPublicSeoHead({
      title: "Rooms | Jenny's White Haven",
      description: 'Coastal suites',
      path: '/rooms',
    })
    expect(publicHead.links).toEqual([
      { rel: 'canonical', href: `${PUBLIC_SITE_ORIGIN}/rooms` },
    ])
    expect(publicHead.meta).toEqual(
      expect.arrayContaining([
        { title: "Rooms | Jenny's White Haven" },
        { name: 'description', content: 'Coastal suites' },
        { property: 'og:url', content: `${PUBLIC_SITE_ORIGIN}/rooms` },
        { name: 'twitter:card', content: 'summary_large_image' },
      ]),
    )

    const privateHead = buildPublicSeoHead({
      title: 'Admin',
      path: '/admin',
      noIndex: true,
    })
    expect(privateHead.links).toEqual([])
    expect(privateHead.meta).toContainEqual({
      name: 'robots',
      content: 'noindex, nofollow',
    })
  })
})
