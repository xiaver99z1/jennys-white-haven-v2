/**
 * Centralized media / receipt MIME types and file size limits shared across
 * client validators, server upload handlers, and public media streaming routes.
 */

export const MAX_RECEIPT_FILE_BYTES = 5 * 1024 * 1024

export const PUBLIC_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const

export const ALLOWED_PUBLIC_IMAGE_MIME_TYPES: ReadonlySet<string> = new Set(
  PUBLIC_IMAGE_MIME_TYPES,
)

export const ALLOWED_RECEIPT_MIME_TYPES: ReadonlySet<string> = new Set([
  ...PUBLIC_IMAGE_MIME_TYPES,
  'application/pdf',
])

const IMAGE_EXTENSION_TO_MIME: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  pdf: 'application/pdf',
}

/**
 * Normalizes legacy JPEG MIME aliases (`image/jpg`, `image/jfif`, `image/pjpeg`)
 * and infers a standard MIME type from the filename extension when `rawMime` is blank.
 */
export function normalizeMediaMimeType(
  rawMime: string,
  filename?: string,
  options?: { allowPdf?: boolean },
): string {
  const lower = rawMime.trim().toLowerCase()
  if (
    lower === 'image/jpg' ||
    lower === 'image/jfif' ||
    lower === 'image/pjpeg'
  ) {
    return 'image/jpeg'
  }
  if (lower) return lower

  const trimmedName = filename?.trim().toLowerCase() ?? ''
  const dotIdx = trimmedName.lastIndexOf('.')
  const ext = dotIdx !== -1 ? trimmedName.slice(dotIdx + 1) : ''
  const inferred = IMAGE_EXTENSION_TO_MIME[ext] ?? ''
  if (inferred === 'application/pdf' && options?.allowPdf === false) {
    return ''
  }
  return inferred
}
