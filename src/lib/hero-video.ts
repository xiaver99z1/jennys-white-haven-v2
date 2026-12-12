import {
  MAX_HERO_VIDEO_BYTES,
  MAX_HERO_VIDEO_DURATION_SECONDS,
  RECOMMENDED_HERO_VIDEO_MAX_SECONDS,
  RECOMMENDED_HERO_VIDEO_MIN_SECONDS,
  isSupportedHeroVideoFile,
} from '#/lib/constants/media'

export interface ValidatedHeroVideoMeta {
  durationSeconds: number
  width: number
  height: number
}

const MAX_HERO_VIDEO_MB = Math.round(MAX_HERO_VIDEO_BYTES / (1024 * 1024))

/**
 * Inspects a video File's metadata (duration & resolution) client-side using a
 * detached `<video preload="metadata">` element without playing or uploading it.
 */
export function readVideoMetadata(file: File): Promise<ValidatedHeroVideoMeta> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return Promise.resolve({ durationSeconds: 0, width: 0, height: 0 })
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const video = document.createElement('video')
    let settled = false

    const cleanup = () => {
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(objectUrl)
    }

    const timer = window.setTimeout(() => {
      if (settled) return
      settled = true
      cleanup()
      reject(
        new Error(
          'Could not read video metadata. Please upload a standard MP4 (H.264) or WebM video.',
        ),
      )
    }, 8000)

    video.preload = 'metadata'
    video.muted = true
    video.playsInline = true

    video.onloadedmetadata = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      const durationSeconds = video.duration
      const width = video.videoWidth || 0
      const height = video.videoHeight || 0
      cleanup()
      if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        reject(
          new Error(
            'Could not determine video duration. Please upload a standard MP4 (H.264) or WebM video.',
          ),
        )
        return
      }
      resolve({ durationSeconds, width, height })
    }

    video.onerror = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      cleanup()
      reject(
        new Error(
          'Unsupported or corrupted video file. Please upload a valid MP4 (H.264) or WebM video.',
        ),
      )
    }

    video.src = objectUrl
  })
}

/**
 * Validates a hero carousel video file before upload:
 * - Format: MP4 (H.264), WebM, or MOV
 * - Size: up to 25 MB
 * - Duration: up to 30 seconds (recommended: 5–15 seconds for crisp, fast loops)
 */
export async function validateHeroVideoFile(
  file: File,
): Promise<ValidatedHeroVideoMeta> {
  if (!isSupportedHeroVideoFile(file)) {
    throw new Error(
      'Please select a valid video file (MP4, WebM, or MOV). MP4 (H.264) is recommended for all devices.',
    )
  }

  if (file.size > MAX_HERO_VIDEO_BYTES) {
    const actualMb = (file.size / (1024 * 1024)).toFixed(1)
    throw new Error(
      `Video is too large (${actualMb} MB). Maximum hero video size is ${MAX_HERO_VIDEO_MB} MB (recommended: ${RECOMMENDED_HERO_VIDEO_MIN_SECONDS}–${RECOMMENDED_HERO_VIDEO_MAX_SECONDS}s loop in 1080p MP4).`,
    )
  }

  const meta = await readVideoMetadata(file)

  if (meta.durationSeconds > MAX_HERO_VIDEO_DURATION_SECONDS) {
    const rounded = Math.round(meta.durationSeconds)
    throw new Error(
      `Video is ${rounded}s long. Hero videos must be ${MAX_HERO_VIDEO_DURATION_SECONDS} seconds or shorter (recommended: ${RECOMMENDED_HERO_VIDEO_MIN_SECONDS}–${RECOMMENDED_HERO_VIDEO_MAX_SECONDS} seconds for crisp, fast-loading loops).`,
    )
  }

  return meta
}
