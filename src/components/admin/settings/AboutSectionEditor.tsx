import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  GripVertical,
  ImagePlus,
  Loader2,
  Move,
  PanelBottom,
  PanelTop,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  ABOUT_IMAGE_WIDTHS,
  splitAboutParagraphs,
} from '#/lib/constants/cms'
import { getErrorMessage } from '#/lib/formatters'
import {
  compressImageForUpload,
  getCmsUploadPreset,
  isSupportedImageFile,
} from '#/lib/image-compress'
import { uploadAvatar } from '#/server/upload'
import type {
  AboutImagePlacement,
  AboutImageWidth,
  AboutLayoutConfig,
} from '#/types'

interface AboutSectionEditorProps {
  title: string
  subtitle: string
  body: string
  ctaLabel: string
  ctaHref: string
  imageUrl: string
  eyebrow: string
  quote: string
  config: AboutLayoutConfig
  disabled: boolean
  onTitleChange: (value: string) => void
  onSubtitleChange: (value: string) => void
  onBodyChange: (value: string) => void
  onCtaLabelChange: (value: string) => void
  onCtaHrefChange: (value: string) => void
  onImageChange: (url: string | null) => void
  onEyebrowChange: (value: string) => void
  onQuoteChange: (value: string) => void
  onConfigChange: (
    updater: (prev: AboutLayoutConfig) => AboutLayoutConfig,
  ) => void
  onError: (msg: string | null) => void
  onUploadingChange: (uploading: boolean) => void
}

interface DropTarget {
  placement: AboutImagePlacement
  paragraphIndex: number
}

const PLACEMENT_OPTIONS: ReadonlyArray<{
  value: AboutImagePlacement
  label: string
  icon: typeof AlignLeft
}> = [
  { value: 'top', label: 'Top Banner', icon: PanelTop },
  { value: 'left', label: 'Left of Text', icon: AlignLeft },
  { value: 'right', label: 'Right of Text', icon: AlignRight },
  { value: 'bottom', label: 'Bottom Banner', icon: PanelBottom },
]

const WIDTH_LABELS: Record<AboutImageWidth, string> = {
  sm: 'Compact (32%)',
  md: 'Medium (42%)',
  lg: 'Wide (52%)',
}

const PREVIEW_FLOAT_WIDTH_CLASSES: Record<AboutImageWidth, string> = {
  sm: 'sm:w-[32%]',
  md: 'sm:w-[42%]',
  lg: 'sm:w-[52%]',
}

function isSameDropTarget(a: DropTarget | null, b: DropTarget): boolean {
  return (
    a !== null &&
    a.placement === b.placement &&
    a.paragraphIndex === b.paragraphIndex
  )
}

export function AboutSectionEditor({
  title,
  subtitle,
  body,
  ctaLabel,
  ctaHref,
  imageUrl,
  eyebrow,
  quote,
  config,
  disabled,
  onTitleChange,
  onSubtitleChange,
  onBodyChange,
  onCtaLabelChange,
  onCtaHrefChange,
  onImageChange,
  onEyebrowChange,
  onQuoteChange,
  onConfigChange,
  onError,
  onUploadingChange,
}: AboutSectionEditorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const isMountedRef = useRef(true)
  const imageMutationVersionRef = useRef(0)
  const [urlInput, setUrlInput] = useState('')
  const [isUploading, setIsUploading] = useState(false)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      imageMutationVersionRef.current += 1
    }
  }, [])
  const [isDragging, setIsDragging] = useState(false)
  const [hoveredTarget, setHoveredTarget] = useState<DropTarget | null>(null)
  const [pointerCoords, setPointerCoords] = useState<{
    x: number
    y: number
  } | null>(null)

  const hoveredTargetRef = useRef<DropTarget | null>(null)
  const paragraphs = useMemo(() => {
    const parsed = splitAboutParagraphs(body)
    return parsed.length > 0
      ? parsed
      : ['Add your story paragraphs above to arrange the About Us page layout.']
  }, [body])

  const safeParagraphIndex = Math.min(
    Math.max(0, config.paragraphIndex),
    paragraphs.length - 1,
  )

  useEffect(() => {
    if (!isDragging) return

    function findDropTargetAtPoint(
      clientX: number,
      clientY: number,
    ): DropTarget | null {
      const container = canvasRef.current
      if (!container) return null

      // 1. Exact hit-test against explicit dropzone slots
      const dropZones = container.querySelectorAll<HTMLElement>(
        '[data-about-dropzone="true"]',
      )
      for (const zone of dropZones) {
        const rect = zone.getBoundingClientRect()
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          const placement = zone.dataset.dropPlacement as
            | AboutImagePlacement
            | undefined
          const paragraphIndex = Number(zone.dataset.dropParagraph ?? '0')
          if (placement) {
            return {
              placement,
              paragraphIndex: Number.isFinite(paragraphIndex)
                ? paragraphIndex
                : 0,
            }
          }
        }
      }

      // 2. Smart fallback: hover directly over a paragraph determines Left vs Right
      const paragraphEls = container.querySelectorAll<HTMLElement>(
        '[data-about-paragraph-index]',
      )
      for (const el of paragraphEls) {
        const rect = el.getBoundingClientRect()
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          const idx = Number(el.dataset.aboutParagraphIndex ?? '0')
          const midX = rect.left + rect.width / 2
          return {
            placement: clientX < midX ? 'left' : 'right',
            paragraphIndex: Number.isFinite(idx) ? idx : 0,
          }
        }
      }

      return null
    }

    function handlePointerMove(e: PointerEvent) {
      setPointerCoords({ x: e.clientX, y: e.clientY })
      const next = findDropTargetAtPoint(e.clientX, e.clientY)
      hoveredTargetRef.current = next
      setHoveredTarget(next)
    }

    function resetDragState() {
      hoveredTargetRef.current = null
      setHoveredTarget(null)
      setIsDragging(false)
      setPointerCoords(null)
    }

    function handlePointerUp(e: PointerEvent) {
      const finalTarget =
        findDropTargetAtPoint(e.clientX, e.clientY) ?? hoveredTargetRef.current
      if (finalTarget) {
        onConfigChange((prev) => ({
          ...prev,
          placement: finalTarget.placement,
          paragraphIndex:
            finalTarget.placement === 'left' || finalTarget.placement === 'right'
              ? finalTarget.paragraphIndex
              : 0,
        }))
      }
      resetDragState()
    }

    function handlePointerCancel() {
      resetDragState()
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        resetDragState()
      }
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerCancel)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerCancel)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isDragging, onConfigChange])

  async function handleFileSelect(file: File | undefined) {
    if (!file) return
    if (!isSupportedImageFile(file)) {
      onError(
        `Skipped "${file.name}": please select a valid image file (JPG, PNG, WEBP, GIF).`,
      )
      return
    }
    const uploadVersion = ++imageMutationVersionRef.current
    setIsUploading(true)
    onUploadingChange(true)
    onError(null)
    try {
      const preset = getCmsUploadPreset('about')
      const compressed = await compressImageForUpload(
        file,
        preset.maxDimension,
        preset.quality,
      )
      const formData = new FormData()
      formData.append('file', compressed)
      formData.append('scope', 'cms')
      const uploadedUrl = await uploadAvatar({ data: formData })
      if (
        isMountedRef.current &&
        imageMutationVersionRef.current === uploadVersion
      ) {
        onImageChange(uploadedUrl)
      }
    } catch (err) {
      if (
        isMountedRef.current &&
        imageMutationVersionRef.current === uploadVersion
      ) {
        onError(getErrorMessage(err, `Failed to upload "${file.name}".`))
      }
    } finally {
      if (isMountedRef.current) {
        setIsUploading(false)
      }
      onUploadingChange(false)
    }
  }

  function handleSetUrl() {
    const trimmed = urlInput.trim()
    if (!trimmed) return
    if (trimmed.toLowerCase().startsWith('data:')) {
      onError(
        'Base64 data URLs cannot be stored in PostgreSQL. Please upload an image file or paste an HTTP/CDN URL.',
      )
      return
    }
    imageMutationVersionRef.current += 1
    onError(null)
    onImageChange(trimmed)
    setUrlInput('')
  }

  function startPhotoDrag(e: React.PointerEvent<HTMLElement>) {
    if (disabled || isUploading) return
    e.preventDefault()
    hoveredTargetRef.current = null
    setHoveredTarget(null)
    setPointerCoords({ x: e.clientX, y: e.clientY })
    setIsDragging(true)
  }

  function renderDraggablePhoto(variant: 'banner' | 'inline') {
    const isBanner = variant === 'banner'
    const floatClass =
      config.placement === 'left'
        ? 'sm:float-left sm:mr-6 sm:mb-3'
        : config.placement === 'right'
          ? 'sm:float-right sm:ml-6 sm:mb-3'
          : ''
    const widthClass = isBanner
      ? 'w-full'
      : `w-full ${PREVIEW_FLOAT_WIDTH_CLASSES[config.imageWidth]}`

    return (
      <figure
        data-testid="about-draggable-photo"
        onPointerDown={startPhotoDrag}
        aria-label="Drag About Us photo to reposition within paragraphs"
        className={`group relative select-none touch-none rounded-2xl border overflow-hidden transition ${
          isDragging
            ? 'opacity-45 border-amber-500 ring-2 ring-amber-400/50 cursor-grabbing'
            : 'border-stone-200 hover:border-amber-500/80 shadow-xs cursor-grab'
        } ${isBanner ? 'mb-5' : `${widthClass} mb-4 ${floatClass}`} bg-stone-100`}
      >
        {/* Drag Handle Badge */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-stone-900/90 text-white text-[10px] font-semibold tracking-wide">
          <span className="inline-flex items-center gap-1.5">
            <GripVertical className="w-3 h-3 text-amber-300" />
            <span>Drag onto a paragraph to move</span>
          </span>
          <Move className="w-3 h-3 text-stone-300" />
        </div>

        {imageUrl ? (
          <img
            src={imageUrl}
            alt={config.imageCaption || title || 'About Us editorial photo'}
            draggable={false}
            className={`w-full object-cover ${
              isBanner ? 'aspect-[21/9]' : 'aspect-[4/3]'
            }`}
          />
        ) : (
          <div
            className={`w-full flex flex-col items-center justify-center gap-1.5 px-4 text-center text-stone-500 bg-gradient-to-br from-stone-100 to-amber-50/40 ${
              isBanner ? 'h-36' : 'aspect-[4/3]'
            }`}
          >
            <ImagePlus className="w-6 h-6 text-amber-700/70" />
            <p className="text-[11px] font-semibold text-stone-700">
              Story Photo Placeholder
            </p>
            <p className="text-[10px] text-stone-500">
              Upload an image above or drag this frame to preview layout
            </p>
          </div>
        )}

        {config.imageCaption.trim() && (
          <figcaption className="px-3 py-2 text-[11px] italic text-stone-600 bg-white/95 border-t border-stone-200/70">
            {config.imageCaption}
          </figcaption>
        )}
      </figure>
    )
  }

  function renderDropZoneSlot(
    target: DropTarget,
    label: string,
    compact = false,
  ) {
    const active = isSameDropTarget(hoveredTarget, target)
    return (
      <button
        key={`${target.placement}-${target.paragraphIndex}`}
        type="button"
        data-about-dropzone="true"
        data-drop-placement={target.placement}
        data-drop-paragraph={target.paragraphIndex}
        onClick={() =>
          onConfigChange((prev) => ({
            ...prev,
            placement: target.placement,
            paragraphIndex:
              target.placement === 'left' || target.placement === 'right'
                ? target.paragraphIndex
                : 0,
          }))
        }
        className={`rounded-xl border-2 border-dashed text-[11px] font-semibold transition flex items-center justify-center gap-1.5 ${
          compact ? 'px-2.5 py-2 flex-1' : 'w-full px-3 py-2.5'
        } ${
          active
            ? 'border-amber-700 bg-amber-100 text-amber-950 shadow-xs'
            : 'border-amber-400/80 bg-amber-50/70 text-amber-900 hover:bg-amber-100/70'
        }`}
      >
        <AlignCenter className="w-3 h-3 shrink-0" />
        <span>{label}</span>
      </button>
    )
  }

  return (
    <div className="space-y-6">
      {/* Copy & Story Fields */}
      <div className="grid grid-cols-1 gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="about-eyebrow"
              className="block text-xs font-semibold text-stone-700 mb-1.5"
            >
              Page Eyebrow
            </label>
            <input
              id="about-eyebrow"
              type="text"
              value={eyebrow}
              onChange={(e) => onEyebrowChange(e.target.value)}
              placeholder="About Us"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
            />
          </div>

          <div>
            <label
              htmlFor="about-title"
              className="block text-xs font-semibold text-stone-700 mb-1.5"
            >
              Section Title
            </label>
            <input
              id="about-title"
              type="text"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="A quiet island sanctuary shaped by Filipino warmth."
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="about-subtitle"
            className="block text-xs font-semibold text-stone-700 mb-1.5"
          >
            Lead Intro / Subtitle
          </label>
          <input
            id="about-subtitle"
            type="text"
            value={subtitle}
            onChange={(e) => onSubtitleChange(e.target.value)}
            placeholder="Born on the peaceful shores of Camotes Island..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
          />
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="about-body"
              className="block text-xs font-semibold text-stone-700"
            >
              Story Paragraphs
            </label>
            <span className="text-[11px] text-stone-400">
              Leave a blank line between paragraphs to position the photo beside
              each one ({paragraphs.length}{' '}
              {paragraphs.length === 1 ? 'paragraph' : 'paragraphs'})
            </span>
          </div>
          <textarea
            id="about-body"
            rows={7}
            value={body}
            onChange={(e) => onBodyChange(e.target.value)}
            placeholder="Write your About Us story paragraphs here, separated by a blank line..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
          />
        </div>

        <div>
          <label
            htmlFor="about-quote"
            className="block text-xs font-semibold text-stone-700 mb-1.5"
          >
            Editorial Highlight / Quote (Optional)
          </label>
          <input
            id="about-quote"
            type="text"
            value={quote}
            onChange={(e) => onQuoteChange(e.target.value)}
            placeholder="True rest comes from quiet spaces, warm welcomes, and time moving at the pace of the tide."
            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="about-cta-label"
              className="block text-xs font-semibold text-stone-700 mb-1.5"
            >
              Button / CTA Label
            </label>
            <input
              id="about-cta-label"
              type="text"
              value={ctaLabel}
              onChange={(e) => onCtaLabelChange(e.target.value)}
              placeholder="Explore Our Rooms"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
            />
          </div>
          <div>
            <label
              htmlFor="about-cta-href"
              className="block text-xs font-semibold text-stone-700 mb-1.5"
            >
              Button / CTA Link
            </label>
            <input
              id="about-cta-href"
              type="text"
              value={ctaHref}
              onChange={(e) => onCtaHrefChange(e.target.value)}
              placeholder="/rooms"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
            />
          </div>
        </div>
      </div>

      {/* Photo Upload & Positioning Controls */}
      <div className="pt-4 border-t border-stone-100 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
              Editorial Photo &amp; Paragraph Placement
            </h3>
            <p className="text-[11px] text-stone-500">
              Upload a photo and drag it onto any paragraph below, or use the
              quick position controls.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              disabled={disabled || isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer transition disabled:opacity-50"
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5" />
              )}
              {isUploading
                ? 'Uploading...'
                : imageUrl
                  ? 'Replace Photo'
                  : 'Upload Photo'}
            </button>
            {imageUrl && (
              <button
                type="button"
                disabled={disabled || isUploading}
                onClick={() => {
                  imageMutationVersionRef.current += 1
                  onImageChange(null)
                }}
                aria-label="Remove About Us photo"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer transition disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              tabIndex={-1}
              className="hidden"
              disabled={disabled || isUploading}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                void handleFileSelect(file)
              }}
            />
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            inputMode="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://... paste an image URL"
            aria-label="About Us image URL"
            className="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
          />
          <button
            type="button"
            onClick={handleSetUrl}
            disabled={disabled || !urlInput.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700 transition disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {imageUrl ? 'Set URL' : 'Add URL'}
          </button>
        </div>

        {/* Accessible Layout Toolbar */}
        <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 space-y-1.5">
              <span className="block text-[11px] font-semibold text-stone-600">
                Image Position in Story
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PLACEMENT_OPTIONS.map((opt) => {
                  const Icon = opt.icon
                  const isActive = config.placement === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() =>
                        onConfigChange((prev) => ({
                          ...prev,
                          placement: opt.value,
                          paragraphIndex:
                            opt.value === 'left' || opt.value === 'right'
                              ? Math.min(
                                  Math.max(0, prev.paragraphIndex),
                                  paragraphs.length - 1,
                                )
                              : 0,
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        isActive
                          ? 'bg-stone-900 text-white shadow-xs'
                          : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="about-paragraph-anchor"
                className="block text-[11px] font-semibold text-stone-600"
              >
                Anchor Paragraph
              </label>
              <select
                id="about-paragraph-anchor"
                value={safeParagraphIndex}
                disabled={
                  config.placement !== 'left' && config.placement !== 'right'
                }
                onChange={(e) =>
                  onConfigChange((prev) => ({
                    ...prev,
                    paragraphIndex: Number(e.target.value) || 0,
                  }))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-800 disabled:bg-stone-100 disabled:text-stone-400"
              >
                {paragraphs.map((_, idx) => (
                  <option key={idx} value={idx}>
                    Paragraph {idx + 1}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-stone-200/70">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-stone-600">
                Photo Width (Left / Right Float)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ABOUT_IMAGE_WIDTHS.map((width) => {
                  const isActive = config.imageWidth === width
                  return (
                    <button
                      key={width}
                      type="button"
                      aria-pressed={isActive}
                      disabled={
                        config.placement !== 'left' &&
                        config.placement !== 'right'
                      }
                      onClick={() =>
                        onConfigChange((prev) => ({
                          ...prev,
                          imageWidth: width,
                        }))
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isActive
                          ? 'bg-amber-800 text-white'
                          : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {WIDTH_LABELS[width]}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="about-image-caption"
                className="block text-[11px] font-semibold text-stone-600"
              >
                Photo Caption (Optional)
              </label>
              <input
                id="about-image-caption"
                type="text"
                maxLength={140}
                value={config.imageCaption}
                onChange={(e) =>
                  onConfigChange((prev) => ({
                    ...prev,
                    imageCaption: e.target.value,
                  }))
                }
                placeholder="Morning sunlight across our Camotes courtyard"
                className="w-full px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
              />
            </div>
          </div>
        </div>

        {/* Interactive Live Paragraph Canvas */}
        <div
          ref={canvasRef}
          role="region"
          aria-label="Interactive About Us layout preview"
          className="rounded-2xl border border-stone-200 bg-[#FAF8F4] p-5 sm:p-7 space-y-5 relative overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200/70">
            <div className="space-y-0.5">
              <p className="text-[10px] uppercase tracking-[0.22em] text-amber-800 font-semibold">
                Live Editorial Layout Preview
              </p>
              <p className="text-[11px] text-stone-500">
                {config.placement === 'top'
                  ? 'Photo placed above story paragraphs'
                  : config.placement === 'bottom'
                    ? 'Photo placed below story paragraphs'
                    : `Photo floating ${config.placement} at Paragraph ${safeParagraphIndex + 1} (${WIDTH_LABELS[config.imageWidth]})`}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-stone-200 text-[10px] font-medium text-stone-600">
              <GripVertical className="w-3 h-3 text-amber-700" />
              Drag photo card to reposition
            </span>
          </div>

          <div className="space-y-2 max-w-2xl">
            <p className="text-[10px] uppercase tracking-[0.24em] text-amber-800 font-semibold">
              {eyebrow || 'About Us'}
            </p>
            <h4 className="font-serif text-xl sm:text-2xl text-stone-900 leading-snug">
              {title || 'A quiet island sanctuary shaped by Filipino warmth.'}
            </h4>
            {subtitle && (
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>

          <div className="space-y-4">
            {isDragging &&
              renderDropZoneSlot(
                { placement: 'top', paragraphIndex: 0 },
                'Drop here: Top Banner (Full Width)',
              )}

            {config.placement === 'top' && renderDraggablePhoto('banner')}

            <div className="flow-root space-y-4">
              {paragraphs.map((paragraph, idx) => {
                const isPhotoAnchoredHere =
                  (config.placement === 'left' ||
                    config.placement === 'right') &&
                  safeParagraphIndex === idx
                return (
                  <div
                    key={idx}
                    data-about-paragraph-index={idx}
                    className="flow-root space-y-2"
                  >
                    {isDragging && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        {renderDropZoneSlot(
                          { placement: 'left', paragraphIndex: idx },
                          `Left of Paragraph ${idx + 1}`,
                          true,
                        )}
                        {renderDropZoneSlot(
                          { placement: 'right', paragraphIndex: idx },
                          `Right of Paragraph ${idx + 1}`,
                          true,
                        )}
                      </div>
                    )}

                    {isPhotoAnchoredHere && renderDraggablePhoto('inline')}

                    <p
                      className={`text-sm text-stone-700 leading-relaxed whitespace-pre-line rounded-xl transition ${
                        isDragging
                          ? 'bg-white/70 p-2.5 border border-stone-200/70'
                          : ''
                      }`}
                    >
                      {paragraph}
                    </p>
                  </div>
                )
              })}
            </div>

            {config.placement === 'bottom' && renderDraggablePhoto('banner')}

            {isDragging &&
              renderDropZoneSlot(
                { placement: 'bottom', paragraphIndex: 0 },
                'Drop here: Bottom Banner (Full Width)',
              )}
          </div>

          {quote.trim() && (
            <blockquote className="rounded-xl border-l-2 border-amber-700/70 bg-[#F3EFE7] px-4 py-3 text-xs sm:text-sm italic font-serif text-stone-800">
              &ldquo;{quote.trim()}&rdquo;
            </blockquote>
          )}

          {isDragging && pointerCoords && (
            <div
              style={{
                left: pointerCoords.x + 14,
                top: pointerCoords.y + 14,
              }}
              className="fixed z-50 pointer-events-none px-3 py-1.5 rounded-full bg-stone-900 text-white text-[11px] font-semibold shadow-lg"
            >
              {hoveredTarget
                ? hoveredTarget.placement === 'top'
                  ? 'Place at Top Banner'
                  : hoveredTarget.placement === 'bottom'
                    ? 'Place at Bottom Banner'
                    : `Place ${hoveredTarget.placement} of Paragraph ${hoveredTarget.paragraphIndex + 1}`
                : 'Drag onto Top, Bottom, or Left/Right of any paragraph'}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
