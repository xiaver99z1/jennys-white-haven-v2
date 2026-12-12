import { describe, it, expect, vi, afterEach } from 'vitest'
import { validateHeroVideoFile } from './hero-video'
import { MAX_HERO_VIDEO_BYTES } from '#/lib/constants/media'

function mockVideoMetadata(duration: number, width = 1920, height = 1080) {
  const createObjectURL = vi.fn(() => 'blob:hero-video-test')
  const revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL,
    revokeObjectURL,
  })

  const origCreateElement = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
    const el = origCreateElement(tagName)
    if (tagName.toLowerCase() === 'video') {
      Object.defineProperty(el, 'duration', { value: duration })
      Object.defineProperty(el, 'videoWidth', { value: width })
      Object.defineProperty(el, 'videoHeight', { value: height })
      Object.defineProperty(el, 'load', { value: vi.fn() })
      Object.defineProperty(el, 'src', {
        set() {
          queueMicrotask(() => {
            ;(el as HTMLVideoElement).onloadedmetadata?.(new Event('loadedmetadata'))
          })
        },
        get() {
          return 'blob:hero-video-test'
        },
      })
    }
    return el
  })

  return { createObjectURL, revokeObjectURL }
}

describe('validateHeroVideoFile', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('rejects unsupported non-video file types', async () => {
    const pdf = new File(['bad'], 'clip.pdf', { type: 'application/pdf' })
    await expect(validateHeroVideoFile(pdf)).rejects.toThrow(
      /Please select a valid video file/i,
    )
  })

  it('rejects videos larger than 25 MB', async () => {
    const huge = new File(['x'], 'resort.mp4', { type: 'video/mp4' })
    Object.defineProperty(huge, 'size', { value: MAX_HERO_VIDEO_BYTES + 1024 })
    await expect(validateHeroVideoFile(huge)).rejects.toThrow(
      /Maximum hero video size is 25 MB/i,
    )
  })

  it('rejects videos longer than 30 seconds and revokes object URL', async () => {
    const { revokeObjectURL } = mockVideoMetadata(42)
    const longClip = new File(['mp4'], 'long-tour.mp4', { type: 'video/mp4' })
    await expect(validateHeroVideoFile(longClip)).rejects.toThrow(
      /must be 30 seconds or shorter/i,
    )
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:hero-video-test')
  })

  it('rejects unknown or zero video durations instead of treating them as 0s', async () => {
    const { revokeObjectURL } = mockVideoMetadata(Number.NaN)
    const unknownClip = new File(['mp4'], 'stream.mp4', { type: 'video/mp4' })
    await expect(validateHeroVideoFile(unknownClip)).rejects.toThrow(
      /Could not determine video duration/i,
    )
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:hero-video-test')
  })

  it('accepts valid 12-second MP4 video and returns metadata', async () => {
    const { revokeObjectURL } = mockVideoMetadata(12, 1920, 1080)
    const goodClip = new File(['mp4'], 'sunrise.mp4', { type: 'video/mp4' })
    const meta = await validateHeroVideoFile(goodClip)
    expect(meta).toEqual({ durationSeconds: 12, width: 1920, height: 1080 })
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:hero-video-test')
  })
})
