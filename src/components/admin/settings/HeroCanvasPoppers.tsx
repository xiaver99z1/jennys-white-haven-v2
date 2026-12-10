import { useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Eye,
  EyeOff,
  ImagePlus,
  Italic,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  DEFAULT_HERO_IMAGE_ZOOM,
  MAX_HERO_IMAGE_ZOOM,
  MIN_HERO_IMAGE_ZOOM,
} from '#/lib/constants/cms'
import {
  HERO_FONT_OPTIONS,
  HERO_FONT_SIZE_OPTIONS,
  HERO_TEXT_COLORS,
} from '#/lib/hero-rich-text'
import type { HeroImageFit } from '#/types'

export const MOBILE_TEXT_SCALE_OPTIONS = [
  { label: '45%', value: 0.45 },
  { label: '55% (Auto)', value: 0.55 },
  { label: '65%', value: 0.65 },
  { label: '75%', value: 0.75 },
  { label: '85%', value: 0.85 },
  { label: '100%', value: 1 },
] as const

function restoreSelectionRange(
  el: HTMLElement,
  savedRange: Range | null,
): Selection | null {
  const selection = window.getSelection()
  if (!selection) return null

  const alreadyInside =
    selection.rangeCount > 0 &&
    el.contains(selection.anchorNode) &&
    el.contains(selection.focusNode)

  if (alreadyInside) return selection

  if (
    savedRange &&
    el.contains(savedRange.startContainer) &&
    el.contains(savedRange.endContainer)
  ) {
    selection.removeAllRanges()
    selection.addRange(savedRange.cloneRange())
    return selection
  }

  return selection
}

export function applyRichTextStyle(
  el: HTMLElement | null,
  savedRange: Range | null,
  property: keyof CSSStyleDeclaration,
  cssValue: string,
): boolean {
  if (!el) return false
  const selection = restoreSelectionRange(el, savedRange)
  const hasSelectionInEditor =
    selection &&
    selection.rangeCount > 0 &&
    el.contains(selection.anchorNode) &&
    el.contains(selection.focusNode)

  if (hasSelectionInEditor && !selection.isCollapsed) {
    const range = selection.getRangeAt(0)
    const span = document.createElement('span')
    ;(span.style as unknown as Record<string, string>)[String(property)] =
      cssValue
    const fragment = range.extractContents()
    span.appendChild(fragment)
    range.insertNode(span)
    selection.removeAllRanges()
    const nextRange = document.createRange()
    nextRange.selectNodeContents(span)
    selection.addRange(nextRange)
    return true
  }

  if (hasSelectionInEditor) {
    let node: Node | null = selection.anchorNode
    while (node && node.parentNode !== el) {
      node = node.parentNode
    }
    if (node && node.nodeType === Node.ELEMENT_NODE) {
      const blockEl = node as HTMLElement
      const styledDescendants = blockEl.querySelectorAll('span')
      if (styledDescendants.length > 0) {
        for (const child of styledDescendants) {
          ;(child.style as unknown as Record<string, string>)[
            String(property)
          ] = cssValue
        }
      } else {
        ;(blockEl.style as unknown as Record<string, string>)[
          String(property)
        ] = cssValue
      }
      return true
    }
  }

  if (el.children.length > 0) {
    for (const child of Array.from(el.children)) {
      const htmlChild = child as HTMLElement
      const spans = htmlChild.querySelectorAll('span')
      if (spans.length > 0) {
        for (const s of spans) {
          ;(s.style as unknown as Record<string, string>)[String(property)] =
            cssValue
        }
      } else {
        ;(htmlChild.style as unknown as Record<string, string>)[
          String(property)
        ] = cssValue
      }
    }
  } else if (el.textContent) {
    const span = document.createElement('span')
    ;(span.style as unknown as Record<string, string>)[String(property)] =
      cssValue
    span.textContent = el.textContent
    el.innerHTML = ''
    el.appendChild(span)
  }

  return true
}

export function toggleRichTextTag(
  el: HTMLElement | null,
  savedRange: Range | null,
  tag: 'strong' | 'em',
): boolean {
  if (!el) return false
  const selection = restoreSelectionRange(el, savedRange)
  const hasSelectionInEditor =
    selection &&
    selection.rangeCount > 0 &&
    el.contains(selection.anchorNode) &&
    el.contains(selection.focusNode)

  if (hasSelectionInEditor && !selection.isCollapsed) {
    const range = selection.getRangeAt(0)
    const ancestor =
      range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? (range.commonAncestorContainer as HTMLElement)
        : range.commonAncestorContainer.parentElement
    const matchingAncestor = ancestor?.closest(
      tag === 'strong' ? 'strong, b' : 'em, i',
    )
    if (matchingAncestor && el.contains(matchingAncestor)) {
      const parent = matchingAncestor.parentNode
      if (parent) {
        while (matchingAncestor.firstChild) {
          parent.insertBefore(matchingAncestor.firstChild, matchingAncestor)
        }
        parent.removeChild(matchingAncestor)
        return true
      }
    }

    const wrapper = document.createElement(tag)
    const fragment = range.extractContents()
    wrapper.appendChild(fragment)
    range.insertNode(wrapper)
    selection.removeAllRanges()
    const nextRange = document.createRange()
    nextRange.selectNodeContents(wrapper)
    selection.addRange(nextRange)
    return true
  }

  const cssProp = tag === 'strong' ? 'fontWeight' : 'fontStyle'
  const activeVal = tag === 'strong' ? 'bold' : 'italic'
  const normalVal = 'normal'
  const currentSample = el.querySelector<HTMLElement>('span, p, div')
  const isCurrentlyActive =
    currentSample &&
    ((tag === 'strong' &&
      (currentSample.style.fontWeight === 'bold' ||
        currentSample.style.fontWeight === '700')) ||
      (tag === 'em' && currentSample.style.fontStyle === 'italic'))

  return applyRichTextStyle(
    el,
    savedRange,
    cssProp,
    isCurrentlyActive ? normalVal : activeVal,
  )
}

export function applyRichTextAlignment(
  el: HTMLElement | null,
  savedRange: Range | null,
  align: 'left' | 'center' | 'right',
): boolean {
  if (!el) return false
  const selection = restoreSelectionRange(el, savedRange)
  const hasSelectionInEditor =
    selection &&
    selection.rangeCount > 0 &&
    el.contains(selection.anchorNode)

  if (hasSelectionInEditor) {
    let node: Node | null = selection.anchorNode
    while (node && node.parentNode !== el) {
      node = node.parentNode
    }
    if (node && node.nodeType === Node.ELEMENT_NODE) {
      ;(node as HTMLElement).style.textAlign = align
      return true
    }
  }

  if (el.children.length > 0) {
    for (const child of Array.from(el.children)) {
      ;(child as HTMLElement).style.textAlign = align
    }
  } else {
    const p = document.createElement('p')
    p.style.textAlign = align
    p.textContent = el.textContent
    el.innerHTML = ''
    el.appendChild(p)
  }
  return true
}

export function appendRichTextLine(
  el: HTMLElement | null,
  kind: 'title' | 'subtitle',
): boolean {
  if (!el) return false
  const p = document.createElement('p')
  p.style.textAlign = 'center'
  const span = document.createElement('span')
  if (kind === 'title') {
    span.style.fontFamily = HERO_FONT_OPTIONS[0].value
    span.style.fontSize = '48px'
    span.style.color = '#FAF8F4'
    span.textContent = 'New Hero Headline'
  } else {
    span.style.fontFamily = HERO_FONT_OPTIONS[3].value
    span.style.fontSize = '16px'
    span.style.color = '#E7E5E4'
    span.textContent = 'Add a short, welcoming subtitle line.'
  }
  p.appendChild(span)
  el.appendChild(p)
  return true
}

interface HeroTextPopperProps {
  slideNumber: number
  showText: boolean
  isMobilePreview: boolean
  mobileTextScale: number
  disabled?: boolean
  onToggleShow: () => void
  onApplyStyle: (property: keyof CSSStyleDeclaration, cssValue: string) => void
  onToggleTag: (tag: 'strong' | 'em') => void
  onApplyAlign: (align: 'left' | 'center' | 'right') => void
  onAppendLine: (kind: 'title' | 'subtitle') => void
  onMobileTextScaleChange: (scale: number) => void
  onClose: () => void
}

export function HeroTextPopper({
  slideNumber,
  showText,
  isMobilePreview,
  mobileTextScale,
  disabled = false,
  onToggleShow,
  onApplyStyle,
  onToggleTag,
  onApplyAlign,
  onAppendLine,
  onMobileTextScaleChange,
  onClose,
}: HeroTextPopperProps) {
  const [selectedFont, setSelectedFont] = useState<string>(
    HERO_FONT_OPTIONS[0].value,
  )
  const [selectedSize, setSelectedSize] = useState<string>('48px')

  return (
    <div
      role="dialog"
      aria-label="Hero text formatting popper"
      onPointerDown={(e) => e.stopPropagation()}
      className="w-full rounded-2xl border border-stone-200 bg-white/98 backdrop-blur-md shadow-xl p-3 space-y-2.5"
    >
      {/* Popper Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-100">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-stone-900">
            Slide {slideNumber} Text
          </span>
          <span className="text-[11px] text-stone-500 hidden sm:inline">
            Type directly on the hero canvas or highlight words to style
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={showText}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onToggleShow}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
              showText
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-stone-200 bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            {showText ? (
              <>
                <Eye className="w-3.5 h-3.5" />
                Shown
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                Hidden
              </>
            )}
          </button>

          <button
            type="button"
            aria-label="Close text editor popper"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Primary Typography Controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          aria-label="Font family"
          disabled={disabled || !showText}
          value={selectedFont}
          onChange={(e) => {
            const nextFont = e.target.value
            setSelectedFont(nextFont)
            onApplyStyle('fontFamily', nextFont)
          }}
          className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-900/10 disabled:opacity-50"
        >
          {HERO_FONT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Font size"
          disabled={disabled || !showText}
          value={selectedSize}
          onChange={(e) => {
            const nextSize = e.target.value
            setSelectedSize(nextSize)
            onApplyStyle('fontSize', nextSize)
          }}
          className="px-2 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-900/10 disabled:opacity-50"
        >
          {HERO_FONT_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>

        <div className="h-5 w-px bg-stone-200 mx-0.5" />

        <button
          type="button"
          disabled={disabled || !showText}
          aria-label="Bold"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleTag('strong')}
          className="p-1.5 rounded-lg border border-transparent hover:border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer disabled:opacity-40"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          disabled={disabled || !showText}
          aria-label="Italic"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleTag('em')}
          className="p-1.5 rounded-lg border border-transparent hover:border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer disabled:opacity-40"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>

        <div className="h-5 w-px bg-stone-200 mx-0.5" />

        <button
          type="button"
          disabled={disabled || !showText}
          aria-label="Align left"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onApplyAlign('left')}
          className="p-1.5 rounded-lg border border-transparent hover:border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer disabled:opacity-40"
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disabled || !showText}
          aria-label="Align center"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onApplyAlign('center')}
          className="p-1.5 rounded-lg border border-transparent hover:border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer disabled:opacity-40"
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disabled || !showText}
          aria-label="Align right"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onApplyAlign('right')}
          className="p-1.5 rounded-lg border border-transparent hover:border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer disabled:opacity-40"
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>

        <div className="h-5 w-px bg-stone-200 mx-0.5" />

        {/* Text Color Swatches */}
        <div
          role="group"
          aria-label="Text color options"
          className="flex items-center gap-1"
        >
          {HERO_TEXT_COLORS.map((swatch) => (
            <button
              key={swatch.value}
              type="button"
              disabled={disabled || !showText}
              title={swatch.label}
              aria-label={`Color ${swatch.label}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onApplyStyle('color', swatch.value)}
              className="w-5 h-5 rounded-full border border-stone-300 shadow-xs cursor-pointer transition-transform hover:scale-110 disabled:opacity-40"
              style={{ backgroundColor: swatch.value }}
            />
          ))}
        </div>

        <div className="h-5 w-px bg-stone-200 mx-0.5" />

        <button
          type="button"
          disabled={disabled || !showText}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onAppendLine('title')}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-semibold text-stone-700 cursor-pointer disabled:opacity-40"
        >
          <Plus className="w-3 h-3" />
          Title Line
        </button>
        <button
          type="button"
          disabled={disabled || !showText}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onAppendLine('subtitle')}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-semibold text-stone-700 cursor-pointer disabled:opacity-40"
        >
          <Plus className="w-3 h-3" />
          Subtitle Line
        </button>
      </div>

      {/* Mobile Text Scale Row when previewing Mobile */}
      {isMobilePreview && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
          <span className="text-[11px] font-semibold text-stone-600">
            Mobile Text Size Scale
          </span>
          <div
            role="group"
            aria-label="Mobile text size scale"
            className="flex flex-wrap items-center gap-1"
          >
            {MOBILE_TEXT_SCALE_OPTIONS.map((opt) => {
              const isSelected = Math.abs(mobileTextScale - opt.value) < 0.02
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  aria-pressed={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onMobileTextScaleChange(opt.value)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    isSelected
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-50 border border-stone-200 text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

interface HeroBackgroundPopperProps {
  slideNumber: number
  image: string
  isMobilePreview: boolean
  isUploading: boolean
  fit: HeroImageFit
  zoom: number
  focalX: number
  focalY: number
  disabled?: boolean
  onTriggerUpload: () => void
  onRemoveImage: () => void
  onImageUrlChange: (url: string) => void
  onFitChange: (fit: HeroImageFit) => void
  onZoomChange: (zoom: number) => void
  onFocalXChange: (focalX: number) => void
  onFocalYChange: (focalY: number) => void
  onClose: () => void
}

export function HeroBackgroundPopper({
  slideNumber,
  image,
  isMobilePreview,
  isUploading,
  fit,
  zoom,
  focalX,
  focalY,
  disabled = false,
  onTriggerUpload,
  onRemoveImage,
  onImageUrlChange,
  onFitChange,
  onZoomChange,
  onFocalXChange,
  onFocalYChange,
  onClose,
}: HeroBackgroundPopperProps) {
  const viewportLabel = isMobilePreview ? 'Mobile' : 'Desktop'
  const zoomPct = Math.round(zoom * 100)
  const effectiveFit: HeroImageFit =
    fit === 'contain' || zoom < 1 ? 'contain' : 'cover'

  function stepZoom(delta: number) {
    const next = Math.min(
      MAX_HERO_IMAGE_ZOOM,
      Math.max(MIN_HERO_IMAGE_ZOOM, Math.round((zoom + delta) * 100) / 100),
    )
    onZoomChange(next)
  }

  return (
    <div
      role="dialog"
      aria-label="Hero background editor popper"
      onPointerDown={(e) => e.stopPropagation()}
      className="w-full rounded-2xl border border-stone-200 bg-white/98 backdrop-blur-md shadow-xl p-3.5 space-y-3"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-100">
        <div>
          <span className="text-xs font-semibold text-stone-900">
            Slide {slideNumber} Background ({viewportLabel} View)
          </span>
          <p className="text-[11px] text-stone-500">
            Auto-optimized to crisp 2560px QHD WebP. Zoom &amp; framing save
            independently for Desktop and Mobile.
          </p>
        </div>

        <button
          type="button"
          aria-label="Close background editor popper"
          onClick={onClose}
          className="p-1 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Photo Upload / URL Row */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || isUploading}
          onClick={onTriggerUpload}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 transition"
        >
          {isUploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ImagePlus className="w-3.5 h-3.5" />
          )}
          {isUploading
            ? 'Uploading...'
            : image
              ? 'Change Photo'
              : 'Upload Photo'}
        </button>

        {image && (
          <button
            type="button"
            disabled={disabled || isUploading}
            onClick={onRemoveImage}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove
          </button>
        )}

        <input
          type="text"
          inputMode="url"
          aria-label="Slide background image URL"
          disabled={disabled || isUploading}
          value={image}
          onChange={(e) => onImageUrlChange(e.target.value)}
          placeholder="Paste photo URL or click Change Photo"
          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-900/10 disabled:opacity-60"
        />
      </div>

      {/* Fit Mode + Non-Pixelated Zoom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-stone-100">
        {/* Fit Mode */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-semibold text-stone-700">
            {viewportLabel} Photo Framing Mode
          </span>
          <div
            role="group"
            aria-label={`${viewportLabel} photo framing mode`}
            className="grid grid-cols-2 gap-1.5"
          >
            <button
              type="button"
              disabled={disabled}
              aria-pressed={effectiveFit === 'cover'}
              onClick={() => onFitChange('cover')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                effectiveFit === 'cover'
                  ? 'border-stone-900 bg-stone-900 text-white'
                  : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Fill Frame
            </button>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={effectiveFit === 'contain'}
              onClick={() => onFitChange('contain')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                effectiveFit === 'contain'
                  ? 'border-stone-900 bg-stone-900 text-white'
                  : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Fit Full Photo
            </button>
          </div>
          <p className="text-[10px] text-stone-500">
            Use <strong>Fit Full Photo</strong> (or zoom below 100%) to show the
            entire building on narrow screens without cropping or pixelation.
          </p>
        </div>

        {/* Crisp Zoom In / Zoom Out */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="hero-bg-zoom"
              className="text-[11px] font-semibold text-stone-700"
            >
              {viewportLabel} Zoom:{' '}
              <span className="text-amber-900 font-bold">{zoomPct}%</span>
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={disabled || zoom <= MIN_HERO_IMAGE_ZOOM}
                aria-label="Zoom out background"
                onClick={() => stepZoom(-0.1)}
                className="p-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={disabled || Math.abs(zoom - DEFAULT_HERO_IMAGE_ZOOM) < 0.01}
                onClick={() => onZoomChange(DEFAULT_HERO_IMAGE_ZOOM)}
                className="px-2 py-0.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-[10px] font-semibold text-stone-700 disabled:opacity-40 cursor-pointer"
              >
                100%
              </button>
              <button
                type="button"
                disabled={disabled || zoom >= MAX_HERO_IMAGE_ZOOM}
                aria-label="Zoom in background"
                onClick={() => stepZoom(0.1)}
                className="p-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <input
            id="hero-bg-zoom"
            type="range"
            min={MIN_HERO_IMAGE_ZOOM}
            max={MAX_HERO_IMAGE_ZOOM}
            step={0.05}
            disabled={disabled}
            aria-label={`${viewportLabel} background zoom`}
            value={zoom}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="w-full accent-stone-900 cursor-pointer"
          />
          <p className="text-[10px] text-stone-500">
            Crisp HD range: 50%–160% (capped at 160% to keep photos sharp and
            prevent pixelation).
          </p>
        </div>
      </div>

      {/* Horizontal & Vertical Focal Framing */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-stone-100">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="hero-bg-focal-x"
              className="text-[11px] font-semibold text-stone-700"
            >
              {viewportLabel} Position (Left ↔ Right):{' '}
              <span className="text-amber-900 font-bold">
                {Math.round(focalX)}%
              </span>
            </label>
            <div className="flex items-center gap-1">
              {[
                { label: 'Left', val: 25 },
                { label: 'Center', val: 50 },
                { label: 'Right', val: 75 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => onFocalXChange(preset.val)}
                  className="px-2 py-0.5 rounded-md border border-stone-200 bg-white hover:bg-stone-100 text-[10px] font-semibold text-stone-600 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <input
            id="hero-bg-focal-x"
            type="range"
            min={0}
            max={100}
            step={1}
            disabled={disabled}
            aria-label={`${viewportLabel} photo horizontal focal point`}
            value={focalX}
            onChange={(e) => onFocalXChange(Number(e.target.value))}
            className="w-full accent-stone-900 cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="hero-bg-focal-y"
              className="text-[11px] font-semibold text-stone-700"
            >
              {viewportLabel} Position (Top ↕ Bottom):{' '}
              <span className="text-amber-900 font-bold">
                {Math.round(focalY)}%
              </span>
            </label>
            <div className="flex items-center gap-1">
              {[
                { label: 'Top', val: 25 },
                { label: 'Center', val: 50 },
                { label: 'Bottom', val: 75 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => onFocalYChange(preset.val)}
                  className="px-2 py-0.5 rounded-md border border-stone-200 bg-white hover:bg-stone-100 text-[10px] font-semibold text-stone-600 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <input
            id="hero-bg-focal-y"
            type="range"
            min={0}
            max={100}
            step={1}
            disabled={disabled}
            aria-label={`${viewportLabel} photo vertical focal point`}
            value={focalY}
            onChange={(e) => onFocalYChange(Number(e.target.value))}
            className="w-full accent-stone-900 cursor-pointer"
          />
        </div>
      </div>
    </div>
  )
}

interface HeroCtaPopperProps {
  showCta: boolean
  ctaLabel: string
  ctaHref: string
  disabled?: boolean
  onToggleShow: () => void
  onCtaLabelChange: (value: string) => void
  onCtaHrefChange: (value: string) => void
  onClose: () => void
}

export function HeroCtaPopper({
  showCta,
  ctaLabel,
  ctaHref,
  disabled = false,
  onToggleShow,
  onCtaLabelChange,
  onCtaHrefChange,
  onClose,
}: HeroCtaPopperProps) {
  return (
    <div
      role="dialog"
      aria-label="Explore Rooms button editor popper"
      onPointerDown={(e) => e.stopPropagation()}
      className="w-full rounded-2xl border border-stone-200 bg-white/98 backdrop-blur-md shadow-xl p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100">
        <span className="text-xs font-semibold text-stone-900">
          Explore Rooms Button
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={showCta}
            onClick={onToggleShow}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
              showCta
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-stone-200 bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            {showCta ? (
              <>
                <Eye className="w-3.5 h-3.5" />
                Shown
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                Hidden
              </>
            )}
          </button>
          <button
            type="button"
            aria-label="Close CTA button editor popper"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="hero-cta-label"
            className="block text-[11px] font-semibold text-stone-600 mb-1"
          >
            Button Label
          </label>
          <input
            id="hero-cta-label"
            type="text"
            disabled={disabled}
            value={ctaLabel}
            onChange={(e) => onCtaLabelChange(e.target.value)}
            placeholder="Explore Rooms"
            className="w-full px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
          />
        </div>
        <div>
          <label
            htmlFor="hero-cta-href"
            className="block text-[11px] font-semibold text-stone-600 mb-1"
          >
            Button Link
          </label>
          <input
            id="hero-cta-href"
            type="text"
            disabled={disabled}
            value={ctaHref}
            onChange={(e) => onCtaHrefChange(e.target.value)}
            placeholder="/rooms"
            className="w-full px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
          />
        </div>
      </div>
    </div>
  )
}

interface HeroBookingBarPopperProps {
  showBookingBar: boolean
  disabled?: boolean
  onToggleShow: () => void
  onClose: () => void
}

export function HeroBookingBarPopper({
  showBookingBar,
  disabled = false,
  onToggleShow,
  onClose,
}: HeroBookingBarPopperProps) {
  return (
    <div
      role="dialog"
      aria-label="Booking bar editor popper"
      onPointerDown={(e) => e.stopPropagation()}
      className="w-full rounded-2xl border border-stone-200 bg-white/98 backdrop-blur-md shadow-xl p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-stone-900">
            Check-in / Check-out Bar
          </span>
          <p className="text-[11px] text-stone-500">
            Show or hide the guest availability bar, or drag it directly on the
            canvas to reposition for Desktop and Mobile.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={showBookingBar}
            onClick={onToggleShow}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
              showBookingBar
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-stone-200 bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            {showBookingBar ? (
              <>
                <Eye className="w-3.5 h-3.5" />
                Shown
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                Hidden
              </>
            )}
          </button>
          <button
            type="button"
            aria-label="Close booking bar editor popper"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
