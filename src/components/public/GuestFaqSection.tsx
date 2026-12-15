import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown, HelpCircle } from 'lucide-react'
import { useI18n } from '#/lib/i18n'

interface GuestFaqSectionProps {
  checkInTime?: string
  checkOutTime?: string
}

export function GuestFaqSection({
  checkInTime = '2:00 PM',
  checkOutTime = '12:00 PM',
}: GuestFaqSectionProps) {
  const { t } = useI18n()
  const items = t.faq.items(checkInTime, checkOutTime)
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null)

  function toggleItem(id: string) {
    setOpenId((prev) => (prev === id ? null : id))
  }

  return (
    <section
      id="faq"
      aria-labelledby="guest-faq-heading"
      className="border-t border-stone-200/70 bg-[#FAF8F4]"
    >
      <div className="max-w-4xl mx-auto px-6 lg:px-10 py-16 sm:py-20 lg:py-24">
        <div className="text-center max-w-2xl mx-auto">
          <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-amber-800/90 font-semibold">
            <HelpCircle className="size-3.5" aria-hidden="true" />
            {t.faq.eyebrow}
          </p>
          <h2
            id="guest-faq-heading"
            className="font-serif text-3xl sm:text-4xl text-stone-900 mt-3 leading-tight"
          >
            {t.faq.title}
          </h2>
          <p className="text-sm sm:text-base text-stone-600 font-light mt-3 leading-relaxed">
            {t.faq.subtitle}
          </p>
        </div>

        <div className="mt-10 divide-y divide-stone-200/80 rounded-2xl border border-stone-200/80 bg-white/90 shadow-xs overflow-hidden">
          {items.map((item) => {
            const isOpen = openId === item.id
            const buttonId = `faq-trigger-${item.id}`
            const panelId = `faq-panel-${item.id}`

            return (
              <div key={item.id}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleItem(item.id)}
                    className="w-full flex items-center justify-between gap-4 px-5 sm:px-7 py-5 text-left hover:bg-[#FAF8F4]/70 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-700/40"
                  >
                    <span className="font-serif text-lg sm:text-[19px] text-stone-900 leading-snug">
                      {item.question}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`size-5 text-amber-800 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!isOpen}
                  className="px-5 sm:px-7 pb-5 text-sm text-stone-600 leading-relaxed"
                >
                  {item.answer}
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 text-sm text-stone-600">
          <span>{t.faq.stillHaveQuestions}</span>
          <Link
            to="/contact"
            className="inline-flex items-center px-5 py-2 rounded-full border border-stone-300 bg-white text-xs uppercase tracking-[0.18em] text-stone-800 hover:border-amber-800/50 hover:text-amber-900 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40"
          >
            {t.faq.contactTeamCta}
          </Link>
        </div>
      </div>
    </section>
  )
}
