import { Link } from '@tanstack/react-router'
import { ArrowRight, BookOpen } from 'lucide-react'
import { parseAboutConfig, splitAboutParagraphs } from '#/lib/constants/cms'
import { useI18n } from '#/lib/i18n'
import type { AboutImageWidth, CmsSectionData } from '#/types'

interface AboutPageViewProps {
  aboutSection?: CmsSectionData
}

const FLOAT_WIDTH_CLASSES: Record<AboutImageWidth, string> = {
  sm: 'md:w-[34%]',
  md: 'md:w-[44%]',
  lg: 'md:w-[54%]',
}

function normalizeInternalPath(rawHref: string): '/' | '/rooms' | '/explore' | '/gallery' | '/reviews' | '/contact' | '/booking-status' | '/about' | null {
  switch (rawHref.trim()) {
    case '/':
      return '/'
    case '/rooms':
      return '/rooms'
    case '/explore':
      return '/explore'
    case '/gallery':
      return '/gallery'
    case '/reviews':
      return '/reviews'
    case '/contact':
      return '/contact'
    case '/booking-status':
      return '/booking-status'
    case '/about':
      return '/about'
    default:
      return null
  }
}

export function AboutPageView({ aboutSection }: AboutPageViewProps) {
  const { locale, t } = useI18n()
  const isPublished = Boolean(aboutSection?.isPublished)

  if (!isPublished || !aboutSection) {
    return (
      <section className="max-w-3xl mx-auto px-6 lg:px-10 py-24 lg:py-32 text-center space-y-6">
        <div className="mx-auto w-12 h-12 rounded-full bg-[#F3EFE7] border border-stone-200/80 flex items-center justify-center">
          <BookOpen className="w-5 h-5 text-amber-800" />
        </div>
        <div className="space-y-3">
          <p className="text-[11px] uppercase tracking-[0.28em] text-amber-900/80 font-semibold">
            {t.about.eyebrow}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-stone-900">
            {t.about.unavailableTitle}
          </h1>
          <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-xl mx-auto">
            {t.about.unavailableDesc}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/rooms"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-stone-900 text-[#FAF8F4] hover:bg-amber-900 text-xs uppercase tracking-[0.16em] font-medium transition"
          >
            <span>{t.footer.browseRoomsAndRates}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-stone-300 text-stone-700 hover:bg-stone-100 text-xs uppercase tracking-[0.16em] font-medium transition"
          >
            {t.about.returnToSanctuary}
          </Link>
        </div>
      </section>
    )
  }

  const meta = aboutSection.metadata
  const paragraphs = splitAboutParagraphs(aboutSection.body)
  const config = parseAboutConfig(meta.aboutConfigJson, {
    totalParagraphs: paragraphs.length,
  })
  const imageUrl = aboutSection.images[0] ?? ''
  const safeParagraphIndex =
    paragraphs.length > 0
      ? Math.min(Math.max(0, config.paragraphIndex), paragraphs.length - 1)
      : 0

  const eyebrowLabel =
    locale === 'en' ? meta.eyebrow || t.about.eyebrow : t.about.eyebrow
  const headingTitle = aboutSection.title || t.about.defaultTitle
  const ctaLabel = aboutSection.ctaLabel || t.about.browseRooms
  const rawCtaHref = aboutSection.ctaHref || '/rooms'
  const internalCtaRoute = normalizeInternalPath(rawCtaHref)
  const isExternalCta =
    rawCtaHref.startsWith('https://') || rawCtaHref.startsWith('http://')

  function renderEditorialPhoto(variant: 'banner' | 'inline') {
    if (!imageUrl) return null
    const isBanner = variant === 'banner'
    const floatClasses =
      config.placement === 'left'
        ? 'md:float-left md:mr-9 md:mb-5'
        : config.placement === 'right'
          ? 'md:float-right md:ml-9 md:mb-5'
          : ''

    return (
      <figure
        data-testid="about-editorial-photo"
        data-placement={config.placement}
        data-paragraph-index={safeParagraphIndex}
        className={
          isBanner
            ? 'w-full mb-8 sm:mb-10'
            : `w-full ${FLOAT_WIDTH_CLASSES[config.imageWidth]} mb-6 ${floatClasses}`
        }
      >
        <div
          className={`w-full overflow-hidden rounded-3xl bg-stone-200 shadow-lg ${
            isBanner ? 'aspect-[16/9] sm:aspect-[21/9]' : 'aspect-[4/3]'
          }`}
        >
          <img
            src={imageUrl}
            alt={config.imageCaption || headingTitle}
            loading="eager"
            decoding="async"
            sizes={
              isBanner
                ? '(min-width: 1024px) 896px, 100vw'
                : '(min-width: 768px) 45vw, 100vw'
            }
            className="w-full h-full object-cover"
          />
        </div>
        {config.imageCaption && (
          <figcaption className="mt-3 text-xs italic text-stone-500">
            {config.imageCaption}
          </figcaption>
        )}
      </figure>
    )
  }

  return (
    <article className="pb-16 sm:pb-24">
      {/* Calm Editorial Header */}
      <header className="border-b border-stone-200/70 bg-[#F3EFE7]">
        <div className="max-w-4xl mx-auto px-6 lg:px-10 py-14 sm:py-20 space-y-4">
          <p className="text-[11px] uppercase tracking-[0.28em] text-amber-900/80 font-semibold">
            {eyebrowLabel}
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl text-stone-900 leading-[1.12] tracking-tight">
            {headingTitle}
          </h1>
          {aboutSection.subtitle && (
            <p className="text-base sm:text-lg text-stone-600 leading-relaxed max-w-3xl">
              {aboutSection.subtitle}
            </p>
          )}
        </div>
      </header>

      {/* Main Story Body + Draggable Positioned Editorial Photo */}
      <section className="max-w-4xl mx-auto px-6 lg:px-10 pt-12 sm:pt-16 space-y-10">
        {imageUrl && config.placement === 'top' && renderEditorialPhoto('banner')}

        {paragraphs.length > 0 && (
          <div className="flow-root space-y-6">
            {paragraphs.map((paragraph, idx) => {
              const showAnchoredPhotoHere =
                Boolean(imageUrl) &&
                (config.placement === 'left' || config.placement === 'right') &&
                safeParagraphIndex === idx

              return (
                <div key={idx} className="flow-root">
                  {showAnchoredPhotoHere && renderEditorialPhoto('inline')}
                  <p className="text-base sm:text-[17px] text-stone-700 leading-[1.85] whitespace-pre-line">
                    {paragraph}
                  </p>
                </div>
              )
            })}
          </div>
        )}

        {imageUrl &&
          config.placement === 'bottom' &&
          renderEditorialPhoto('banner')}

        {meta.quote && (
          <blockquote className="rounded-3xl border-l-2 border-amber-700/70 bg-[#F3EFE7] px-7 py-6 sm:px-9 sm:py-8">
            <p className="font-serif italic text-xl sm:text-2xl text-stone-900 leading-relaxed">
              &ldquo;{meta.quote}&rdquo;
            </p>
          </blockquote>
        )}

        {/* Hospitality Ethos & CTA Card */}
        <div className="rounded-3xl bg-[#F3EFE7] border border-stone-200/80 p-8 sm:p-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-serif text-2xl sm:text-3xl text-stone-900">
              {t.about.hospitalityHeading}
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              {t.about.hospitalityDesc}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            {internalCtaRoute ? (
              <Link
                to={internalCtaRoute}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-stone-900 text-[#FAF8F4] hover:bg-amber-900 text-xs uppercase tracking-[0.18em] font-semibold transition"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : isExternalCta ? (
              <a
                href={rawCtaHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-stone-900 text-[#FAF8F4] hover:bg-amber-900 text-xs uppercase tracking-[0.18em] font-semibold transition"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            ) : (
              <Link
                to="/rooms"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-stone-900 text-[#FAF8F4] hover:bg-amber-900 text-xs uppercase tracking-[0.18em] font-semibold transition"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </div>
      </section>
    </article>
  )
}
