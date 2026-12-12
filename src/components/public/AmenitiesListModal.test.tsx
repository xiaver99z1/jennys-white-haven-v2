import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { AmenitiesListModal } from './AmenitiesListModal'

describe('AmenitiesListModal', () => {
  it('renders highlights and categorized resort amenities without duplicates, supports search on large lists, and closes on Escape', () => {
    const onClose = vi.fn()

    render(
      <AmenitiesListModal
        isOpen={true}
        onClose={onClose}
        eyebrow="Included With Every Stay"
        title="What This Sanctuary Offers"
        highlights={[
          'Air-Conditioned Coastal Rooms',
          'Wi-Fi',
          'Private En-Suite Bath',
        ]}
        amenities={[
          'Wi-Fi', // duplicate of highlight -> should not repeat in Essentials
          'Air conditioning / heating',
          'First aid kit',
          'Bed with mattress',
          'Pillows',
          'Towels (bath, hand, face)',
          'Shampoo',
          'Refrigerator',
          'Coffee maker',
          'Flat-screen TV',
          'Karaoke',
          'Outdoor seating',
          'BBQ grill',
          'Complimentary Sunset Tea',
        ]}
      />,
    )

    expect(
      screen.getByRole('dialog', { name: 'What This Sanctuary Offers' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Stay Highlights')).toBeInTheDocument()
    expect(screen.getAllByText('Wi-Fi')).toHaveLength(1)

    // Categorized headers
    expect(screen.getByText('Essentials')).toBeInTheDocument()
    expect(screen.getByText('Bedroom')).toBeInTheDocument()
    expect(screen.getByText('Bathroom')).toBeInTheDocument()
    expect(screen.getByText('Kitchen')).toBeInTheDocument()
    expect(screen.getByText('Living Room')).toBeInTheDocument()
    expect(screen.getByText('Outdoor / Misc.')).toBeInTheDocument()
    expect(screen.getByText('More Amenities')).toBeInTheDocument()
    expect(screen.getByText('Complimentary Sunset Tea')).toBeInTheDocument()

    // Search appears because total count > 12 and survives parent re-renders with new onClose
    const searchInput = screen.getByPlaceholderText('Search amenities...')
    fireEvent.change(searchInput, { target: { value: 'karaoke' } })
    expect(screen.getByText('Karaoke')).toBeInTheDocument()
    expect(screen.queryByText('Refrigerator')).not.toBeInTheDocument()

    // Escape closes modal
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('preserves search query when parent re-renders with a new onClose reference', () => {
    const amenities = [
      'Wi-Fi',
      'Air conditioning / heating',
      'First aid kit',
      'Bed with mattress',
      'Pillows',
      'Towels (bath, hand, face)',
      'Shampoo',
      'Refrigerator',
      'Coffee maker',
      'Flat-screen TV',
      'Karaoke',
      'Outdoor seating',
      'BBQ grill',
    ]
    const { rerender } = render(
      <AmenitiesListModal
        isOpen={true}
        onClose={() => undefined}
        eyebrow="Included With Every Stay"
        title="What This Sanctuary Offers"
        amenities={amenities}
      />,
    )

    const input = screen.getByPlaceholderText('Search amenities...')
    fireEvent.change(input, { target: { value: 'karaoke' } })
    expect(input).toHaveValue('karaoke')

    rerender(
      <AmenitiesListModal
        isOpen={true}
        onClose={() => undefined}
        eyebrow="Included With Every Stay"
        title="What This Sanctuary Offers"
        amenities={amenities}
      />,
    )
    expect(screen.getByPlaceholderText('Search amenities...')).toHaveValue(
      'karaoke',
    )
  })
})
