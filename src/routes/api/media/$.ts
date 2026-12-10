import { createFileRoute } from '@tanstack/react-router'
import { ALLOWED_PUBLIC_MEDIA_MIME_TYPES } from '#/lib/constants/media'
import { extractObjectKey, getR2Object, isR2ManagedObjectKey } from '#/lib/r2'

export const Route = createFileRoute('/api/media/$')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url)
        const queryKey = url.searchParams.get('key')
        const rawPath = queryKey || (params._splat ?? '')
        const objectKey = extractObjectKey(rawPath)

        // Security: Never serve private booking receipts through the public media endpoint
        if (
          !objectKey ||
          objectKey.startsWith('private/') ||
          objectKey.includes('..') ||
          !isR2ManagedObjectKey(objectKey)
        ) {
          return new Response('Forbidden', { status: 403 })
        }

        const rangeHeader = request.headers.get('range')

        try {
          const r2Obj = await getR2Object({
            objectKey,
            isPrivate: false,
            range: rangeHeader,
          })

          if (!r2Obj) {
            return new Response('Not Found', { status: 404 })
          }

          const safeContentType = ALLOWED_PUBLIC_MEDIA_MIME_TYPES.has(
            r2Obj.contentType.toLowerCase(),
          )
            ? r2Obj.contentType
            : 'image/jpeg'

          const bodyBuffer = Buffer.from(r2Obj.body)
          const headers: Record<string, string> = {
            'Content-Type': safeContentType,
            'Content-Length': String(bodyBuffer.byteLength),
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
          }

          if (r2Obj.contentRange) {
            headers['Content-Range'] = r2Obj.contentRange
            return new Response(bodyBuffer, {
              status: 206,
              headers,
            })
          }

          return new Response(bodyBuffer, {
            status: 200,
            headers,
          })
        } catch (err) {
          console.error('Failed to stream R2 media:', err)
          return new Response('Not Found', { status: 404 })
        }
      },
    },
  },
})
