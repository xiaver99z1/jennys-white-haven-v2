import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SharePageBar } from './SharePageBar'

describe('SharePageBar', () => {
  const writeText = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    writeText.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
  })

  it('renders Facebook share link and copies canonical room link with confirmation', async () => {
    render(
      <SharePageBar
        path="/rooms/room-101"
        title="Deluxe Coastal Suite | Jenny's White Haven"
      />,
    )

    const fbLink = screen.getByRole('link', { name: 'Share on Facebook' })
    expect(fbLink).toHaveAttribute(
      'href',
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
        'https://www.jennyswhitehaven.com/rooms/room-101',
      )}`,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        'https://www.jennyswhitehaven.com/rooms/room-101',
      )
      expect(screen.getByText('Copied!')).toBeInTheDocument()
    })
  })
})
