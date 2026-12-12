import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { UtmCampaignLinkBuilder } from './UtmCampaignLinkBuilder'

describe('UtmCampaignLinkBuilder', () => {
  const writeText = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    writeText.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
  })

  it('builds tagged social campaign URLs and copies to clipboard', async () => {
    render(<UtmCampaignLinkBuilder />)

    fireEvent.change(screen.getByLabelText('Landing Page'), {
      target: { value: '/explore' },
    })
    fireEvent.change(screen.getByLabelText('Social Channel'), {
      target: { value: 'tiktok' },
    })
    fireEvent.change(screen.getByLabelText('Campaign Name'), {
      target: { value: 'Whole House Tour 2026!' },
    })

    const expectedUrl =
      'https://www.jennyswhitehaven.com/explore?utm_source=tiktok&utm_medium=video&utm_campaign=whole-house-tour-2026'
    expect(screen.getByText(expectedUrl)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Copy Campaign Link/i }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expectedUrl)
      expect(screen.getByText('Copied!')).toBeInTheDocument()
    })

    // Changing the URL clears stale Copied! state immediately
    fireEvent.change(screen.getByLabelText('Campaign Name'), {
      target: { value: 'weekend-escape' },
    })
    expect(screen.queryByText('Copied!')).not.toBeInTheDocument()

    // Clipboard failure shows feedback
    writeText.mockRejectedValueOnce(new Error('denied'))
    fireEvent.click(screen.getByRole('button', { name: /Copy Campaign Link/i }))
    await waitFor(() => {
      expect(screen.getByText('Copy failed')).toBeInTheDocument()
    })
  })
})
