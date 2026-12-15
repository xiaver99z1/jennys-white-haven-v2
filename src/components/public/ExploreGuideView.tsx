import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Images,
  MapPin,
  Sun,
  Ticket,
  X,
} from 'lucide-react'
import { getSpotImages, parseTouristSpots } from '#/lib/constants/cms'
import { useI18n } from '#/lib/i18n'
import { CamotesInteractiveMap } from '#/components/public/CamotesInteractiveMap'
import { CmsUnavailableSection } from '#/components/public/CmsUnavailableSection'
import {
  EditableCmsImageButton,
  EditableCmsText,
} from '#/components/public/InlineCmsEditable'
import { PublicEditTrigger } from '#/components/public/PublicEditTrigger'
import type {
  CmsSectionData,
  TouristSpotCategory,
  TouristSpotItem,
} from '#/types'

interface ExploreGuideViewProps {
  exploreSection?: CmsSectionData
  resortAddress?: string
}

export function ExploreGuideView({
  exploreSection,
  resortAddress,
}: ExploreGuideViewProps) {
  const { locale, t } = useI18n()
  const [selectedCategory, setSelectedCategory] = useState<
    'ALL' | TouristSpotCategory
  >('ALL')
  const [activeSpot, setActiveSpot] = useState<TouristSpotItem | null>(null)
  const [activePhotoIndex, setActivePhotoIndex] = useState(0)
  const [highlightedSpotId, setHighlightedSpotId] = useState<string | null>(
    null,
  )
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const spotCardRefs = useRef<Map<string, HTMLElement>>(new Map())
  const scrollTimerRef = useRef<number | null>(null)
  const clearHighlightTimerRef = useRef<number | null>(null)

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

  const handleSelectSpotFromMap = useCallback((spotId: string) => {
    setSelectedCategory('ALL')
    setHighlightedSpotId(null)

    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current)
    }
    if (clearHighlightTimerRef.current !== null) {
      window.clearTimeout(clearHighlightTimerRef.current)
    }

    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null
      const el = spotCardRefs.current.get(spotId)
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      setHighlightedSpotId(spotId)
    }, 60)

    clearHighlightTimerRef.current = window.setTimeout(() => {
      clearHighlightTimerRef.current = null
      setHighlightedSpotId((curr) => (curr === spotId ? null : curr))
    }, 3000)
  }, [])

  const handleCloseModal = useCallback(() => {
    setActiveSpot(null)
    const trigger = triggerRef.current
    triggerRef.current = null
    trigger?.focus()
  }, [])

  const isPublished = Boolean(exploreSection?.isPublished)
  const meta = exploreSection?.metadata ?? {}
  const spots = useMemo(
    () => (isPublished ? parseTouristSpots(meta.spotsJson) : []),
    [isPublished, meta.spotsJson],
  )

  const categories = useMemo(() => {
    const present = new Set<TouristSpotCategory>()
    for (const spot of spots) {
      present.add(spot.category)
    }
    return Array.from(present)
  }, [spots])

  const visibleSpots = useMemo(
    () =>
      selectedCategory === 'ALL'
        ? spots
        : spots.filter((spot) => spot.category === selectedCategory),
    [selectedCategory, spots],
  )

  const activeSpotImages = useMemo(
    () => (activeSpot ? getSpotImages(activeSpot) : []),
    [activeSpot],
  )

  useEffect(() => {
    if (!activeSpot) return
    closeButtonRef.current?.focus()
  }, [activeSpot])

  useEffect(() => {
    if (!activeSpot) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        handleCloseModal()
      } else if (e.key === 'ArrowRight' && activeSpotImages.length > 1) {
        setActivePhotoIndex((prev) => (prev + 1) % activeSpotImages.length)
      } else if (e.key === 'ArrowLeft' && activeSpotImages.length > 1) {
        setActivePhotoIndex(
          (prev) =>
            (prev - 1 + activeSpotImages.length) % activeSpotImages.length,
        )
      } else if (e.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        )
        if (focusable.length === 0) {
          e.preventDefault()
          dialogRef.current.focus()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeSpot, activeSpotImages.length, handleCloseModal])

  function handleOpenSpot(
    spot: TouristSpotItem,
    triggerEl?: HTMLElement | null,
  ) {
    triggerRef.current =
      triggerEl ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null)
    setActiveSpot(spot)
    setActivePhotoIndex(0)
  }

  if (!isPublished || !exploreSection) {
    return (
      <CmsUnavailableSection
        icon={Compass}
        eyebrow={t.explore.eyebrow}
        title={t.explore.unavailableTitle}
        description={t.explore.unavailableDesc}
      />
    )
  }

  const heroImage = exploreSection.images[0]
  const safePhotoIndex =
    activePhotoIndex < activeSpotImages.length ? activePhotoIndex : 0

  return (
    <div className="pb-14 sm:pb-20">
      {/* Editorial Hero Header */}
      <section className="relative overflow-hidden border-b border-stone-200/70 bg-[#F3EFE7]">
        {heroImage && (
          <div className="absolute inset-0">
            <img
              src={heroImage}
              alt={exploreSection.title || 'Explore Camotes Island'}
              fetchPriority="high"
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover opacity-30"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#FAF8F4]/75 via-[#FAF8F4]/65 to-[#FAF8F4]" />
          </div>
        )}

        <div className="relative max-w-7xl mx-auto px-6 lg:px-10 py-10 sm:py-14">
          <div className="absolute top-4 right-6 lg:right-10 z-20 flex items-center gap-2">
            <EditableCmsImageButton
              target={{ kind: 'image', sectionKey: 'explore', imageIndex: 0 }}
              label="Replace Explore Camotes Banner Photo"
              shortLabel="Replace Banner"
              currentImageUrl={heroImage}
              adminLink={{ section: 'explore', focus: 'images' }}
            />
            <PublicEditTrigger
              target={{ kind: 'cms', section: 'explore', focus: 'header' }}
              label="Open Explore Camotes in Admin"
              shortLabel="Admin"
              variant="pill"
            />
          </div>
          <div className="max-w-3xl space-y-3.5">
            <EditableCmsText
              target={{
                kind: 'metadata',
                sectionKey: 'explore',
                metaKey: 'eyebrow',
              }}
              label="Explore Camotes Eyebrow"
              value={meta.eyebrow || ''}
              maxLength={80}
              adminLink={{ section: 'explore', focus: 'details' }}
              className="inline-block"
            >
              <p className="text-[11px] uppercase tracking-[0.28em] text-amber-900/80 font-semibold">
                {meta.eyebrow || 'Island Guide · Camotes, Cebu'}
              </p>
            </EditableCmsText>
            <EditableCmsText
              target={{ kind: 'field', sectionKey: 'explore', field: 'title' }}
              label="Explore Camotes Heading"
              value={exploreSection.title}
              maxLength={160}
              adminLink={{ section: 'explore', focus: 'header' }}
            >
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl text-stone-900 tracking-tight leading-[1.1]">
                {exploreSection.title || 'Explore Camotes Island'}
              </h1>
            </EditableCmsText>
            {exploreSection.subtitle && (
              <EditableCmsText
                target={{
                  kind: 'field',
                  sectionKey: 'explore',
                  field: 'subtitle',
                }}
                label="Explore Camotes Subtitle"
                value={exploreSection.subtitle}
                multiline
                maxLength={320}
                adminLink={{ section: 'explore', focus: 'header' }}
              >
                <p className="text-base sm:text-lg text-stone-700 leading-relaxed font-light">
                  {exploreSection.subtitle}
                </p>
              </EditableCmsText>
            )}
          </div>
        </div>
      </section>

      {/* Interactive Camotes Islands Tourist Map */}
      {spots.length > 0 && (
        <CamotesInteractiveMap
          spots={spots}
          resortAddress={resortAddress}
          onSelectSpot={handleSelectSpotFromMap}
        />
      )}

      {/* Filter Bar + Tourist Spots Showcase */}
      <section className="max-w-7xl mx-auto px-6 lg:px-10 pt-8 sm:pt-12 lg:pt-14 space-y-8">
        {categories.length > 1 && (
          <div
            role="tablist"
            aria-label="Filter destinations by category"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'ALL'}
              onClick={() => setSelectedCategory('ALL')}
              className={`px-4 py-2 rounded-full text-xs uppercase tracking-[0.14em] transition cursor-pointer ${
                selectedCategory === 'ALL'
                  ? 'bg-stone-900 text-[#FAF8F4]'
                  : 'bg-white border border-stone-200/90 text-stone-600 hover:border-stone-400 hover:text-stone-900'
              }`}
            >
              {t.explore.allSpots(spots.length)}
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-full text-xs uppercase tracking-[0.14em] transition cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-stone-900 text-[#FAF8F4]'
                    : 'bg-white border border-stone-200/90 text-stone-600 hover:border-stone-400 hover:text-stone-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {visibleSpots.length === 0 ? (
          <div className="rounded-3xl border border-stone-200/80 bg-white p-12 text-center space-y-2">
            <p className="font-serif text-xl text-stone-800">
              No destinations listed yet
            </p>
            <p className="text-sm text-stone-500">
              Check back soon for our curated Camotes Island guide.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-10">
            {visibleSpots.map((spot) => {
              const spotImages = getSpotImages(spot)
              const coverImage = spotImages[0]
              const isSpotHighlighted = highlightedSpotId === spot.id
              return (
                <article
                  key={spot.id}
                  ref={(node) => {
                    if (node) {
                      spotCardRefs.current.set(spot.id, node)
                    } else {
                      spotCardRefs.current.delete(spot.id)
                    }
                  }}
                  data-explore-spot-id={spot.id}
                  className={`group relative rounded-3xl overflow-hidden bg-white border shadow-xs hover:shadow-md transition flex flex-col scroll-mt-24 ${
                    isSpotHighlighted
                      ? 'animate-cms-highlight border-amber-500'
                      : 'border-stone-200/80'
                  }`}
                >
                  <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-1.5">
                    <EditableCmsImageButton
                      target={{
                        kind: 'spotCover',
                        sectionKey: 'explore',
                        spotId: spot.id,
                      }}
                      label={`Replace cover photo for ${spot.name}`}
                      currentImageUrl={coverImage}
                      adminLink={{ section: 'explore', item: spot.id }}
                      variant="icon"
                    />
                    <PublicEditTrigger
                      target={{
                        kind: 'cms',
                        section: 'explore',
                        itemId: spot.id,
                      }}
                      label={`Open ${spot.name} in Admin`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleOpenSpot(spot, e.currentTarget)}
                    aria-label={`View gallery for ${spot.name}`}
                    className="relative aspect-[16/10] w-full bg-[#EDE7DC] overflow-hidden text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800/50"
                  >
                    {coverImage ? (
                      <img
                        src={coverImage}
                        alt={spot.name}
                        loading="lazy"
                        decoding="async"
                        sizes="(min-width: 768px) 50vw, 100vw"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-700"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 gap-2 p-6 text-center">
                        <Compass className="w-8 h-8 text-amber-800/40" />
                        <span className="text-[11px] uppercase tracking-[0.22em] text-stone-500">
                          {spot.category} · Camotes Island
                        </span>
                      </div>
                    )}

                    <span className="absolute top-4 left-4 px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.18em] bg-[#FAF8F4]/92 text-stone-800 backdrop-blur-xs border border-stone-200/70">
                      {spot.category}
                    </span>

                    {spotImages.length > 0 && (
                      <span className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.14em] bg-stone-900/75 text-[#FAF8F4] backdrop-blur-xs">
                        <Images className="w-3 h-3" />
                        {t.explore.photoCount(spotImages.length)}
                      </span>
                    )}
                  </button>

                  <div className="p-6 sm:p-8 flex-1 flex flex-col gap-5 w-full">
                    <div className="space-y-2">
                      <EditableCmsText
                        target={{
                          kind: 'spot',
                          sectionKey: 'explore',
                          spotId: spot.id,
                          spotField: 'name',
                        }}
                        label={`${spot.name} · Name`}
                        value={spot.name}
                        maxLength={120}
                        adminLink={{ section: 'explore', item: spot.id }}
                      >
                        <h2 className="font-serif text-2xl text-stone-900 group-hover:text-amber-900 transition leading-snug">
                          {spot.name}
                        </h2>
                      </EditableCmsText>
                      {spot.location && (
                        <EditableCmsText
                          target={{
                            kind: 'spot',
                            sectionKey: 'explore',
                            spotId: spot.id,
                            spotField: 'location',
                          }}
                          label={`${spot.name} · Location`}
                          value={spot.location}
                          maxLength={160}
                          adminLink={{ section: 'explore', item: spot.id }}
                        >
                          <p className="inline-flex items-center gap-1.5 text-xs text-stone-500">
                            <MapPin className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                            <span>{spot.location}</span>
                          </p>
                        </EditableCmsText>
                      )}
                    </div>

                    {spot.description && (
                      <EditableCmsText
                        target={{
                          kind: 'spot',
                          sectionKey: 'explore',
                          spotId: spot.id,
                          spotField: 'description',
                        }}
                        label={`${spot.name} · Description`}
                        value={spot.description}
                        multiline
                        maxLength={1000}
                        adminLink={{ section: 'explore', item: spot.id }}
                      >
                        <p className="text-sm text-stone-600 leading-relaxed">
                          {spot.description}
                        </p>
                      </EditableCmsText>
                    )}

                    {/* Quick Visitor Info Grid */}
                    {(spot.travelTime ||
                      spot.bestTime ||
                      spot.entranceFee) && (
                      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-stone-100 text-xs">
                        {spot.travelTime && (
                          <div className="space-y-1">
                            <dt className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-stone-400 font-semibold">
                              <Clock className="w-3 h-3 text-amber-800" />
                              {t.explore.distance}
                            </dt>
                            <EditableCmsText
                              target={{
                                kind: 'spot',
                                sectionKey: 'explore',
                                spotId: spot.id,
                                spotField: 'travelTime',
                              }}
                              label={`${spot.name} · Distance`}
                              value={spot.travelTime}
                              maxLength={100}
                              adminLink={{ section: 'explore', item: spot.id }}
                            >
                              <dd className="text-stone-700 font-medium">
                                {spot.travelTime}
                              </dd>
                            </EditableCmsText>
                          </div>
                        )}
                        {spot.bestTime && (
                          <div className="space-y-1">
                            <dt className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-stone-400 font-semibold">
                              <Sun className="w-3 h-3 text-amber-800" />
                              {t.explore.bestTime}
                            </dt>
                            <EditableCmsText
                              target={{
                                kind: 'spot',
                                sectionKey: 'explore',
                                spotId: spot.id,
                                spotField: 'bestTime',
                              }}
                              label={`${spot.name} · Best Time`}
                              value={spot.bestTime}
                              maxLength={100}
                              adminLink={{ section: 'explore', item: spot.id }}
                            >
                              <dd className="text-stone-700 font-medium">
                                {spot.bestTime}
                              </dd>
                            </EditableCmsText>
                          </div>
                        )}
                        {spot.entranceFee && (
                          <div className="space-y-1">
                            <dt className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-stone-400 font-semibold">
                              <Ticket className="w-3 h-3 text-amber-800" />
                              {t.explore.feeAccess}
                            </dt>
                            <EditableCmsText
                              target={{
                                kind: 'spot',
                                sectionKey: 'explore',
                                spotId: spot.id,
                                spotField: 'entranceFee',
                              }}
                              label={`${spot.name} · Fee / Access`}
                              value={spot.entranceFee}
                              maxLength={100}
                              adminLink={{ section: 'explore', item: spot.id }}
                            >
                              <dd className="text-stone-700 font-medium">
                                {spot.entranceFee}
                              </dd>
                            </EditableCmsText>
                          </div>
                        )}
                      </dl>
                    )}

                    {spot.tips && (
                      <EditableCmsText
                        target={{
                          kind: 'spot',
                          sectionKey: 'explore',
                          spotId: spot.id,
                          spotField: 'tips',
                        }}
                        label={`${spot.name} · Guest Tip`}
                        value={spot.tips}
                        multiline
                        maxLength={600}
                        adminLink={{ section: 'explore', item: spot.id }}
                        className="mt-auto"
                      >
                        <div className="rounded-2xl bg-[#FAF8F4] border border-stone-200/70 px-4 py-3 text-xs text-stone-600 leading-relaxed">
                          <span className="font-semibold text-amber-900 uppercase tracking-[0.14em] text-[10px] mr-2">
                            {t.explore.guestTip}
                          </span>
                          {spot.tips}
                        </div>
                      </EditableCmsText>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* Calm Bottom Staycation CTA */}
        <div className="rounded-3xl bg-[#F3EFE7] border border-stone-200/80 p-8 sm:p-12 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="text-[11px] uppercase tracking-[0.24em] text-amber-900/80 font-semibold">
              {t.explore.stayAtJwh}
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl text-stone-900">
              {t.explore.returnToQuiet}
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              {t.explore.bookDirectDesc}
            </p>
          </div>
          <Link
            to={exploreSection.ctaHref || '/rooms'}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-stone-900 text-[#FAF8F4] hover:bg-amber-900 text-xs uppercase tracking-[0.16em] font-medium transition self-start md:self-auto shrink-0"
          >
            <span>
              {locale === 'en'
                ? exploreSection.ctaLabel || t.footer.browseRoomsAndRates
                : t.footer.browseRoomsAndRates}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Spot Photo Gallery & Details Modal */}
      {activeSpot && (
        <div
          ref={dialogRef}
          role="dialog"
          tabIndex={-1}
          aria-modal="true"
          aria-labelledby="spot-modal-title"
          onClick={handleCloseModal}
          className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl rounded-3xl overflow-hidden bg-[#FAF8F4] border border-stone-200/80 shadow-2xl my-auto max-h-[92vh] flex flex-col"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-stone-200/70 bg-white">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.2em] text-amber-900 font-semibold">
                  {activeSpot.category}
                </p>
                <h2
                  id="spot-modal-title"
                  className="font-serif text-xl sm:text-2xl text-stone-900 truncate"
                >
                  {activeSpot.name}
                </h2>
                {activeSpot.location && (
                  <p className="inline-flex items-center gap-1 text-xs text-stone-500 mt-0.5">
                    <MapPin className="w-3 h-3 text-amber-800 shrink-0" />
                    <span>{activeSpot.location}</span>
                  </p>
                )}
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={handleCloseModal}
                aria-label="Close destination gallery"
                className="p-2 rounded-full hover:bg-stone-100 text-stone-600 transition cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/30"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto flex-1">
              {/* Main Photo Viewer */}
              <div className="relative bg-stone-900 aspect-[16/10] max-h-[55vh] w-full flex items-center justify-center overflow-hidden">
                {activeSpotImages.length > 0 ? (
                  <>
                    <img
                      src={activeSpotImages[safePhotoIndex]}
                      alt={`${activeSpot.name} photo ${safePhotoIndex + 1}`}
                      className="w-full h-full object-contain"
                    />
                    {activeSpotImages.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setActivePhotoIndex(
                              (prev) =>
                                (prev - 1 + activeSpotImages.length) %
                                activeSpotImages.length,
                            )
                          }
                          aria-label="Previous destination photo"
                          className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-stone-950/60 hover:bg-stone-950/85 text-white border border-white/15 cursor-pointer transition"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActivePhotoIndex(
                              (prev) => (prev + 1) % activeSpotImages.length,
                            )
                          }
                          aria-label="Next destination photo"
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-stone-950/60 hover:bg-stone-950/85 text-white border border-white/15 cursor-pointer transition"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                        <span className="absolute bottom-3 right-3 px-3 py-1 rounded-full bg-stone-950/70 text-white text-[11px] font-semibold">
                          {safePhotoIndex + 1} / {activeSpotImages.length}
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-stone-400 p-8 text-center">
                    <Compass className="w-9 h-9 text-amber-200/50" />
                    <span className="text-xs uppercase tracking-[0.2em] text-stone-300">
                      Photos coming soon
                    </span>
                  </div>
                )}
              </div>

              {/* Thumbnail Strip when spot has 2+ photos */}
              {activeSpotImages.length > 1 && (
                <div className="flex items-center gap-2 px-6 py-3 bg-stone-100/80 border-b border-stone-200/70 overflow-x-auto">
                  {activeSpotImages.map((src, idx) => {
                    const isSelected = idx === safePhotoIndex
                    return (
                      <button
                        key={`${src}-${idx}`}
                        type="button"
                        onClick={() => setActivePhotoIndex(idx)}
                        aria-label={`Select photo ${idx + 1}`}
                        aria-pressed={isSelected}
                        className={`relative shrink-0 w-20 aspect-[16/10] rounded-lg overflow-hidden border-2 transition cursor-pointer ${
                          isSelected
                            ? 'border-stone-900 shadow-xs'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={src}
                          alt={`${activeSpot.name} thumbnail ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Destination Info */}
              <div className="p-6 space-y-4 bg-[#FAF8F4]">
                {activeSpot.description && (
                  <p className="text-sm text-stone-700 leading-relaxed">
                    {activeSpot.description}
                  </p>
                )}

                {(activeSpot.travelTime ||
                  activeSpot.bestTime ||
                  activeSpot.entranceFee) && (
                  <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-stone-200/70 text-xs">
                    {activeSpot.travelTime && (
                      <div className="space-y-1">
                        <dt className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-stone-400 font-semibold">
                          <Clock className="w-3 h-3 text-amber-800" />
                          {t.explore.distance}
                        </dt>
                        <dd className="text-stone-800 font-medium">
                          {activeSpot.travelTime}
                        </dd>
                      </div>
                    )}
                    {activeSpot.bestTime && (
                      <div className="space-y-1">
                        <dt className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-stone-400 font-semibold">
                          <Sun className="w-3 h-3 text-amber-800" />
                          {t.explore.bestTime}
                        </dt>
                        <dd className="text-stone-800 font-medium">
                          {activeSpot.bestTime}
                        </dd>
                      </div>
                    )}
                    {activeSpot.entranceFee && (
                      <div className="space-y-1">
                        <dt className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-stone-400 font-semibold">
                          <Ticket className="w-3 h-3 text-amber-800" />
                          {t.explore.feeAccess}
                        </dt>
                        <dd className="text-stone-800 font-medium">
                          {activeSpot.entranceFee}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}

                {activeSpot.tips && (
                  <div className="rounded-2xl bg-white border border-stone-200/80 px-4 py-3 text-xs text-stone-600 leading-relaxed">
                    <span className="font-semibold text-amber-900 uppercase tracking-[0.14em] text-[10px] mr-2">
                      {t.explore.guestTip}
                    </span>
                    {activeSpot.tips}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
