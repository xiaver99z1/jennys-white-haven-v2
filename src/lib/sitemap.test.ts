import { describe, it, expect } from 'vitest'
import { STATIC_SITEMAP_ENTRIES, buildSitemapXml } from './sitemap'

describe('buildSitemapXml', () => {
  it('generates valid XML with core pages, dynamic room URLs, and deduplication', () => {
    const xml = buildSitemapXml([
      ...STATIC_SITEMAP_ENTRIES,
      {
        path: '/rooms/room-101',
        changefreq: 'daily',
        priority: '0.85',
        lastmod: new Date('2026-12-15T10:00:00Z'),
      },
      {
        path: '/rooms/room-101/',
        changefreq: 'daily',
      },
    ])

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
    expect(xml).toContain(
      '<loc>https://www.jennyswhitehaven.com/</loc>',
    )
    expect(xml).toContain(
      '<loc>https://www.jennyswhitehaven.com/updates</loc>',
    )
    expect(xml).toContain(
      '<loc>https://www.jennyswhitehaven.com/rooms/room-101</loc>',
    )
    expect(xml).toContain('<lastmod>2026-12-15</lastmod>')
    // Deduplicated trailing-slash variant
    expect(
      xml.match(/https:\/\/www\.jennyswhitehaven\.com\/rooms\/room-101</g),
    ).toHaveLength(1)
  })

  it('escapes XML special characters safely', () => {
    const xml = buildSitemapXml([
      { path: '/rooms/a&b<c>', priority: '0.8' },
    ])
    expect(xml).toContain(
      '<loc>https://www.jennyswhitehaven.com/rooms/a&amp;b&lt;c&gt;</loc>',
    )
  })
})
