import { PUBLIC_SITE_ORIGIN } from '#/lib/constants/seo'

export interface SitemapUrlEntry {
  path: string
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly'
  priority?: string
  lastmod?: Date | string | null
}

export const STATIC_SITEMAP_ENTRIES: readonly SitemapUrlEntry[] = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/rooms', changefreq: 'daily', priority: '0.9' },
  { path: '/explore', changefreq: 'monthly', priority: '0.8' },
  { path: '/about', changefreq: 'monthly', priority: '0.8' },
  { path: '/gallery', changefreq: 'weekly', priority: '0.8' },
  { path: '/reviews', changefreq: 'weekly', priority: '0.8' },
  { path: '/contact', changefreq: 'monthly', priority: '0.7' },
  { path: '/booking-status', changefreq: 'monthly', priority: '0.5' },
  { path: '/updates', changefreq: 'weekly', priority: '0.4' },
] as const

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function formatLastMod(value?: Date | string | null): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString().slice(0, 10)
}

function buildAbsoluteUrl(path: string): string {
  const trimmed = path.trim()
  if (!trimmed || trimmed === '/') return `${PUBLIC_SITE_ORIGIN}/`
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return `${PUBLIC_SITE_ORIGIN}${withSlash.replace(/\/+$/, '')}`
}

export function buildSitemapXml(entries: readonly SitemapUrlEntry[]): string {
  const seen = new Set<string>()
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ]

  for (const entry of entries) {
    const loc = buildAbsoluteUrl(entry.path)
    if (seen.has(loc)) continue
    seen.add(loc)

    const lastmod = formatLastMod(entry.lastmod)
    lines.push('  <url>')
    lines.push(`    <loc>${escapeXml(loc)}</loc>`)
    if (lastmod) {
      lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`)
    }
    if (entry.changefreq) {
      lines.push(`    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`)
    }
    if (entry.priority) {
      lines.push(`    <priority>${escapeXml(entry.priority)}</priority>`)
    }
    lines.push('  </url>')
  }

  lines.push('</urlset>')
  return `${lines.join('\n')}\n`
}
