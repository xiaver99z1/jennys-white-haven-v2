import { useState } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { HeroCarouselEditor } from './HeroCarouselEditor'
import type { HeroConfigUpdater } from './HeroCarouselEditor'
import {
  applyRichTextAlignment,
  toggleRichTextTag,
} from './HeroCanvasPoppers'
import { DEFAULT_HERO_CONFIG } from '#/lib/constants/cms'
import type { HeroCarouselConfig } from '#/types'

const {
  mockUploadAvatar,
  mockDeleteUploadedMedia,
  mockGetPresignedUploadUrl,
  mockMarkPresignedMediaReady,
  mockCompressImage,
  mockValidateHeroVideoFile,
} = vi.hoisted(() => ({
  mockUploadAvatar: vi.fn(),
  mockDeleteUploadedMedia: vi.fn(async () => ({ success: true })),
  mockGetPresignedUploadUrl: vi.fn(),
  mockMarkPresignedMediaReady: vi.fn(),
  mockCompressImage: vi.fn(async (file: File) => file),
  mockValidateHeroVideoFile: vi.fn(async () => ({
    durationSeconds: 10,
    width: 1920,
    height: 1080,
  })),
}))

vi.mock('#/server/upload', () => ({
  uploadAvatar: mockUploadAvatar,
  deleteUploadedMedia: mockDeleteUploadedMedia,
  getPresignedUploadUrl: mockGetPresignedUploadUrl,
  markPresignedMediaReady: mockMarkPresignedMediaReady,
}))

vi.mock('#/lib/hero-video', () => ({
  validateHeroVideoFile: mockValidateHeroVideoFile,
}))

vi.mock('#/lib/image-compress', () => ({
  compressImageForUpload: mockCompressImage,
  isSupportedImageFile: (file: File) => file.type.startsWith('image/'),
  IMAGE_UPLOAD_PRESETS: {
    hero: { maxDimension: 2560, quality: 0.88 },
  },
}))

function StatefulHeroHarness({
  initialConfig = DEFAULT_HERO_CONFIG,
  onError = vi.fn(),
  onUploadingChange = vi.fn(),
  onConfigChange,
}: {
  initialConfig?: HeroCarouselConfig
  onError?: (msg: string | null) => void
  onUploadingChange?: (uploading: boolean) => void
  onConfigChange?: (next: HeroCarouselConfig) => void
}) {
  const [config, setConfig] = useState(initialConfig)
  const [ctaLabel, setCtaLabel] = useState('Explore Rooms')
  const [ctaHref, setCtaHref] = useState('/rooms')

  const handleChange = (updater: HeroConfigUpdater) => {
    setConfig((prev) => {
      const next = updater(prev)
      onConfigChange?.(next)
      return next
    })
  }

  return (
    <HeroCarouselEditor
      config={config}
      ctaLabel={ctaLabel}
      ctaHref={ctaHref}
      onChange={handleChange}
      onCtaLabelChange={setCtaLabel}
      onCtaHrefChange={setCtaHref}
      onError={onError}
      onUploadingChange={onUploadingChange}
    />
  )
}

describe('HeroCarouselEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('places slide controls at the top, edits text directly on canvas via popper, and toggles elements from poppers', () => {
    const onConfigChange = vi.fn()
    render(<StatefulHeroHarness onConfigChange={onConfigChange} />)

    // Slide tablist is rendered above the live hero canvas (zero scrolling)
    const slideTablist = screen.getByRole('tablist', { name: 'Hero slides' })
    const canvas = screen.getByLabelText('Interactive hero preview canvas')
    expect(
      slideTablist.compareDocumentPosition(canvas) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // Open text popper from on-canvas Edit icon and edit directly on canvas
    fireEvent.click(screen.getByRole('button', { name: 'Edit slide text' }))
    const textPopper = screen.getByRole('dialog', {
      name: 'Hero text formatting popper',
    })
    const inlineEditor = screen.getByRole('textbox', {
      name: 'Hero slide text editor',
    })
    expect(inlineEditor).toBeInTheDocument()

    // Direct inline typing emits sanitized HTML immediately
    inlineEditor.innerHTML = '<p><span>Island Escape</span></p>'
    fireEvent.input(inlineEditor)
    expect(
      (onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig).slides[0]
        .contentHtml,
    ).toContain('Island Escape')

    // Style text via popper controls (font, size, bold, italic, align, color, preset lines)
    fireEvent.change(within(textPopper).getByLabelText('Font family'), {
      target: { value: "'DM Sans', system-ui, sans-serif" },
    })
    fireEvent.change(within(textPopper).getByLabelText('Font size'), {
      target: { value: '36px' },
    })
    fireEvent.click(within(textPopper).getByRole('button', { name: 'Bold' }))
    fireEvent.click(within(textPopper).getByRole('button', { name: 'Italic' }))
    fireEvent.click(
      within(textPopper).getByRole('button', { name: 'Align center' }),
    )
    fireEvent.click(
      within(textPopper).getByRole('button', { name: 'Color Warm Gold' }),
    )
    fireEvent.click(
      within(textPopper).getByRole('button', { name: 'Title Line' }),
    )
    fireEvent.click(
      within(textPopper).getByRole('button', { name: 'Subtitle Line' }),
    )

    // Hide text right from the text popper menu
    const popperTextShowBtn = within(textPopper).getByRole('button', {
      name: /Shown/i,
    })
    fireEvent.click(popperTextShowBtn)
    expect(
      screen.queryByLabelText('Draggable hero text'),
    ).not.toBeInTheDocument()
    fireEvent.click(
      within(textPopper).getByRole('button', {
        name: 'Close text editor popper',
      }),
    )

    // Open CTA popper via Edit icon, update label/link, and hide CTA from popper
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit Explore Rooms button' }),
    )
    const ctaPopper = screen.getByRole('dialog', {
      name: 'Explore Rooms button editor popper',
    })
    fireEvent.change(within(ctaPopper).getByLabelText('Button Label'), {
      target: { value: 'See Suites' },
    })
    fireEvent.change(within(ctaPopper).getByLabelText('Button Link'), {
      target: { value: '/rooms' },
    })
    fireEvent.click(within(ctaPopper).getByRole('button', { name: /Shown/i }))
    expect(
      screen.queryByLabelText('Draggable Explore Rooms button'),
    ).not.toBeInTheDocument()

    // Open Booking Bar popper via Edit icon and hide it from popper
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit check-in and check-out bar' }),
    )
    const bookingPopper = screen.getByRole('dialog', {
      name: 'Booking bar editor popper',
    })
    fireEvent.click(
      within(bookingPopper).getByRole('button', { name: /Shown/i }),
    )
    expect(
      screen.queryByLabelText('Draggable check-in and check-out section'),
    ).not.toBeInTheDocument()

    // Compact autoplay & speed strip
    fireEvent.click(screen.getByLabelText(/Auto-rotate/i))
    fireEvent.change(screen.getByLabelText('Slide Speed'), {
      target: { value: '8000' },
    })

    // Add slide 2, navigate prev/next, reorder, and delete from the top bar
    fireEvent.click(screen.getByRole('button', { name: /Add Slide/i }))
    expect(screen.getByRole('tab', { name: 'Slide 2' })).toHaveAttribute(
      'aria-selected',
      'true',
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Preview previous slide' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Preview next slide' }))
    fireEvent.click(screen.getByRole('button', { name: 'Move slide left' }))
    expect(screen.getByRole('tab', { name: 'Slide 1' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Move slide right' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete slide' }))
    expect(screen.getAllByRole('tab')).toHaveLength(1)
  })

  it('drags overlays, resizes text width, and customizes mobile zoom/fit independently from desktop', () => {
    const onConfigChange = vi.fn()
    render(<StatefulHeroHarness onConfigChange={onConfigChange} />)

    const stage = screen.getByLabelText('Interactive hero preview canvas')
    // Preview viewport is 640x360 => exact 0.5x scale of canonical 1280x720 stage
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 360,
      right: 640,
      bottom: 360,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    const dragItem = (label: string, clientX: number, clientY: number) => {
      const el = screen.getByLabelText(label)
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 100,
        height: 50,
        right: 100,
        bottom: 50,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      })
      fireEvent.pointerDown(el, { pointerId: 1, clientX: 50, clientY: 25 })
      fireEvent.pointerMove(el, { pointerId: 1, clientX, clientY })
      fireEvent.pointerUp(el, { pointerId: 1, clientX, clientY })
    }

    // Center at (320, 180) in 640x360 viewport => (50%, 50%)
    dragItem('Draggable hero text', 320, 180)
    // Center at (160, 216) in 640x360 viewport => (25%, 60%)
    dragItem('Draggable Explore Rooms button', 160, 216)
    // Center at (320, 288) in 640x360 viewport => (50%, 80%)
    dragItem('Draggable check-in and check-out section', 320, 288)

    const latest = onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig
    expect(latest.slides[0].textPosition).toEqual({ x: 50, y: 50 })
    expect(latest.ctaPosition).toEqual({ x: 25, y: 60 })
    expect(latest.bookingBarPosition).toEqual({ x: 50, y: 80 })

    // Resize text box wider from right & left handles
    const rightHandle = screen.getByLabelText('Resize hero text from right')
    fireEvent.pointerDown(rightHandle, {
      pointerId: 2,
      clientX: 550,
      clientY: 180,
    })
    fireEvent.pointerMove(rightHandle, {
      pointerId: 2,
      clientX: 620,
      clientY: 180,
    })
    fireEvent.pointerUp(rightHandle, {
      pointerId: 2,
      clientX: 620,
      clientY: 180,
    })

    const resizedRight = onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig
    expect(resizedRight.slides[0].textWidth).toBeGreaterThan(72)

    const leftHandle = screen.getByLabelText('Resize hero text from left')
    fireEvent.pointerDown(leftHandle, {
      pointerId: 3,
      clientX: 90,
      clientY: 180,
    })
    fireEvent.pointerMove(leftHandle, {
      pointerId: 3,
      clientX: 30,
      clientY: 180,
    })
    fireEvent.pointerUp(leftHandle, { pointerId: 3, clientX: 30, clientY: 180 })

    const resizedLeft = onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig
    expect(resizedLeft.slides[0].textWidth).toBeGreaterThan(
      resizedRight.slides[0].textWidth ?? 0,
    )

    // Keyboard nudging and resizing
    const textBox = screen.getByLabelText('Draggable hero text')
    fireEvent.keyDown(textBox, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(textBox, { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByLabelText('Draggable Explore Rooms button'), {
      key: 'ArrowLeft',
    })
    fireEvent.keyDown(
      screen.getByLabelText('Draggable check-in and check-out section'),
      { key: 'ArrowUp' },
    )
    fireEvent.keyDown(rightHandle, { key: 'ArrowLeft', shiftKey: true })
    fireEvent.keyDown(leftHandle, { key: 'ArrowLeft' })

    const afterKeyboard = onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig
    expect(afterKeyboard.slides[0].textPosition.y).toBe(51)
    expect(afterKeyboard.ctaPosition.x).toBe(24)
    expect(afterKeyboard.bookingBarPosition.y).toBe(79)

    // Reset desktop positions
    fireEvent.click(screen.getByRole('button', { name: /Reset Positions/i }))
    const reset = onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig
    expect(reset.ctaPosition).toEqual(DEFAULT_HERO_CONFIG.ctaPosition)
    expect(reset.bookingBarPosition).toEqual(
      DEFAULT_HERO_CONFIG.bookingBarPosition,
    )
    expect(reset.slides[0].textWidth).toBe(72)

    // Switch to Mobile (390×520) view
    fireEvent.click(
      screen.getByRole('button', { name: /Mobile \(390×520\)/i }),
    )
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 390,
      height: 520,
      right: 390,
      bottom: 520,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    dragItem('Draggable hero text', 195, 130)
    dragItem('Draggable Explore Rooms button', 195, 260)
    dragItem('Draggable check-in and check-out section', 195, 416)

    // Open text popper in mobile view: editor lives inside the popper (not clipped inside the phone)
    fireEvent.click(screen.getByRole('button', { name: 'Edit slide text' }))
    const mobileTextPopper = screen.getByRole('dialog', {
      name: 'Hero text formatting popper',
    })
    const mobilePopperEditor = within(mobileTextPopper).getByRole('textbox', {
      name: 'Hero slide text editor',
    })
    expect(mobilePopperEditor).toBeInTheDocument()
    // Mobile phone canvas itself stays rendered via scaled preview (not raw contentEditable)
    expect(
      within(stage).queryByRole('textbox', { name: 'Hero slide text editor' }),
    ).not.toBeInTheDocument()

    // Stage mobile text, font, size, and scale inside popper then click Apply to Preview
    mobilePopperEditor.innerHTML =
      '<p><span>Where Island Beauty Lives</span></p>'
    fireEvent.input(mobilePopperEditor)
    fireEvent.change(within(mobileTextPopper).getByLabelText('Font family'), {
      target: { value: "'Playfair Display', Georgia, serif" },
    })
    fireEvent.click(within(mobileTextPopper).getByRole('button', { name: '65%' }))

    // Not applied to mobile canvas yet until Apply to Preview is clicked
    expect(
      (onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig).slides[0]
        .mobileTextScale,
    ).not.toBe(0.65)

    fireEvent.click(
      within(mobileTextPopper).getByRole('button', {
        name: /Apply to Preview/i,
      }),
    )
    expect(
      (onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig).slides[0]
        .contentHtml,
    ).toContain('Where Island Beauty Lives')
    expect(
      (onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig).slides[0]
        .contentHtml,
    ).toContain('Playfair Display')

    // Open Background popper in mobile view to set Fit Full Photo, zoom, and focal point
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit slide background' }),
    )
    const bgPopper = screen.getByRole('dialog', {
      name: 'Hero background editor popper',
    })
    fireEvent.click(
      within(bgPopper).getByRole('button', { name: /Fit Full Photo/i }),
    )
    fireEvent.click(
      within(bgPopper).getByRole('button', { name: 'Zoom out background' }),
    )
    fireEvent.change(
      within(bgPopper).getByLabelText('Mobile photo horizontal focal point'),
      { target: { value: '35' } },
    )
    fireEvent.change(
      within(bgPopper).getByLabelText('Mobile photo vertical focal point'),
      { target: { value: '40' } },
    )

    const afterMobileEdit =
      onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig
    expect(afterMobileEdit.slides[0].mobileTextScale).toBe(0.65)
    expect(afterMobileEdit.slides[0].mobileImageFit).toBe('contain')
    expect(afterMobileEdit.slides[0].mobileImageZoom).toBe(0.9)
    expect(afterMobileEdit.slides[0].mobileImageFocalX).toBe(35)
    expect(afterMobileEdit.slides[0].mobileImageFocalY).toBe(40)
    // Desktop framing remains completely untouched
    expect(afterMobileEdit.slides[0].imageFit).toBe('cover')
    expect(afterMobileEdit.slides[0].imageZoom).toBe(1)
    expect(afterMobileEdit.ctaPosition).toEqual(DEFAULT_HERO_CONFIG.ctaPosition)

    // Reset mobile layout restores mobile defaults including zoom & fit
    fireEvent.click(
      screen.getByRole('button', { name: /Reset Mobile Layout/i }),
    )
    const afterMobileReset =
      onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig
    expect(afterMobileReset.slides[0].mobileImageFit).toBe('cover')
    expect(afterMobileReset.slides[0].mobileImageZoom).toBe(1)
    expect(afterMobileReset.slides[0].mobileImageFocalX).toBe(50)
    expect(afterMobileReset.slides[0].mobileImageFocalY).toBe(50)
    expect(afterMobileReset.slides[0].mobileTextScale).toBe(0.55)
  })

  it('uploads compressed slide photos via background popper, supports relative URLs, and handles errors', async () => {
    const onError = vi.fn()
    const onUploadingChange = vi.fn()
    const { container } = render(
      <StatefulHeroHarness
        onError={onError}
        onUploadingChange={onUploadingChange}
      />,
    )

    // Open Background Popper
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit slide background' }),
    )
    const urlInput = screen.getByLabelText('Slide background image URL')
    expect(urlInput).toHaveAttribute('type', 'text')

    const fileInput = container.querySelector<HTMLInputElement>(
      'input[type="file"]',
    )!

    // Reject non-image
    const pdf = new File(['x'], 'test.pdf', { type: 'application/pdf' })
    fireEvent.change(fileInput, { target: { files: [pdf] } })
    expect(onError).toHaveBeenCalledWith(
      'Please select a valid image file (JPG, PNG, WEBP, GIF).',
    )

    // Upload valid photo (URL input locks during upload)
    let resolveUpload!: (url: string) => void
    mockUploadAvatar.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          resolveUpload = resolve
        }),
    )
    const imgFile = new File(['img'], 'hero.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [imgFile] } })

    await waitFor(() => {
      expect(mockUploadAvatar).toHaveBeenCalledTimes(1)
      expect(urlInput).toBeDisabled()
    })

    resolveUpload('/api/media/view?key=cms/hero1.webp')

    await waitFor(() => {
      expect(mockCompressImage).toHaveBeenCalledWith(imgFile, 2560, 0.88)
      expect(urlInput).toHaveValue('/api/media/view?key=cms/hero1.webp')
      expect(urlInput).not.toBeDisabled()
    })
    expect(onUploadingChange).toHaveBeenCalledWith(true)
    expect(onUploadingChange).toHaveBeenCalledWith(false)

    // Remove photo from popper
    fireEvent.click(screen.getByRole('button', { name: /Remove/i }))
    expect(urlInput).toHaveValue('')

    // Upload failure
    mockUploadAvatar.mockRejectedValueOnce(new Error('R2 upload failed'))
    fireEvent.change(fileInput, { target: { files: [imgFile] } })
    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith('R2 upload failed')
    })

    // Switch to Video background mode, upload validated MP4, render crisp unblurred video, and remove it
    fireEvent.click(screen.getByRole('button', { name: 'Video' }))
    const videoUrlInput = screen.getByLabelText('Slide background video URL')
    expect(videoUrlInput).toBeInTheDocument()

    mockGetPresignedUploadUrl.mockResolvedValueOnce({
      mediaId: 'm-vid-1',
      objectKey: 'cms/hero-loop.mp4',
      thumbnailKey: null,
      uploadUrl: null,
      publicUrl: '/api/media/view?key=cms%2Fhero-loop.mp4',
    })
    mockUploadAvatar.mockResolvedValueOnce(
      '/api/media/view?key=cms%2Fhero-loop.mp4',
    )

    const videoFileInput = screen.getByLabelText(
      'Upload slide background video',
    )
    const videoFile = new File(['mp4'], 'hero-loop.mp4', { type: 'video/mp4' })
    fireEvent.change(videoFileInput, { target: { files: [videoFile] } })

    await waitFor(() => {
      expect(mockValidateHeroVideoFile).toHaveBeenCalledWith(videoFile)
      expect(videoUrlInput).toHaveValue(
        '/api/media/view?key=cms%2Fhero-loop.mp4',
      )
    })

    const previewVideo = container.querySelector<HTMLVideoElement>('video')
    expect(previewVideo).not.toBeNull()
    expect(previewVideo?.className).not.toContain('blur')

    // Validation error from hero-video surfaces cleanly via onError
    mockValidateHeroVideoFile.mockRejectedValueOnce(
      new Error('Video is 45s long. Hero videos must be 30 seconds or shorter.'),
    )
    fireEvent.change(videoFileInput, { target: { files: [videoFile] } })
    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Video is 45s long. Hero videos must be 30 seconds or shorter.',
      )
    })

    // Remove video clears URL
    fireEvent.click(screen.getByRole('button', { name: /Remove Video/i }))
    expect(videoUrlInput).toHaveValue('')
  })

  it('clears editable DOM when switching to an empty slide and keeps CTA editor reachable when label is cleared', () => {
    const onConfigChange = vi.fn()
    render(
      <StatefulHeroHarness
        initialConfig={{
          ...DEFAULT_HERO_CONFIG,
          slides: [
            {
              ...DEFAULT_HERO_CONFIG.slides[0],
              id: 'slide-a',
              contentHtml: '<p><span>Slide A Headline</span></p>',
            },
            {
              ...DEFAULT_HERO_CONFIG.slides[0],
              id: 'slide-b',
              contentHtml: '',
            },
          ],
        }}
        onConfigChange={onConfigChange}
      />,
    )

    // Open text editor on Slide 1 (has text)
    fireEvent.click(screen.getByRole('button', { name: 'Edit slide text' }))
    const slideAEditor = screen.getByRole('textbox', {
      name: 'Hero slide text editor',
    })
    expect(slideAEditor.innerHTML).toContain('Slide A Headline')

    // Switch to Slide 2 (empty) while text editor stays open: DOM must clear cleanly
    fireEvent.click(screen.getByRole('tab', { name: 'Slide 2' }))
    const slideBEditor = screen.getByRole('textbox', {
      name: 'Hero slide text editor',
    })
    expect(slideBEditor.innerHTML).toBe('')

    // Blurring empty Slide 2 must NOT copy Slide A's text into Slide 2
    fireEvent.blur(slideBEditor)
    const afterBlur = onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig
    expect(afterBlur.slides[1].contentHtml).toBe('')
    expect(afterBlur.slides[0].contentHtml).toContain('Slide A Headline')

    // Switch back to Slide 1 and round-trip Desktop -> Mobile -> Desktop -> Mobile without closing popper
    fireEvent.click(screen.getByRole('tab', { name: 'Slide 1' }))
    expect(
      screen.getByRole('textbox', { name: 'Hero slide text editor' }).innerHTML,
    ).toContain('Slide A Headline')

    fireEvent.click(screen.getByRole('button', { name: /Mobile \(390×520\)/i }))
    expect(
      screen.getByRole('textbox', { name: 'Hero slide text editor' }).innerHTML,
    ).toContain('Slide A Headline')

    fireEvent.click(
      screen.getByRole('button', { name: /Desktop \(1280×720\)/i }),
    )
    const desktopAfterRoundTrip = screen.getByRole('textbox', {
      name: 'Hero slide text editor',
    })
    expect(desktopAfterRoundTrip.innerHTML).toContain('Slide A Headline')
    fireEvent.blur(desktopAfterRoundTrip)
    expect(
      (onConfigChange.mock.lastCall?.[0] as HeroCarouselConfig).slides[0]
        .contentHtml,
    ).toContain('Slide A Headline')

    fireEvent.click(screen.getByRole('button', { name: /Mobile \(390×520\)/i }))
    expect(
      screen.getByRole('textbox', { name: 'Hero slide text editor' }).innerHTML,
    ).toContain('Slide A Headline')

    // Open CTA popper, clear label completely, close popper: CTA must stay reachable on canvas
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit Explore Rooms button' }),
    )
    const ctaPopper = screen.getByRole('dialog', {
      name: 'Explore Rooms button editor popper',
    })
    fireEvent.change(within(ctaPopper).getByLabelText('Button Label'), {
      target: { value: '' },
    })
    fireEvent.click(
      within(ctaPopper).getByRole('button', {
        name: 'Close CTA button editor popper',
      }),
    )

    // Placeholder & Edit button remain visible so admin can reopen CTA popper
    expect(screen.getByText('Set Button Label...')).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit Explore Rooms button' }),
    )
    expect(
      screen.getByRole('dialog', { name: 'Explore Rooms button editor popper' }),
    ).toBeInTheDocument()
  })

  it('handles partial/full bold/italic toggling, per-line collapsed toggle, and multi-block alignment accurately', () => {
    const editor = document.createElement('div')
    document.body.appendChild(editor)

    try {
      // 1. Full unwrap inside <strong> preserves selection
      editor.innerHTML = '<p><strong>Hello</strong></p>'
      const strongText = editor.querySelector('strong')!.firstChild!
      const sel = window.getSelection()!
      const r1 = document.createRange()
      r1.selectNodeContents(strongText)
      sel.removeAllRanges()
      sel.addRange(r1)

      toggleRichTextTag(editor, null, 'strong')
      expect(editor.querySelector('strong')).toBeNull()
      expect(sel.toString()).toBe('Hello')

      // 2. Partial selection inside <strong> only overrides selected word
      editor.innerHTML = '<p><strong>Hello World</strong></p>'
      const hwNode = editor.querySelector('strong')!.firstChild!
      const r2 = document.createRange()
      r2.setStart(hwNode, 6)
      r2.setEnd(hwNode, 11)
      sel.removeAllRanges()
      sel.addRange(r2)

      toggleRichTextTag(editor, null, 'strong')
      expect(editor.querySelector('strong')?.textContent).toContain('Hello')
      const normalSpan = editor.querySelector<HTMLElement>('span')
      expect(normalSpan?.textContent).toBe('World')
      expect(normalSpan?.style.fontWeight).toBe('normal')

      // 3. Collapsed caret on Line 2 inspects Line 2 (not Line 1) and unwraps <em>
      editor.innerHTML = '<p>Plain Line 1</p><p><em>Italic Line 2</em></p>'
      const line2Node = editor.querySelector('em')!.firstChild!
      const r3 = document.createRange()
      r3.setStart(line2Node, 2)
      r3.collapse(true)
      sel.removeAllRanges()
      sel.addRange(r3)

      toggleRichTextTag(editor, null, 'em')
      expect(editor.querySelector('em')).toBeNull()

      // 4. Multi-paragraph selection aligns every intersected block
      editor.innerHTML = '<p>First</p><p>Second</p>'
      const r4 = document.createRange()
      r4.setStart(editor.children[0].firstChild!, 0)
      r4.setEnd(editor.children[1].firstChild!, 6)
      sel.removeAllRanges()
      sel.addRange(r4)

      applyRichTextAlignment(editor, null, 'right')
      expect((editor.children[0] as HTMLElement).style.textAlign).toBe('right')
      expect((editor.children[1] as HTMLElement).style.textAlign).toBe('right')

      // 5. Bare inline child wraps in <p> before applying textAlign
      editor.innerHTML = '<span>Bare Inline</span>'
      const bareNode = editor.querySelector('span')!.firstChild!
      const r5 = document.createRange()
      r5.setStart(bareNode, 0)
      r5.collapse(true)
      sel.removeAllRanges()
      sel.addRange(r5)

      applyRichTextAlignment(editor, null, 'center')
      const wrappedP = editor.querySelector('p')
      expect(wrappedP).not.toBeNull()
      expect(wrappedP?.style.textAlign).toBe('center')
    } finally {
      document.body.removeChild(editor)
    }
  })
})
