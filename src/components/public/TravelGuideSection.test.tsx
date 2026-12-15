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
  it('renders active Danao Port and Mactan Wharf routes, supports keyboard tab navigation, and shows travel tips', () => {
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

    // Default tab: Danao Port -> Consuelo Port -> Santiago Bay
    const danaoTab = screen.getByRole('tab', {
      name: /Via Danao Port \(RoRo Ferry\)/i,
    })
    const mactanTab = screen.getByRole('tab', {
      name: /Via Mactan Wharf \(Fastcraft\)/i,
    })
    expect(danaoTab).toHaveAttribute('aria-selected', 'true')
    expect(danaoTab).toHaveAttribute('tabindex', '0')
    expect(mactanTab).toHaveAttribute('tabindex', '-1')

    expect(screen.getByText('Airport to Danao City Port')).toBeInTheDocument()
    expect(
      screen.getByText('Jomalia RoRo to Consuelo Port'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Consuelo Port to Santiago Bay'),
    ).toBeInTheDocument()

    // Keyboard ArrowRight switches cleanly to Mactan Marina Wharf fastcraft and moves focus
    danaoTab.focus()
    fireEvent.keyDown(danaoTab, { key: 'ArrowRight' })
    expect(mactanTab).toHaveAttribute('aria-selected', 'true')
    expect(mactanTab).toHaveFocus()
    expect(
      screen.getByText('Airport to Mactan Marina Wharf'),
    ).toBeInTheDocument()
    expect(screen.getByText('Fastcraft to Consuelo Port')).toBeInTheDocument()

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
