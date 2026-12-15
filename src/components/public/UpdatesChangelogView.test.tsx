import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { ReactNode } from 'react'
import pkg from '../../../package.json'
import {
  APP_AUTHOR,
  APP_RELEASES,
  CURRENT_APP_VERSION,
  filterReleases,
} from '#/lib/constants/releases'
import { buildPublicSeoHead } from '#/lib/constants/seo'
import { I18nProvider } from '#/lib/i18n'
import { UpdatesChangelogView } from './UpdatesChangelogView'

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

describe('UpdatesChangelogView & release metadata', () => {
  it('keeps package.json version/author in sync with release constants and SEO head', () => {
    expect(APP_AUTHOR.name).toBe('John April Serafico')
    expect(pkg.author).toBe(APP_AUTHOR.name)
    expect(pkg.version).toBe(CURRENT_APP_VERSION)
    expect(APP_RELEASES[0].isLatest).toBe(true)
    expect(APP_RELEASES.some((rel) => rel.version === '1.0.0')).toBe(true)

    const seo = buildPublicSeoHead({ path: '/updates' })
    expect(seo.meta).toContainEqual({
      name: 'author',
      content: 'John April Serafico',
    })
    expect(seo.meta).toContainEqual({
      name: 'creator',
      content: 'John April Serafico',
    })
  })

  it('filters releases by category, scope, and search query', () => {
    const securityOnly = filterReleases(APP_RELEASES, { category: 'security' })
    expect(securityOnly.length).toBeGreaterThan(0)
    expect(
      securityOnly.every((rel) =>
        rel.changes.every((item) => item.category === 'security'),
      ),
    ).toBe(true)

    const v12Match = filterReleases(APP_RELEASES, { query: 'v1.2.0' })
    expect(v12Match).toHaveLength(1)
    expect(v12Match[0].version).toBe('1.2.0')

    const v10Match = filterReleases(APP_RELEASES, { query: 'Initial Platform Launch' })
    expect(v10Match).toHaveLength(1)
    expect(v10Match[0].version).toBe('1.0.0')
  })

  it('renders author credits, version timeline, and interactive filters', () => {
    render(
      <I18nProvider>
        <UpdatesChangelogView />
      </I18nProvider>,
    )

    expect(
      screen.getByRole('heading', {
        name: "What's New on Jenny's White Haven",
      }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('John April Serafico').length).toBeGreaterThan(0)
    expect(screen.getAllByText(`v${CURRENT_APP_VERSION}`).length).toBeGreaterThan(
      0,
    )
    expect(screen.getByText('Initial Platform Launch')).toBeInTheDocument()

    // Filter by Security category
    const securityBtn = screen.getByRole('button', { name: 'Security' })
    fireEvent.click(securityBtn)
    expect(securityBtn).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.queryByText('Initial Platform Launch'),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText('Database-Driven RBAC & CMS-Only Role'),
    ).toBeInTheDocument()

    // Search with no matches shows empty state and Reset filters restores list
    const searchInput = screen.getByRole('searchbox')
    fireEvent.change(searchInput, { target: { value: 'zzzz-no-match' } })
    expect(screen.getByText('No matching updates found')).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole('button', { name: 'Reset filters' })[0])
    expect(screen.getByText('Initial Platform Launch')).toBeInTheDocument()
  })
})
