import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  COOKIE_CONSENT_STORAGE_KEY,
  saveCookieConsent,
} from '#/lib/cookie-consent'
import {
  getMetaPixelId,
  revokeMetaPixelConsent,
  trackMetaLead,
  trackMetaPageView,
  trackMetaViewContent,
} from './meta-pixel'

describe('meta-pixel helpers', () => {
  beforeEach(() => {
    window.localStorage.removeItem(COOKIE_CONSENT_STORAGE_KEY)
    delete window.fbq
    delete window._fbq
    document
      .querySelectorAll('script[data-jwh-meta-pixel]')
      .forEach((el) => el.remove())
  })

  it('validates numeric Meta Pixel IDs', () => {
    expect(getMetaPixelId('123456789012345')).toBe('123456789012345')
    expect(getMetaPixelId('invalid-id')).toBe('')
    expect(getMetaPixelId('123')).toBe('')
    expect(getMetaPixelId('')).toBe('')
  })

  it('blocks Pixel script loading and tracking until targeting consent is granted', () => {
    saveCookieConsent({
      functional: true,
      performance: true,
      targeting: false,
    })

    trackMetaPageView('123456789012345')
    expect(window.fbq).toBeUndefined()
    expect(
      document.querySelector('script[data-jwh-meta-pixel="123456789012345"]'),
    ).toBeNull()

    // Grant targeting consent
    saveCookieConsent({
      functional: true,
      performance: true,
      targeting: true,
    })

    trackMetaPageView('123456789012345')
    expect(
      document.querySelector('script[data-jwh-meta-pixel="123456789012345"]'),
    ).not.toBeNull()

    const spy = vi.fn()
    window.fbq = spy

    trackMetaViewContent({
      pixelId: '123456789012345',
      contentName: 'Deluxe Ocean Room',
      contentId: 'room-1',
      value: 3500,
    })
    expect(spy).toHaveBeenCalledWith('track', 'ViewContent', {
      content_name: 'Deluxe Ocean Room',
      content_ids: ['room-1'],
      content_type: 'product',
      value: 3500,
      currency: 'PHP',
    })

    trackMetaLead({
      pixelId: '123456789012345',
      contentName: 'Deluxe Ocean Room',
      contentId: 'room-1',
      value: 7000,
      nights: 2,
    })
    expect(spy).toHaveBeenCalledWith('track', 'Lead', {
      content_name: 'Deluxe Ocean Room',
      content_ids: ['room-1'],
      content_type: 'product',
      value: 7000,
      currency: 'PHP',
      num_nights: 2,
    })

    revokeMetaPixelConsent()
    expect(spy).toHaveBeenCalledWith('consent', 'revoke')

    // Failed script load removes broken tag so later events can retry
    const script = document.querySelector<HTMLScriptElement>(
      'script[data-jwh-meta-pixel="123456789012345"]',
    )
    expect(script).not.toBeNull()
    script?.onerror?.(new Event('error'))
    expect(
      document.querySelector('script[data-jwh-meta-pixel="123456789012345"]'),
    ).toBeNull()
  })
})
