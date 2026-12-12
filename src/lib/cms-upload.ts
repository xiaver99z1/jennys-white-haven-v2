import { compressImageForUpload } from '#/lib/image-compress'
import type { ImageUploadPreset } from '#/lib/image-compress'
import { normalizeMediaMimeType } from '#/lib/constants/media'
import { validateHeroVideoFile } from '#/lib/hero-video'
import type { ValidatedHeroVideoMeta } from '#/lib/hero-video'
import {
  deleteUploadedMedia,
  getPresignedUploadUrl,
  markPresignedMediaReady,
  uploadAvatar,
} from '#/server/upload'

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

const DIRECT_FORMDATA_FALLBACK_MAX_BYTES = 4 * 1024 * 1024

/**
 * Validates a hero background video (format, <= 25 MB, <= 30s duration) and uploads
 * it directly to Cloudflare R2 via a presigned PUT URL (avoiding serverless body limits),
 * falling back to standard server FormData upload in local dev or for small files.
 */
export async function uploadCmsHeroVideo(
  file: File,
): Promise<{ url: string; meta: ValidatedHeroVideoMeta }> {
  const meta = await validateHeroVideoFile(file)
  const mimeType =
    normalizeMediaMimeType(file.type, file.name, { allowVideo: true }) ||
    'video/mp4'

  const presigned = await getPresignedUploadUrl({
    data: {
      filename: file.name || 'hero-video.mp4',
      mimeType,
      sizeBytes: file.size,
      scope: 'cms',
    },
  })

  if (presigned.uploadUrl) {
    try {
      const putRes = await fetch(presigned.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      })
      if (!putRes.ok) {
        throw new Error(`Direct upload failed (${putRes.status})`)
      }
      const ready = await markPresignedMediaReady({
        data: { objectKey: presigned.objectKey },
      })
      return { url: ready.publicUrl || presigned.publicUrl, meta }
    } catch (directErr) {
      // Queue the abandoned presigned upload for cleanup before falling back or failing
      await deleteUploadedMedia({
        data: { keyOrUrl: presigned.objectKey },
      }).catch(() => {
        // Best-effort cleanup; background cleanup job also handles PENDING_DELETE rows
      })
      if (file.size > DIRECT_FORMDATA_FALLBACK_MAX_BYTES) {
        throw new Error(
          directErr instanceof Error
            ? `Failed to upload video directly to storage (${directErr.message}). Please ensure Cloudflare R2 CORS allows PUT requests or use a video under 4 MB.`
            : 'Failed to upload video to storage.',
        )
      }
    }
  } else {
    // No presigned upload URL configured (local dev fallback): remove the unused PENDING_UPLOAD row
    await deleteUploadedMedia({
      data: { keyOrUrl: presigned.objectKey },
    }).catch(() => {})
  }

  const formData = new FormData()
  formData.append('file', file)
  formData.append('scope', 'cms')
  const url = await uploadAvatar({ data: formData })
  return { url, meta }
}
