import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { addDays, format, startOfToday } from 'date-fns'
import type { ReactNode } from 'react'
import { HeroCarouselSection } from './HeroCarouselSection'
import {
  DEFAULT_CMS_SECTIONS,
  DEFAULT_HERO_CONFIG,
  serializeHeroConfig,
} from '#/lib/constants/cms'
import type { CmsSectionData } from '#/types'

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

describe('HeroCarouselSection', () => {
  const defaultHero = DEFAULT_CMS_SECTIONS.find((s) => s.key === 'hero')!

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders carousel slides with per-slide text, single CTA, single check-in/out bar, and no eyebrow', () => {
    const onSearch = vi.fn()
    const hero: CmsSectionData = {
      ...defaultHero,
      ctaLabel: 'Explore Rooms',
      ctaHref: '/rooms',
      metadata: {
        eyebrow: 'Should Never Appear',
        heroConfigJson: serializeHeroConfig({
          ...DEFAULT_HERO_CONFIG,
          autoplay: true,
          intervalMs: 4000,
          slides: [
            {
              id: 's1',
              image: 'https://cdn.example.com/slide1.webp',
              contentHtml:
                '<p><span style="font-size: 48px; font-weight: bold">Slide One Title</span></p>',
              showText: true,
              textPosition: { x: 10, y: 30 },
              imageZoom: 1.2,
              imageFocalX: 45,
              imageFocalY: 55,
              mobileTextPosition: { x: 48, y: 24 },
              mobileTextWidth: 84,
              mobileTextScale: 0.6,
              mobileImageFit: 'contain',
              mobileImageZoom: 0.95,
              mobileImageFocalX: 35,
              mobileImageFocalY: 40,
            },
            {
              id: 's2',
              image: 'https://cdn.example.com/slide2.webp',
              contentHtml:
                '<p><em>Slide Two Subtitle</em><br /><span>Relax</span></p>',
              showText: true,
              textPosition: { x: 50, y: 40 },
            },
          ],
        }),
      },
    }

    render(<HeroCarouselSection hero={hero} onSearch={onSearch} />)

    expect(screen.queryByText('Should Never Appear')).not.toBeInTheDocument()
    const titleSpan = screen.getByText('Slide One Title')
    expect(titleSpan).toBeInTheDocument()
    expect(titleSpan.getAttribute('style')).toContain(
      'max(12px, calc(48px * var(--hero-font-scale, 1)))',
    )
    const textContainer = titleSpan.closest('[style*="--mhx"]')
    expect(textContainer?.getAttribute('style')).toContain('--mhx: 48%')
    expect(textContainer?.getAttribute('style')).toContain('--mhy: 24%')
    expect(textContainer?.getAttribute('style')).toContain('--mhw: 84%')
    expect(textContainer?.getAttribute('style')).toContain('--mscale: 0.6')
    const slide1Img = screen.getByAltText('Hero slide 1')
    expect(slide1Img.getAttribute('style')).toContain('--m-focal-x: 35%')
    expect(slide1Img.getAttribute('style')).toContain('--m-focal-y: 40%')
    expect(slide1Img.getAttribute('style')).toContain('--m-zoom: 0.95')
    expect(slide1Img.getAttribute('style')).toContain('--d-zoom: 1.2')
    expect(slide1Img.className).toContain('object-contain')
    expect(slide1Img.className).toContain('md:object-cover')
    expect(screen.getAllByRole('link', { name: /Explore Rooms/i })).toHaveLength(
      1,
    )
    expect(
      screen.getAllByRole('button', { name: /Check Availability/i }),
    ).toHaveLength(1)

    // Navigate to next slide via button
    fireEvent.click(screen.getByRole('button', { name: 'Next hero slide' }))
    expect(screen.getByText('Slide Two Subtitle')).toBeInTheDocument()

    // Navigate back via previous button
    fireEvent.click(screen.getByRole('button', { name: 'Previous hero slide' }))
    expect(screen.getByText('Slide One Title')).toBeInTheDocument()

    // Autoplay advances slide when not hovered
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(screen.getByText('Slide Two Subtitle')).toBeInTheDocument()

    // Hovering pauses autoplay
    const section = screen.getByLabelText('Hero showcase')
    fireEvent.mouseEnter(section)
    act(() => {
      vi.advanceTimersByTime(8000)
    })
    expect(screen.getByText('Slide Two Subtitle')).toBeInTheDocument()
    fireEvent.mouseLeave(section)

    // Keyboard/touch Pause & Play button stops and resumes autoplay
    const pauseBtn = screen.getByRole('button', {
      name: 'Pause hero slideshow',
    })
    fireEvent.click(pauseBtn)
    expect(pauseBtn).toHaveAttribute('aria-pressed', 'true')
    act(() => {
      vi.advanceTimersByTime(8000)
    })
    expect(screen.getByText('Slide Two Subtitle')).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Play hero slideshow' }),
    )

    // Keyboard focus inside hero also pauses autoplay
    const checkInInput = screen.getByLabelText(/Check-in/i)
    fireEvent.focus(checkInInput)
    act(() => {
      vi.advanceTimersByTime(8000)
    })
    expect(screen.getByText('Slide Two Subtitle')).toBeInTheDocument()
    fireEvent.blur(checkInInput)

    // Dot indicator switches directly to slide 1
    fireEvent.click(screen.getByRole('tab', { name: 'Go to slide 1' }))
    expect(screen.getByText('Slide One Title')).toBeInTheDocument()

    // Submit availability form via dual-month StayDateRangePicker calendar
    const today = startOfToday()
    const checkInDate = addDays(today, 2)
    const checkOutDate = addDays(today, 4)

    fireEvent.click(screen.getByLabelText(/Check-in/i))
    fireEvent.click(
      screen.getByRole('button', {
        name: new RegExp(format(checkInDate, 'MMMM do, yyyy'), 'i'),
      }),
    )
    fireEvent.click(
      screen.getByRole('button', {
        name: new RegExp(format(checkOutDate, 'MMMM do, yyyy'), 'i'),
      }),
    )
    fireEvent.change(screen.getByLabelText(/Guests/i), {
      target: { value: '4' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Check Availability/i }))

    expect(onSearch).toHaveBeenCalledWith({
      checkIn: format(checkInDate, 'yyyy-MM-dd'),
      checkOut: format(checkOutDate, 'yyyy-MM-dd'),
      guests: 4,
    })
  })

  it('respects visibility toggles to hide slide text, Explore Rooms button, and check-in/out bar', () => {
    const hero: CmsSectionData = {
      ...defaultHero,
      ctaLabel: 'Explore Rooms',
      metadata: {
        heroConfigJson: serializeHeroConfig({
          ...DEFAULT_HERO_CONFIG,
          showCta: false,
          showBookingBar: false,
          slides: [
            {
              id: 'only-slide',
              image: '',
              contentHtml: '<p>Hidden Text</p>',
              showText: false,
              textPosition: { x: 10, y: 20 },
            },
          ],
        }),
      },
    }

    render(<HeroCarouselSection hero={hero} onSearch={vi.fn()} />)

    expect(screen.queryByText('Hidden Text')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Explore Rooms/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Check Availability/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Next hero slide' }),
    ).not.toBeInTheDocument()
  })

  it('fills full mobile viewport height, supports horizontal touch swipe, and renders crisp unblurred video slides', () => {
    const hero: CmsSectionData = {
      ...defaultHero,
      metadata: {
        heroConfigJson: serializeHeroConfig({
          ...DEFAULT_HERO_CONFIG,
          autoplay: false,
          slides: [
            {
              id: 'vid-slide',
              mediaType: 'video',
              image: 'https://cdn.example.com/poster.webp',
              videoUrl: '/api/media/view?key=cms%2Floop.mp4',
              contentHtml: '<p>Video Slide One</p>',
              showText: true,
              textPosition: { x: 50, y: 40 },
              mobileImageFit: 'contain',
            },
            {
              id: 'photo-slide',
              mediaType: 'image',
              image: 'https://cdn.example.com/slide2.webp',
              contentHtml: '<p>Photo Slide Two</p>',
              showText: true,
              textPosition: { x: 50, y: 40 },
            },
          ],
        }),
      },
    }

    const { container } = render(
      <HeroCarouselSection hero={hero} onSearch={vi.fn()} />,
    )

    // Full mobile viewport height (no 600px cap) + touch-pan-y for vertical scrolling
    const section = screen.getByLabelText('Hero showcase')
    expect(section.className).toContain('h-[calc(100svh-4rem)]')
    expect(section.className).toContain('touch-pan-y')

    // Crisp unblurred video slide (no blur class on video and no blurred ambient duplicate)
    const video = container.querySelector<HTMLVideoElement>('video')
    expect(video).not.toBeNull()
    expect(video?.getAttribute('src')).toBe(
      '/api/media/view?key=cms%2Floop.mp4',
    )
    expect(video?.getAttribute('poster')).toBe(
      'https://cdn.example.com/poster.webp',
    )
    expect(video?.className).not.toContain('blur')
    expect(container.querySelectorAll('video')).toHaveLength(1)

    // Touch swipe left advances to Slide 2
    fireEvent.touchStart(section, { touches: [{ clientX: 280, clientY: 200 }] })
    fireEvent.touchEnd(section, {
      changedTouches: [{ clientX: 180, clientY: 205 }],
    })
    expect(screen.getByText('Photo Slide Two')).toBeInTheDocument()

    // Vertical scroll gesture must NOT switch slides
    fireEvent.touchStart(section, { touches: [{ clientX: 200, clientY: 320 }] })
    fireEvent.touchEnd(section, {
      changedTouches: [{ clientX: 210, clientY: 120 }],
    })
    expect(screen.getByText('Photo Slide Two')).toBeInTheDocument()

    // Touch swipe right returns to Slide 1
    fireEvent.touchStart(section, { touches: [{ clientX: 120, clientY: 200 }] })
    fireEvent.touchEnd(section, {
      changedTouches: [{ clientX: 240, clientY: 205 }],
    })
    expect(screen.getByText('Video Slide One')).toBeInTheDocument()
  })
})
