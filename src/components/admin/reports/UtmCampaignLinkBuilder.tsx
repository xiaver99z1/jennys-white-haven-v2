import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Megaphone } from 'lucide-react'
import { PUBLIC_SITE_ORIGIN } from '#/lib/constants/seo'

const DESTINATION_OPTIONS = [
  { path: '/rooms', label: 'Rooms & Live Availability (/rooms)' },
  { path: '/', label: 'Homepage (/)' },
  { path: '/explore', label: 'Explore Camotes Guide (/explore)' },
  { path: '/gallery', label: 'Photo Gallery (/gallery)' },
  { path: '/about', label: 'About Us (/about)' },
] as const

const PLATFORM_OPTIONS = [
  { value: 'facebook', medium: 'social', label: 'Facebook Post / Ad' },
  { value: 'instagram', medium: 'social', label: 'Instagram Reel / Bio' },
  { value: 'tiktok', medium: 'video', label: 'TikTok Video / Bio' },
  { value: 'messenger', medium: 'chat', label: 'Messenger Broadcast' },
  { value: 'google', medium: 'maps', label: 'Google Business Profile' },
] as const

function slugifyCampaign(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

export function UtmCampaignLinkBuilder() {
  const [destination, setDestination] = useState<string>('/rooms')
  const [source, setSource] = useState<string>('facebook')
  const [campaign, setCampaign] = useState<string>('summer-promo')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  )

  const generatedUrl = useMemo(() => {
    const platform = PLATFORM_OPTIONS.find((p) => p.value === source)
    const params = new URLSearchParams()
    params.set('utm_source', source)
    if (platform?.medium) {
      params.set('utm_medium', platform.medium)
    }
    const cleanCampaign = slugifyCampaign(campaign)
    if (cleanCampaign) {
      params.set('utm_campaign', cleanCampaign)
    }
    const normalizedPath = destination === '/' ? '/' : destination
    return `${PUBLIC_SITE_ORIGIN}${normalizedPath}?${params.toString()}`
  }, [destination, source, campaign])

  useEffect(() => {
    setCopyState('idle')
  }, [generatedUrl])

  useEffect(() => {
    if (copyState === 'idle') return
    const timer = window.setTimeout(() => setCopyState('idle'), 2200)
    return () => window.clearTimeout(timer)
  }, [copyState])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(generatedUrl)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">
          <Megaphone className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-stone-900">
            Social Media Ad Link Builder (UTM Tracker)
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Generate tagged links for Facebook, Instagram, TikTok, or Google
            Maps posts so clicks show up under{' '}
            <strong>Traffic Sources / Referrers</strong> above.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <label
            htmlFor="utm-destination"
            className="block font-semibold text-stone-700 mb-1"
          >
            Landing Page
          </label>
          <select
            id="utm-destination"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
          >
            {DESTINATION_OPTIONS.map((opt) => (
              <option key={opt.path} value={opt.path}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="utm-source"
            className="block font-semibold text-stone-700 mb-1"
          >
            Social Channel
          </label>
          <select
            id="utm-source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
          >
            {PLATFORM_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="utm-campaign"
            className="block font-semibold text-stone-700 mb-1"
          >
            Campaign Name
          </label>
          <input
            id="utm-campaign"
            type="text"
            maxLength={48}
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
            placeholder="e.g. summer-promo, whole-house-reel"
            className="w-full px-3 py-2 rounded-xl border border-stone-200 text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-xl bg-stone-50 border border-stone-200">
        <code className="flex-1 text-[11px] text-stone-700 break-all px-1.5 select-all">
          {generatedUrl}
        </code>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition cursor-pointer shrink-0"
        >
          {copyState === 'copied' ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              Copied!
            </>
          ) : copyState === 'failed' ? (
            <>
              <Copy className="w-3.5 h-3.5 text-rose-300" />
              Copy failed
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Copy Campaign Link
            </>
          )}
        </button>
      </div>
    </section>
  )
}
