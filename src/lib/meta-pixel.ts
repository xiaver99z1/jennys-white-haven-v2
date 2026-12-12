import { readCookieConsent } from '#/lib/cookie-consent'

type FbqFunction = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue?: unknown[]
  push?: (...args: unknown[]) => void
  loaded?: boolean
  version?: string
}

declare global {
  interface Window {
    fbq?: FbqFunction
    _fbq?: FbqFunction
  }
}

const META_PIXEL_ID_RE = /^\d{5,20}$/

/**
 * Returns the configured Meta Pixel ID (`VITE_META_PIXEL_ID`) if valid (5-20 digits),
 * or empty string when unset/invalid.
 */
export function getMetaPixelId(
  override?: string | null,
): string {
  const raw = (
    override ?? (import.meta.env.VITE_META_PIXEL_ID as string | undefined)
  )?.trim()
  return raw && META_PIXEL_ID_RE.test(raw) ? raw : ''
}

function hasTargetingConsent(): boolean {
  return Boolean(readCookieConsent()?.targeting)
}

/**
 * Loads Meta's `fbevents.js` script once and grants Pixel consent.
 * Must only be called when the visitor has granted Targeting Cookies consent.
 */
export function ensureMetaPixelLoaded(pixelId: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false
  }
  if (!META_PIXEL_ID_RE.test(pixelId) || !hasTargetingConsent()) {
    return false
  }

  const existing = document.querySelector<HTMLScriptElement>(
    `script[data-jwh-meta-pixel="${pixelId}"]`,
  )

  if (!existing) {
    if (!window.fbq) {
      const fbqStub: FbqFunction = function (...args: unknown[]) {
        if (fbqStub.callMethod) {
          fbqStub.callMethod(...args)
        } else {
          fbqStub.queue?.push(args)
        }
      }
      fbqStub.queue = []
      fbqStub.push = fbqStub
      fbqStub.loaded = true
      fbqStub.version = '2.0'
      window.fbq = fbqStub
      window._fbq = fbqStub
    }

    window.fbq('consent', 'grant')
    window.fbq('init', pixelId)

    const script = document.createElement('script')
    script.async = true
    script.src = 'https://connect.facebook.net/en_US/fbevents.js'
    script.dataset.jwhMetaPixel = pixelId
    script.onerror = () => {
      script.remove()
    }
    document.head.appendChild(script)
  } else {
    window.fbq?.('consent', 'grant')
  }

  return true
}

/**
 * Immediately revokes Meta Pixel consent when the visitor disables Targeting Cookies.
 */
export function revokeMetaPixelConsent(): void {
  if (typeof window === 'undefined') return
  window.fbq?.('consent', 'revoke')
}

export function trackMetaPageView(pixelId = getMetaPixelId()): void {
  if (!pixelId || !hasTargetingConsent()) return
  if (!ensureMetaPixelLoaded(pixelId)) return
  window.fbq?.('track', 'PageView')
}

export function trackMetaViewContent(params: {
  contentName: string
  contentId: string
  value?: number
  currency?: string
  pixelId?: string
}): void {
  const pixelId = params.pixelId ?? getMetaPixelId()
  if (!pixelId || !hasTargetingConsent()) return
  if (!ensureMetaPixelLoaded(pixelId)) return
  window.fbq?.('track', 'ViewContent', {
    content_name: params.contentName,
    content_ids: [params.contentId],
    content_type: 'product',
    ...(typeof params.value === 'number' && Number.isFinite(params.value)
      ? { value: params.value, currency: params.currency ?? 'PHP' }
      : {}),
  })
}

export function trackMetaLead(params: {
  contentName: string
  contentId: string
  value?: number
  currency?: string
  nights?: number
  pixelId?: string
}): void {
  const pixelId = params.pixelId ?? getMetaPixelId()
  if (!pixelId || !hasTargetingConsent()) return
  if (!ensureMetaPixelLoaded(pixelId)) return
  window.fbq?.('track', 'Lead', {
    content_name: params.contentName,
    content_ids: [params.contentId],
    content_type: 'product',
    ...(typeof params.value === 'number' && Number.isFinite(params.value)
      ? { value: params.value, currency: params.currency ?? 'PHP' }
      : {}),
    ...(typeof params.nights === 'number' ? { num_nights: params.nights } : {}),
  })
}
