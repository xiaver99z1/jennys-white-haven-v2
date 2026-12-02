import { compressImageForUpload } from '#/lib/image-compress'
import type { ImageUploadPreset } from '#/lib/image-compress'
import { uploadAvatar } from '#/server/upload'

/**
 * Compresses an editorial or brand image client-side to WebP and uploads it
 * via the shared CMS R2 upload endpoint.
 */
export async function uploadCompressedCmsImage(
  file: File,
  preset: ImageUploadPreset,
): Promise<string> {
  const compressed = await compressImageForUpload(
    file,
    preset.maxDimension,
    preset.quality,
  )
  const formData = new FormData()
  formData.append('file', compressed)
  formData.append('scope', 'cms')
  return uploadAvatar({ data: formData })
}
