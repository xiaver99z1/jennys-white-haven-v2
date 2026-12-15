import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { ExploreGuideView } from './ExploreGuideView'
import {
  DEFAULT_CMS_SECTIONS,
  serializeTouristSpots,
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

describe('ExploreGuideView', () => {
  const defaultExplore = DEFAULT_CMS_SECTIONS.find((s) => s.key === 'explore')!

  it('renders interactive Camotes map with Jenny\'s White Haven pin, filters spots, and scrolls/highlights on map click', async () => {
    const scrollIntoViewMock = vi.fn()
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock

    render(<ExploreGuideView exploreSection={defaultExplore} />)

    expect(
      screen.getByRole('heading', { name: 'Explore Camotes Island' }),
    ).toBeInTheDocument()
    // Interactive map renders with Jenny's White Haven pin
    expect(
      screen.getByRole('region', {
        name: 'Interactive Camotes Islands Tourist Map',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: /Jenny's White Haven Resort Location/i,
      }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('heading', { name: 'Santiago Bay White Beach' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Lake Danao Park' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Bukilat Cave' }),
    ).toBeInTheDocument()

    // Filter to Cave & Lagoon
    fireEvent.click(screen.getByRole('tab', { name: 'Cave & Lagoon' }))
    expect(
      screen.getByRole('heading', { name: 'Bukilat Cave' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Santiago Bay White Beach' }),
    ).not.toBeInTheDocument()

    // Hovering a hotspot on the map shows its tooltip, and clicking resets filter, scrolls, and fades highlight
    const santiagoHotspot = screen.getByRole('button', {
      name: 'Jump to Santiago Bay White Beach details',
    })
    fireEvent.mouseEnter(santiagoHotspot)
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      /Santiago Bay White Beach/i,
    )

    fireEvent.click(santiagoHotspot)

    await waitFor(() => {
      const santiagoHeading = screen.getByRole('heading', {
        name: 'Santiago Bay White Beach',
      })
      const card = santiagoHeading.closest('[data-explore-spot-id="santiago-bay-beach"]')
      expect(card).toHaveClass('animate-cms-highlight')
      expect(scrollIntoViewMock).toHaveBeenCalled()
    })
  })

  it('renders hero image, spot photos, and fallback copy when exploreSection is undefined or empty', () => {
    const customExplore = {
      ...defaultExplore,
      images: ['https://cdn.example.com/camotes-hero.webp'],
      metadata: {
        ...defaultExplore.metadata,
        spotsJson: serializeTouristSpots([
          {
            id: 'custom-beach',
            name: 'Bakhaw White Beach',
            category: 'Beach',
            location: 'Esperanza, San Francisco',
            travelTime: '20 mins',
            bestTime: 'Morning',
            entranceFee: 'Free',
            description: 'Quiet powdery stretch of coast.',
            tips: 'Bring drinking water.',
            image: 'https://cdn.example.com/bakhaw-1.webp',
            images: [
              'https://cdn.example.com/bakhaw-1.webp',
              'https://cdn.example.com/bakhaw-2.webp',
            ],
          },
        ]),
      },
    }

    const { rerender } = render(
      <ExploreGuideView exploreSection={customExplore} />,
    )

    expect(
      screen.getByAltText('Explore Camotes Island'),
    ).toHaveAttribute('src', 'https://cdn.example.com/camotes-hero.webp')
    expect(screen.getByAltText('Bakhaw White Beach')).toHaveAttribute(
      'src',
      'https://cdn.example.com/bakhaw-1.webp',
    )
    expect(screen.getByText('2 Photos')).toBeInTheDocument()
    // Only 1 category -> tablist hidden
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()

    // Clicking spot opens multi-photo gallery modal, focuses close button, traps Tab, and restores focus on close
    const triggerBtn = screen.getByRole('button', {
      name: 'View gallery for Bakhaw White Beach',
    })
    triggerBtn.focus()
    fireEvent.click(triggerBtn)

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    const closeBtn = screen.getByRole('button', {
      name: 'Close destination gallery',
    })
    expect(closeBtn).toHaveFocus()
    expect(screen.getByText('1 / 2')).toBeInTheDocument()

    // Shift+Tab from first focusable element wraps to last focusable element
    const selectPhoto2Btn = screen.getByRole('button', {
      name: 'Select photo 2',
    })
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(selectPhoto2Btn).toHaveFocus()

    // Tab from last focusable element wraps back to first focusable element
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(closeBtn).toHaveFocus()

    fireEvent.click(
      screen.getByRole('button', { name: 'Next destination photo' }),
    )
    expect(screen.getByText('2 / 2')).toBeInTheDocument()
    expect(screen.getByAltText('Bakhaw White Beach photo 2')).toHaveAttribute(
      'src',
      'https://cdn.example.com/bakhaw-2.webp',
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Previous destination photo' }),
    )
    expect(screen.getByText('1 / 2')).toBeInTheDocument()

    // Thumbnail click jumps directly to photo 2
    fireEvent.click(selectPhoto2Btn)
    expect(screen.getByText('2 / 2')).toBeInTheDocument()

    // Keyboard Escape closes modal and restores focus to trigger button
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(triggerBtn).toHaveFocus()

    // Empty spots list state
    rerender(
      <ExploreGuideView
        exploreSection={{
          ...defaultExplore,
          title: '',
          ctaLabel: '',
          ctaHref: '',
          metadata: { eyebrow: '', spotsJson: '[]' },
        }}
      />,
    )
    expect(screen.getByText('No destinations listed yet')).toBeInTheDocument()

    // Unpublished or undefined exploreSection hides the default guide cleanly
    rerender(<ExploreGuideView />)
    expect(
      screen.getByRole('heading', { name: /Camotes Island Guide Unavailable/i }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Santiago Bay White Beach'),
    ).not.toBeInTheDocument()

    rerender(
      <ExploreGuideView
        exploreSection={{ ...defaultExplore, isPublished: false }}
      />,
    )
    expect(
      screen.getByRole('heading', { name: /Camotes Island Guide Unavailable/i }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Santiago Bay White Beach'),
    ).not.toBeInTheDocument()
  })
})
