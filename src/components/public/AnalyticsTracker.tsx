import { useEffect, useRef, useState } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { Analytics as VercelAnalytics } from '@vercel/analytics/react'
import type { BeforeSendEvent } from '@vercel/analytics/react'
import { COOKIE_CONSENT_EVENT, readCookieConsent } from '#/lib/cookie-consent'
import type { CookieConsentPreferences } from '#/lib/cookie-consent'
import {
  ensureMetaPixelLoaded,
  getMetaPixelId,
  revokeMetaPixelConsent,
  trackMetaPageView,
} from '#/lib/meta-pixel'
import { recordPageView } from '#/server/analytics-actions'

const VISITOR_SESSION_KEY = 'jwh_analytics_visitor_id'

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
    [key: `ga-disable-${string}`]: boolean | undefined
  }
}

function getOrCreateSessionVisitorId(): string {
  if (typeof window === 'undefined') return 'anon'
  try {
    const existing = window.sessionStorage.getItem(VISITOR_SESSION_KEY)
    if (existing) return existing
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    window.sessionStorage.setItem(VISITOR_SESSION_KEY, created)
    return created
  } catch {
    return 'anon'
  }
}

function getGaMeasurementId(): string {
  const id = (
    import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined
  )?.trim()
  return id && /^G-[A-Z0-9]+$/i.test(id) ? id : ''
}

function pushToDataLayer() {
  // gtag.js requires the native Arguments object rather than a plain Array
  window.dataLayer?.push(arguments)
}

function ensureGaScriptLoaded(measurementId: string) {
  if (typeof document === 'undefined' || !measurementId) return
  window[`ga-disable-${measurementId}`] = false
  const existing = document.querySelector<HTMLScriptElement>(
    `script[data-jwh-ga="${measurementId}"]`,
  )
  if (!existing) {
    window.dataLayer = window.dataLayer || []
    window.gtag = pushToDataLayer
    window.gtag('js', new Date())
    window.gtag('consent', 'default', {
      analytics_storage: 'granted',
    })
    window.gtag('config', measurementId, {
      anonymize_ip: true,
      send_page_view: false,
    })

    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`
    script.dataset.jwhGa = measurementId
    document.head.appendChild(script)
  } else {
    window.gtag?.('consent', 'update', {
      analytics_storage: 'granted',
    })
  }
}

export function isSensitiveAnalyticsPath(pathname?: string | null): boolean {
  if (!pathname) return true
  return (
    pathname.startsWith('/admin') ||
    pathname === '/review-invite' ||
    pathname.startsWith('/review-invite/') ||
    pathname === '/verify-email' ||
    pathname.startsWith('/verify-email/') ||
    pathname === '/reset-password' ||
    pathname.startsWith('/reset-password/')
  )
}

export function filterVercelAnalyticsEvent(
  event: BeforeSendEvent,
): BeforeSendEvent | null {
  if (!readCookieConsent()?.performance) return null
  try {
    const parsed = new URL(event.url)
    if (isSensitiveAnalyticsPath(parsed.pathname)) return null
  } catch {
    // Allow non-URL paths if consent is active
  }
  return event
}

function readCurrentUtmParams(): {
  utmSource: string
  utmMedium: string
  utmCampaign: string
} {
  if (typeof window === 'undefined') {
    return { utmSource: '', utmMedium: '', utmCampaign: '' }
  }
  try {
    const params = new URLSearchParams(window.location.search)
    return {
      utmSource: params.get('utm_source')?.trim() ?? '',
      utmMedium: params.get('utm_medium')?.trim() ?? '',
      utmCampaign: params.get('utm_campaign')?.trim() ?? '',
    }
  } catch {
    return { utmSource: '', utmMedium: '', utmCampaign: '' }
  }
}

export function AnalyticsTracker() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const [hasPerformanceConsent, setHasPerformanceConsent] = useState(false)
  const [hasTargetingConsent, setHasTargetingConsent] = useState(false)
  const lastTrackedPathRef = useRef<string | null>(null)
  const lastMetaTrackedPathRef = useRef<string | null>(null)
  const hasSentInitialReferrerRef = useRef(false)
  const gaMeasurementId = getGaMeasurementId()
  const metaPixelId = getMetaPixelId()

  useEffect(() => {
    const syncConsent = (prefs: CookieConsentPreferences | null) => {
      const allowedPerformance = Boolean(prefs?.performance)
      const allowedTargeting = Boolean(prefs?.targeting)
      setHasPerformanceConsent(allowedPerformance)
      setHasTargetingConsent(allowedTargeting)
      if (typeof window !== 'undefined') {
        if (!allowedPerformance) {
          // Immediately block any already-loaded Vercel Analytics script
          window.va?.('beforeSend', () => null)
          if (gaMeasurementId) {
            window[`ga-disable-${gaMeasurementId}`] = true
            window.gtag?.('consent', 'update', {
              analytics_storage: 'denied',
            })
          }
        } else {
          window.va?.('beforeSend', filterVercelAnalyticsEvent)
          if (gaMeasurementId) {
            window[`ga-disable-${gaMeasurementId}`] = false
          }
        }

        if (metaPixelId) {
          if (allowedTargeting) {
            ensureMetaPixelLoaded(metaPixelId)
          } else {
            revokeMetaPixelConsent()
          }
        }
      }
    }

    syncConsent(readCookieConsent())

    const handleConsentUpdate = (event: Event) => {
      const detail = (
        event as CustomEvent<CookieConsentPreferences | undefined>
      ).detail
      syncConsent(detail ?? readCookieConsent())
    }

    window.addEventListener(COOKIE_CONSENT_EVENT, handleConsentUpdate)
    return () =>
      window.removeEventListener(COOKIE_CONSENT_EVENT, handleConsentUpdate)
  }, [gaMeasurementId, metaPixelId])

  useEffect(() => {
    if (!hasPerformanceConsent) {
      lastTrackedPathRef.current = null
      return
    }
    if (isSensitiveAnalyticsPath(pathname)) return
    if (lastTrackedPathRef.current === pathname) return
    lastTrackedPathRef.current = pathname

    const referrer =
      !hasSentInitialReferrerRef.current && typeof document !== 'undefined'
        ? document.referrer
        : ''
    hasSentInitialReferrerRef.current = true

    const { utmSource, utmMedium, utmCampaign } = readCurrentUtmParams()
    const visitorId = getOrCreateSessionVisitorId()
    void recordPageView({
      data: {
        path: pathname,
        referrer,
        visitorId,
        utmSource,
        utmMedium,
        utmCampaign,
      },
    }).catch(() => {
      // Never surface analytics network errors to guests
    })

    if (gaMeasurementId) {
      ensureGaScriptLoaded(gaMeasurementId)
      window.gtag?.('event', 'page_view', {
        page_path: pathname,
        page_location:
          typeof window !== 'undefined' ? window.location.href : undefined,
        page_title: typeof document !== 'undefined' ? document.title : '',
      })
    }
  }, [hasPerformanceConsent, pathname, gaMeasurementId])

  useEffect(() => {
    if (!hasTargetingConsent || !metaPixelId) {
      lastMetaTrackedPathRef.current = null
      return
    }
    if (isSensitiveAnalyticsPath(pathname)) return
    if (lastMetaTrackedPathRef.current === pathname) return
    lastMetaTrackedPathRef.current = pathname

    trackMetaPageView(metaPixelId)
  }, [hasTargetingConsent, metaPixelId, pathname])

  // Render Vercel Web Analytics only when the guest has granted Performance Cookies consent
  if (!hasPerformanceConsent) return null
  return <VercelAnalytics beforeSend={filterVercelAnalyticsEvent} />
}
