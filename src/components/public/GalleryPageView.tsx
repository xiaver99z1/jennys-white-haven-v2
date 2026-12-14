import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Images } from 'lucide-react'
import { getSectionPhotoItems } from '#/lib/constants/cms'
import { useI18n } from '#/lib/i18n'
import { CmsUnavailableSection } from '#/components/public/CmsUnavailableSection'
import {
  CmsRichText,
  EditableCmsImageButton,
  EditableCmsText,
} from '#/components/public/InlineCmsEditable'
import { PublicEditTrigger } from '#/components/public/PublicEditTrigger'
import { SectionPhotoGalleryModal } from '#/components/public/SectionPhotoGalleryModal'
import type { CmsSectionData } from '#/types'

interface GalleryPageViewProps {
  gallerySection?: CmsSectionData
}

export function GalleryPageView({ gallerySection }: GalleryPageViewProps) {
  const { locale, t } = useI18n()
  const [lightboxState, setLightboxState] = useState<{
    isOpen: boolean
    initialMode: 'grid' | 'lightbox'
    initialIndex: number
  }>({
    isOpen: false,
    initialMode: 'lightbox',
    initialIndex: 0,
  })

  if (!gallerySection || !gallerySection.isPublished) {
    return (
      <CmsUnavailableSection
        icon={Images}
        eyebrow={t.gallery.eyebrow}
        title={t.gallery.unavailableTitle}
        description={t.gallery.unavailableDesc}
      />
    )
  }

  const photos = getSectionPhotoItems(
    gallerySection.images,
    gallerySection.metadata.imageCaptionsJson,
  )

  const eyebrow =
    locale === 'en'
      ? gallerySection.metadata.eyebrow || t.gallery.eyebrow
      : t.gallery.eyebrow
  const title = gallerySection.title || 'Spaces bathed in tropical light.'
  const subtitle =
    gallerySection.subtitle || 'A glimpse into daily life at the haven.'

  return (
    <div className="max-w-6xl mx-auto px-6 lg:px-10 py-12 sm:py-16 space-y-10">
      {/* Editorial Header */}
      <header className="space-y-3 max-w-2xl">
        <div className="flex items-center gap-2.5">
          <EditableCmsText
            target={{
              kind: 'metadata',
              sectionKey: 'gallery',
              metaKey: 'eyebrow',
            }}
            label="Photo Gallery Eyebrow"
            value={gallerySection.metadata.eyebrow || ''}
            maxLength={80}
            adminLink={{ section: 'gallery', focus: 'details' }}
          >
            <p className="text-[11px] uppercase tracking-[0.26em] text-amber-800 font-semibold">
              {eyebrow}
            </p>
          </EditableCmsText>
          <PublicEditTrigger
            target={{ kind: 'cms', section: 'gallery', focus: 'header' }}
            label="Open Photo Gallery in Admin"
            shortLabel="Admin"
            variant="pill"
          />
        </div>
        <EditableCmsText
          target={{ kind: 'field', sectionKey: 'gallery', field: 'title' }}
          label="Photo Gallery Heading"
          value={gallerySection.title}
          maxLength={160}
          adminLink={{ section: 'gallery', focus: 'header' }}
        >
          <h1 className="text-3xl sm:text-5xl font-serif text-stone-900 leading-tight">
            {title}
          </h1>
        </EditableCmsText>
        {subtitle && (
          <EditableCmsText
            target={{ kind: 'field', sectionKey: 'gallery', field: 'subtitle' }}
            label="Photo Gallery Subtitle"
            value={gallerySection.subtitle}
            multiline
            maxLength={320}
            adminLink={{ section: 'gallery', focus: 'header' }}
          >
            <p className="text-base text-stone-600 leading-relaxed">
              {subtitle}
            </p>
          </EditableCmsText>
        )}
        {gallerySection.body && (
          <EditableCmsText
            target={{ kind: 'field', sectionKey: 'gallery', field: 'body' }}
            label="Photo Gallery Description"
            value={gallerySection.body}
            rich
            multiline
            adminLink={{ section: 'gallery', focus: 'header' }}
          >
            <CmsRichText
              value={gallerySection.body}
              as="p"
              className="text-sm text-stone-600 leading-relaxed"
            />
          </EditableCmsText>
        )}
      </header>

      {/* Pictures Grid Section (matching 2nd reference image) */}
      <section className="space-y-6">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
            {t.gallery.picturesHeading}
          </h2>
          {photos.length > 0 && (
            <span className="text-xs text-stone-500">
              {t.gallery.photoCount(photos.length)}
            </span>
          )}
        </div>

        {photos.length === 0 ? (
          <div className="rounded-3xl bg-white border border-stone-200/80 p-12 text-center space-y-4">
            <Images className="w-8 h-8 text-stone-300 mx-auto" />
            <div className="space-y-1.5">
              <p className="font-serif text-xl text-stone-800">
                {t.gallery.curatingTitle}
              </p>
              <p className="text-sm text-stone-500 max-w-md mx-auto">
                {t.gallery.curatingDesc}
              </p>
            </div>
            <Link
              to="/rooms"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-stone-900 text-[#FAF8F4] text-xs uppercase tracking-[0.16em] font-semibold hover:bg-amber-900 transition"
            >
              <span>{t.gallery.browseRooms}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {photos.map((photo, idx) => {
                const isAboveFold = idx < 3
                return (
                  <div key={`${photo.url}-${idx}`} className="relative">
                    <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
                      <EditableCmsImageButton
                        target={{
                          kind: 'image',
                          sectionKey: 'gallery',
                          imageIndex: idx,
                        }}
                        label={`Replace Gallery Photo ${idx + 1}`}
                        currentImageUrl={photo.url}
                        adminLink={{
                          section: 'gallery',
                          focus: 'images',
                          image: idx,
                        }}
                        variant="icon"
                      />
                      <PublicEditTrigger
                        target={{
                          kind: 'cms',
                          section: 'gallery',
                          focus: 'images',
                          imageIndex: idx,
                        }}
                        label={`Open Gallery Photo ${idx + 1} in Admin`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxState({
                          isOpen: true,
                          initialMode: 'lightbox',
                          initialIndex: idx,
                        })
                      }
                      aria-label={
                        photo.caption
                          ? `Open photo ${idx + 1}: ${photo.caption}`
                          : `Open photo ${idx + 1}`
                      }
                      className="group relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-stone-200 text-left shadow-xs hover:shadow-md transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-800/60"
                    >
                      <img
                        src={photo.url}
                        alt={photo.caption || `${title} photo ${idx + 1}`}
                        loading={isAboveFold ? 'eager' : 'lazy'}
                        fetchPriority={idx === 0 ? 'high' : 'auto'}
                        decoding="async"
                        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                      />
                      {photo.caption && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-stone-950/80 via-stone-950/35 to-transparent px-4 pt-8 pb-3">
                          <p className="text-sm font-semibold text-white drop-shadow-xs">
                            {photo.caption}
                          </p>
                        </div>
                      )}
                    </button>
                  </div>
                )
              })}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() =>
                  setLightboxState({
                    isOpen: true,
                    initialMode: 'lightbox',
                    initialIndex: 0,
                  })
                }
                className="text-sm font-medium text-stone-700 hover:text-stone-950 underline underline-offset-4 transition cursor-pointer"
              >
                {t.gallery.exploreAllPictures}
              </button>
            </div>
          </>
        )}
      </section>

      <SectionPhotoGalleryModal
        isOpen={lightboxState.isOpen}
        sectionTitle={title}
        sectionEyebrow={eyebrow}
        photos={photos}
        initialMode={lightboxState.initialMode}
        initialIndex={lightboxState.initialIndex}
        onClose={() =>
          setLightboxState((prev) => ({
            ...prev,
            isOpen: false,
          }))
        }
      />
    </div>
  )
}
