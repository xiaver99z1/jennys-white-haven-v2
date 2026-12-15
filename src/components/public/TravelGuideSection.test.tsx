import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nProvider } from '#/lib/i18n'
import { TravelGuideSection } from './TravelGuideSection'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    hash,
    children,
    className,
  }: {
    to: string
    hash?: string
    children: ReactNode
    className?: string
  }) => (
    <a href={hash ? `${to}#${hash}` : to} className={className}>
      {children}
    </a>
  ),
}))

describe('TravelGuideSection', () => {
  it('renders Cebu Airport to Santiago Bay route steps, switches between Pier 1 and Danao Port, and shows travel tips', () => {
    render(
      <I18nProvider>
        <TravelGuideSection showExploreLink />
      </I18nProvider>,
    )

    expect(
      screen.getByRole('heading', {
        name: 'How to Reach Santiago Bay, Camotes Island',
      }),
    ).toBeInTheDocument()

    // Default tab: Cebu Pier 1 -> Poro Port -> Santiago Bay
    expect(screen.getByText('Airport to Cebu Pier 1')).toBeInTheDocument()
    expect(screen.getByText('Fastcraft to Poro Port')).toBeInTheDocument()
    expect(screen.getByText('Poro Port to Santiago Bay')).toBeInTheDocument()

    // Switch to Danao Port RoRo route
    fireEvent.click(
      screen.getByRole('tab', { name: /Via Danao Port \(RoRo Ferry\)/i }),
    )
    expect(screen.getByText('Airport to Danao City Port')).toBeInTheDocument()
    expect(screen.getByText('RoRo Ferry to Consuelo Port')).toBeInTheDocument()
    expect(
      screen.getByText('Consuelo Port to Santiago Bay'),
    ).toBeInTheDocument()

    // Island travel tips & links
    expect(screen.getByText('Arrive at the Pier Early')).toBeInTheDocument()
    expect(
      screen.getByText('Withdraw PHP Cash Before Sailing'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /View Google Map & Directions/i }),
    ).toHaveAttribute('href', '/contact#map')
    expect(
      screen.getByRole('link', { name: /Explore Camotes Map/i }),
    ).toHaveAttribute('href', '/explore')
  })

  it('hides the Explore Camotes Map link when showExploreLink is false', () => {
    render(
      <I18nProvider>
        <TravelGuideSection showExploreLink={false} />
      </I18nProvider>,
    )

    expect(
      screen.queryByRole('link', { name: /Explore Camotes Map/i }),
    ).not.toBeInTheDocument()
  })
})
