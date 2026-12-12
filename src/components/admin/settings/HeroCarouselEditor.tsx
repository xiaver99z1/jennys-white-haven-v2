import { useEffect, useRef, useState } from 'react'
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  Image as ImageIcon,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Smartphone,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react'
import {
  DEFAULT_HERO_IMAGE_FIT,
  DEFAULT_HERO_IMAGE_FOCAL_X,
  DEFAULT_HERO_IMAGE_FOCAL_Y,
  DEFAULT_HERO_IMAGE_ZOOM,
  DEFAULT_HERO_MOBILE_POSITIONS,
  DEFAULT_HERO_MOBILE_TEXT_SCALE,
  DEFAULT_HERO_MOBILE_TEXT_WIDTH,
  DEFAULT_HERO_POSITIONS,
  DEFAULT_HERO_TEXT_WIDTH,
  HERO_CANVAS_HEIGHT,
  HERO_CANVAS_WIDTH,
  HERO_MOBILE_CANVAS_HEIGHT,
  HERO_MOBILE_CANVAS_WIDTH,
  MAX_HERO_TEXT_WIDTH,
  MIN_HERO_TEXT_WIDTH,
} from '#/lib/constants/cms'
import {
  uploadCmsHeroVideo,
  uploadCompressedCmsImage,
} from '#/lib/cms-upload'
import { getErrorMessage } from '#/lib/formatters'
import { hasVisibleRichText, sanitizeHeroRichText } from '#/lib/hero-rich-text'
import {
  IMAGE_UPLOAD_PRESETS,
  isSupportedImageFile,
} from '#/lib/image-compress'
import { HeroSlideBackdrop } from '#/components/common/HeroSlideBackdrop'
import { HeroRichTextContent } from '#/components/public/HeroRichTextContent'
import {
  HeroBackgroundPopper,
  HeroBookingBarPopper,
  HeroCtaPopper,
  HeroTextPopper,
  appendRichTextLine,
  applyRichTextAlignment,
  applyRichTextStyle,
  toggleRichTextTag,
} from '#/components/admin/settings/HeroCanvasPoppers'
import type { MobileTextDraftPayload } from '#/components/admin/settings/HeroCanvasPoppers'
import type { SetHistoryOptions } from '#/lib/use-undo-history'
import type {
  HeroCarouselConfig,
  HeroElementPosition,
  HeroImageFit,
  HeroSlideItem,
} from '#/types'

export type HeroConfigUpdater = (
  prev: HeroCarouselConfig,
) => HeroCarouselConfig

type DragTarget = 'text' | 'cta' | 'bookingBar'
type EditableElement = 'background' | 'text' | 'cta' | 'bookingBar'
type PreviewDevice = 'desktop' | 'mobile'

interface HeroCarouselEditorProps {
  config: HeroCarouselConfig
  ctaLabel: string
  ctaHref: string
  initialSlideIndex?: number
  disabled?: boolean
  canUndo?: boolean
  canRedo?: boolean
  undoCount?: number
  onUndo?: () => void
  onRedo?: () => void
  onChange: (updater: HeroConfigUpdater, options?: SetHistoryOptions) => void
  onCtaLabelChange: (value: string) => void
  onCtaHrefChange: (value: string) => void
  onError: (message: string | null) => void
  onUploadingChange?: (uploading: boolean) => void
}

function centerAnchorStyle(pos: HeroElementPosition): CSSProperties {
  return {
    left: `${pos.x}%`,
    top: `${pos.y}%`,
    transform: 'translate(-50%, -50%)',
  }
}

export function HeroCarouselEditor({
  config,
  ctaLabel,
  ctaHref,
  initialSlideIndex,
  disabled = false,
  canUndo = false,
  canRedo = false,
  undoCount = 0,
  onUndo,
  onRedo,
  onChange,
  onCtaLabelChange,
  onCtaHrefChange,
  onError,
  onUploadingChange,
}: HeroCarouselEditorProps) {
  const [selectedSlideId, setSelectedSlideId] = useState<string>(() => {
    if (
      typeof initialSlideIndex === 'number' &&
      initialSlideIndex >= 0 &&
      initialSlideIndex < config.slides.length
    ) {
      return config.slides[initialSlideIndex].id
    }
    return config.slides[0]?.id ?? 'hero-slide-1'
  })
  const lastAppliedSlideIndexRef = useRef<number | undefined>(initialSlideIndex)

  useEffect(() => {
    if (
      typeof initialSlideIndex !== 'number' ||
      initialSlideIndex === lastAppliedSlideIndexRef.current
    ) {
      return
    }
    if (initialSlideIndex >= 0 && initialSlideIndex < config.slides.length) {
      lastAppliedSlideIndexRef.current = initialSlideIndex
      setSelectedSlideId(config.slides[initialSlideIndex].id)
    }
  }, [initialSlideIndex, config.slides])
  const [previewDevice, setPreviewDevice] = useState<PreviewDevice>('desktop')
  const [selectedElement, setSelectedElement] =
    useState<EditableElement | null>(null)
  const [uploadingSlideIds, setUploadingSlideIds] = useState<string[]>([])
  const [draggingTarget, setDraggingTarget] = useState<DragTarget | null>(null)
  const [resizingSide, setResizingSide] = useState<'left' | 'right' | null>(
    null,
  )
  const [snappedCenterX, setSnappedCenterX] = useState(false)
  const [previewScale, setPreviewScale] = useState(0.5)

  const isMobilePreview = previewDevice === 'mobile'
  const canvasWidth = isMobilePreview
    ? HERO_MOBILE_CANVAS_WIDTH
    : HERO_CANVAS_WIDTH
  const canvasHeight = isMobilePreview
    ? HERO_MOBILE_CANVAS_HEIGHT
    : HERO_CANVAS_HEIGHT

  const activeUploadsRef = useRef(0)
  const imageVersionRef = useRef<Map<string, number>>(new Map())
  const videoVersionRef = useRef<Map<string, number>>(new Map())
  const viewportRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const textEditorRef = useRef<HTMLDivElement>(null)
  const lastSyncedEditorElRef = useRef<HTMLDivElement | null>(null)
  const lastEmittedHtmlRef = useRef<string | null>(null)
  const lastSyncedSlideIdRef = useRef<string | null>(null)
  const savedRangeRef = useRef<Range | null>(null)

  const dragStateRef = useRef<{
    target: DragTarget
    slideId: string
    pointerId: number
    isMobile: boolean
    canvasWidth: number
    canvasHeight: number
    startClientX: number
    startClientY: number
    hasMoved: boolean
    grabOffsetX: number
    grabOffsetY: number
    elWidth: number
    elHeight: number
  } | null>(null)

  const resizeStateRef = useRef<{
    side: 'left' | 'right'
    slideId: string
    pointerId: number
    isMobile: boolean
    canvasWidth: number
    anchorEdgePx: number
  } | null>(null)

  const activeSlideIndex = Math.max(
    0,
    config.slides.findIndex((s) => s.id === selectedSlideId),
  )
  const activeSlide = config.slides[activeSlideIndex] ?? config.slides[0]
  const isUploadingActive = uploadingSlideIds.includes(activeSlide.id)
  const isEditingText =
    selectedElement === 'text' && activeSlide.showText && !isMobilePreview

  const activeTextPos = isMobilePreview
    ? (activeSlide.mobileTextPosition ?? DEFAULT_HERO_MOBILE_POSITIONS.text)
    : activeSlide.textPosition
  const activeTextWidth = isMobilePreview
    ? (activeSlide.mobileTextWidth ?? DEFAULT_HERO_MOBILE_TEXT_WIDTH)
    : (activeSlide.textWidth ?? DEFAULT_HERO_TEXT_WIDTH)
  const activeMobileTextScale =
    activeSlide.mobileTextScale ?? DEFAULT_HERO_MOBILE_TEXT_SCALE

  const activeImageFit: HeroImageFit = isMobilePreview
    ? (activeSlide.mobileImageFit ?? DEFAULT_HERO_IMAGE_FIT)
    : (activeSlide.imageFit ?? DEFAULT_HERO_IMAGE_FIT)
  const activeImageZoom = isMobilePreview
    ? (activeSlide.mobileImageZoom ?? DEFAULT_HERO_IMAGE_ZOOM)
    : (activeSlide.imageZoom ?? DEFAULT_HERO_IMAGE_ZOOM)
  const activeFocalX = isMobilePreview
    ? (activeSlide.mobileImageFocalX ?? DEFAULT_HERO_IMAGE_FOCAL_X)
    : (activeSlide.imageFocalX ?? DEFAULT_HERO_IMAGE_FOCAL_X)
  const activeFocalY = isMobilePreview
    ? (activeSlide.mobileImageFocalY ?? DEFAULT_HERO_IMAGE_FOCAL_Y)
    : (activeSlide.imageFocalY ?? DEFAULT_HERO_IMAGE_FOCAL_Y)

  const activeCtaPos = isMobilePreview
    ? (config.mobileCtaPosition ?? DEFAULT_HERO_MOBILE_POSITIONS.cta)
    : config.ctaPosition
  const activeBookingPos = isMobilePreview
    ? (config.mobileBookingBarPosition ??
      DEFAULT_HERO_MOBILE_POSITIONS.bookingBar)
    : config.bookingBarPosition

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const updateScale = () => {
      const width = el.getBoundingClientRect().width
      if (width > 0) {
        setPreviewScale(width / canvasWidth)
      }
    }
    updateScale()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(updateScale)
    observer.observe(el)
    return () => observer.disconnect()
  }, [canvasWidth])

  // Sync active slide HTML into the direct on-canvas contentEditable node
  // whenever its DOM node remounts, slide changes, or external undo/redo updates HTML,
  // without overwriting DOM while the admin is actively typing.
  useEffect(() => {
    const el = textEditorRef.current
    if (!el || !isEditingText) {
      lastSyncedEditorElRef.current = null
      return
    }
    const elementMounted = lastSyncedEditorElRef.current !== el
    const slideChanged = lastSyncedSlideIdRef.current !== activeSlide.id
    if (
      elementMounted ||
      slideChanged ||
      activeSlide.contentHtml !== lastEmittedHtmlRef.current
    ) {
      el.innerHTML = activeSlide.contentHtml
      lastSyncedEditorElRef.current = el
      lastEmittedHtmlRef.current = activeSlide.contentHtml
      lastSyncedSlideIdRef.current = activeSlide.id
    }
  }, [activeSlide.id, activeSlide.contentHtml, isEditingText])

  // Close popper on Escape key for quick keyboard ergonomics
  useEffect(() => {
    if (!selectedElement) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedElement(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedElement])

  function switchPreviewDevice(nextDevice: PreviewDevice) {
    dragStateRef.current = null
    resizeStateRef.current = null
    savedRangeRef.current = null
    lastSyncedEditorElRef.current = null
    lastEmittedHtmlRef.current = null
    lastSyncedSlideIdRef.current = null
    setDraggingTarget(null)
    setResizingSide(null)
    setSnappedCenterX(false)
    setPreviewDevice(nextDevice)
  }

  function selectSlide(nextSlideId: string) {
    savedRangeRef.current = null
    lastSyncedEditorElRef.current = null
    lastEmittedHtmlRef.current = null
    lastSyncedSlideIdRef.current = null
    setSelectedSlideId(nextSlideId)
  }

  function updateSlide(
    slideId: string,
    patch: Partial<HeroSlideItem>,
    historyOptions?: SetHistoryOptions,
  ) {
    onChange(
      (prev) => ({
        ...prev,
        slides: prev.slides.map((s) =>
          s.id === slideId ? { ...s, ...patch } : s,
        ),
      }),
      historyOptions,
    )
  }

  function saveCurrentSelection() {
    const el = textEditorRef.current
    if (!el) return
    const selection = window.getSelection()
    if (
      selection &&
      selection.rangeCount > 0 &&
      el.contains(selection.anchorNode) &&
      el.contains(selection.focusNode)
    ) {
      savedRangeRef.current = selection.getRangeAt(0).cloneRange()
    }
  }

  function emitInlineTextHtml(commit = false) {
    const el = textEditorRef.current
    if (!el) return
    const clean = sanitizeHeroRichText(el.innerHTML)
    lastEmittedHtmlRef.current = clean
    lastSyncedSlideIdRef.current = activeSlide.id
    updateSlide(
      activeSlide.id,
      { contentHtml: clean },
      commit ? { commit: true } : { mergeKey: `hero-text-${activeSlide.id}` },
    )
  }

  function handleApplyMobileTextDraft(draft: MobileTextDraftPayload) {
    updateSlide(
      activeSlide.id,
      {
        contentHtml: draft.contentHtml,
        showText: draft.showText,
        mobileTextScale: draft.mobileTextScale,
      },
      { commit: true },
    )
  }

  function openTextEditor() {
    if (disabled) return
    if (!activeSlide.showText) {
      updateSlide(activeSlide.id, { showText: true }, { commit: true })
    }
    savedRangeRef.current = null
    lastEmittedHtmlRef.current = null
    lastSyncedSlideIdRef.current = null
    setSelectedElement('text')
    if (!isMobilePreview) {
      requestAnimationFrame(() => {
        textEditorRef.current?.focus()
      })
    }
  }

  function handleAddSlide() {
    const newId = `hero-slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    onChange(
      (prev) => ({
        ...prev,
        slides: [
          ...prev.slides,
          {
            id: newId,
            mediaType: 'image',
            image: '',
            videoUrl: '',
            contentHtml: '',
            showText: true,
            textPosition: { ...DEFAULT_HERO_POSITIONS.text },
            textWidth: DEFAULT_HERO_TEXT_WIDTH,
            imageZoom: DEFAULT_HERO_IMAGE_ZOOM,
            imageFit: DEFAULT_HERO_IMAGE_FIT,
            imageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
            imageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
            mobileTextPosition: { ...DEFAULT_HERO_MOBILE_POSITIONS.text },
            mobileTextWidth: DEFAULT_HERO_MOBILE_TEXT_WIDTH,
            mobileTextScale: DEFAULT_HERO_MOBILE_TEXT_SCALE,
            mobileImageZoom: DEFAULT_HERO_IMAGE_ZOOM,
            mobileImageFit: DEFAULT_HERO_IMAGE_FIT,
            mobileImageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
            mobileImageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
          },
        ],
      }),
      { commit: true },
    )
    selectSlide(newId)
    setSelectedElement('background')
  }

  function handleRemoveSlide(slideId: string) {
    if (config.slides.length <= 1) return
    const nextFallback = config.slides.find((s) => s.id !== slideId)
    onChange(
      (prev) => {
        if (prev.slides.length <= 1) return prev
        return {
          ...prev,
          slides: prev.slides.filter((s) => s.id !== slideId),
        }
      },
      { commit: true },
    )
    if (nextFallback) {
      selectSlide(nextFallback.id)
    }
  }

  function handleMoveSlide(slideId: string, direction: -1 | 1) {
    onChange(
      (prev) => {
        const idx = prev.slides.findIndex((s) => s.id === slideId)
        const target = idx + direction
        if (idx === -1 || target < 0 || target >= prev.slides.length) return prev
        const next = [...prev.slides]
        const [moved] = next.splice(idx, 1)
        next.splice(target, 0, moved)
        return { ...prev, slides: next }
      },
      { commit: true },
    )
  }

  function bumpSlideImageVersion(slideId: string): number {
    const next = (imageVersionRef.current.get(slideId) ?? 0) + 1
    imageVersionRef.current.set(slideId, next)
    return next
  }

  function bumpSlideVideoVersion(slideId: string): number {
    const next = (videoVersionRef.current.get(slideId) ?? 0) + 1
    videoVersionRef.current.set(slideId, next)
    return next
  }

  async function handleUploadSlideVideo(slideId: string, file?: File) {
    if (!file) return
    const uploadVersion = bumpSlideVideoVersion(slideId)
    activeUploadsRef.current += 1
    setUploadingSlideIds((prev) =>
      prev.includes(slideId) ? prev : [...prev, slideId],
    )
    onUploadingChange?.(true)
    onError(null)
    try {
      const { url } = await uploadCmsHeroVideo(file)
      if (videoVersionRef.current.get(slideId) === uploadVersion) {
        updateSlide(
          slideId,
          { mediaType: 'video', videoUrl: url },
          { commit: true },
        )
      }
    } catch (err: unknown) {
      onError(getErrorMessage(err, 'Failed to upload hero slide video.'))
    } finally {
      activeUploadsRef.current = Math.max(0, activeUploadsRef.current - 1)
      setUploadingSlideIds((prev) => prev.filter((id) => id !== slideId))
      if (activeUploadsRef.current === 0) {
        onUploadingChange?.(false)
      }
    }
  }

  async function handleUploadSlideImage(slideId: string, file?: File) {
    if (!file) return
    if (!isSupportedImageFile(file)) {
      onError('Please select a valid image file (JPG, PNG, WEBP, GIF).')
      return
    }

    const uploadVersion = bumpSlideImageVersion(slideId)
    activeUploadsRef.current += 1
    setUploadingSlideIds((prev) =>
      prev.includes(slideId) ? prev : [...prev, slideId],
    )
    onUploadingChange?.(true)
    onError(null)
    try {
      const url = await uploadCompressedCmsImage(
        file,
        IMAGE_UPLOAD_PRESETS.hero,
      )
      if (imageVersionRef.current.get(slideId) === uploadVersion) {
        updateSlide(slideId, { image: url }, { commit: true })
      }
    } catch (err: unknown) {
      onError(getErrorMessage(err, 'Failed to upload hero slide image.'))
    } finally {
      activeUploadsRef.current = Math.max(0, activeUploadsRef.current - 1)
      setUploadingSlideIds((prev) => prev.filter((id) => id !== slideId))
      if (activeUploadsRef.current === 0) {
        onUploadingChange?.(false)
      }
    }
  }

  function handleDragStart(
    target: DragTarget,
    e: ReactPointerEvent<HTMLElement>,
    overlayElement?: HTMLElement | null,
  ) {
    if (disabled) return
    e.stopPropagation()
    const viewport = viewportRef.current
    if (!viewport) return

    const stageRect = viewport.getBoundingClientRect()
    const scale =
      stageRect.width > 0 ? stageRect.width / canvasWidth : previewScale
    const targetEl = overlayElement ?? e.currentTarget
    const elRect = targetEl.getBoundingClientRect()

    const elWidth = elRect.width / scale
    const elHeight = elRect.height / scale
    const elCenterX =
      (elRect.left + elRect.width / 2 - stageRect.left) / scale
    const elCenterY =
      (elRect.top + elRect.height / 2 - stageRect.top) / scale
    const pointerCanvasX = (e.clientX - stageRect.left) / scale
    const pointerCanvasY = (e.clientY - stageRect.top) / scale

    dragStateRef.current = {
      target,
      slideId: activeSlide.id,
      pointerId: e.pointerId,
      isMobile: isMobilePreview,
      canvasWidth,
      canvasHeight,
      startClientX: e.clientX,
      startClientY: e.clientY,
      hasMoved: false,
      grabOffsetX: pointerCanvasX - elCenterX,
      grabOffsetY: pointerCanvasY - elCenterY,
      elWidth,
      elHeight,
    }
    setDraggingTarget(target)
    if (typeof e.currentTarget.setPointerCapture === 'function') {
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  }

  function handleDragMove(e: ReactPointerEvent<HTMLElement>) {
    const drag = dragStateRef.current
    const viewport = viewportRef.current
    if (!drag || !viewport || drag.pointerId !== e.pointerId) return

    if (
      !drag.hasMoved &&
      Math.hypot(
        e.clientX - drag.startClientX,
        e.clientY - drag.startClientY,
      ) >= 3
    ) {
      drag.hasMoved = true
    }

    const stageRect = viewport.getBoundingClientRect()
    const scale =
      stageRect.width > 0
        ? stageRect.width / drag.canvasWidth
        : previewScale

    const nextCenterX =
      (e.clientX - stageRect.left) / scale - drag.grabOffsetX
    const nextCenterY =
      (e.clientY - stageRect.top) / scale - drag.grabOffsetY

    const halfW = Math.min(drag.elWidth / 2, drag.canvasWidth / 2)
    const halfH = Math.min(drag.elHeight / 2, drag.canvasHeight / 2)

    const clampedX = Math.min(
      drag.canvasWidth - halfW,
      Math.max(halfW, nextCenterX),
    )
    const clampedY = Math.min(
      drag.canvasHeight - halfH,
      Math.max(halfH, nextCenterY),
    )

    let pctX = Math.round((clampedX / drag.canvasWidth) * 1000) / 10
    const isNearCenter = Math.abs(pctX - 50) <= 1.5
    if (isNearCenter) pctX = 50
    setSnappedCenterX(isNearCenter)

    const pctY = Math.round((clampedY / drag.canvasHeight) * 1000) / 10
    const nextPos: HeroElementPosition = { x: pctX, y: pctY }

    if (drag.target === 'text') {
      updateSlide(
        drag.slideId,
        drag.isMobile
          ? { mobileTextPosition: nextPos }
          : { textPosition: nextPos },
        { mergeKey: `drag-text-${drag.slideId}-${drag.isMobile ? 'm' : 'd'}` },
      )
    } else if (drag.target === 'cta') {
      onChange(
        (prev) =>
          drag.isMobile
            ? { ...prev, mobileCtaPosition: nextPos }
            : { ...prev, ctaPosition: nextPos },
        { mergeKey: `drag-cta-${drag.isMobile ? 'm' : 'd'}` },
      )
    } else {
      onChange(
        (prev) =>
          drag.isMobile
            ? { ...prev, mobileBookingBarPosition: nextPos }
            : { ...prev, bookingBarPosition: nextPos },
        { mergeKey: `drag-booking-${drag.isMobile ? 'm' : 'd'}` },
      )
    }
  }

  function handleDragEnd(e: ReactPointerEvent<HTMLElement>) {
    const drag = dragStateRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    const wasClick = !drag.hasMoved
    const target = drag.target
    dragStateRef.current = null
    setDraggingTarget(null)
    setSnappedCenterX(false)
    if (
      typeof e.currentTarget.hasPointerCapture === 'function' &&
      e.currentTarget.hasPointerCapture(e.pointerId)
    ) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (wasClick) {
      if (target === 'text') {
        openTextEditor()
      } else {
        setSelectedElement(target)
      }
    }
  }

  function handleResizeStart(
    side: 'left' | 'right',
    e: ReactPointerEvent<HTMLDivElement>,
  ) {
    if (disabled) return
    e.stopPropagation()
    const currentWidthPct = activeTextWidth
    const currentWidthPx = (currentWidthPct / 100) * canvasWidth
    const currentCenterPx = (activeTextPos.x / 100) * canvasWidth
    const leftEdgePx = currentCenterPx - currentWidthPx / 2
    const rightEdgePx = currentCenterPx + currentWidthPx / 2

    resizeStateRef.current = {
      side,
      slideId: activeSlide.id,
      pointerId: e.pointerId,
      isMobile: isMobilePreview,
      canvasWidth,
      anchorEdgePx: side === 'right' ? leftEdgePx : rightEdgePx,
    }
    setResizingSide(side)
    if (typeof e.currentTarget.setPointerCapture === 'function') {
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  }

  function handleResizeMove(e: ReactPointerEvent<HTMLDivElement>) {
    const resize = resizeStateRef.current
    const viewport = viewportRef.current
    if (!resize || !viewport || resize.pointerId !== e.pointerId) return
    e.stopPropagation()

    const stageRect = viewport.getBoundingClientRect()
    const scale =
      stageRect.width > 0
        ? stageRect.width / resize.canvasWidth
        : previewScale
    const pointerCanvasX = (e.clientX - stageRect.left) / scale

    const minWidthPx = (MIN_HERO_TEXT_WIDTH / 100) * resize.canvasWidth
    const maxWidthPx = (MAX_HERO_TEXT_WIDTH / 100) * resize.canvasWidth

    let nextLeftPx: number
    let nextRightPx: number

    if (resize.side === 'right') {
      nextLeftPx = Math.max(0, resize.anchorEdgePx)
      nextRightPx = Math.min(
        resize.canvasWidth,
        Math.max(nextLeftPx + minWidthPx, pointerCanvasX),
      )
      if (nextRightPx - nextLeftPx > maxWidthPx) {
        nextRightPx = nextLeftPx + maxWidthPx
      }
    } else {
      nextRightPx = Math.min(resize.canvasWidth, resize.anchorEdgePx)
      nextLeftPx = Math.max(
        0,
        Math.min(nextRightPx - minWidthPx, pointerCanvasX),
      )
      if (nextRightPx - nextLeftPx > maxWidthPx) {
        nextLeftPx = nextRightPx - maxWidthPx
      }
    }

    const nextWidthPct = Math.min(
      MAX_HERO_TEXT_WIDTH,
      Math.max(
        MIN_HERO_TEXT_WIDTH,
        Math.round(((nextRightPx - nextLeftPx) / resize.canvasWidth) * 1000) /
          10,
      ),
    )
    const nextCenterX =
      Math.round(
        ((nextLeftPx + nextRightPx) / 2 / resize.canvasWidth) * 1000,
      ) / 10

    onChange(
      (prev) => ({
        ...prev,
        slides: prev.slides.map((s) => {
          if (s.id !== resize.slideId) return s
          if (resize.isMobile) {
            const prevPos =
              s.mobileTextPosition ?? DEFAULT_HERO_MOBILE_POSITIONS.text
            return {
              ...s,
              mobileTextWidth: nextWidthPct,
              mobileTextPosition: { ...prevPos, x: nextCenterX },
            }
          }
          return {
            ...s,
            textWidth: nextWidthPct,
            textPosition: { ...s.textPosition, x: nextCenterX },
          }
        }),
      }),
      {
        mergeKey: `resize-text-${resize.slideId}-${resize.isMobile ? 'm' : 'd'}`,
      },
    )
  }

  function handleResizeEnd(e: ReactPointerEvent<HTMLDivElement>) {
    const resize = resizeStateRef.current
    if (!resize || resize.pointerId !== e.pointerId) return
    e.stopPropagation()
    resizeStateRef.current = null
    setResizingSide(null)
    if (
      typeof e.currentTarget.hasPointerCapture === 'function' &&
      e.currentTarget.hasPointerCapture(e.pointerId)
    ) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  function handleNudgeTarget(
    target: DragTarget,
    e: ReactKeyboardEvent<HTMLDivElement>,
  ) {
    if (disabled) return
    // Do not hijack arrow keys while typing directly inside the text editor
    if (target === 'text' && isEditingText && e.target === textEditorRef.current) {
      return
    }
    const step = e.shiftKey ? 5 : 1
    let dx = 0
    let dy = 0
    if (e.key === 'ArrowLeft') dx = -step
    else if (e.key === 'ArrowRight') dx = step
    else if (e.key === 'ArrowUp') dy = -step
    else if (e.key === 'ArrowDown') dy = step
    else return

    e.preventDefault()
    const clampPct = (val: number) =>
      Math.min(100, Math.max(0, Math.round(val * 10) / 10))

    if (target === 'text') {
      onChange((prev) => ({
        ...prev,
        slides: prev.slides.map((s) => {
          if (s.id !== activeSlide.id) return s
          if (isMobilePreview) {
            const cur =
              s.mobileTextPosition ?? DEFAULT_HERO_MOBILE_POSITIONS.text
            return {
              ...s,
              mobileTextPosition: {
                x: clampPct(cur.x + dx),
                y: clampPct(cur.y + dy),
              },
            }
          }
          return {
            ...s,
            textPosition: {
              x: clampPct(s.textPosition.x + dx),
              y: clampPct(s.textPosition.y + dy),
            },
          }
        }),
      }))
    } else if (target === 'cta') {
      onChange((prev) => {
        if (isMobilePreview) {
          const cur =
            prev.mobileCtaPosition ?? DEFAULT_HERO_MOBILE_POSITIONS.cta
          return {
            ...prev,
            mobileCtaPosition: {
              x: clampPct(cur.x + dx),
              y: clampPct(cur.y + dy),
            },
          }
        }
        return {
          ...prev,
          ctaPosition: {
            x: clampPct(prev.ctaPosition.x + dx),
            y: clampPct(prev.ctaPosition.y + dy),
          },
        }
      })
    } else {
      onChange((prev) => {
        if (isMobilePreview) {
          const cur =
            prev.mobileBookingBarPosition ??
            DEFAULT_HERO_MOBILE_POSITIONS.bookingBar
          return {
            ...prev,
            mobileBookingBarPosition: {
              x: clampPct(cur.x + dx),
              y: clampPct(cur.y + dy),
            },
          }
        }
        return {
          ...prev,
          bookingBarPosition: {
            x: clampPct(prev.bookingBarPosition.x + dx),
            y: clampPct(prev.bookingBarPosition.y + dy),
          },
        }
      })
    }
  }

  function handleKeyboardResize(
    side: 'left' | 'right',
    e: ReactKeyboardEvent<HTMLDivElement>,
  ) {
    if (disabled) return
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    e.stopPropagation()

    const step = e.shiftKey ? 5 : 2
    const delta =
      side === 'right'
        ? e.key === 'ArrowRight'
          ? step
          : -step
        : e.key === 'ArrowLeft'
          ? step
          : -step

    onChange((prev) => ({
      ...prev,
      slides: prev.slides.map((s) => {
        if (s.id !== activeSlide.id) return s
        if (isMobilePreview) {
          const currentWidth =
            s.mobileTextWidth ?? DEFAULT_HERO_MOBILE_TEXT_WIDTH
          const nextWidth = Math.min(
            MAX_HERO_TEXT_WIDTH,
            Math.max(MIN_HERO_TEXT_WIDTH, currentWidth + delta),
          )
          return { ...s, mobileTextWidth: nextWidth }
        }
        const currentWidth = s.textWidth ?? DEFAULT_HERO_TEXT_WIDTH
        const nextWidth = Math.min(
          MAX_HERO_TEXT_WIDTH,
          Math.max(MIN_HERO_TEXT_WIDTH, currentWidth + delta),
        )
        return { ...s, textWidth: nextWidth }
      }),
    }))
  }

  function handleResetPositions() {
    if (isMobilePreview) {
      onChange(
        (prev) => ({
          ...prev,
          mobileCtaPosition: { ...DEFAULT_HERO_MOBILE_POSITIONS.cta },
          mobileBookingBarPosition: {
            ...DEFAULT_HERO_MOBILE_POSITIONS.bookingBar,
          },
          slides: prev.slides.map((s) =>
            s.id === activeSlide.id
              ? {
                  ...s,
                  mobileTextPosition: { ...DEFAULT_HERO_MOBILE_POSITIONS.text },
                  mobileTextWidth: DEFAULT_HERO_MOBILE_TEXT_WIDTH,
                  mobileTextScale: DEFAULT_HERO_MOBILE_TEXT_SCALE,
                  mobileImageZoom: DEFAULT_HERO_IMAGE_ZOOM,
                  mobileImageFit: DEFAULT_HERO_IMAGE_FIT,
                  mobileImageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
                  mobileImageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
                }
              : s,
          ),
        }),
        { commit: true },
      )
      return
    }

    onChange(
      (prev) => ({
        ...prev,
        ctaPosition: { ...DEFAULT_HERO_POSITIONS.cta },
        bookingBarPosition: { ...DEFAULT_HERO_POSITIONS.bookingBar },
        slides: prev.slides.map((s) =>
          s.id === activeSlide.id
            ? {
                ...s,
                textPosition: { ...DEFAULT_HERO_POSITIONS.text },
                textWidth: DEFAULT_HERO_TEXT_WIDTH,
                imageZoom: DEFAULT_HERO_IMAGE_ZOOM,
                imageFit: DEFAULT_HERO_IMAGE_FIT,
                imageFocalX: DEFAULT_HERO_IMAGE_FOCAL_X,
                imageFocalY: DEFAULT_HERO_IMAGE_FOCAL_Y,
              }
            : s,
        ),
      }),
      { commit: true },
    )
  }

  function handleActiveFitChange(nextFit: HeroImageFit) {
    if (isMobilePreview) {
      updateSlide(
        activeSlide.id,
        {
          mobileImageFit: nextFit,
          mobileImageZoom:
            nextFit === 'contain'
              ? DEFAULT_HERO_IMAGE_ZOOM
              : Math.max(DEFAULT_HERO_IMAGE_ZOOM, activeImageZoom),
        },
        { commit: true },
      )
    } else {
      updateSlide(
        activeSlide.id,
        {
          imageFit: nextFit,
          imageZoom:
            nextFit === 'contain'
              ? DEFAULT_HERO_IMAGE_ZOOM
              : Math.max(DEFAULT_HERO_IMAGE_ZOOM, activeImageZoom),
        },
        { commit: true },
      )
    }
  }

  function handleActiveZoomChange(nextZoom: number) {
    const mergeKey = `hero-zoom-${activeSlide.id}-${isMobilePreview ? 'm' : 'd'}`
    if (isMobilePreview) {
      updateSlide(
        activeSlide.id,
        {
          mobileImageZoom: nextZoom,
          ...(nextZoom < 1 ? { mobileImageFit: 'contain' } : {}),
        },
        { mergeKey },
      )
    } else {
      updateSlide(
        activeSlide.id,
        {
          imageZoom: nextZoom,
          ...(nextZoom < 1 ? { imageFit: 'contain' } : {}),
        },
        { mergeKey },
      )
    }
  }

  function handleActiveFocalXChange(nextX: number) {
    updateSlide(
      activeSlide.id,
      isMobilePreview ? { mobileImageFocalX: nextX } : { imageFocalX: nextX },
      {
        mergeKey: `hero-focal-x-${activeSlide.id}-${isMobilePreview ? 'm' : 'd'}`,
      },
    )
  }

  function handleActiveFocalYChange(nextY: number) {
    updateSlide(
      activeSlide.id,
      isMobilePreview ? { mobileImageFocalY: nextY } : { imageFocalY: nextY },
      {
        mergeKey: `hero-focal-y-${activeSlide.id}-${isMobilePreview ? 'm' : 'd'}`,
      },
    )
  }

  const hasTextContent = hasVisibleRichText(activeSlide.contentHtml)
  const showPreviewText = activeSlide.showText
  const showPreviewCta = config.showCta
  const effectiveFit: HeroImageFit =
    activeImageFit === 'contain' || activeImageZoom < 1 ? 'contain' : 'cover'
  const bgBadgeSummary =
    effectiveFit === 'contain'
      ? `Full Fit · ${Math.round(activeImageZoom * 100)}%`
      : Math.round(activeImageZoom * 100) !== 100
        ? `Zoom ${Math.round(activeImageZoom * 100)}%`
        : null

  return (
    <div className="space-y-4">
      {/* Hidden upload inputs shared with Background Popper (always mounted) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="Upload slide background photo"
        className="hidden"
        disabled={disabled || isUploadingActive}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          void handleUploadSlideImage(activeSlide.id, file)
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        aria-label="Upload slide background video"
        className="hidden"
        disabled={disabled || isUploadingActive}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          void handleUploadSlideVideo(activeSlide.id, file)
        }}
      />

      {/* 1. Top Slide Switcher & Slide Actions (zero scrolling required) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200/80">
        <div
          role="tablist"
          aria-label="Hero slides"
          className="flex flex-wrap items-center gap-1.5"
        >
          {config.slides.map((slide, idx) => {
            const isSelected = slide.id === activeSlide.id
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => selectSlide(slide.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  isSelected
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                Slide {idx + 1}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center rounded-xl border border-stone-200 bg-white p-0.5">
            <button
              type="button"
              disabled={disabled || activeSlideIndex === 0}
              onClick={() => handleMoveSlide(activeSlide.id, -1)}
              aria-label="Move slide left"
              title="Move slide left"
              className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-600 disabled:opacity-30 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={
                disabled || activeSlideIndex === config.slides.length - 1
              }
              onClick={() => handleMoveSlide(activeSlide.id, 1)}
              aria-label="Move slide right"
              title="Move slide right"
              className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-600 disabled:opacity-30 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={
                disabled || config.slides.length <= 1 || isUploadingActive
              }
              onClick={() => handleRemoveSlide(activeSlide.id)}
              aria-label="Delete slide"
              title="Delete slide"
              className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 disabled:opacity-30 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={handleAddSlide}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Slide
          </button>
        </div>
      </div>

      {/* 2. Canvas Header & Device Switcher */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Live Hero Canvas — Slide {activeSlideIndex + 1} (
              {isMobilePreview ? 'Mobile View' : 'Desktop View'})
            </h3>
            <p className="text-[11px] text-stone-400">
              Click any element or edit icon to type directly, style text, swap
              or zoom background, or show/hide. Drag to reposition.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Preview device mode"
              className="inline-flex items-center rounded-xl border border-stone-200 bg-stone-100 p-0.5"
            >
              <button
                type="button"
                aria-pressed={!isMobilePreview}
                onClick={() => switchPreviewDevice('desktop')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  !isMobilePreview
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Desktop (1280×720)
              </button>
              <button
                type="button"
                aria-pressed={isMobilePreview}
                onClick={() => switchPreviewDevice('mobile')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  isMobilePreview
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Mobile (390×520)
              </button>
            </div>

            {onUndo && onRedo && (
              <div
                role="group"
                aria-label="Hero editor history"
                className="inline-flex items-center rounded-xl border border-stone-200 bg-white p-0.5"
              >
                <button
                  type="button"
                  disabled={disabled || !canUndo}
                  onClick={onUndo}
                  aria-label="Undo hero edit"
                  title="Undo last adjustment (Ctrl+Z)"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                  {undoCount > 0 && (
                    <span className="text-[10px] text-stone-400">
                      ({undoCount})
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  disabled={disabled || !canRedo}
                  onClick={onRedo}
                  aria-label="Redo hero edit"
                  title="Redo adjustment (Ctrl+Shift+Z)"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Redo</span>
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={disabled}
              onClick={handleResetPositions}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-[11px] font-semibold text-stone-600 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3" />
              {isMobilePreview ? 'Reset Mobile Layout' : 'Reset Positions'}
            </button>
          </div>
        </div>

        {/* 3. Contextual Floating Popper (Unscaled, Crisp, Never Clips or Covers Canvas) */}
        {selectedElement === 'text' && (
          <HeroTextPopper
            slideId={activeSlide.id}
            slideNumber={activeSlideIndex + 1}
            contentHtml={activeSlide.contentHtml}
            showText={activeSlide.showText}
            isMobilePreview={isMobilePreview}
            mobileTextScale={activeMobileTextScale}
            disabled={disabled}
            onToggleShow={() =>
              updateSlide(
                activeSlide.id,
                { showText: !activeSlide.showText },
                { commit: true },
              )
            }
            onApplyStyle={(prop, val) => {
              if (
                applyRichTextStyle(
                  textEditorRef.current,
                  savedRangeRef.current,
                  prop,
                  val,
                )
              ) {
                saveCurrentSelection()
                emitInlineTextHtml(true)
              }
            }}
            onToggleTag={(tag) => {
              if (
                toggleRichTextTag(
                  textEditorRef.current,
                  savedRangeRef.current,
                  tag,
                )
              ) {
                saveCurrentSelection()
                emitInlineTextHtml(true)
              }
            }}
            onApplyAlign={(align) => {
              if (
                applyRichTextAlignment(
                  textEditorRef.current,
                  savedRangeRef.current,
                  align,
                )
              ) {
                emitInlineTextHtml(true)
              }
            }}
            onAppendLine={(kind) => {
              if (appendRichTextLine(textEditorRef.current, kind)) {
                emitInlineTextHtml(true)
              }
            }}
            onMobileTextScaleChange={(scale) =>
              updateSlide(
                activeSlide.id,
                { mobileTextScale: scale },
                { commit: true },
              )
            }
            onApplyMobileDraft={handleApplyMobileTextDraft}
            onClose={() => setSelectedElement(null)}
          />
        )}

        {selectedElement === 'background' && (
          <HeroBackgroundPopper
            slideNumber={activeSlideIndex + 1}
            mediaType={activeSlide.mediaType ?? 'image'}
            image={activeSlide.image}
            videoUrl={activeSlide.videoUrl ?? ''}
            isMobilePreview={isMobilePreview}
            isUploading={isUploadingActive}
            fit={activeImageFit}
            zoom={activeImageZoom}
            focalX={activeFocalX}
            focalY={activeFocalY}
            disabled={disabled}
            onMediaTypeChange={(nextType) =>
              updateSlide(
                activeSlide.id,
                { mediaType: nextType },
                { commit: true },
              )
            }
            onTriggerUpload={() => fileInputRef.current?.click()}
            onTriggerVideoUpload={() => videoInputRef.current?.click()}
            onRemoveImage={() => {
              bumpSlideImageVersion(activeSlide.id)
              updateSlide(activeSlide.id, { image: '' }, { commit: true })
            }}
            onRemoveVideo={() => {
              bumpSlideVideoVersion(activeSlide.id)
              updateSlide(activeSlide.id, { videoUrl: '' }, { commit: true })
            }}
            onImageUrlChange={(url) => {
              bumpSlideImageVersion(activeSlide.id)
              updateSlide(
                activeSlide.id,
                { image: url },
                { mergeKey: `hero-img-url-${activeSlide.id}` },
              )
            }}
            onVideoUrlChange={(url) => {
              bumpSlideVideoVersion(activeSlide.id)
              updateSlide(
                activeSlide.id,
                { mediaType: 'video', videoUrl: url },
                { mergeKey: `hero-vid-url-${activeSlide.id}` },
              )
            }}
            onFitChange={handleActiveFitChange}
            onZoomChange={handleActiveZoomChange}
            onFocalXChange={handleActiveFocalXChange}
            onFocalYChange={handleActiveFocalYChange}
            onClose={() => setSelectedElement(null)}
          />
        )}

        {selectedElement === 'cta' && (
          <HeroCtaPopper
            showCta={config.showCta}
            ctaLabel={ctaLabel}
            ctaHref={ctaHref}
            disabled={disabled}
            onToggleShow={() =>
              onChange(
                (prev) => ({ ...prev, showCta: !prev.showCta }),
                { commit: true },
              )
            }
            onCtaLabelChange={onCtaLabelChange}
            onCtaHrefChange={onCtaHrefChange}
            onClose={() => setSelectedElement(null)}
          />
        )}

        {selectedElement === 'bookingBar' && (
          <HeroBookingBarPopper
            showBookingBar={config.showBookingBar}
            disabled={disabled}
            onToggleShow={() =>
              onChange(
                (prev) => ({
                  ...prev,
                  showBookingBar: !prev.showBookingBar,
                }),
                { commit: true },
              )
            }
            onClose={() => setSelectedElement(null)}
          />
        )}

        {/* 4. True 1:1 Scaled Desktop (1280×720) & Mobile (390×520) WYSIWYG Canvas */}
        <div
          ref={viewportRef}
          aria-label="Interactive hero preview canvas"
          onClick={() => {
            if (!disabled) setSelectedElement('background')
          }}
          className={
            isMobilePreview
              ? `relative w-full max-w-[360px] mx-auto aspect-[390/520] rounded-[28px] overflow-hidden border-4 shadow-xl bg-stone-900 select-none touch-none ${
                  selectedElement === 'background'
                    ? 'border-amber-400'
                    : 'border-stone-800'
                }`
              : `relative w-full aspect-[16/9] rounded-2xl overflow-hidden border bg-stone-900 select-none touch-none ${
                  selectedElement === 'background'
                    ? 'border-amber-400 ring-2 ring-amber-300/60'
                    : 'border-stone-200'
                }`
          }
        >
          {/* Scaled canonical stage matching public HeroCarouselSection 1:1 */}
          <div
            style={{
              width: canvasWidth,
              height: canvasHeight,
              transform: `scale(${previewScale})`,
              transformOrigin: 'top left',
            }}
            className="absolute top-0 left-0 overflow-hidden bg-stone-900"
          >
            <HeroSlideBackdrop
              slide={activeSlide}
              alt={`Slide ${activeSlideIndex + 1} preview`}
              viewport={isMobilePreview ? 'mobile' : 'desktop'}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/35 to-stone-950/20 pointer-events-none" />

            {/* Subtle Center Snap Guide Line */}
            {draggingTarget && snappedCenterX && (
              <div
                aria-hidden="true"
                className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-px border-l-2 border-dashed border-amber-300/80 z-30 pointer-events-none"
              />
            )}

            {/* Draggable, Resizable, Directly Editable Slide Text Overlay */}
            {showPreviewText && (
              <div
                role="group"
                tabIndex={disabled ? -1 : 0}
                aria-label="Draggable hero text"
                style={
                  {
                    ...centerAnchorStyle(activeTextPos),
                    width: `${activeTextWidth}%`,
                    '--hero-font-scale': isMobilePreview
                      ? String(activeMobileTextScale)
                      : '1',
                  } as CSSProperties
                }
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  if (isEditingText) return
                  handleDragStart('text', e)
                }}
                onPointerMove={handleDragMove}
                onPointerUp={handleDragEnd}
                onKeyDown={(e) => handleNudgeTarget('text', e)}
                className={`absolute z-20 rounded-xl border-2 border-dashed transition-colors focus:outline-none focus:ring-2 focus:ring-amber-300 ${
                  isEditingText
                    ? 'border-amber-300 bg-stone-950/30 select-text'
                    : draggingTarget === 'text' || resizingSide !== null
                      ? 'border-amber-300 bg-stone-950/35 cursor-grabbing'
                      : 'border-white/40 hover:border-amber-300/80 cursor-grab'
                }`}
              >
                {/* Floating Header Handle + Edit Icon */}
                <div className="absolute -top-9 left-0 flex items-center gap-1.5 whitespace-nowrap">
                  <div
                    onPointerDown={(e) =>
                      handleDragStart(
                        'text',
                        e,
                        e.currentTarget.parentElement?.parentElement,
                      )
                    }
                    onPointerMove={handleDragMove}
                    onPointerUp={handleDragEnd}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-stone-950/90 text-[12px] uppercase tracking-wider text-amber-200 cursor-grab active:cursor-grabbing shadow-md"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                    Slide Text ({Math.round(activeTextPos.x)}%,{' '}
                    {Math.round(activeTextPos.y)}%) · W{' '}
                    {Math.round(activeTextWidth)}%
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label="Edit slide text"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      openTextEditor()
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-semibold shadow-md transition cursor-pointer ${
                      selectedElement === 'text'
                        ? 'bg-amber-400 text-stone-950'
                        : 'bg-white text-stone-900 hover:bg-amber-200'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {selectedElement === 'text' ? 'Editing' : 'Edit'}
                  </button>
                </div>

                {/* Left Width Resize Handle */}
                <div
                  role="separator"
                  tabIndex={disabled ? -1 : 0}
                  aria-orientation="vertical"
                  aria-label="Resize hero text from left"
                  onPointerDown={(e) => handleResizeStart('left', e)}
                  onPointerMove={handleResizeMove}
                  onPointerUp={handleResizeEnd}
                  onKeyDown={(e) => handleKeyboardResize('left', e)}
                  className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-10 flex items-center justify-center cursor-ew-resize z-30 focus:outline-none focus:ring-2 focus:ring-amber-300 rounded-full"
                >
                  <span className="w-1.5 h-7 rounded-full bg-amber-300 border border-stone-900 shadow-sm" />
                </div>

                {/* Right Width Resize Handle */}
                <div
                  role="separator"
                  tabIndex={disabled ? -1 : 0}
                  aria-orientation="vertical"
                  aria-label="Resize hero text from right"
                  onPointerDown={(e) => handleResizeStart('right', e)}
                  onPointerMove={handleResizeMove}
                  onPointerUp={handleResizeEnd}
                  onKeyDown={(e) => handleKeyboardResize('right', e)}
                  className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-10 flex items-center justify-center cursor-ew-resize z-30 focus:outline-none focus:ring-2 focus:ring-amber-300 rounded-full"
                >
                  <span className="w-1.5 h-7 rounded-full bg-amber-300 border border-stone-900 shadow-sm" />
                </div>

                {/* Direct On-Canvas Text Surface */}
                {isEditingText ? (
                  <div
                    key={activeSlide.id}
                    ref={textEditorRef}
                    contentEditable={!disabled}
                    suppressContentEditableWarning
                    role="textbox"
                    aria-multiline="true"
                    aria-label="Hero slide text editor"
                    onPointerDown={(e) => e.stopPropagation()}
                    onInput={() => emitInlineTextHtml(false)}
                    onBlur={() => {
                      saveCurrentSelection()
                      emitInlineTextHtml(false)
                    }}
                    onMouseUp={saveCurrentSelection}
                    onKeyUp={saveCurrentSelection}
                    className="min-h-[56px] px-2 py-1 text-[#FAF8F4] drop-shadow-xs leading-tight outline-none cursor-text [&_p]:mb-2 [&_p:last-child]:mb-0 [&_div]:mb-2 [&_div:last-child]:mb-0"
                  />
                ) : hasTextContent ? (
                  <div
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      openTextEditor()
                    }}
                    className="px-2 py-1 text-[#FAF8F4] pointer-events-none"
                  >
                    <HeroRichTextContent
                      html={activeSlide.contentHtml}
                      className="drop-shadow-xs"
                    />
                  </div>
                ) : (
                  <div className="px-4 py-3 text-center text-base text-white/75 italic pointer-events-none">
                    Click Edit to type hero headline or subtitle...
                  </div>
                )}
              </div>
            )}

            {/* Draggable Explore Rooms CTA Overlay */}
            {showPreviewCta && (
              <div
                role="group"
                tabIndex={disabled ? -1 : 0}
                aria-label="Draggable Explore Rooms button"
                style={centerAnchorStyle(activeCtaPos)}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => handleDragStart('cta', e)}
                onPointerMove={handleDragMove}
                onPointerUp={handleDragEnd}
                onKeyDown={(e) => handleNudgeTarget('cta', e)}
                className={`absolute z-20 rounded-full border-2 border-dashed cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-amber-300 ${
                  selectedElement === 'cta' || draggingTarget === 'cta'
                    ? 'border-amber-300 bg-stone-950/40'
                    : 'border-white/40 hover:border-amber-300/80'
                }`}
              >
                <div className="absolute -top-9 left-1/2 -translate-x-1/2 flex items-center gap-1.5 whitespace-nowrap">
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-stone-950/90 text-[12px] uppercase tracking-wider text-amber-200 pointer-events-none shadow-md">
                    <GripVertical className="w-3.5 h-3.5" />
                    CTA ({Math.round(activeCtaPos.x)}%,{' '}
                    {Math.round(activeCtaPos.y)}%)
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label="Edit Explore Rooms button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedElement('cta')
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-semibold shadow-md transition cursor-pointer ${
                      selectedElement === 'cta'
                        ? 'bg-amber-400 text-stone-950'
                        : 'bg-white text-stone-900 hover:bg-amber-200'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                </div>
                <div
                  className={`inline-flex items-center rounded-full uppercase tracking-[0.18em] font-semibold shadow-lg whitespace-nowrap pointer-events-none ${
                    ctaLabel.trim()
                      ? 'bg-[#FAF8F4] text-stone-900'
                      : 'bg-[#FAF8F4]/75 text-stone-500 italic'
                  } ${
                    isMobilePreview
                      ? 'gap-2 px-5 py-2.5 text-[11px]'
                      : 'gap-2.5 px-6 py-3 text-xs'
                  }`}
                >
                  {ctaLabel.trim() || 'Set Button Label...'}
                  <ArrowRight
                    className={isMobilePreview ? 'w-3.5 h-3.5' : 'w-4 h-4'}
                  />
                </div>
              </div>
            )}

            {/* Draggable Check-in / Check-out Bar Overlay */}
            {config.showBookingBar && (
              <div
                role="group"
                tabIndex={disabled ? -1 : 0}
                aria-label="Draggable check-in and check-out section"
                style={centerAnchorStyle(activeBookingPos)}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => handleDragStart('bookingBar', e)}
                onPointerMove={handleDragMove}
                onPointerUp={handleDragEnd}
                onKeyDown={(e) => handleNudgeTarget('bookingBar', e)}
                className={`absolute z-10 ${
                  isMobilePreview ? 'w-[92%]' : 'w-[88%] max-w-5xl'
                } rounded-2xl border-2 border-dashed cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-amber-300 ${
                  selectedElement === 'bookingBar' ||
                  draggingTarget === 'bookingBar'
                    ? 'border-amber-400'
                    : 'border-white/40 hover:border-amber-300/80'
                }`}
              >
                <div className="absolute -top-9 left-0 flex items-center gap-1.5 whitespace-nowrap">
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-stone-950/90 text-[12px] uppercase tracking-wider text-amber-200 pointer-events-none shadow-md">
                    <GripVertical className="w-3.5 h-3.5" />
                    Booking Bar ({Math.round(activeBookingPos.x)}%,{' '}
                    {Math.round(activeBookingPos.y)}%)
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label="Edit check-in and check-out bar"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedElement('bookingBar')
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-semibold shadow-md transition cursor-pointer ${
                      selectedElement === 'bookingBar'
                        ? 'bg-amber-400 text-stone-950'
                        : 'bg-white text-stone-900 hover:bg-amber-200'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                </div>

                <div
                  className={`bg-[#FAF8F4]/95 backdrop-blur-md rounded-2xl shadow-2xl border border-stone-200/60 grid items-end pointer-events-none ${
                    isMobilePreview
                      ? 'p-3 grid-cols-2 gap-2'
                      : 'p-5 grid-cols-4 gap-3'
                  }`}
                >
                  <div>
                    <div
                      className={`flex items-center gap-1 uppercase text-stone-500 font-semibold ${
                        isMobilePreview
                          ? 'text-[10px] tracking-[0.16em] mb-1'
                          : 'text-[11px] tracking-[0.18em] mb-1.5'
                      }`}
                    >
                      <Calendar
                        className={isMobilePreview ? 'w-3 h-3' : 'w-3.5 h-3.5'}
                      />
                      Check-in
                    </div>
                    <div
                      className={`rounded-xl border border-stone-200 bg-white text-stone-400 ${
                        isMobilePreview
                          ? 'px-2.5 py-2 text-xs'
                          : 'px-3 py-2.5 text-sm'
                      }`}
                    >
                      dd/mm/yyyy
                    </div>
                  </div>
                  <div>
                    <div
                      className={`flex items-center gap-1 uppercase text-stone-500 font-semibold ${
                        isMobilePreview
                          ? 'text-[10px] tracking-[0.16em] mb-1'
                          : 'text-[11px] tracking-[0.18em] mb-1.5'
                      }`}
                    >
                      <Calendar
                        className={isMobilePreview ? 'w-3 h-3' : 'w-3.5 h-3.5'}
                      />
                      Check-out
                    </div>
                    <div
                      className={`rounded-xl border border-stone-200 bg-white text-stone-400 ${
                        isMobilePreview
                          ? 'px-2.5 py-2 text-xs'
                          : 'px-3 py-2.5 text-sm'
                      }`}
                    >
                      dd/mm/yyyy
                    </div>
                  </div>
                  <div>
                    <div
                      className={`flex items-center gap-1 uppercase text-stone-500 font-semibold ${
                        isMobilePreview
                          ? 'text-[10px] tracking-[0.16em] mb-1'
                          : 'text-[11px] tracking-[0.18em] mb-1.5'
                      }`}
                    >
                      <Users
                        className={isMobilePreview ? 'w-3 h-3' : 'w-3.5 h-3.5'}
                      />
                      Guests
                    </div>
                    <div
                      className={`rounded-xl border border-stone-200 bg-white text-stone-800 ${
                        isMobilePreview
                          ? 'px-2.5 py-2 text-xs'
                          : 'px-3 py-2.5 text-sm'
                      }`}
                    >
                      2 Guests
                    </div>
                  </div>
                  <div
                    className={`w-full rounded-xl bg-stone-900 text-[#FAF8F4] uppercase font-semibold text-center whitespace-nowrap ${
                      isMobilePreview
                        ? 'py-2.5 px-3 text-[10px] tracking-[0.14em]'
                        : 'py-3 px-5 text-xs tracking-[0.18em]'
                    }`}
                  >
                    Check Availability
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Unscaled Top-Right Floating Edit Background Trigger (stays clear of left-aligned Slide Text handle) */}
          <button
            type="button"
            disabled={disabled}
            aria-label="Edit slide background"
            onClick={(e) => {
              e.stopPropagation()
              setSelectedElement((prev) =>
                prev === 'background' ? null : 'background',
              )
            }}
            className={`absolute top-2.5 right-2.5 z-30 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold shadow-lg backdrop-blur-md border transition cursor-pointer disabled:opacity-50 ${
              selectedElement === 'background'
                ? 'bg-amber-400 text-stone-950 border-amber-300'
                : 'bg-stone-950/75 text-white border-white/20 hover:bg-stone-950/90'
            }`}
          >
            {isUploadingActive ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : activeSlide.mediaType === 'video' ? (
              <Film className="w-3.5 h-3.5" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5" />
            )}
            <Pencil className="w-3 h-3" />
            <span>
              {isUploadingActive
                ? 'Uploading...'
                : activeSlide.mediaType === 'video'
                  ? 'Edit Video'
                  : 'Edit Background'}
            </span>
            {bgBadgeSummary && (
              <span className="px-1.5 py-0.5 rounded-md bg-black/20 text-[10px]">
                {bgBadgeSummary}
              </span>
            )}
          </button>

          {/* Unscaled Preview Slide Switcher Arrows */}
          {config.slides.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Preview previous slide"
                onClick={(e) => {
                  e.stopPropagation()
                  const prevIdx =
                    (activeSlideIndex - 1 + config.slides.length) %
                    config.slides.length
                  selectSlide(config.slides[prevIdx].id)
                }}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 z-30 p-1.5 rounded-full bg-stone-950/60 text-white hover:bg-stone-950/85 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Preview next slide"
                onClick={(e) => {
                  e.stopPropagation()
                  const nextIdx = (activeSlideIndex + 1) % config.slides.length
                  selectSlide(config.slides[nextIdx].id)
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 z-30 p-1.5 rounded-full bg-stone-950/60 text-white hover:bg-stone-950/85 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* 5. Compact Visibility & Carousel Controls Strip (easy way to unhide elements & set autoplay) */}
      <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={activeSlide.showText}
            onClick={() =>
              updateSlide(
                activeSlide.id,
                { showText: !activeSlide.showText },
                { commit: true },
              )
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              activeSlide.showText
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-stone-200 bg-white text-stone-500 hover:bg-stone-100'
            }`}
          >
            {activeSlide.showText ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            Slide {activeSlideIndex + 1} Text
          </button>

          <button
            type="button"
            disabled={disabled}
            aria-pressed={config.showCta}
            onClick={() =>
              onChange(
                (prev) => ({ ...prev, showCta: !prev.showCta }),
                { commit: true },
              )
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              config.showCta
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-stone-200 bg-white text-stone-500 hover:bg-stone-100'
            }`}
          >
            {config.showCta ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            Explore Rooms Button
          </button>

          <button
            type="button"
            disabled={disabled}
            aria-pressed={config.showBookingBar}
            onClick={() =>
              onChange(
                (prev) => ({
                  ...prev,
                  showBookingBar: !prev.showBookingBar,
                }),
                { commit: true },
              )
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              config.showBookingBar
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-stone-200 bg-white text-stone-500 hover:bg-stone-100'
            }`}
          >
            {config.showBookingBar ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            Check-in / Check-out Bar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-xs text-stone-700 cursor-pointer">
            <input
              id="hero-autoplay"
              type="checkbox"
              disabled={disabled}
              checked={config.autoplay}
              onChange={(e) =>
                onChange(
                  (prev) => ({ ...prev, autoplay: e.target.checked }),
                  { commit: true },
                )
              }
              className="rounded border-stone-300"
            />
            <span>Auto-rotate</span>
          </label>

          <select
            id="hero-interval"
            aria-label="Slide Speed"
            disabled={disabled}
            value={config.intervalMs}
            onChange={(e) =>
              onChange(
                (prev) => ({
                  ...prev,
                  intervalMs: Number(e.target.value),
                }),
                { commit: true },
              )
            }
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none"
          >
            <option value={4000}>4s / slide</option>
            <option value={6000}>6s / slide</option>
            <option value={8000}>8s / slide</option>
            <option value={10000}>10s / slide</option>
          </select>
        </div>
      </div>
    </div>
  )
}
