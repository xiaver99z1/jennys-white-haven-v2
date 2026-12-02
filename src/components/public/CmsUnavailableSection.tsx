import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useI18n } from '#/lib/i18n'

interface CmsUnavailableSectionProps {
  icon: LucideIcon
  eyebrow: string
  title: string
  description: string
  returnLabel?: string
}

/**
 * Shared calm Aman-style fallback card when an optional public CMS page is hidden or unpublished.
 */
export function CmsUnavailableSection({
  icon: Icon,
  eyebrow,
  title,
  description,
  returnLabel,
}: CmsUnavailableSectionProps) {
  const { t } = useI18n()

  return (
    <section className="max-w-3xl mx-auto px-6 lg:px-10 py-24 lg:py-32 text-center space-y-6">
      <div className="mx-auto w-12 h-12 rounded-full bg-[#F3EFE7] border border-stone-200/80 flex items-center justify-center">
        <Icon className="w-5 h-5 text-amber-800" />
      </div>
      <div className="space-y-3">
        <p className="text-[11px] uppercase tracking-[0.28em] text-amber-900/80 font-semibold">
          {eyebrow}
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl text-stone-900">
          {title}
        </h1>
        <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-xl mx-auto">
          {description}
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
          {returnLabel ?? t.explore.returnToSanctuary}
        </Link>
      </div>
    </section>
  )
}
