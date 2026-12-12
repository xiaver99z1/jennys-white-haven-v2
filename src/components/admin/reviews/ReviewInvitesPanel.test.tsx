import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ReviewInvitesPanel } from './ReviewInvitesPanel'

const { mockCreateReviewInvite, mockRevokeReviewInvite } = vi.hoisted(() => ({
  mockCreateReviewInvite: vi.fn(),
  mockRevokeReviewInvite: vi.fn(),
}))

vi.mock('#/server/review-actions', () => ({
  createReviewInvite: mockCreateReviewInvite,
  revokeReviewInvite: mockRevokeReviewInvite,
}))

describe('ReviewInvitesPanel', () => {
  const writeText = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    writeText.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
  })

  it('generates a secret review invite link, copies it, and revokes active invites', async () => {
    mockCreateReviewInvite.mockResolvedValueOnce({
      success: true,
      inviteUrl: 'https://www.jennyswhitehaven.com/review-invite/secret-abc',
      invite: {
        id: 'inv-1',
        guestName: 'Maria Santos',
        roomName: 'Deluxe King Room',
        stayLabel: 'Summer 2025',
        autoApprove: true,
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 14 * 86400_000).toISOString(),
        usedAt: null,
        revokedAt: null,
        createdAt: new Date().toISOString(),
        createdByName: 'Admin',
        reviewId: null,
      },
    })
    mockRevokeReviewInvite.mockResolvedValueOnce({
      success: true,
      invite: {
        id: 'inv-1',
        guestName: 'Maria Santos',
        roomName: 'Deluxe King Room',
        stayLabel: 'Summer 2025',
        autoApprove: true,
        status: 'REVOKED',
        expiresAt: new Date(Date.now() + 14 * 86400_000).toISOString(),
        usedAt: null,
        revokedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        createdByName: 'Admin',
        reviewId: null,
      },
    })

    render(
      <ReviewInvitesPanel
        initialInvites={[]}
        roomNames={['Deluxe King Room']}
        canManage={true}
      />,
    )

    fireEvent.click(
      screen.getByRole('button', { name: /Generate Secret Invite Link/i }),
    )
    fireEvent.change(screen.getByLabelText(/Guest Name/i), {
      target: { value: 'Maria Santos' },
    })
    fireEvent.change(screen.getByLabelText(/Room Stayed In/i), {
      target: { value: 'Deluxe King Room' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Create Secret Link/i }))

    await waitFor(() => {
      expect(
        screen.getByText(
          'https://www.jennyswhitehaven.com/review-invite/secret-abc',
        ),
      ).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Copy Secret Link/i }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        'https://www.jennyswhitehaven.com/review-invite/secret-abc',
      )
    })

    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    fireEvent.click(screen.getByRole('button', { name: /Revoke/i }))

    await waitFor(() => {
      expect(mockRevokeReviewInvite).toHaveBeenCalledWith({
        data: { id: 'inv-1' },
      })
      expect(screen.getByText('Revoked')).toBeInTheDocument()
    })
  })
})
