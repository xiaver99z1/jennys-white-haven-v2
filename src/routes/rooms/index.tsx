import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { Search, Users } from 'lucide-react'
import { getPublicCmsSections } from '#/server/cms-actions'
import { getPublicRooms } from '#/server/public-actions'
import { EditableCmsText } from '#/components/public/InlineCmsEditable'
import { PublicEditTrigger } from '#/components/public/PublicEditTrigger'
import { PublicLayout } from '#/components/public/PublicLayout'
import { StayDateRangePicker } from '#/components/public/StayDateRangePicker'
import { EmptyState } from '#/components/common/EmptyState'
import { ROOM_TYPES } from '#/lib/constants/rooms'
import {
  buildBreadcrumbJsonLd,
  buildPublicSeoHead,
  resolveCmsShareImage,
} from '#/lib/constants/seo'
import { useCurrency } from '#/lib/currency'
import { isValidCalendarDate } from '#/lib/formatters'
import { useI18n } from '#/lib/i18n'

interface RoomsSearch {
  checkIn?: string
  checkOut?: string
  guests?: number
  type?: string
}

export const Route = createFileRoute('/rooms/')({
  validateSearch: (search: Record<string, unknown>): RoomsSearch => ({
    checkIn:
      typeof search.checkIn === 'string' && isValidCalendarDate(search.checkIn)
        ? search.checkIn
        : undefined,
    checkOut:
      typeof search.checkOut === 'string' &&
      isValidCalendarDate(search.checkOut)
        ? search.checkOut
        : undefined,
    guests:
      typeof search.guests === 'number' && search.guests > 0
        ? search.guests
        : typeof search.guests === 'string' && Number(search.guests) > 0
          ? Number(search.guests)
          : undefined,
    type: typeof search.type === 'string' ? search.type : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [rooms, sections] = await Promise.all([
      getPublicRooms({ data: deps }),
      getPublicCmsSections(),
    ])
    return { rooms, sections }
  },
  head: ({ loaderData }) =>
    buildPublicSeoHead({
      title:
        "Rooms & Rates in Santiago Bay, Camotes Island | Jenny's White Haven",
      description:
        "Browse air-conditioned rooms and whole-house stays at Jenny's White Haven in Santiago Bay, San Francisco, Camotes Island, Cebu. Check live dates and book direct.",
      path: '/rooms',
      image:
        loaderData?.rooms.find((r) => r.images[0])?.images[0] ??
        resolveCmsShareImage(loaderData?.sections, ['story', 'hero']),
      jsonLd: [
        buildBreadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Rooms & Rates', path: '/rooms' },
        ]),
      ],
    }),
  component: PublicRoomsPage,
})

const ROOM_TYPE_FILTERS = ['ALL', ...ROOM_TYPES] as const

function PublicRoomsPage() {
  const { rooms, sections } = Route.useLoaderData()
  const { formatPrice } = useCurrency()
  const { locale, t } = useI18n()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/rooms/' })

  const contact = sections.find((s) => s.key === 'contact')
  const branding = sections.find((s) => s.key === 'branding')
  const roomsSection = sections.find((s) => s.key === 'rooms')
  const showExploreLink = sections.some((s) => s.key === 'explore')
  const showAboutLink = sections.some((s) => s.key === 'about')

  const [checkIn, setCheckIn] = useState(search.checkIn ?? '')
  const [checkOut, setCheckOut] = useState(search.checkOut ?? '')
  const [guests, setGuests] = useState<string>(
    search.guests ? String(search.guests) : '',
  )
  const [type, setType] = useState(search.type ?? 'ALL')

  useEffect(() => {
    setCheckIn(search.checkIn ?? '')
    setCheckOut(search.checkOut ?? '')
    setGuests(search.guests ? String(search.guests) : '')
    setType(search.type ?? 'ALL')
  }, [search.checkIn, search.checkOut, search.guests, search.type])

  function handleFilterSubmit(e: FormEvent) {
    e.preventDefault()
    void navigate({
      search: {
        ...(checkIn ? { checkIn } : {}),
        ...(checkOut ? { checkOut } : {}),
        ...(guests ? { guests: Number(guests) } : {}),
        ...(type && type !== 'ALL' ? { type } : {}),
      },
    })
  }

  function handleReset() {
    setCheckIn('')
    setCheckOut('')
    setGuests('')
    setType('ALL')
    void navigate({ search: {} })
  }

  return (
    <PublicLayout
      contactSection={contact}
      brandingSection={branding}
      showExploreLink={showExploreLink}
      showAboutLink={showAboutLink}
    >
      <section className="max-w-7xl mx-auto px-6 lg:px-10 py-16 space-y-10">
        {/* Heading */}
        <div className="max-w-2xl space-y-3">
          <div className="flex items-center gap-2.5">
            <EditableCmsText
              target={{
                kind: 'metadata',
                sectionKey: 'rooms',
                metaKey: 'eyebrow',
              }}
              label="Rooms Page Eyebrow"
              value={roomsSection?.metadata.eyebrow || ''}
              maxLength={80}
              adminLink={{ section: 'rooms', focus: 'details' }}
            >
              <p className="text-[11px] uppercase tracking-[0.26em] text-amber-800 font-semibold">
                {locale === 'en'
                  ? roomsSection?.metadata.eyebrow || t.roomsPage.eyebrow
                  : t.roomsPage.eyebrow}
              </p>
            </EditableCmsText>
            <PublicEditTrigger
              target={{ kind: 'cms', section: 'rooms', focus: 'header' }}
              label="Open Rooms Header in Admin"
              shortLabel="Admin"
              variant="pill"
            />
          </div>
          <EditableCmsText
            target={{ kind: 'field', sectionKey: 'rooms', field: 'title' }}
            label="Rooms Page Title"
            value={roomsSection?.title ?? ''}
            maxLength={160}
            adminLink={{ section: 'rooms', focus: 'header' }}
          >
            <h1 className="text-3xl sm:text-5xl font-serif text-stone-900">
              {locale === 'en'
                ? roomsSection?.title || t.roomsPage.defaultTitle
                : t.roomsPage.defaultTitle}
            </h1>
          </EditableCmsText>
          <EditableCmsText
            target={{ kind: 'field', sectionKey: 'rooms', field: 'subtitle' }}
            label="Rooms Page Subtitle"
            value={roomsSection?.subtitle ?? ''}
            multiline
            maxLength={320}
            adminLink={{ section: 'rooms', focus: 'header' }}
          >
            <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
              {locale === 'en'
                ? roomsSection?.subtitle || t.roomsPage.defaultSubtitle
                : t.roomsPage.defaultSubtitle}
            </p>
          </EditableCmsText>
        </div>

        {/* Filter Bar */}
        <form
          onSubmit={handleFilterSubmit}
          className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
        >
          <StayDateRangePicker
            idPrefix="rooms"
            checkIn={checkIn}
            checkOut={checkOut}
            onChange={({ checkIn: nextIn, checkOut: nextOut }) => {
              setCheckIn(nextIn)
              setCheckOut(nextOut)
            }}
            className="sm:col-span-2"
          />

          <div>
            <label
              htmlFor="rooms-guests"
              className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-stone-500 font-semibold mb-1.5"
            >
              <Users className="w-3.5 h-3.5" />
              {t.common.guests}
            </label>
            <select
              id="rooms-guests"
              value={guests}
              onChange={(e) => setGuests(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
            >
              <option value="">{t.common.any}</option>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {t.common.guestsPlusCount(n)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="rooms-type"
              className="block text-[11px] uppercase tracking-[0.16em] text-stone-500 font-semibold mb-1.5"
            >
              {t.roomsPage.roomType}
            </label>
            <select
              id="rooms-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
            >
              {ROOM_TYPE_FILTERS.map((filterType) => (
                <option key={filterType} value={filterType}>
                  {t.common.roomTypes[filterType]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-amber-900 text-[#FAF8F4] text-xs uppercase tracking-[0.16em] font-semibold transition cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              {t.roomsPage.search}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="py-2.5 px-3 rounded-xl border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50 transition cursor-pointer"
            >
              {t.roomsPage.clear}
            </button>
          </div>
        </form>

        {/* Results */}
        {rooms.length === 0 ? (
          <EmptyState message={t.roomsPage.emptyMessage} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {rooms.map((room) => (
              <div key={room.id} className="relative flex flex-col">
                <PublicEditTrigger
                  target={{ kind: 'room', roomId: room.id }}
                  label={`Edit ${room.name}`}
                  className="absolute top-3.5 right-3.5 z-20"
                />
                <Link
                  to="/rooms/$id"
                  params={{ id: room.id }}
                  search={{
                    ...(search.checkIn ? { checkIn: search.checkIn } : {}),
                    ...(search.checkOut ? { checkOut: search.checkOut } : {}),
                    ...(search.guests ? { guests: search.guests } : {}),
                  }}
                  className="group bg-white rounded-3xl overflow-hidden border border-stone-200/80 hover:shadow-xl transition duration-300 flex flex-col flex-1"
                >
                <div className="aspect-[4/3] bg-stone-200 overflow-hidden">
                  {room.images[0] ? (
                    <img
                      src={room.images[0]}
                      alt={room.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs uppercase tracking-widest text-stone-400">
                      {t.common.roomNumber(room.roomNumber)}
                    </div>
                  )}
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-stone-500">
                      <span>{t.common.roomTypes[room.type]}</span>
                      <span>{t.common.upToGuests(room.capacity)}</span>
                    </div>
                    <h2 className="text-xl font-serif text-stone-900 group-hover:text-amber-900 transition">
                      {room.name}
                    </h2>
                    {room.description && (
                      <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                        {room.description}
                      </p>
                    )}
                    {room.amenities.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {room.amenities.slice(0, 3).map((amenity) => (
                          <span
                            key={amenity}
                            className="px-2.5 py-0.5 rounded-full bg-stone-100 text-[11px] text-stone-600"
                          >
                            {amenity}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-stone-100 flex items-center justify-between">
                    <span className="text-base font-semibold text-stone-900">
                      {formatPrice(room.pricePerNight)}
                      <span className="text-xs font-normal text-stone-500">
                        {' '}
                        {t.common.perNight}
                      </span>
                    </span>
                    <span className="text-xs uppercase tracking-[0.16em] text-amber-900 font-semibold">
                      {t.roomsPage.viewAndReserve}
                    </span>
                  </div>
                </div>
              </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </PublicLayout>
  )
}
