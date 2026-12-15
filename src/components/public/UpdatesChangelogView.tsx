import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeft,
  Calendar,
  Code2,
  GitBranch,
  History,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import {
  APP_AUTHOR,
  APP_RELEASES,
  CURRENT_APP_VERSION,
  RELEASE_CATEGORY_ORDER,
  RELEASE_CATEGORY_STYLE,
  RELEASE_SCOPE_ORDER,
  filterReleases,
} from '#/lib/constants/releases'
import { useI18n } from '#/lib/i18n'
import type { ReleaseChangeCategory, ReleaseScope } from '#/types'

export function UpdatesChangelogView() {
  const { t, formatStayDate } = useI18n()
  const u = t.updates

  const [selectedCategory, setSelectedCategory] = useState<
    ReleaseChangeCategory | 'all'
  >('all')
  const [selectedScope, setSelectedScope] = useState<ReleaseScope | 'all'>(
    'all',
  )
  const [searchQuery, setSearchQuery] = useState('')

  const totalChangesCount = useMemo(
    () => APP_RELEASES.reduce((sum, rel) => sum + rel.changes.length, 0),
    [],
  )

  const filteredReleases = useMemo(
    () =>
      filterReleases(APP_RELEASES, {
        category: selectedCategory,
        scope: selectedScope,
        query: searchQuery,
      }),
    [selectedCategory, selectedScope, searchQuery],
  )

  const visibleChangesCount = useMemo(
    () => filteredReleases.reduce((sum, rel) => sum + rel.changes.length, 0),
    [filteredReleases],
  )

  const hasActiveFilter =
    selectedCategory !== 'all' ||
    selectedScope !== 'all' ||
    searchQuery.trim().length > 0

  function resetFilters() {
    setSelectedCategory('all')
    setSelectedScope('all')
    setSearchQuery('')
  }

  return (
    <div className="bg-[#FAF8F4]">
      {/* Editorial Header */}
      <section className="border-b border-stone-200/70 bg-gradient-to-b from-[#F5EFE6]/80 to-[#FAF8F4]">
        <div className="max-w-6xl mx-auto px-6 lg:px-10 py-14 sm:py-16 lg:py-20">
          <div className="max-w-3xl">
            <p className="text-[11px] uppercase tracking-[0.28em] text-amber-800/90 font-semibold">
              {u.eyebrow}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl text-stone-900 mt-3 leading-[1.12]">
              {u.title}
            </h1>
            <p className="text-base sm:text-lg text-stone-600 font-light mt-4 leading-relaxed">
              {u.subtitle}
            </p>
          </div>

          {/* Key Version Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-9">
            <div className="rounded-2xl border border-stone-200/80 bg-white/85 px-5 py-4 flex items-center gap-4">
              <span className="size-10 rounded-xl bg-amber-50 border border-amber-200/70 text-amber-800 flex items-center justify-center shrink-0">
                <Sparkles className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
                  {u.currentVersionLabel}
                </p>
                <p className="text-xl font-semibold text-stone-900 mt-0.5 font-mono">
                  v{CURRENT_APP_VERSION}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200/80 bg-white/85 px-5 py-4 flex items-center gap-4">
              <span className="size-10 rounded-xl bg-stone-100 border border-stone-200/70 text-stone-700 flex items-center justify-center shrink-0">
                <GitBranch className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
                  {u.releasesCountLabel}
                </p>
                <p className="text-xl font-semibold text-stone-900 mt-0.5">
                  {APP_RELEASES.length}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200/80 bg-white/85 px-5 py-4 flex items-center gap-4">
              <span className="size-10 rounded-xl bg-stone-100 border border-stone-200/70 text-stone-700 flex items-center justify-center shrink-0">
                <History className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
                  {u.changesCountLabel}
                </p>
                <p className="text-xl font-semibold text-stone-900 mt-0.5">
                  {totalChangesCount}
                </p>
              </div>
            </div>
          </div>

          {/* Author & Developer Attribution Card */}
          <div className="mt-6 rounded-2xl border border-stone-200/80 bg-[#F3EFE7]/80 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="flex items-start sm:items-center gap-4">
              <div
                aria-hidden="true"
                className="size-12 sm:size-14 rounded-2xl bg-stone-900 text-[#FAF8F4] font-serif text-lg sm:text-xl flex items-center justify-center shrink-0 shadow-sm"
              >
                JS
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.22em] text-amber-800 font-semibold">
                  {u.developedByHeading}
                </p>
                <p className="font-serif text-2xl text-stone-900 leading-tight mt-0.5">
                  {APP_AUTHOR.name}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 mt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Code2 className="size-3.5 text-amber-800" aria-hidden="true" />
                    {APP_AUTHOR.role}
                  </span>
                  <span aria-hidden="true" className="text-stone-300">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5 text-amber-800" aria-hidden="true" />
                    {APP_AUTHOR.location}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:max-w-md">
              <p className="text-[10px] uppercase tracking-[0.2em] text-stone-500 font-semibold mb-2">
                {u.techStackLabel}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {APP_AUTHOR.stack.map((tech) => (
                  <span
                    key={tech}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/90 text-stone-700 border border-stone-200/80"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Toolbar & Release Timeline */}
      <section className="max-w-6xl mx-auto px-6 lg:px-10 py-10 sm:py-12 lg:py-14">
        {/* Search & Filter Controls */}
        <div className="rounded-2xl border border-stone-200/80 bg-white/90 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="relative">
            <Search
              className="size-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={u.searchPlaceholder}
              aria-label={u.searchPlaceholder}
              className="w-full rounded-xl border border-stone-200 bg-[#FAF8F4]/70 pl-10 pr-10 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40 focus:border-amber-700/50 transition"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={u.clearSearch}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition cursor-pointer"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            {/* Category filter */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] uppercase tracking-[0.16em] text-stone-500 font-semibold mr-1">
                {u.filterCategoryLabel}:
              </span>
              <button
                type="button"
                aria-pressed={selectedCategory === 'all'}
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40 ${
                  selectedCategory === 'all'
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80'
                }`}
              >
                {u.allFilter}
              </button>
              {RELEASE_CATEGORY_ORDER.map((category) => {
                const isActive = selectedCategory === category
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSelectedCategory(category)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40 ${
                      isActive
                        ? 'bg-stone-900 text-white'
                        : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80'
                    }`}
                  >
                    {u.categories[category]}
                  </button>
                )
              })}
            </div>

            {/* Scope filter */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] uppercase tracking-[0.16em] text-stone-500 font-semibold mr-1">
                {u.filterScopeLabel}:
              </span>
              <button
                type="button"
                aria-pressed={selectedScope === 'all'}
                onClick={() => setSelectedScope('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40 ${
                  selectedScope === 'all'
                    ? 'bg-amber-800 text-white'
                    : 'bg-[#F3EFE7] text-stone-700 hover:bg-stone-200/80'
                }`}
              >
                {u.allFilter}
              </button>
              {RELEASE_SCOPE_ORDER.map((scope) => {
                const isActive = selectedScope === scope
                return (
                  <button
                    key={scope}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSelectedScope(scope)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40 ${
                      isActive
                        ? 'bg-amber-800 text-white'
                        : 'bg-[#F3EFE7] text-stone-700 hover:bg-stone-200/80'
                    }`}
                  >
                    {u.scopes[scope]}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 text-xs text-stone-500">
            <p>{u.showingSummary(filteredReleases.length, visibleChangesCount)}</p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-amber-800 hover:text-amber-950 font-medium underline underline-offset-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40 rounded"
              >
                {u.clearFilters}
              </button>
            )}
          </div>
        </div>

        {/* Main Content Grid: Sticky Version Index + Release Timeline */}
        {filteredReleases.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-stone-200/80 bg-white/80 px-6 py-14 text-center">
            <p className="font-serif text-2xl text-stone-900">
              {u.noMatchesTitle}
            </p>
            <p className="text-sm text-stone-500 mt-2 max-w-md mx-auto">
              {u.noMatchesSubtitle}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-stone-900 text-white text-xs uppercase tracking-[0.16em] hover:bg-stone-800 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40"
            >
              {u.clearFilters}
            </button>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)] gap-8 lg:gap-10 items-start">
            {/* Desktop Sticky Version Jump Index */}
            <aside
              aria-label={u.jumpToVersion}
              className="hidden lg:block sticky top-28 space-y-2"
            >
              <p className="text-[11px] uppercase tracking-[0.22em] text-stone-500 font-semibold px-3 mb-2">
                {u.jumpToVersion}
              </p>
              <nav className="space-y-1">
                {filteredReleases.map((release) => (
                  <a
                    key={release.version}
                    href={`#v${release.version}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs text-stone-600 hover:text-stone-950 hover:bg-[#F3EFE7] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40"
                  >
                    <span className="font-mono font-semibold text-stone-900 inline-flex items-center gap-1.5">
                      {release.isLatest && (
                        <span
                          className="size-1.5 rounded-full bg-emerald-500"
                          aria-hidden="true"
                        />
                      )}
                      v{release.version}
                    </span>
                    <span className="text-[11px] text-stone-400">
                      {formatStayDate(release.date)}
                    </span>
                  </a>
                ))}
              </nav>
            </aside>

            {/* Vertical Release Timeline */}
            <div className="relative space-y-6 sm:space-y-8 sm:pl-6 sm:border-l sm:border-stone-200/90">
              {filteredReleases.map((release) => (
                <article
                  key={release.version}
                  id={`v${release.version}`}
                  className="relative scroll-mt-28 rounded-2xl border border-stone-200/80 bg-white/95 p-6 sm:p-7 shadow-xs"
                >
                  {/* Timeline Node Dot */}
                  <span
                    aria-hidden="true"
                    className={`hidden sm:block absolute -left-[31px] top-8 size-3 rounded-full ring-4 ring-[#FAF8F4] ${
                      release.isLatest ? 'bg-amber-700' : 'bg-stone-300'
                    }`}
                  />

                  {/* Release Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center px-3 py-1 rounded-full bg-stone-900 text-[#FAF8F4] font-mono text-xs font-semibold tracking-wide">
                        v{release.version}
                      </span>
                      {release.isLatest && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[11px] font-semibold uppercase tracking-[0.14em]">
                          {u.latestBadge}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 text-xs text-stone-500">
                        <Calendar className="size-3.5 text-stone-400" aria-hidden="true" />
                        <time dateTime={release.date}>
                          {formatStayDate(release.date)}
                        </time>
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-stone-400">
                      {u.changesLabel(release.changes.length)}
                    </span>
                  </div>

                  {/* Release Title & Summary */}
                  <div className="mt-4">
                    <h2 className="font-serif text-2xl sm:text-[26px] text-stone-900 leading-snug">
                      {release.title}
                    </h2>
                    <p className="text-sm text-stone-600 leading-relaxed mt-2">
                      {release.summary}
                    </p>
                  </div>

                  {/* Structured Changes List */}
                  <ul className="mt-5 space-y-3">
                    {release.changes.map((item) => {
                      const catStyle = RELEASE_CATEGORY_STYLE[item.category]
                      return (
                        <li
                          key={`${release.version}-${item.title}`}
                          className="rounded-xl bg-[#FAF8F4]/80 border border-stone-200/60 p-4"
                        >
                          <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${catStyle.badgeClass}`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${catStyle.dotClass}`}
                                aria-hidden="true"
                              />
                              {u.categories[item.category]}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white text-stone-500 border border-stone-200/80 text-[10px] uppercase tracking-[0.12em] font-medium">
                              {u.scopes[item.scope]}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-stone-900">
                            {item.title}
                          </p>
                          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed mt-1">
                            {item.detail}
                          </p>
                        </li>
                      )
                    })}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* Footer Return Link */}
        <div className="mt-12 pt-8 border-t border-stone-200/70 flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-stone-700 hover:text-amber-900 font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/40 rounded"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {u.backToHome}
          </Link>
          <p className="text-xs text-stone-500">
            {t.footer.developedBy}{' '}
            <span className="font-medium text-stone-800">{APP_AUTHOR.name}</span>
          </p>
        </div>
      </section>
    </div>
  )
}
