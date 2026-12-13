import { Link } from '@tanstack/react-router'
import { ArrowRight, BookOpen } from 'lucide-react'
import { useI18n } from '#/lib/i18n'
import { AboutEditorialContent } from '#/components/public/AboutEditorialContent'
import { CmsUnavailableSection } from '#/components/public/CmsUnavailableSection'
import { EditableCmsText } from '#/components/public/InlineCmsEditable'
import { PublicEditTrigger } from '#/components/public/PublicEditTrigger'
import type { CmsSectionData } from '#/types'

interface AboutPageViewProps {
  aboutSection?: CmsSectionData
}

type KnownInternalRoute =
  | '/'
  | '/rooms'
  | '/explore'
  | '/gallery'
  | '/reviews'
  | '/contact'
  | '/booking-status'
  | '/about'

function resolveCtaTarget(rawHref: string):
  | { type: 'route'; to: KnownInternalRoute }
  | { type: 'href'; href: string; external: boolean } {
  const trimmed = rawHref.trim()
  switch (trimmed) {
    case '/':
    case '/rooms':
    case '/explore':
    case '/gallery':
    case '/reviews':
    case '/contact':
    case '/booking-status':
    case '/about':
      return { type: 'route', to: trimmed }
  }

  if (!trimmed) {
    return { type: 'route', to: '/rooms' }
  }

  if (
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    trimmed.startsWith('#')
  ) {
    return { type: 'href', href: trimmed, external: false }
  }

  if (
    /^https?:\/\//i.test(trimmed) ||
    /^mailto:/i.test(trimmed) ||
    /^tel:/i.test(trimmed)
  ) {
    return {
      type: 'href',
      href: trimmed,
      external: /^https?:\/\//i.test(trimmed),
    }
  }

  // Reject unsafe protocols like javascript:/data: while allowing relative paths
  if (!/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed)) {
    return {
      type: 'href',
      href: `/${trimmed.replace(/^\/+/, '')}`,
      external: false,
    }
  }

  return { type: 'route', to: '/rooms' }
}

export function AboutPageView({ aboutSection }: AboutPageViewProps) {
  const { locale, t } = useI18n()
  const isPublished = Boolean(aboutSection?.isPublished)

  if (!isPublished || !aboutSection) {
    return (
      <CmsUnavailableSection
        icon={BookOpen}
        eyebrow={t.about.eyebrow}
        title={t.about.unavailableTitle}
        description={t.about.unavailableDesc}
        returnLabel={t.about.returnToSanctuary}
      />
    )
  }

  const meta = aboutSection.metadata
  const eyebrowLabel =
    locale === 'en' ? meta.eyebrow || t.about.eyebrow : t.about.eyebrow
  const headingTitle = aboutSection.title || t.about.defaultTitle
  const ctaLabel = aboutSection.ctaLabel || t.about.browseRooms
  const ctaTarget = resolveCtaTarget(aboutSection.ctaHref || '/rooms')

  return (
    <article className="pb-16 sm:pb-24">
      {/* Calm Editorial Header */}
      <header className="border-b border-stone-200/70 bg-[#F3EFE7]">
        <div className="relative max-w-4xl mx-auto px-6 lg:px-10 py-14 sm:py-20 space-y-4">
          <PublicEditTrigger
            target={{ kind: 'cms', section: 'about', focus: 'editorial' }}
            label="Edit About Us Content & Photo"
            shortLabel="Edit About Us"
            variant="pill"
            className="absolute top-4 right-6 lg:right-10 z-20"
          />
          <EditableCmsText
            target={{ kind: 'metadata', sectionKey: 'about', metaKey: 'eyebrow' }}
            label="About Us Eyebrow"
            value={meta.eyebrow || ''}
            maxLength={80}
            adminLink={{ section: 'about', focus: 'editorial' }}
            className="inline-block"
          >
            <p className="text-[11px] uppercase tracking-[0.28em] text-amber-900/80 font-semibold">
              {eyebrowLabel}
            </p>
          </EditableCmsText>
          <EditableCmsText
            target={{ kind: 'field', sectionKey: 'about', field: 'title' }}
            label="About Us Title"
            value={aboutSection.title}
            maxLength={160}
            adminLink={{ section: 'about', focus: 'editorial' }}
          >
            <h1 className="font-serif text-3xl sm:text-5xl text-stone-900 leading-[1.12] tracking-tight">
              {headingTitle}
            </h1>
          </EditableCmsText>
          {aboutSection.subtitle && (
            <EditableCmsText
              target={{ kind: 'field', sectionKey: 'about', field: 'subtitle' }}
              label="About Us Subtitle"
              value={aboutSection.subtitle}
              multiline
              maxLength={320}
              adminLink={{ section: 'about', focus: 'editorial' }}
            >
              <p className="text-base sm:text-lg text-stone-600 leading-relaxed max-w-3xl">
                {aboutSection.subtitle}
              </p>
            </EditableCmsText>
          )}
        </div>
      </header>

      {/* Main Story Body + Draggable Positioned Editorial Photo */}
      <section className="max-w-4xl mx-auto px-6 lg:px-10 pt-12 sm:pt-16 space-y-10">
        <AboutEditorialContent
          aboutSection={aboutSection}
          fallbackTitle={t.about.defaultTitle}
          imageLoading="eager"
          bannerSizes="(min-width: 1024px) 896px, 100vw"
          inlineSizes="(min-width: 768px) 45vw, 100vw"
          figureTestId="about-editorial-photo"
          proseClassName="text-base sm:text-[17px] text-stone-700 leading-[1.85] whitespace-pre-line"
          paragraphSpacingClassName="space-y-6"
        />

        {meta.quote && (
          <EditableCmsText
            target={{ kind: 'metadata', sectionKey: 'about', metaKey: 'quote' }}
            label="About Us Quote"
            value={meta.quote}
            multiline
            maxLength={360}
            adminLink={{ section: 'about', focus: 'editorial' }}
          >
            <blockquote className="rounded-3xl border-l-2 border-amber-700/70 bg-[#F3EFE7] px-7 py-6 sm:px-9 sm:py-8">
              <p className="font-serif italic text-xl sm:text-2xl text-stone-900 leading-relaxed">
                &ldquo;{meta.quote}&rdquo;
              </p>
            </blockquote>
          </EditableCmsText>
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
            {ctaTarget.type === 'route' ? (
              <Link
                to={ctaTarget.to}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-stone-900 text-[#FAF8F4] hover:bg-amber-900 text-xs uppercase tracking-[0.18em] font-semibold transition"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <a
                href={ctaTarget.href}
                target={ctaTarget.external ? '_blank' : undefined}
                rel={ctaTarget.external ? 'noreferrer' : undefined}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-stone-900 text-[#FAF8F4] hover:bg-amber-900 text-xs uppercase tracking-[0.18em] font-semibold transition"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>
      </section>
    </article>
  )
}
