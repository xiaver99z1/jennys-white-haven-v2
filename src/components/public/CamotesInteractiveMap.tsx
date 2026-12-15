import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowDown, Clock, Home, MapPin, Navigation } from 'lucide-react'
import { useI18n } from '#/lib/i18n'
import type { TouristSpotItem } from '#/types'

interface MapHotspotDefinition {
  key: string
  /** Display label shown in map tooltip if spot name is combined (e.g. Timubo Cave / Paraiso Cave) */
  mapLabel?: string
  /** Keywords matched against spot.id or spot.name (case-insensitive) */
  matchIds: readonly string[]
  matchKeywords: readonly string[]
  /** Percentage box over the 1024x768 map artwork */
  leftPct: number
  topPct: number
  widthPct: number
  heightPct: number
  /** Tooltip vertical alignment */
  tooltipPlacement?: 'top' | 'bottom'
  /** Tooltip horizontal alignment near edges */
  tooltipAlign?: 'center' | 'left' | 'right'
}

const CAMOTES_MAP_HOTSPOTS: readonly MapHotspotDefinition[] = [
  {
    key: 'santiago-bay',
    matchIds: ['santiago-bay-beach'],
    matchKeywords: ['santiago'],
    leftPct: 17.5,
    topPct: 83.0,
    widthPct: 12.0,
    heightPct: 12.0,
    tooltipPlacement: 'top',
    tooltipAlign: 'left',
  },
  {
    key: 'mangodlong-rock',
    matchIds: ['mangodlong-rock'],
    matchKeywords: ['mangodlong', 'paradise cove'],
    leftPct: 3.5,
    topPct: 66.0,
    widthPct: 12.5,
    heightPct: 12.5,
    tooltipPlacement: 'top',
    tooltipAlign: 'left',
  },
  {
    key: 'lake-danao',
    matchIds: ['lake-danao-park'],
    matchKeywords: ['lake danao', 'danao'],
    leftPct: 28.0,
    topPct: 45.5,
    widthPct: 12.0,
    heightPct: 13.5,
    tooltipPlacement: 'top',
    tooltipAlign: 'center',
  },
  {
    key: 'timubo-cave',
    mapLabel: 'Timubo Cave',
    matchIds: ['timubo-cave', 'paraiso-timubo-caves'],
    matchKeywords: ['timubo'],
    leftPct: 38.5,
    topPct: 31.5,
    widthPct: 9.5,
    heightPct: 10.5,
    tooltipPlacement: 'top',
    tooltipAlign: 'center',
  },
  {
    key: 'paraiso-cave',
    mapLabel: 'Paraiso Cave',
    matchIds: ['paraiso-cave', 'paraiso-timubo-caves'],
    matchKeywords: ['paraiso', 'amazing cave'],
    leftPct: 42.5,
    topPct: 41.0,
    widthPct: 9.5,
    heightPct: 10.5,
    tooltipPlacement: 'bottom',
    tooltipAlign: 'center',
  },
  {
    key: 'buho-rock',
    matchIds: ['buho-rock'],
    matchKeywords: ['buho'],
    leftPct: 55.5,
    topPct: 24.0,
    widthPct: 10.5,
    heightPct: 12.0,
    tooltipPlacement: 'bottom',
    tooltipAlign: 'center',
  },
  {
    key: 'bukilat-cave',
    matchIds: ['bukilat-cave'],
    matchKeywords: ['bukilat'],
    leftPct: 81.0,
    topPct: 51.0,
    widthPct: 10.5,
    heightPct: 12.5,
    tooltipPlacement: 'top',
    tooltipAlign: 'right',
  },
  // Extra map landmarks that automatically activate if added in Admin CMS
  {
    key: 'tulang-diot',
    matchIds: ['tulang-diot', 'tulang-diot-island'],
    matchKeywords: ['tulang diot', 'tulang'],
    leftPct: 28.0,
    topPct: 16.5,
    widthPct: 18.5,
    heightPct: 11.5,
    tooltipPlacement: 'bottom',
    tooltipAlign: 'center',
  },
  {
    key: 'bakhaw-beach',
    matchIds: ['bakhaw-beach'],
    matchKeywords: ['bakhaw'],
    leftPct: 14.0,
    topPct: 27.0,
    widthPct: 11.0,
    heightPct: 11.5,
    tooltipPlacement: 'bottom',
    tooltipAlign: 'left',
  },
  {
    key: 'busay-falls',
    matchIds: ['busay-falls'],
    matchKeywords: ['busay'],
    leftPct: 60.5,
    topPct: 54.5,
    widthPct: 7.5,
    heightPct: 9.5,
    tooltipPlacement: 'top',
    tooltipAlign: 'center',
  },
  {
    key: 'moabog-reef',
    matchIds: ['moabog-reef'],
    matchKeywords: ['moabog'],
    leftPct: 86.0,
    topPct: 21.5,
    widthPct: 11.0,
    heightPct: 11.5,
    tooltipPlacement: 'bottom',
    tooltipAlign: 'right',
  },
]

/** Jenny's White Haven resort coordinates on the 1024x768 Camotes map (Santiago Bay, Pacijan Island) */
const RESORT_PIN_COORDS = {
  leftPct: 22.8,
  topPct: 79.8,
} as const

function matchSpotForHotspot(
  hotspot: MapHotspotDefinition,
  spots: TouristSpotItem[],
): TouristSpotItem | undefined {
  // 1. Exact ID match first (ordered by specificity in matchIds)
  for (const id of hotspot.matchIds) {
    const exact = spots.find((s) => s.id.toLowerCase() === id)
    if (exact) return exact
  }
  // 2. Keyword match against name/id
  return spots.find((spot) => {
    const haystack = `${spot.id} ${spot.name}`.toLowerCase()
    return hotspot.matchKeywords.some((kw) => haystack.includes(kw))
  })
}

interface CamotesInteractiveMapProps {
  spots: TouristSpotItem[]
  resortAddress?: string
  onSelectSpot: (spotId: string) => void
}

export function CamotesInteractiveMap({
  spots,
  resortAddress = 'Santiago Bay, San Francisco, Camotes Island',
  onSelectSpot,
}: CamotesInteractiveMapProps) {
  const { t } = useI18n()
  const [hoveredHotspotKey, setHoveredHotspotKey] = useState<string | null>(
    null,
  )
  const [focusedHotspotKey, setFocusedHotspotKey] = useState<string | null>(
    null,
  )
  const [hoveredSpotId, setHoveredSpotId] = useState<string | null>(null)
  const [focusedSpotId, setFocusedSpotId] = useState<string | null>(null)
  const [resortTooltipOpen, setResortTooltipOpen] = useState(false)

  const resolvedHotspots = useMemo(
    () =>
      CAMOTES_MAP_HOTSPOTS.map((def) => {
        const spot = matchSpotForHotspot(def, spots)
        return spot ? { ...def, spot } : null
      }).filter((item): item is MapHotspotDefinition & { spot: TouristSpotItem } =>
        Boolean(item),
      ),
    [spots],
  )

  // Deduplicated quick-jump pills (one pill per unique matched tourist spot)
  const uniqueMappedSpots = useMemo(() => {
    const seen = new Set<string>()
    const list: TouristSpotItem[] = []
    for (const item of resolvedHotspots) {
      if (!seen.has(item.spot.id)) {
        seen.add(item.spot.id)
        list.push(item.spot)
      }
    }
    return list
  }, [resolvedHotspots])

  return (
    <section
      aria-label="Interactive Camotes Islands Tourist Map"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-8 sm:pt-10"
    >
      <div className="rounded-3xl bg-white border border-stone-200/80 shadow-sm overflow-hidden">
        {/* Compact Header + Legend */}
        <div className="px-5 sm:px-7 py-4 border-b border-stone-100 bg-[#FAF8F4]/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-[10px] uppercase tracking-[0.24em] text-amber-800 font-semibold">
              {t.explore.interactiveMapEyebrow}
            </p>
            <p className="text-xs sm:text-sm text-stone-600">
              {t.explore.interactiveMapHint}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-medium shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-950">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 ring-2 ring-amber-200" />
              Jenny&apos;s White Haven
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-900">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-600 ring-2 ring-sky-200" />
              {t.explore.clickableDestinations(uniqueMappedSpots.length)}
            </span>
          </div>
        </div>

        {/* Aspect-Locked Map Canvas */}
        <div className="relative w-full aspect-[4/3] bg-[#BCE0EA] select-none overflow-hidden">
          <img
            src="/camotes-tourist-map.jpg"
            alt="Camotes Islands Tourist Map showing Jenny's White Haven at Santiago Bay and nearby island destinations"
            width={1024}
            height={768}
            fetchPriority="high"
            loading="eager"
            decoding="async"
            className="w-full h-full object-cover block"
          />

          {/* Jenny's White Haven Resort Location Pin */}
          <div
            style={{
              left: `${RESORT_PIN_COORDS.leftPct}%`,
              top: `${RESORT_PIN_COORDS.topPct}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-30"
            onMouseEnter={() => setResortTooltipOpen(true)}
            onMouseLeave={() => setResortTooltipOpen(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setResortTooltipOpen(false)
            }}
          >
            <button
              type="button"
              aria-label="Jenny's White Haven Resort Location — Santiago Bay"
              aria-expanded={resortTooltipOpen}
              onClick={() => setResortTooltipOpen((prev) => !prev)}
              onFocus={() => setResortTooltipOpen(true)}
              onBlur={(e) => {
                if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) {
                  setResortTooltipOpen(false)
                }
              }}
              className="group relative flex flex-col items-center cursor-pointer rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2"
            >
              {/* Always-visible Boutique Resort Badge */}
              <span className="mb-1 inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-stone-900/95 text-[#FAF8F4] text-[9px] sm:text-[11px] font-bold tracking-wide shadow-lg ring-2 ring-amber-400/90 whitespace-nowrap transition-transform duration-200 group-hover:scale-105">
                <Home className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-400 shrink-0" />
                <span>Jenny&apos;s White Haven</span>
              </span>

              {/* Pulsing Beacon Pin */}
              <span className="relative flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center">
                <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 animate-ping motion-reduce:animate-none" />
                <span className="relative inline-flex h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-full bg-amber-600 ring-2 ring-white shadow-md items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                </span>
              </span>
            </button>

            {/* Resort Hover / Tap Callout with seamless pb-2 hover bridge so Directions link is easy to click */}
            {resortTooltipOpen && (
              <div className="absolute left-0 sm:left-1/2 sm:-translate-x-1/2 bottom-full pb-2 z-40">
                <div
                  role="dialog"
                  aria-label="Jenny's White Haven location details"
                  className="w-56 sm:w-64 rounded-2xl bg-stone-900/95 text-[#FAF8F4] p-3.5 shadow-2xl border border-amber-400/50 backdrop-blur-xs text-left"
                >
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-amber-300 font-bold">
                        {t.explore.youStayHere}
                      </p>
                      <p className="text-xs font-serif font-semibold text-white">
                        Jenny&apos;s White Haven
                      </p>
                      <p className="text-[11px] text-stone-300 leading-snug">
                        {resortAddress}
                      </p>
                      <Link
                        to="/contact"
                        hash="map"
                        onBlur={(e) => {
                          if (
                            !e.currentTarget
                              .closest('.z-30')
                              ?.contains(e.relatedTarget)
                          ) {
                            setResortTooltipOpen(false)
                          }
                        }}
                        className="inline-flex items-center gap-1 pt-1 text-[11px] font-semibold text-amber-300 hover:text-amber-200 transition focus:outline-none focus-visible:underline"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>{t.explore.openGoogleMapDirections}</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Clickable Tourist Spot Hotspots */}
          {resolvedHotspots.map((hotspot) => {
            const isHighlighted =
              hoveredHotspotKey === hotspot.key ||
              focusedHotspotKey === hotspot.key ||
              hoveredSpotId === hotspot.spot.id ||
              focusedSpotId === hotspot.spot.id
            const showTooltip =
              hoveredHotspotKey === hotspot.key ||
              focusedHotspotKey === hotspot.key

            const tooltipPositionClass =
              hotspot.tooltipPlacement === 'bottom'
                ? 'top-full mt-2'
                : 'bottom-full mb-2'
            const tooltipAlignClass =
              hotspot.tooltipAlign === 'left'
                ? 'left-0'
                : hotspot.tooltipAlign === 'right'
                  ? 'right-0'
                  : 'left-1/2 -translate-x-1/2'

            return (
              <button
                key={hotspot.key}
                type="button"
                data-map-hotspot={hotspot.key}
                data-spot-id={hotspot.spot.id}
                aria-label={`Jump to ${hotspot.spot.name} details`}
                style={{
                  left: `${hotspot.leftPct}%`,
                  top: `${hotspot.topPct}%`,
                  width: `${hotspot.widthPct}%`,
                  height: `${hotspot.heightPct}%`,
                }}
                onMouseEnter={() => {
                  setHoveredHotspotKey(hotspot.key)
                  setHoveredSpotId(hotspot.spot.id)
                }}
                onMouseLeave={() => {
                  setHoveredHotspotKey((curr) =>
                    curr === hotspot.key ? null : curr,
                  )
                  setHoveredSpotId((curr) =>
                    curr === hotspot.spot.id ? null : curr,
                  )
                }}
                onFocus={() => {
                  setFocusedHotspotKey(hotspot.key)
                  setFocusedSpotId(hotspot.spot.id)
                }}
                onBlur={() => {
                  setFocusedHotspotKey((curr) =>
                    curr === hotspot.key ? null : curr,
                  )
                  setFocusedSpotId((curr) =>
                    curr === hotspot.spot.id ? null : curr,
                  )
                }}
                onClick={() => onSelectSpot(hotspot.spot.id)}
                className={`group absolute rounded-2xl transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2 ${
                  isHighlighted
                    ? 'z-30 bg-amber-300/25 ring-3 ring-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.55)] scale-[1.04]'
                    : 'z-20 bg-white/0 hover:bg-amber-300/20 ring-1 ring-white/55 hover:ring-3 hover:ring-amber-400'
                }`}
              >
                {/* Interactive Corner Indicator Dot */}
                <span
                  aria-hidden="true"
                  className={`absolute -top-1.5 -right-1.5 w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full ring-2 ring-white shadow-md transition-transform duration-200 ${
                    isHighlighted
                      ? 'bg-amber-500 scale-125'
                      : 'bg-sky-600/90 group-hover:bg-amber-500 group-hover:scale-125'
                  }`}
                />

                {/* Hover / Focus Tooltip Card */}
                {showTooltip && (
                  <span
                    role="tooltip"
                    className={`pointer-events-none hidden sm:block absolute ${tooltipPositionClass} ${tooltipAlignClass} w-52 rounded-xl bg-stone-900/95 text-[#FAF8F4] px-3 py-2.5 shadow-xl border border-amber-400/50 text-left z-40`}
                  >
                    <span className="block text-xs font-serif font-semibold text-white leading-snug">
                      {hotspot.mapLabel
                        ? `${hotspot.mapLabel} · ${hotspot.spot.name}`
                        : hotspot.spot.name}
                    </span>
                    {hotspot.spot.travelTime && (
                      <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-amber-200">
                        <Clock className="w-2.5 h-2.5 shrink-0" />
                        {hotspot.spot.travelTime}
                      </span>
                    )}
                    <span className="mt-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-400">
                      <span>{t.explore.viewDetails}</span>
                      <ArrowDown className="w-2.5 h-2.5" />
                    </span>
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Mobile & Desktop Quick-Jump Destination Strip */}
        {uniqueMappedSpots.length > 0 && (
          <div className="px-4 sm:px-6 py-3.5 border-t border-stone-100 bg-[#FAF8F4]/60 flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-stone-400 shrink-0 mr-1">
              {t.explore.quickJump}
            </span>
            {uniqueMappedSpots.map((spot) => {
              const isActive =
                hoveredSpotId === spot.id || focusedSpotId === spot.id
              return (
                <button
                  key={spot.id}
                  type="button"
                  onMouseEnter={() => setHoveredSpotId(spot.id)}
                  onMouseLeave={() =>
                    setHoveredSpotId((curr) => (curr === spot.id ? null : curr))
                  }
                  onFocus={() => setFocusedSpotId(spot.id)}
                  onBlur={() =>
                    setFocusedSpotId((curr) => (curr === spot.id ? null : curr))
                  }
                  onClick={() => onSelectSpot(spot.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-1 ${
                    isActive
                      ? 'bg-amber-600 border-amber-700 text-white shadow-xs'
                      : 'bg-white border-stone-200 text-stone-700 hover:border-amber-400 hover:text-amber-950'
                  }`}
                >
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{spot.name}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
