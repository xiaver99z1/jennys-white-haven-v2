import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from '@tanstack/react-router'
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  ExternalLink,
  ImagePlus,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react'
import {
  CMS_SECTION_META,
  MAX_HOME_FEATURED_GALLERY_PHOTOS,
  parseAboutConfig,
  parseCmsAmenities,
  parseFeaturedGalleryFlags,
  parseHeroConfig,
  parseImageCaptions,
  parseTouristSpots,
  serializeAboutConfig,
  serializeCmsAmenities,
  serializeFeaturedGalleryFlags,
  serializeHeroConfig,
  serializeImageCaptions,
  serializeTouristSpots,
  splitAboutParagraphs,
} from '#/lib/constants/cms'
import { uploadCompressedCmsImage } from '#/lib/cms-upload'
import { useAllowedCmsSections } from '#/lib/admin-access'
import { formatShortDate, getErrorMessage } from '#/lib/formatters'
import { getCmsUploadPreset } from '#/lib/image-compress'
import { useUndoHistory } from '#/lib/use-undo-history'
import type { SetHistoryOptions } from '#/lib/use-undo-history'
import { resetCmsSection, upsertCmsSection } from '#/server/cms-actions'
import { ConfirmModal } from '#/components/common/ConfirmModal'
import { AboutSectionEditor } from '#/components/admin/settings/AboutSectionEditor'
import { BrandLogosEditor } from '#/components/admin/settings/BrandLogosEditor'
import { CmsAmenitiesEditor } from '#/components/admin/settings/CmsAmenitiesEditor'
import { HeroCarouselEditor } from '#/components/admin/settings/HeroCarouselEditor'
import { TouristSpotsEditor } from '#/components/admin/settings/TouristSpotsEditor'
import type {
  CmsSectionData,
  CmsSectionKey,
  CmsSettingsDeepLinkSearch,
  RoomAmenityCopyOption,
} from '#/types'

interface CmsSettingsProps {
  initialSections: CmsSectionData[]
  availableRooms?: RoomAmenityCopyOption[]
  initialTarget?: CmsSettingsDeepLinkSearch
}

interface CmsSectionDraft {
  title: string
  subtitle: string
  body: string
  ctaLabel: string
  ctaHref: string
  images: string[]
  metadata: Record<string, string>
  isPublished: boolean
}

function buildSectionDraft(section?: CmsSectionData): CmsSectionDraft {
  if (!section) {
    return {
      title: '',
      subtitle: '',
      body: '',
      ctaLabel: '',
      ctaHref: '',
      images: [],
      metadata: {},
      isPublished: true,
    }
  }
  let cleanMetadata = section.metadata
  if (section.key !== 'gallery' && 'imageCaptionsJson' in section.metadata) {
    const { imageCaptionsJson: _unused, ...restMeta } = section.metadata
    cleanMetadata = restMeta
  }
  return {
    title: section.title,
    subtitle: section.subtitle,
    body: section.body,
    ctaLabel: section.ctaLabel,
    ctaHref: section.ctaHref,
    images:
      section.key === 'gallery'
        ? [...section.images]
        : section.images.slice(0, 1),
    metadata: { ...cleanMetadata },
    isPublished: section.isPublished,
  }
}

function isCmsDraftEqual(a: CmsSectionDraft, b: CmsSectionDraft): boolean {
  if (
    a.title !== b.title ||
    a.subtitle !== b.subtitle ||
    a.body !== b.body ||
    a.ctaLabel !== b.ctaLabel ||
    a.ctaHref !== b.ctaHref ||
    a.isPublished !== b.isPublished ||
    a.images.length !== b.images.length
  ) {
    return false
  }
  for (let i = 0; i < a.images.length; i += 1) {
    if (a.images[i] !== b.images[i]) return false
  }
  const aKeys = Object.keys(a.metadata)
  const bKeys = Object.keys(b.metadata)
  if (aKeys.length !== bKeys.length) return false
  for (const key of aKeys) {
    if (a.metadata[key] !== b.metadata[key]) return false
  }
  return true
}

export function CmsSettings({
  initialSections,
  availableRooms = [],
  initialTarget,
}: CmsSettingsProps) {
  const router = useRouter()
  const uploadInputRef = useRef<HTMLInputElement>(null)
  const formContainerRef = useRef<HTMLFormElement>(null)
  const lastDeepLinkKeyRef = useRef<string | null>(null)
  const scrollTimerRef = useRef<number | null>(null)
  const clearHighlightTimerRef = useRef<number | null>(null)
  const allowedSectionKeys = useAllowedCmsSections()
  const [sections, setSections] = useState<CmsSectionData[]>(initialSections)
  const visibleSections = useMemo(
    () =>
      sections.filter((section) => allowedSectionKeys.includes(section.key)),
    [allowedSectionKeys, sections],
  )
  const requestedSection =
    initialTarget?.section &&
    visibleSections.some((s) => s.key === initialTarget.section)
      ? initialTarget.section
      : undefined
  const [activeKey, setActiveKey] = useState<CmsSectionKey>(
    requestedSection ??
      visibleSections.at(0)?.key ??
      initialSections.at(0)?.key ??
      'hero',
  )
  const [highlightedTarget, setHighlightedTarget] = useState<string | null>(
    null,
  )
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)

  const current =
    visibleSections.find((s) => s.key === activeKey) ?? visibleSections.at(0)

  const [savedBaselineDraft, setSavedBaselineDraft] = useState<CmsSectionDraft>(
    () => buildSectionDraft(current),
  )

  const {
    present: draft,
    canUndo,
    canRedo,
    undoCount,
    set: setDraft,
    undo,
    redo,
    reset: resetDraftHistory,
  } = useUndoHistory<CmsSectionDraft>(() => buildSectionDraft(current), {
    maxHistory: 50,
    coalesceMs: 650,
    isEqual: isCmsDraftEqual,
  })

  const hasUnsavedChanges = !isCmsDraftEqual(draft, savedBaselineDraft)

  const {
    title,
    subtitle,
    body,
    ctaLabel,
    ctaHref,
    images,
    metadata,
    isPublished,
  } = draft

  function setTitle(value: string) {
    setDraft((prev) => ({ ...prev, title: value }), { mergeKey: 'title' })
  }
  function setSubtitle(value: string) {
    setDraft((prev) => ({ ...prev, subtitle: value }), { mergeKey: 'subtitle' })
  }
  function setBody(value: string) {
    setDraft((prev) => ({ ...prev, body: value }), { mergeKey: 'body' })
  }
  function setCtaLabel(value: string) {
    setDraft((prev) => ({ ...prev, ctaLabel: value }), { mergeKey: 'ctaLabel' })
  }
  function setCtaHref(value: string) {
    setDraft((prev) => ({ ...prev, ctaHref: value }), { mergeKey: 'ctaHref' })
  }
  function setIsPublished(value: boolean) {
    setDraft((prev) => ({ ...prev, isPublished: value }), { commit: true })
  }
  function setImages(
    updater: string[] | ((prev: string[]) => string[]),
    options?: SetHistoryOptions,
  ) {
    setDraft(
      (prev) => ({
        ...prev,
        images: typeof updater === 'function' ? updater(prev.images) : updater,
      }),
      options ?? { commit: true },
    )
  }
  function setMetadata(
    updater:
      | Record<string, string>
      | ((prev: Record<string, string>) => Record<string, string>),
    options?: SetHistoryOptions,
  ) {
    setDraft(
      (prev) => ({
        ...prev,
        metadata:
          typeof updater === 'function' ? updater(prev.metadata) : updater,
      }),
      options,
    )
  }

  const [newImageUrl, setNewImageUrl] = useState('')
  const [sectionUploadCount, setSectionUploadCount] = useState(0)
  const [isSpotUploading, setIsSpotUploading] = useState(false)
  const [isHeroUploading, setIsHeroUploading] = useState(false)
  const [isAboutUploading, setIsAboutUploading] = useState(false)
  const isUploading =
    sectionUploadCount > 0 ||
    isSpotUploading ||
    isHeroUploading ||
    isAboutUploading
  const [isSaving, setIsSaving] = useState(false)
  const [isResetting, setIsResetting] = useState(false)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    if (current && current.key !== activeKey) {
      loadSectionIntoForm(current)
    }
  }, [current?.key])

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current)
      }
      if (clearHighlightTimerRef.current !== null) {
        window.clearTimeout(clearHighlightTimerRef.current)
      }
    }
  }, [])

  const targetSectionParam = initialTarget?.section
  const targetFocusParam = initialTarget?.focus
  const targetItemParam = initialTarget?.item
  const targetSlideParam = initialTarget?.slide
  const targetImageParam = initialTarget?.image

  // Deep-link sync: auto-select requested section, scroll smoothly to the target block, and apply fade-in/out highlight
  useEffect(() => {
    if (!targetSectionParam) return
    const targetSection = visibleSections.find(
      (s) => s.key === targetSectionParam,
    )
    if (!targetSection) return

    const deepLinkKey = JSON.stringify({
      section: targetSectionParam,
      focus: targetFocusParam ?? null,
      item: targetItemParam ?? null,
      slide: targetSlideParam ?? null,
      image: targetImageParam ?? null,
    })
    if (lastDeepLinkKeyRef.current === deepLinkKey) return
    lastDeepLinkKeyRef.current = deepLinkKey

    if (activeKey !== targetSection.key) {
      loadSectionIntoForm(targetSection)
    }

    // Explore item deep-links are expanded, scrolled, and highlighted inside TouristSpotsEditor
    if (targetSection.key === 'explore' && targetItemParam) {
      return
    }

    const resolveBlockTarget = (): string => {
      if (
        targetSection.key === 'gallery' &&
        typeof targetImageParam === 'number'
      ) {
        return `gallery-image-${targetImageParam}`
      }
      if (targetSection.key === 'hero') return 'hero'
      if (targetSection.key === 'branding') return 'logos'
      if (targetSection.key === 'about') return 'editorial'
      if (targetFocusParam) return targetFocusParam
      return 'header'
    }

    const blockKey = resolveBlockTarget()
    setHighlightedTarget(blockKey)

    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current)
    }
    if (clearHighlightTimerRef.current !== null) {
      window.clearTimeout(clearHighlightTimerRef.current)
    }

    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null
      const root = formContainerRef.current ?? document
      const el =
        root.querySelector<HTMLElement>(`[data-cms-target="${blockKey}"]`) ??
        root.querySelector<HTMLElement>('[data-cms-target]')
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 120)

    clearHighlightTimerRef.current = window.setTimeout(() => {
      clearHighlightTimerRef.current = null
      setHighlightedTarget((curr) => (curr === blockKey ? null : curr))
    }, 3000)
  }, [
    targetSectionParam,
    targetFocusParam,
    targetItemParam,
    targetSlideParam,
    targetImageParam,
    visibleSections,
    activeKey,
  ])

  // Global Ctrl/Cmd+Z (Undo) & Ctrl/Cmd+Shift+Z / Ctrl+Y (Redo) outside text inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isSaving || isResetting || isUploading) return
      const isMod = e.ctrlKey || e.metaKey
      if (!isMod) return

      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        if (!canUndo) return
        e.preventDefault()
        undo()
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (!canRedo) return
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canUndo, canRedo, isSaving, isResetting, isUploading, undo, redo])

  function loadSectionIntoForm(section: CmsSectionData) {
    setActiveKey(section.key)
    const nextDraft = buildSectionDraft(section)
    setSavedBaselineDraft(nextDraft)
    resetDraftHistory(nextDraft)
    setNewImageUrl('')
    setError(null)
    setSuccessMsg(null)
  }

  function handleSelectSection(key: CmsSectionKey) {
    const found = sections.find((s) => s.key === key)
    if (found) loadSectionIntoForm(found)
  }

  async function handleImageUpload(
    file: File | undefined,
    replaceIndex?: number,
    options?: { skipClearError?: boolean },
  ): Promise<string | null> {
    if (!file || !current) return null
    if (!file.type.startsWith('image/')) {
      const msg = `Skipped "${file.name}": please select a valid image file (JPG, PNG, WEBP, GIF).`
      if (!options?.skipClearError) setError(msg)
      return msg
    }
    setSectionUploadCount((c) => c + 1)
    if (!options?.skipClearError) {
      setError(null)
    }
    try {
      const isMultiImageSection = current.key === 'gallery'
      const targetIndex =
        replaceIndex ??
        (!isMultiImageSection && images.length > 0 ? 0 : undefined)
      const oldImageUrl =
        targetIndex !== undefined ? images.at(targetIndex) : undefined

      const url = await uploadCompressedCmsImage(
        file,
        getCmsUploadPreset(current.key),
      )
      if (!isMultiImageSection) {
        setImages([url])
      } else if (targetIndex !== undefined) {
        setImages((prev) => {
          if (oldImageUrl) {
            const currentIdx = prev.indexOf(oldImageUrl)
            if (currentIdx !== -1) {
              return prev.map((item, idx) => (idx === currentIdx ? url : item))
            }
            // Original image was removed before upload completed: append safely instead of overwriting another image
            return prev.includes(url) ? prev : [...prev, url]
          }
          return prev.map((item, idx) => (idx === targetIndex ? url : item))
        })
      } else {
        setImages((prev) => (prev.includes(url) ? prev : [...prev, url]))
      }
      return null
    } catch (err) {
      const msg = getErrorMessage(err, `Failed to upload "${file.name}".`)
      if (!options?.skipClearError) setError(msg)
      return msg
    } finally {
      setSectionUploadCount((c) => Math.max(0, c - 1))
    }
  }

  async function handleMultipleImagesUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return
    const files = Array.from(fileList)
    setError(null)
    const batchErrors: string[] = []
    for (const file of files) {
      const errMsg = await handleImageUpload(file, undefined, {
        skipClearError: true,
      })
      if (errMsg) batchErrors.push(errMsg)
    }
    if (batchErrors.length > 0) {
      setError(batchErrors.join(' '))
    }
  }

  function handleUpdateImageCaption(index: number, caption: string) {
    setMetadata(
      (prev) => {
        const existing = parseImageCaptions(prev.imageCaptionsJson)
        const next = Array.from(
          { length: Math.max(images.length, index + 1) },
          (_, i) => (i === index ? caption : (existing[i] ?? '')),
        )
        return {
          ...prev,
          imageCaptionsJson: serializeImageCaptions(next),
        }
      },
      { mergeKey: `caption-${index}` },
    )
  }

  function handleToggleHomeFeaturedImage(index: number) {
    setMetadata(
      (prev) => {
        const existing = parseFeaturedGalleryFlags(prev.featuredHomeFlagsJson)
        const currentlyFeatured = existing[index] === true
        const currentSelectedCount = existing.filter(Boolean).length
        if (
          !currentlyFeatured &&
          currentSelectedCount >= MAX_HOME_FEATURED_GALLERY_PHOTOS
        ) {
          setError(
            `You can select up to ${MAX_HOME_FEATURED_GALLERY_PHOTOS} photos for the Home Sanctuary Top 6 grid. Unpin one first to select another.`,
          )
          return prev
        }
        setError(null)
        const next = Array.from(
          { length: Math.max(images.length, index + 1) },
          (_, i) => (i === index ? !currentlyFeatured : existing[i] === true),
        )
        return {
          ...prev,
          featuredHomeFlagsJson: serializeFeaturedGalleryFlags(next),
        }
      },
      { commit: true },
    )
  }

  function handleAddImageUrl() {
    const trimmed = newImageUrl.trim()
    if (!trimmed) return
    if (trimmed.toLowerCase().startsWith('data:')) {
      setError(
        'Base64 data URLs cannot be stored in PostgreSQL. Please upload the image file or paste an HTTP/CDN URL.',
      )
      return
    }
    if (current?.key !== 'gallery') {
      setImages([trimmed])
    } else {
      setImages((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]))
    }
    setNewImageUrl('')
  }

  function handleRemoveImage(index: number) {
    setDraft(
      (prev) => {
        const nextImages = prev.images.filter((_, i) => i !== index)
        const existingCaptions = parseImageCaptions(
          prev.metadata.imageCaptionsJson,
        )
        const existingFlags = parseFeaturedGalleryFlags(
          prev.metadata.featuredHomeFlagsJson,
        )
        const nextMeta = { ...prev.metadata }
        if (existingCaptions.length > 0) {
          nextMeta.imageCaptionsJson = serializeImageCaptions(
            existingCaptions.filter((_, i) => i !== index),
          )
        }
        if (existingFlags.length > 0) {
          nextMeta.featuredHomeFlagsJson = serializeFeaturedGalleryFlags(
            existingFlags.filter((_, i) => i !== index),
          )
        }
        return {
          ...prev,
          images: nextImages,
          metadata: nextMeta,
        }
      },
      { commit: true },
    )
  }

  function handleMoveImage(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= images.length) return
    setDraft(
      (prev) => {
        const nextImages = [...prev.images]
        const [item] = nextImages.splice(index, 1)
        nextImages.splice(target, 0, item)

        const existingCaptions = parseImageCaptions(
          prev.metadata.imageCaptionsJson,
        )
        const existingFlags = parseFeaturedGalleryFlags(
          prev.metadata.featuredHomeFlagsJson,
        )
        const nextMeta = { ...prev.metadata }
        if (existingCaptions.length > 0) {
          const padded = Array.from(
            { length: prev.images.length },
            (_, i) => existingCaptions[i] ?? '',
          )
          const [captionItem] = padded.splice(index, 1)
          padded.splice(target, 0, captionItem)
          nextMeta.imageCaptionsJson = serializeImageCaptions(padded)
        }
        if (existingFlags.length > 0) {
          const paddedFlags = Array.from(
            { length: prev.images.length },
            (_, i) => existingFlags[i] === true,
          )
          const [flagItem] = paddedFlags.splice(index, 1)
          paddedFlags.splice(target, 0, flagItem)
          nextMeta.featuredHomeFlagsJson =
            serializeFeaturedGalleryFlags(paddedFlags)
        }
        return {
          ...prev,
          images: nextImages,
          metadata: nextMeta,
        }
      },
      { commit: true },
    )
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!current) return
    if (current.key === 'explore') {
      const draftSpots = parseTouristSpots(metadata.spotsJson, {
        preserveDrafts: true,
      })
      if (draftSpots.some((spot) => !spot.name.trim())) {
        setError('Every tourist spot must have a destination name.')
        return
      }
    }
    setIsSaving(true)
    setError(null)
    setSuccessMsg(null)
    try {
      const res = await upsertCmsSection({
        data: {
          key: current.key,
          title,
          subtitle,
          body,
          ctaLabel,
          ctaHref,
          images,
          metadata,
          isPublished,
        },
      })
      setSections((prev) =>
        prev.map((s) => (s.key === res.section.key ? res.section : s)),
      )
      loadSectionIntoForm(res.section)
      setSuccessMsg(`${CMS_SECTION_META[current.key].label} saved.`)
      if (current.key === 'branding') {
        window.dispatchEvent(new Event('brand-logos-updated'))
      }
      await router.invalidate()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save section.'))
    } finally {
      setIsSaving(false)
    }
  }

  async function handleResetConfirm() {
    if (!current || isUploading) return
    setIsResetting(true)
    setError(null)
    setSuccessMsg(null)
    try {
      const res = await resetCmsSection({ data: { key: current.key } })
      setSections((prev) =>
        prev.map((s) => (s.key === res.section.key ? res.section : s)),
      )
      loadSectionIntoForm(res.section)
      setConfirmResetOpen(false)
      setSuccessMsg(`${CMS_SECTION_META[current.key].label} reset to defaults.`)
      if (current.key === 'branding') {
        window.dispatchEvent(new Event('brand-logos-updated'))
      }
      await router.invalidate()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to reset section.'))
      setConfirmResetOpen(false)
    } finally {
      setIsResetting(false)
    }
  }

  const selectedCmsAmenities = useMemo(
    () => parseCmsAmenities(metadata.selectedAmenitiesJson),
    [metadata.selectedAmenitiesJson],
  )

  if (!current) {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-2">
        <h1 className="text-lg font-bold text-stone-900">
          Website Content &amp; Settings
        </h1>
        <p className="text-xs text-stone-500">
          No Website CMS sections are currently enabled for your role.
        </p>
      </div>
    )
  }

  const meta = CMS_SECTION_META[current.key]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 tracking-tight">
            Website Content &amp; Settings
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Manage copy, photography, and visibility for each section of the
            public resort website.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setIsSidebarOpen((prev) => !prev)}
            aria-expanded={isSidebarOpen}
            aria-controls="cms-sections-sidebar"
            title={
              isSidebarOpen ? 'Hide sections menu' : 'Show sections menu'
            }
            className="hidden lg:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition cursor-pointer"
          >
            {isSidebarOpen ? (
              <>
                <PanelLeftClose className="w-3.5 h-3.5" />
                <span>Hide Menu</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="w-3.5 h-3.5" />
                <span>Show Menu</span>
              </>
            )}
          </button>

          <a
            href={
              current.key === 'explore'
                ? '/explore'
                : current.key === 'gallery'
                  ? '/gallery'
                  : current.key === 'about'
                    ? '/about'
                    : '/'
            }
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {current.key === 'explore'
              ? 'Preview Explore Page'
              : current.key === 'gallery'
                ? 'Preview Gallery Page'
                : current.key === 'about'
                  ? 'Preview About Page'
                  : 'Preview Public Site'}
          </a>
        </div>
      </div>

      {/* Section Tabs + Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Responsive Section Selector: sticky horizontal pills on mobile, collapsible vertical list on desktop */}
        <aside
          id="cms-sections-sidebar"
          className={`sticky top-0 z-20 lg:top-6 ${
            isSidebarOpen ? 'lg:col-span-4' : 'lg:hidden'
          } bg-white/95 backdrop-blur-xs rounded-2xl border border-stone-200/80 shadow-sm p-2 sm:p-3 flex lg:flex-col gap-1.5 lg:gap-1 overflow-x-auto lg:overflow-visible`}
        >
          <div className="hidden lg:flex items-center justify-between px-3 py-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              Public Site Sections
            </span>
          </div>
          {visibleSections.map((section) => {
            const sectionMeta = CMS_SECTION_META[section.key]
            const isSelected = section.key === current.key
            return (
              <button
                key={section.key}
                type="button"
                disabled={isUploading || isSaving || isResetting}
                onClick={() => handleSelectSection(section.key)}
                className={`shrink-0 lg:shrink lg:w-full text-left px-3 py-2 lg:py-2.5 rounded-xl transition flex items-center justify-between gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {sectionMeta.label}
                  </div>
                  {section.key !== 'hero' && (
                    <div
                      className={`hidden lg:block text-[11px] truncate ${
                        isSelected ? 'text-stone-300' : 'text-stone-400'
                      }`}
                    >
                      {sectionMeta.showTitle !== false && section.title
                        ? section.title
                        : section.metadata.eyebrow || sectionMeta.description}
                    </div>
                  )}
                </div>
                <span
                  className={`hidden lg:inline-flex shrink-0 items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    section.isPublished
                      ? isSelected
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-emerald-50 text-emerald-700'
                      : isSelected
                        ? 'bg-stone-700 text-stone-300'
                        : 'bg-stone-100 text-stone-500'
                  }`}
                >
                  {section.isPublished ? (
                    <>
                      <Eye className="w-2.5 h-2.5" />
                      Live
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-2.5 h-2.5" />
                      Hidden
                    </>
                  )}
                </span>
              </button>
            )
          })}
        </aside>

        {/* Active Section Form */}
        <form
          ref={formContainerRef}
          onSubmit={handleSave}
          className={`${
            isSidebarOpen ? 'lg:col-span-8' : 'lg:col-span-12'
          } min-w-0 bg-white rounded-2xl border border-stone-200/80 shadow-xs p-4 sm:p-6`}
        >
          <fieldset
            disabled={isSaving || isResetting}
            className="min-w-0 space-y-6 disabled:opacity-80"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-stone-100">
              <div>
                <h2 className="text-lg font-bold text-stone-900">
                  {meta.label}
                </h2>
                <p className="text-xs text-stone-500">{meta.description}</p>
                {current.updatedAt && (
                  <p className="text-[11px] text-stone-400 mt-1">
                    Last updated {formatShortDate(current.updatedAt)}
                    {current.updatedByName
                      ? ` by ${current.updatedByName}`
                      : ''}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start">
                {hasUnsavedChanges && (
                  <span className="inline-flex items-center px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                    Unsaved draft
                  </span>
                )}

                <div
                  role="group"
                  aria-label="Form undo history"
                  className="inline-flex items-center rounded-xl border border-stone-200 bg-white p-0.5"
                >
                  <button
                    type="button"
                    disabled={!canUndo || isSaving || isResetting || isUploading}
                    onClick={undo}
                    aria-label="Undo change"
                    title="Undo last change (Ctrl+Z)"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-stone-700 hover:bg-stone-100 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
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
                    disabled={!canRedo || isSaving || isResetting || isUploading}
                    onClick={redo}
                    aria-label="Redo change"
                    title="Redo change (Ctrl+Shift+Z)"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-stone-700 hover:bg-stone-100 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Redo</span>
                  </button>
                </div>

                {current.key !== 'branding' && (
                  <label className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPublished}
                      onChange={(e) => setIsPublished(e.target.checked)}
                      className="rounded border-stone-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    <span className="text-xs font-semibold text-stone-700">
                      Published on site
                    </span>
                  </label>
                )}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center gap-2"
              >
                <Check className="w-4 h-4 shrink-0" />
                {successMsg}
              </div>
            )}

            {/* Brand Logos Editor, Hero Carousel Visual Editor, or About Us Layout Editor */}
            {current.key === 'branding' ? (
              <div
                data-cms-target="logos"
                className={`rounded-2xl transition ${
                  highlightedTarget === 'logos'
                    ? 'animate-cms-highlight p-2 -m-2 border border-amber-400/70'
                    : ''
                }`}
              >
                <BrandLogosEditor
                  metadata={metadata}
                  disabled={isSaving || isResetting}
                  onChange={setMetadata}
                  onError={setError}
                  onUploadingChange={setIsHeroUploading}
                />
              </div>
            ) : current.key === 'about' ? (
              <div
                data-cms-target="editorial"
                className={`rounded-2xl transition ${
                  highlightedTarget === 'editorial'
                    ? 'animate-cms-highlight p-2 -m-2 border border-amber-400/70'
                    : ''
                }`}
              >
                <AboutSectionEditor
                  title={title}
                  subtitle={subtitle}
                  body={body}
                  ctaLabel={ctaLabel}
                  ctaHref={ctaHref}
                  imageUrl={images[0] ?? ''}
                  eyebrow={metadata.eyebrow || ''}
                  quote={metadata.quote || ''}
                  config={parseAboutConfig(metadata.aboutConfigJson, {
                    totalParagraphs: splitAboutParagraphs(body).length,
                    preserveDrafts: true,
                  })}
                  disabled={isSaving || isResetting}
                  onTitleChange={setTitle}
                  onSubtitleChange={setSubtitle}
                  onBodyChange={setBody}
                  onCtaLabelChange={setCtaLabel}
                  onCtaHrefChange={setCtaHref}
                  onImageChange={(url) => setImages(url ? [url] : [])}
                  onEyebrowChange={(val) =>
                    setMetadata((prev) => ({ ...prev, eyebrow: val }))
                  }
                  onQuoteChange={(val) =>
                    setMetadata((prev) => ({ ...prev, quote: val }))
                  }
                  onConfigChange={(updater) =>
                    setMetadata((prev) => {
                      const total = splitAboutParagraphs(body).length
                      const currentConfig = parseAboutConfig(
                        prev.aboutConfigJson,
                        {
                          totalParagraphs: total,
                          preserveDrafts: true,
                        },
                      )
                      return {
                        ...prev,
                        aboutConfigJson: serializeAboutConfig(
                          updater(currentConfig),
                        ),
                      }
                    })
                  }
                  onError={setError}
                  onUploadingChange={setIsAboutUploading}
                />
              </div>
            ) : current.key === 'hero' ? (
              <div
                data-cms-target="hero"
                className={`rounded-2xl transition ${
                  highlightedTarget === 'hero'
                    ? 'animate-cms-highlight p-2 -m-2 border border-amber-400/70'
                    : ''
                }`}
              >
                <HeroCarouselEditor
                  config={parseHeroConfig(metadata.heroConfigJson, {
                    title,
                    subtitle,
                    images,
                  })}
                  ctaLabel={ctaLabel}
                  ctaHref={ctaHref}
                  initialSlideIndex={
                    initialTarget?.section === 'hero'
                      ? initialTarget.slide
                      : undefined
                  }
                  disabled={isSaving || isResetting}
                  canUndo={canUndo && !isUploading}
                  canRedo={canRedo && !isUploading}
                  undoCount={undoCount}
                  onUndo={undo}
                  onRedo={redo}
                  onChange={(updater, historyOptions) =>
                    setMetadata(
                      (prev) => {
                        const nextConfig = updater(
                          parseHeroConfig(prev.heroConfigJson, {
                            title,
                            subtitle,
                            images,
                          }),
                        )
                        return {
                          ...prev,
                          heroConfigJson: serializeHeroConfig(nextConfig),
                        }
                      },
                      historyOptions ?? { mergeKey: 'hero-config' },
                    )
                  }
                  onCtaLabelChange={setCtaLabel}
                  onCtaHrefChange={setCtaHref}
                  onError={setError}
                  onUploadingChange={setIsHeroUploading}
                />
              </div>
            ) : (
              <>
                {/* Primary Content Fields (only render fields used on the client site for this section) */}
                {(meta.showTitle !== false ||
                  meta.showSubtitle !== false ||
                  meta.showBody !== false ||
                  meta.showCta !== false) && (
                  <div
                    data-cms-target="header"
                    className={`grid grid-cols-1 gap-4 rounded-2xl transition ${
                      highlightedTarget === 'header'
                        ? 'animate-cms-highlight p-3 -m-3 border border-amber-400/70'
                        : ''
                    }`}
                  >
                    {meta.showTitle !== false && (
                      <div>
                        <label
                          htmlFor="cms-title"
                          className="block text-xs font-semibold text-stone-700 mb-1.5"
                        >
                          Section Title
                        </label>
                        <input
                          id="cms-title"
                          type="text"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
                        />
                      </div>
                    )}

                    {meta.showSubtitle !== false && (
                      <div>
                        <label
                          htmlFor="cms-subtitle"
                          className="block text-xs font-semibold text-stone-700 mb-1.5"
                        >
                          Subtitle
                        </label>
                        <input
                          id="cms-subtitle"
                          type="text"
                          value={subtitle}
                          onChange={(e) => setSubtitle(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
                        />
                      </div>
                    )}

                    {meta.showBody !== false && (
                      <div>
                        <label
                          htmlFor="cms-body"
                          className="block text-xs font-semibold text-stone-700 mb-1.5"
                        >
                          Body Copy
                        </label>
                        <textarea
                          id="cms-body"
                          rows={4}
                          value={body}
                          onChange={(e) => setBody(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
                        />
                      </div>
                    )}

                    {meta.showCta !== false && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="cms-cta-label"
                            className="block text-xs font-semibold text-stone-700 mb-1.5"
                          >
                            Button / CTA Label
                          </label>
                          <input
                            id="cms-cta-label"
                            type="text"
                            value={ctaLabel}
                            onChange={(e) => setCtaLabel(e.target.value)}
                            placeholder="Explore Rooms"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="cms-cta-href"
                            className="block text-xs font-semibold text-stone-700 mb-1.5"
                          >
                            Button / CTA Link
                          </label>
                          <input
                            id="cms-cta-href"
                            type="text"
                            value={ctaHref}
                            onChange={(e) => setCtaHref(e.target.value)}
                            placeholder="/rooms"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Section-Specific Metadata Fields */}
                {meta.metadataFields.length > 0 && (
                  <div
                    data-cms-target="details"
                    className={`pt-4 border-t border-stone-100 space-y-4 rounded-2xl transition ${
                      highlightedTarget === 'details'
                        ? 'animate-cms-highlight p-3 -mx-3 border border-amber-400/70'
                        : ''
                    }`}
                  >
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                      Section Details
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {meta.metadataFields.map((field) => (
                        <div
                          key={field.key}
                          className={
                            field.key === 'items' ||
                            field.key === 'paymentInfo' ||
                            field.key === 'travelNote'
                              ? 'sm:col-span-2'
                              : ''
                          }
                        >
                          <label
                            htmlFor={`cms-meta-${field.key}`}
                            className="block text-xs font-semibold text-stone-700 mb-1.5"
                          >
                            {field.label}
                          </label>
                          <input
                            id={`cms-meta-${field.key}`}
                            type="text"
                            value={metadata[field.key] ?? ''}
                            placeholder={field.placeholder}
                            onChange={(e) =>
                              setMetadata(
                                (prev) => ({
                                  ...prev,
                                  [field.key]: e.target.value,
                                }),
                                { mergeKey: `meta-${field.key}` },
                              )
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Full Sanctuary Resort Amenities Selector (Amenities section) */}
                {current.key === 'amenities' && (
                  <div
                    data-cms-target="amenities"
                    className={`rounded-2xl transition ${
                      highlightedTarget === 'amenities'
                        ? 'animate-cms-highlight p-2 -m-2 border border-amber-400/70'
                        : ''
                    }`}
                  >
                    <CmsAmenitiesEditor
                      selectedAmenities={selectedCmsAmenities}
                      availableRooms={availableRooms}
                      disabled={isSaving || isResetting}
                      onChange={(nextAmenities) =>
                        setMetadata((prev) => ({
                          ...prev,
                          selectedAmenitiesJson:
                            serializeCmsAmenities(nextAmenities),
                        }))
                      }
                    />
                  </div>
                )}

                {/* Tourist Spots List Editor (Explore Camotes section) */}
                {current.key === 'explore' && (
                  <div
                    data-cms-target="spots"
                    className={`rounded-2xl transition ${
                      highlightedTarget === 'spots'
                        ? 'animate-cms-highlight p-2 -m-2 border border-amber-400/70'
                        : ''
                    }`}
                  >
                    <TouristSpotsEditor
                      spots={parseTouristSpots(metadata.spotsJson, {
                        preserveDrafts: true,
                      })}
                      focusSpotId={
                        initialTarget?.section === 'explore'
                          ? initialTarget.item
                          : undefined
                      }
                      disabled={isSaving || isResetting}
                      onChange={(updater) =>
                        setMetadata((prev) => ({
                          ...prev,
                          spotsJson: serializeTouristSpots(
                            updater(
                              parseTouristSpots(prev.spotsJson, {
                                preserveDrafts: true,
                              }),
                            ),
                          ),
                        }))
                      }
                      onError={setError}
                      onUploadingChange={setIsSpotUploading}
                    />
                  </div>
                )}

                {/* Images Manager (only for sections that display section/gallery images on the client site) */}
                {meta.showImages !== false && (
                  <div
                    data-cms-target="images"
                    className={`pt-4 border-t border-stone-100 space-y-4 rounded-2xl transition ${
                      highlightedTarget === 'images'
                        ? 'animate-cms-highlight p-3 -mx-3 border border-amber-400/70'
                        : ''
                    }`}
                  >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                        {current.key === 'gallery'
                          ? `Gallery Images (${images.length}) · Home Top 6 Selected (${parseFeaturedGalleryFlags(metadata.featuredHomeFlagsJson).filter(Boolean).length}/${MAX_HOME_FEATURED_GALLERY_PHOTOS})`
                          : 'Section Cover Image'}
                      </h3>
                      <p className="text-[11px] text-stone-400">
                        {current.key === 'gallery'
                          ? 'Upload gallery photos, add optional labels, and pin up to 6 photos to showcase in the Home Sanctuary section.'
                          : 'Upload a cover image for this section. Uploading a new photo replaces the existing cover image.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => uploadInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer transition self-start disabled:opacity-50"
                    >
                      {isUploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5" />
                      )}
                      {isUploading
                        ? 'Uploading...'
                        : current.key === 'gallery'
                          ? 'Upload Images'
                          : images.length > 0
                            ? 'Replace Image'
                            : 'Upload Image'}
                    </button>
                    <input
                      ref={uploadInputRef}
                      type="file"
                      accept="image/*"
                      multiple={current.key === 'gallery'}
                      tabIndex={-1}
                      className="hidden"
                      disabled={isUploading}
                      onChange={(e) => {
                        const files = e.target.files
                        if (current.key === 'gallery') {
                          void handleMultipleImagesUpload(files)
                        } else {
                          void handleImageUpload(files?.[0])
                        }
                        e.target.value = ''
                      }}
                    />
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="url"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder="https://... paste an image URL"
                      className="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      disabled={!newImageUrl.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700 transition disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {current.key === 'gallery' || images.length === 0
                        ? 'Add URL'
                        : 'Set URL'}
                    </button>
                  </div>

                  {images.length > 0 && (
                    <div
                      className={
                        current.key === 'gallery'
                          ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
                          : 'max-w-md'
                      }
                    >
                      {(current.key === 'gallery'
                        ? images
                        : images.slice(0, 1)
                      ).map((src, idx) => {
                        const captions = parseImageCaptions(
                          metadata.imageCaptionsJson,
                        )
                        const featuredFlags = parseFeaturedGalleryFlags(
                          metadata.featuredHomeFlagsJson,
                        )
                        const captionValue = captions[idx] ?? ''
                        const isHomeFeatured = featuredFlags[idx] === true
                        const isImageHighlighted =
                          current.key === 'gallery' &&
                          highlightedTarget === `gallery-image-${idx}`
                        return (
                          <div
                            key={`${src}-${idx}`}
                            data-cms-target={
                              current.key === 'gallery'
                                ? `gallery-image-${idx}`
                                : undefined
                            }
                            className={`group relative rounded-xl border overflow-hidden bg-stone-50 ${
                              isImageHighlighted
                                ? 'animate-cms-highlight border-amber-500 ring-2 ring-amber-500/60'
                                : current.key === 'gallery' && isHomeFeatured
                                  ? 'border-amber-500 ring-1 ring-amber-500/40'
                                  : 'border-stone-200'
                            }`}
                          >
                            <div className="relative">
                              <img
                                src={src}
                                alt={`${meta.label} ${idx + 1}`}
                                className="w-full h-36 object-cover"
                              />
                              <div className="absolute top-2 left-2 flex items-center gap-1.5">
                                {idx === 0 && current.key !== 'gallery' && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-stone-900/80 text-white">
                                    Cover Photo
                                  </span>
                                )}
                                {current.key === 'gallery' && isHomeFeatured && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-800 text-white shadow-xs">
                                    <Pin className="w-2.5 h-2.5" />
                                    Home Top 6
                                  </span>
                                )}
                              </div>
                              {current.key === 'gallery' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleHomeFeaturedImage(idx)
                                  }
                                  className={`absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold transition cursor-pointer shadow-xs ${
                                    isHomeFeatured
                                      ? 'bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200'
                                      : 'bg-stone-900/75 text-white hover:bg-stone-900'
                                  }`}
                                >
                                  <Pin className="w-2.5 h-2.5" />
                                  {isHomeFeatured
                                    ? 'Pinned to Home'
                                    : 'Pin to Home Top 6'}
                                </button>
                              )}
                            </div>
                            <div className="p-2.5 space-y-2 bg-white border-t border-stone-100">
                              {current.key === 'gallery' && (
                                <input
                                  type="text"
                                  value={captionValue}
                                  maxLength={80}
                                  onChange={(e) =>
                                    handleUpdateImageCaption(
                                      idx,
                                      e.target.value,
                                    )
                                  }
                                  placeholder={`Photo #${idx + 1} label (e.g. Living Room, Primary Bedroom)`}
                                  aria-label={`Caption for image ${idx + 1}`}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
                                />
                              )}
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] text-stone-400 truncate">
                                  #{idx + 1} · {src}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={isUploading}
                                    aria-label={`Replace image ${idx + 1}`}
                                    onClick={(e) => {
                                      const input = e.currentTarget
                                        .nextElementSibling as HTMLInputElement | null
                                      input?.click()
                                    }}
                                    className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-[10px] font-semibold text-stone-700 cursor-pointer transition disabled:opacity-50"
                                  >
                                    Replace
                                  </button>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    tabIndex={-1}
                                    className="hidden"
                                    disabled={isUploading}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0]
                                      e.target.value = ''
                                      void handleImageUpload(file, idx)
                                    }}
                                  />
                                  {current.key === 'gallery' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleMoveImage(idx, -1)
                                        }
                                        disabled={isUploading || idx === 0}
                                        aria-label={`Move image ${idx + 1} up`}
                                        className="p-1 rounded-lg hover:bg-stone-100 text-stone-500 disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleMoveImage(idx, 1)
                                        }
                                        disabled={
                                          isUploading ||
                                          idx === images.length - 1
                                        }
                                        aria-label={`Move image ${idx + 1} down`}
                                        className="p-1 rounded-lg hover:bg-stone-100 text-stone-500 disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowDown className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    disabled={isUploading}
                                    onClick={() => handleRemoveImage(idx)}
                                    aria-label={`Remove image ${idx + 1}`}
                                    className="p-1 rounded-lg hover:bg-rose-50 text-rose-600 disabled:opacity-30 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
                )}
              </>
            )}

            {/* Footer Actions */}
            <div className="pt-4 border-t border-stone-100 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                disabled={isSaving || isResetting || isUploading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50 transition cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Defaults
              </button>

              <button
                type="submit"
                disabled={isSaving || isUploading}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-xs font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </fieldset>
        </form>
      </div>

      <ConfirmModal
        isOpen={confirmResetOpen}
        title={`Reset ${meta.label}?`}
        description="This will remove custom edits for this section and restore the default copy and images."
        confirmText="Reset Section"
        variant="amber"
        isLoading={isResetting}
        onConfirm={handleResetConfirm}
        onClose={() => setConfirmResetOpen(false)}
      />
    </div>
  )
}
