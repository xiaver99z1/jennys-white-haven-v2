import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { AboutPageView } from './AboutPageView'
import { I18nProvider } from '#/lib/i18n'
import {
  DEFAULT_CMS_SECTIONS,
  serializeAboutConfig,
} from '#/lib/constants/cms'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    children,
    className,
  }: {
    to: string
    children: ReactNode
    className?: string
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

describe('AboutPageView', () => {
  const defaultAbout = DEFAULT_CMS_SECTIONS.find((s) => s.key === 'about')!

  beforeEach(() => {
    window.localStorage.clear()
  })

  it('renders a calm fallback state when About Us is unpublished or missing', () => {
    render(
      <I18nProvider>
        <AboutPageView aboutSection={{ ...defaultAbout, isPublished: false }} />
      </I18nProvider>,
    )

    expect(screen.getByText('About Us Page Unavailable')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Browse Rooms & Rates/i }),
    ).toHaveAttribute('href', '/rooms')
  })

  it('renders About Us copy, quote, CTA, and photo anchored to the configured paragraph', () => {
    render(
      <I18nProvider>
        <AboutPageView
          aboutSection={{
            ...defaultAbout,
            images: ['https://cdn.example.com/about-haven.webp'],
            metadata: {
              ...defaultAbout.metadata,
              aboutConfigJson: serializeAboutConfig({
                placement: 'left',
                paragraphIndex: 1,
                imageWidth: 'lg',
                imageCaption: 'Morning light across Santiago Bay.',
              }),
            },
          }}
        />
      </I18nProvider>,
    )

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      defaultAbout.title,
    )
    const figure = screen.getByTestId('about-editorial-photo')
    expect(figure).toHaveAttribute('data-placement', 'left')
    expect(figure).toHaveAttribute('data-paragraph-index', '1')
    expect(figure.className).toContain('md:float-left')
    expect(figure.className).toContain('md:w-[54%]')
    expect(
      screen.getByText('Morning light across Santiago Bay.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(new RegExp(defaultAbout.metadata.quote)),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Explore Our Rooms/i }),
    ).toHaveAttribute('href', '/rooms')
  })

  it('keeps editorial photo visible when story body is empty and supports custom/query CTA links safely', () => {
    const { rerender } = render(
      <I18nProvider>
        <AboutPageView
          aboutSection={{
            ...defaultAbout,
            body: '',
            images: ['https://cdn.example.com/about-haven.webp'],
            ctaLabel: 'Browse Deluxe Rooms',
            ctaHref: '/rooms?type=Deluxe',
            metadata: {
              ...defaultAbout.metadata,
              aboutConfigJson: serializeAboutConfig({
                placement: 'left',
                paragraphIndex: 0,
                imageWidth: 'md',
                imageCaption: 'Empty body fallback banner',
              }),
            },
          }}
        />
      </I18nProvider>,
    )

    expect(screen.getByTestId('about-editorial-photo')).toBeInTheDocument()
    expect(
      screen.getByText('Empty body fallback banner'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Browse Deluxe Rooms/i }),
    ).toHaveAttribute('href', '/rooms?type=Deluxe')

    rerender(
      <I18nProvider>
        <AboutPageView
          aboutSection={{
            ...defaultAbout,
            ctaLabel: 'Unsafe Link',
            ctaHref: 'javascript:alert(1)',
          }}
        />
      </I18nProvider>,
    )
    expect(
      screen.getByRole('link', { name: /Unsafe Link/i }),
    ).toHaveAttribute('href', '/rooms')
  })
})
