import { useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  Banknote,
  Car,
  Clock,
  Compass,
  MapPin,
  Navigation,
  Plane,
  Ship,
  Ticket,
} from 'lucide-react'
import { useI18n } from '#/lib/i18n'

type TravelRouteKey = 'danao' | 'mactan'

const ROUTE_KEYS: readonly TravelRouteKey[] = ['danao', 'mactan']

interface TravelGuideSectionProps {
  showExploreLink?: boolean
}

const STEP_ICONS = [Plane, Ship, Car] as const
const TIP_ICONS = [Clock, Banknote, Ticket, Compass] as const

export function TravelGuideSection({
  showExploreLink = true,
}: TravelGuideSectionProps) {
  const { t } = useI18n()
  const [selectedRoute, setSelectedRoute] = useState<TravelRouteKey>('danao')
  const tabRefs = useRef<Record<TravelRouteKey, HTMLButtonElement | null>>({
    danao: null,
    mactan: null,
  })

  const guide = t.travelGuide
  const activeRoute = guide.routes[selectedRoute]

  const handleTabKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % ROUTE_KEYS.length
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + ROUTE_KEYS.length) % ROUTE_KEYS.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = ROUTE_KEYS.length - 1
    }
    if (nextIndex === null) return
    event.preventDefault()
    const nextKey = ROUTE_KEYS[nextIndex]
    setSelectedRoute(nextKey)
    tabRefs.current[nextKey]?.focus()
  }

  return (
    <section
      aria-labelledby="home-travel-guide-heading"
      className="bg-[#F3EFE7] border-y border-stone-200/70 py-12 sm:py-16 lg:py-20"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-8 lg:space-y-10">
        {/* Editorial Header */}
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.26em] text-amber-800 font-semibold">
              {guide.eyebrow}
            </p>
            <h2
              id="home-travel-guide-heading"
              className="text-3xl sm:text-4xl font-serif text-stone-900 leading-tight"
            >
              {guide.title}
            </h2>
            <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
              {guide.subtitle}
            </p>
          </div>

          {/* Route Origin -> Destination Pill */}
          <div className="inline-flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#FAF8F4] border border-stone-200/80 text-xs text-stone-700 self-start lg:self-auto shadow-2xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
              <Plane className="w-3.5 h-3.5 text-amber-800 shrink-0" />
              <span>{guide.fromLabel}</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-950">
              <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>{guide.toLabel}</span>
            </span>
          </div>
        </div>

        {/* Route Switcher + 3-Step Journey Card */}
        <div className="rounded-3xl bg-[#FAF8F4] border border-stone-200/80 p-5 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-stone-200/70">
            <div
              role="tablist"
              aria-label={guide.routeSwitcherLabel}
              className="inline-flex flex-wrap gap-2"
            >
              {ROUTE_KEYS.map((routeKey, idx) => {
                const routeData = guide.routes[routeKey]
                const isSelected = selectedRoute === routeKey
                return (
                  <button
                    key={routeKey}
                    ref={(node) => {
                      tabRefs.current[routeKey] = node
                    }}
                    type="button"
                    role="tab"
                    id={`travel-route-tab-${routeKey}`}
                    tabIndex={isSelected ? 0 : -1}
                    aria-selected={isSelected}
                    aria-controls="travel-route-panel"
                    onClick={() => setSelectedRoute(routeKey)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-1 ${
                      isSelected
                        ? 'bg-stone-900 text-[#FAF8F4] shadow-xs'
                        : 'bg-white border border-stone-200 text-stone-700 hover:border-stone-400 hover:text-stone-950'
                    }`}
                  >
                    <Ship className="w-3.5 h-3.5 shrink-0" />
                    <span>{routeData.tabLabel}</span>
                    <span
                      className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        isSelected
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'bg-amber-50 text-amber-900'
                      }`}
                    >
                      {routeData.badge}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="inline-flex items-center gap-2 text-xs text-stone-600 self-start md:self-auto">
              <Clock className="w-3.5 h-3.5 text-amber-800 shrink-0" />
              <span>{guide.totalDurationLabel}:</span>
              <span className="font-semibold text-stone-900">
                {activeRoute.totalDuration}
              </span>
            </div>
          </div>

          <div
            id="travel-route-panel"
            role="tabpanel"
            aria-labelledby={`travel-route-tab-${selectedRoute}`}
            className="space-y-6"
          >
            <p className="text-sm text-stone-600 leading-relaxed max-w-3xl">
              {activeRoute.summary}
            </p>

            {/* 3-Step Visual Journey */}
            <ol className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {activeRoute.steps.map((step, idx) => {
                const StepIcon = STEP_ICONS[idx]
                return (
                  <li
                    key={step.title}
                    className="relative rounded-2xl bg-white border border-stone-200/80 p-5 sm:p-6 flex flex-col gap-3 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-[#F3EFE7] text-amber-900 flex items-center justify-center shrink-0">
                          <StepIcon className="w-4 h-4" />
                        </span>
                        <span className="text-[10px] uppercase tracking-[0.22em] font-bold text-stone-400">
                          0{idx + 1}
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-semibold text-amber-950 whitespace-nowrap">
                        {step.duration}
                      </span>
                    </div>

                    <h3 className="text-base font-serif font-semibold text-stone-900 leading-snug">
                      {step.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                      {step.detail}
                    </p>
                  </li>
                )
              })}
            </ol>
          </div>
        </div>

        {/* Practical Island Travel Tips */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h3 className="text-xs uppercase tracking-[0.24em] text-amber-900 font-semibold">
              {guide.tipsHeading}
            </h3>

            <div className="flex flex-wrap items-center gap-4 text-xs uppercase tracking-[0.16em] font-semibold">
              <Link
                to="/contact"
                hash="map"
                className="inline-flex items-center gap-1.5 text-stone-800 hover:text-amber-900 transition"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{guide.viewMapDirections}</span>
              </Link>
              {showExploreLink && (
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-1.5 text-stone-800 hover:text-amber-900 transition"
                >
                  <span>{guide.exploreCamotesMap}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {guide.tips.map((tip, idx) => {
              const TipIcon = TIP_ICONS[idx]
              return (
                <div
                  key={tip.title}
                  className="rounded-2xl bg-white/90 border border-stone-200/80 p-5 space-y-2.5 shadow-2xs"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#F3EFE7] text-amber-900 flex items-center justify-center">
                    <TipIcon className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-semibold text-stone-900">
                    {tip.title}
                  </h4>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {tip.detail}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
