import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { AboutSectionEditor } from './AboutSectionEditor'
import { DEFAULT_ABOUT_CONFIG } from '#/lib/constants/cms'
import type { AboutLayoutConfig } from '#/types'

const { mockUploadAvatar } = vi.hoisted(() => ({
  mockUploadAvatar: vi.fn(),
}))

vi.mock('#/server/upload', () => ({
  uploadAvatar: mockUploadAvatar,
}))

vi.mock('#/lib/image-compress', () => ({
  compressImageForUpload: vi.fn(async (file: File) => file),
  getCmsUploadPreset: vi.fn(() => ({ maxDimension: 1280, quality: 0.82 })),
  isSupportedImageFile: vi.fn((file: File) => file.type.startsWith('image/')),
}))

function StatefulEditorWrapper({
  initialConfig = DEFAULT_ABOUT_CONFIG,
  onError = vi.fn(),
  onUploadingChange = vi.fn(),
}: {
  initialConfig?: AboutLayoutConfig
  onError?: (msg: string | null) => void
  onUploadingChange?: (uploading: boolean) => void
}) {
  const [title, setTitle] = useState('Our Story')
  const [subtitle, setSubtitle] = useState('By the quiet shore')
  const [body, setBody] = useState(
    'First paragraph.\n\nSecond paragraph.\n\nThird paragraph.',
  )
  const [ctaLabel, setCtaLabel] = useState('Explore Our Rooms')
  const [ctaHref, setCtaHref] = useState('/rooms')
  const [imageUrl, setImageUrl] = useState('https://cdn.example.com/haven.webp')
  const [eyebrow, setEyebrow] = useState('About Us')
  const [quote, setQuote] = useState('Quiet mornings by the sea.')
  const [config, setConfig] = useState<AboutLayoutConfig>(initialConfig)

  return (
    <AboutSectionEditor
      title={title}
      subtitle={subtitle}
      body={body}
      ctaLabel={ctaLabel}
      ctaHref={ctaHref}
      imageUrl={imageUrl}
      eyebrow={eyebrow}
      quote={quote}
      config={config}
      disabled={false}
      onTitleChange={setTitle}
      onSubtitleChange={setSubtitle}
      onBodyChange={setBody}
      onCtaLabelChange={setCtaLabel}
      onCtaHrefChange={setCtaHref}
      onImageChange={(url) => setImageUrl(url ?? '')}
      onEyebrowChange={setEyebrow}
      onQuoteChange={setQuote}
      onConfigChange={setConfig}
      onError={onError}
      onUploadingChange={onUploadingChange}
    />
  )
}

describe('AboutSectionEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('uploads an editorial photo via R2 and rejects data: URLs', async () => {
    mockUploadAvatar.mockResolvedValue('/api/media/view?key=cms/about.webp')
    const onError = vi.fn()
    const { container } = render(<StatefulEditorWrapper onError={onError} />)

    fireEvent.change(screen.getByLabelText('About Us image URL'), {
      target: { value: 'data:image/png;base64,AAA' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Set URL/i }))
    expect(onError).toHaveBeenCalledWith(
      expect.stringMatching(/Base64 data URLs/i),
    )

    const fileInput = container.querySelector<HTMLInputElement>(
      'input[type="file"]',
    )!
    const file = new File(['img'], 'about.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(mockUploadAvatar).toHaveBeenCalledTimes(1)
      expect(
        screen.getByRole('img', { name: /Our Story/i }),
      ).toHaveAttribute('src', '/api/media/view?key=cms/about.webp')
    })
  })

  it('allows dragging the photo to another paragraph dropzone via pointer events', () => {
    const { container } = render(<StatefulEditorWrapper />)

    expect(
      screen.getByText(/Photo floating right at Paragraph 1/i),
    ).toBeInTheDocument()

    const draggablePhoto = screen.getByTestId('about-draggable-photo')
    fireEvent.pointerDown(draggablePhoto, { clientX: 50, clientY: 50 })

    // Locate the dropzone for "Left of Paragraph 3" and give it a real bounding rect
    const targetZone = container.querySelector<HTMLElement>(
      '[data-about-dropzone="true"][data-drop-placement="left"][data-drop-paragraph="2"]',
    )!
    expect(targetZone).toBeInTheDocument()
    vi.spyOn(targetZone, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 200,
      right: 300,
      bottom: 260,
      width: 200,
      height: 60,
      x: 100,
      y: 200,
      toJSON: () => ({}),
    })

    fireEvent.pointerMove(window, { clientX: 180, clientY: 230 })
    fireEvent.pointerUp(window, { clientX: 180, clientY: 230 })

    expect(
      screen.getByText(/Photo floating left at Paragraph 3/i),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Anchor Paragraph')).toHaveValue('2')
  })

  it('supports accessible button/select controls for placement, width, and caption', () => {
    render(<StatefulEditorWrapper />)

    fireEvent.click(screen.getByRole('button', { name: 'Top Banner' }))
    expect(
      screen.getByText(/Photo placed above story paragraphs/i),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Anchor Paragraph')).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Left of Text' }))
    fireEvent.change(screen.getByLabelText('Anchor Paragraph'), {
      target: { value: '1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Wide (52%)' }))
    fireEvent.change(screen.getByLabelText(/Photo Caption/i), {
      target: { value: 'Sunrise by the white-sand bay' },
    })

    expect(
      screen.getByText(/Photo floating left at Paragraph 2 \(Wide \(52%\)\)/i),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Sunrise by the white-sand bay'),
    ).toBeInTheDocument()
  })

  it('does not change layout when a drag is cancelled via pointercancel or Escape', () => {
    const { container } = render(<StatefulEditorWrapper />)

    const draggablePhoto = screen.getByTestId('about-draggable-photo')
    fireEvent.pointerDown(draggablePhoto, { clientX: 50, clientY: 50 })

    const targetZone = container.querySelector<HTMLElement>(
      '[data-about-dropzone="true"][data-drop-placement="left"][data-drop-paragraph="2"]',
    )!
    vi.spyOn(targetZone, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 200,
      right: 300,
      bottom: 260,
      width: 200,
      height: 60,
      x: 100,
      y: 200,
      toJSON: () => ({}),
    })

    fireEvent.pointerMove(window, { clientX: 180, clientY: 230 })
    fireEvent.pointerCancel(window)

    expect(
      screen.getByText(/Photo floating right at Paragraph 1/i),
    ).toBeInTheDocument()

    // Also test Escape cancellation
    fireEvent.pointerDown(draggablePhoto, { clientX: 50, clientY: 50 })
    fireEvent.pointerMove(window, { clientX: 180, clientY: 230 })
    fireEvent.keyDown(window, { key: 'Escape' })

    expect(
      screen.getByText(/Photo floating right at Paragraph 1/i),
    ).toBeInTheDocument()
  })

  it('ignores a late upload completion if a newer image URL was set before upload resolved', async () => {
    let resolveLateUpload!: (url: string) => void
    mockUploadAvatar.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          resolveLateUpload = resolve
        }),
    )

    const { container } = render(<StatefulEditorWrapper />)
    const fileInput = container.querySelector<HTMLInputElement>(
      'input[type="file"]',
    )!
    const file = new File(['img'], 'slow.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(mockUploadAvatar).toHaveBeenCalledTimes(1)
    })

    fireEvent.change(screen.getByLabelText('About Us image URL'), {
      target: { value: 'https://cdn.example.com/manual-newer.webp' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Set URL/i }))

    expect(screen.getByRole('img', { name: /Our Story/i })).toHaveAttribute(
      'src',
      'https://cdn.example.com/manual-newer.webp',
    )

    resolveLateUpload('/api/media/view?key=cms/late-upload.webp')

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Replace Photo/i }),
      ).not.toBeDisabled()
    })
    expect(screen.getByRole('img', { name: /Our Story/i })).toHaveAttribute(
      'src',
      'https://cdn.example.com/manual-newer.webp',
    )
  })
})
