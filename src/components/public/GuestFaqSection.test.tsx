import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nProvider } from '#/lib/i18n'
import { GuestFaqSection } from './GuestFaqSection'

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

describe('GuestFaqSection', () => {
  it('renders localized FAQ accordion items, opens the first by default, and toggles answers', () => {
    render(
      <I18nProvider>
        <GuestFaqSection checkInTime="3:00 PM" checkOutTime="11:00 AM" />
      </I18nProvider>,
    )

    expect(
      screen.getByRole('heading', {
        name: 'Planning Your Santiago Bay, Camotes Stay',
      }),
    ).toBeInTheDocument()

    const firstTrigger = screen.getByRole('button', {
      name: /Where is Jenny's White Haven located/i,
    })
    const checkInTrigger = screen.getByRole('button', {
      name: /standard check-in and check-out times/i,
    })

    expect(firstTrigger).toHaveAttribute('aria-expanded', 'true')
    expect(checkInTrigger).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(checkInTrigger)
    expect(checkInTrigger).toHaveAttribute('aria-expanded', 'true')
    expect(firstTrigger).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.getByText(/Standard check-in starts at 3:00 PM and check-out is by 11:00 AM/i),
    ).toBeVisible()

    expect(
      screen.getByRole('link', { name: 'Message Our Front Desk' }),
    ).toHaveAttribute('href', '/contact')
  })
})
