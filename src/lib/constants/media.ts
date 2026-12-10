/**
 * Centralized media / receipt MIME types and file size limits shared across
 * client validators, server upload handlers, and public media streaming routes.
 */

export const MAX_RECEIPT_FILE_BYTES = 5 * 1024 * 1024

/** Hero background video limits (luxury hotel best practice: 5–15s HD loop, hard cap 30s / 25 MB). */
export const MAX_HERO_VIDEO_BYTES = 25 * 1024 * 1024
export const RECOMMENDED_HERO_VIDEO_MIN_SECONDS = 5
export const RECOMMENDED_HERO_VIDEO_MAX_SECONDS = 15
export const MAX_HERO_VIDEO_DURATION_SECONDS = 30

export const PUBLIC_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const

export const PUBLIC_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const

export const ALLOWED_PUBLIC_IMAGE_MIME_TYPES: ReadonlySet<string> = new Set(
  PUBLIC_IMAGE_MIME_TYPES,
)

export const ALLOWED_PUBLIC_VIDEO_MIME_TYPES: ReadonlySet<string> = new Set(
  PUBLIC_VIDEO_MIME_TYPES,
)

export const ALLOWED_PUBLIC_MEDIA_MIME_TYPES: ReadonlySet<string> = new Set([
  ...PUBLIC_IMAGE_MIME_TYPES,
  ...PUBLIC_VIDEO_MIME_TYPES,
])

export const ALLOWED_RECEIPT_MIME_TYPES: ReadonlySet<string> = new Set([
  ...PUBLIC_IMAGE_MIME_TYPES,
  'application/pdf',
])

const MEDIA_EXTENSION_TO_MIME: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
}

/**
 * Normalizes legacy JPEG/video MIME aliases and infers a standard MIME type
 * from the filename extension when `rawMime` is blank.
 */
export function normalizeMediaMimeType(
  rawMime: string,
  filename?: string,
  options?: { allowPdf?: boolean; allowVideo?: boolean },
): string {
  const lower = rawMime.trim().toLowerCase()
  if (
    lower === 'image/jpg' ||
    lower === 'image/jfif' ||
    lower === 'image/pjpeg'
  ) {
    return 'image/jpeg'
  }
  if (lower === 'video/x-m4v') {
    return 'video/mp4'
  }
  if (lower) return lower

  const trimmedName = filename?.trim().toLowerCase() ?? ''
  const dotIdx = trimmedName.lastIndexOf('.')
  const ext = dotIdx !== -1 ? trimmedName.slice(dotIdx + 1) : ''
  const inferred = MEDIA_EXTENSION_TO_MIME[ext] ?? ''
  if (inferred === 'application/pdf' && options?.allowPdf === false) {
    return ''
  }
  if (
    ALLOWED_PUBLIC_VIDEO_MIME_TYPES.has(inferred) &&
    options?.allowVideo !== true
  ) {
    return ''
  }
  return inferred
}

export function isSupportedHeroVideoFile(
  file: Pick<File, 'type' | 'name'>,
): boolean {
  const normalized = normalizeMediaMimeType(file.type, file.name, {
    allowVideo: true,
  })
  return ALLOWED_PUBLIC_VIDEO_MIME_TYPES.has(normalized)
}
