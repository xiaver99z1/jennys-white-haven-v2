import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import {
  PublicEditModeProvider,
  resetPublicEditAccessCache,
} from '#/lib/public-edit-mode'
import {
  PublicEditModeBanner,
  PublicEditModeToggle,
  PublicEditTrigger,
} from './PublicEditTrigger'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search, ...props }: any) => {
    const query = search
      ? new URLSearchParams(
          Object.entries(search)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)]),
        ).toString()
      : ''
    const href = query ? `${to}?${query}` : to
    return (
      <a href={href} {...props}>
        {children}
      </a>
    )
  },
}))

vi.mock('#/server/auth-actions', () => ({
  getPublicEditAccess: vi.fn().mockResolvedValue({
    canEdit: false,
    canManageRooms: false,
    canManageReviews: false,
    allowedCmsSections: [],
  }),
}))

describe('PublicEditMode & PublicEditTrigger', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetPublicEditAccessCache()
    window.sessionStorage.clear()
  })

  it('hides the mode toggle and all edit triggers for regular guests', () => {
    render(
      <PublicEditModeProvider
        initialAccess={{
          canEdit: false,
          canManageRooms: false,
          canManageReviews: false,
          allowedCmsSections: [],
        }}
      >
        <PublicEditModeToggle variant="desktop" />
        <PublicEditModeBanner />
        <PublicEditTrigger
          target={{ kind: 'cms', section: 'explore', itemId: 'paraiso' }}
          label="Edit Paraiso & Timubo Caves"
        />
      </PublicEditModeProvider>,
    )

    expect(
      screen.queryByRole('group', { name: 'Site viewing mode' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Edit Paraiso & Timubo Caves' }),
    ).not.toBeInTheDocument()
  })

  it('toggles from Viewing Mode to Edit Mode, enforces RBAC per section, and deep-links to Admin CMS', () => {
    render(
      <PublicEditModeProvider
        initialAccess={{
          canEdit: true,
          canManageRooms: false,
          canManageReviews: false,
          allowedCmsSections: ['explore', 'hero'],
        }}
        initialEditMode={false}
      >
        <PublicEditModeToggle variant="desktop" />
        <PublicEditModeBanner />
        <PublicEditTrigger
          target={{
            kind: 'cms',
            section: 'explore',
            itemId: 'paraiso-timubo-caves',
          }}
          label="Edit Paraiso & Timubo Caves"
        />
        <PublicEditTrigger
          target={{ kind: 'cms', section: 'hero', slideIndex: 1 }}
          label="Edit Hero Carousel (Slide 2)"
          shortLabel="Edit Slide 2"
          variant="pill"
        />
        <PublicEditTrigger
          target={{ kind: 'room', roomId: 'room-1' }}
          label="Edit Deluxe Room"
        />
      </PublicEditModeProvider>,
    )

    // Viewing Mode by default: triggers are hidden
    expect(
      screen.getByRole('group', { name: 'Site viewing mode' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Edit Paraiso & Timubo Caves' }),
    ).not.toBeInTheDocument()

    // Switch to Edit Mode
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))

    // Banner appears and only RBAC-permitted edit triggers are shown
    expect(screen.getByRole('status')).toHaveTextContent(/Edit Mode/i)
    const exploreLink = screen.getByRole('link', {
      name: 'Edit Paraiso & Timubo Caves',
    })
    const heroLink = screen.getByRole('link', {
      name: 'Edit Hero Carousel (Slide 2)',
    })
    expect(
      screen.queryByRole('link', { name: 'Edit Deluxe Room' }),
    ).not.toBeInTheDocument()

    // Verify exact Admin deep-link URLs
    expect(exploreLink).toHaveAttribute(
      'href',
      '/admin/settings?section=explore&item=paraiso-timubo-caves',
    )
    expect(heroLink).toHaveAttribute(
      'href',
      '/admin/settings?section=hero&slide=1',
    )
  })
})
