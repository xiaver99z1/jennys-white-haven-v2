import type { CmsSectionKey } from '#/types'

export interface ImageUploadPreset {
  maxDimension: number
  quality: number
}

/**
 * Exact target dimensions & WebP quality per use case so uploaded files
 * stay as small as possible in Cloudflare R2 without losing visual sharpness.
 */
export const IMAGE_UPLOAD_PRESETS = {
  avatar: { maxDimension: 400, quality: 0.82 },
  logoIcon: { maxDimension: 256, quality: 0.9 },
  logoBrand: { maxDimension: 560, quality: 0.9 },
  hero: { maxDimension: 2560, quality: 0.88 },
  editorial: { maxDimension: 1280, quality: 0.82 },
  gallery: { maxDimension: 1200, quality: 0.82 },
  room: { maxDimension: 1440, quality: 0.82 },
} as const satisfies Record<string, ImageUploadPreset>

export function getCmsUploadPreset(
  sectionKey: CmsSectionKey,
): ImageUploadPreset {
  switch (sectionKey) {
    case 'branding':
      return IMAGE_UPLOAD_PRESETS.logoBrand
    case 'hero':
      return IMAGE_UPLOAD_PRESETS.hero
    case 'story':
    case 'amenities':
    case 'explore':
    case 'about':
      return IMAGE_UPLOAD_PRESETS.editorial
    case 'gallery':
    case 'rooms':
    case 'contact':
      return IMAGE_UPLOAD_PRESETS.gallery
  }
}

const IMAGE_FILENAME_RE = /\.(?:jpe?g|jfif|png|webp|avif|gif)$/i

export function isSupportedImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true
  return !file.type && IMAGE_FILENAME_RE.test(file.name)
}

/**
 * Resizes and compresses an image File to WebP in the browser before upload
 * so large mobile photos stay well under serverless body limits and use minimal R2 storage.
 * Falls back to the original file if browser canvas APIs are unavailable.
 */
export async function compressImageForUpload(
  file: File,
  maxDimension: number = IMAGE_UPLOAD_PRESETS.hero.maxDimension,
  quality: number = IMAGE_UPLOAD_PRESETS.hero.quality,
): Promise<File> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !isSupportedImageFile(file) ||
    file.type === 'image/gif'
  ) {
    return file
  }

  try {
    const objectUrl = URL.createObjectURL(file)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('Image decode timed out')),
          8000,
        )
        const image = new Image()
        image.onload = () => {
          clearTimeout(timer)
          resolve(image)
        }
        image.onerror = () => {
          clearTimeout(timer)
          reject(new Error('Image decode failed'))
        }
        image.src = objectUrl
      })

      const { naturalWidth, naturalHeight } = img
      if (!naturalWidth || !naturalHeight) return file

      const scale = Math.min(
        1,
        maxDimension / Math.max(naturalWidth, naturalHeight),
      )
      const width = Math.max(1, Math.round(naturalWidth * scale))
      const height = Math.max(1, Math.round(naturalHeight * scale))

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return file

      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, width, height)

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', quality),
      )
      if (!blob || blob.size === 0 || blob.type !== 'image/webp') {
        return file
      }

      // Never inflate an already-small WebP that did not need downscaling
      if (file.type === 'image/webp' && scale === 1 && blob.size >= file.size) {
        return file
      }

      const baseName = file.name.replace(/\.[^.]+$/, '') || 'upload'
      return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  } catch {
    return file
  }
}
