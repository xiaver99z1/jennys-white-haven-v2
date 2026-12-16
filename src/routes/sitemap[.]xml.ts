import { createFileRoute } from '@tanstack/react-router'
import { prisma } from '#/lib/prisma'
import { STATIC_SITEMAP_ENTRIES, buildSitemapXml } from '#/lib/sitemap'
import type { SitemapUrlEntry } from '#/lib/sitemap'

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => {
        const entries: SitemapUrlEntry[] = [...STATIC_SITEMAP_ENTRIES]
        let roomsLoaded = false

        try {
          const activeRooms = await prisma.room.findMany({
            where: { deletedAt: null },
            select: { id: true, updatedAt: true },
            orderBy: { updatedAt: 'desc' },
          })

          for (const room of activeRooms) {
            entries.push({
              path: `/rooms/${encodeURIComponent(room.id)}`,
              changefreq: 'daily',
              priority: '0.85',
              lastmod: room.updatedAt,
            })
          }
          roomsLoaded = true
        } catch (err) {
          console.error('Dynamic sitemap room query fallback:', err)
        }

        const xml = buildSitemapXml(entries)

        return new Response(xml, {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': roomsLoaded
              ? 'public, s-maxage=3600, stale-while-revalidate=86400'
              : 'no-store, max-age=0',
          },
        })
      },
    },
  },
})
