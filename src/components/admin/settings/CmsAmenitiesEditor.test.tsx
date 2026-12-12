import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { CmsAmenitiesEditor } from './CmsAmenitiesEditor'

describe('CmsAmenitiesEditor', () => {
  it('selects resort amenities via modal, copies from a room, adds custom amenities, and removes items', () => {
    const onChange = vi.fn()

    render(
      <CmsAmenitiesEditor
        selectedAmenities={['Wi-Fi']}
        availableRooms={[
          {
            id: 'room-1',
            roomNumber: '001',
            name: 'White Haven Private Villa',
            amenities: ['Wi-Fi', 'Refrigerator', 'Karaoke', 'BBQ grill'],
          },
        ]}
        onChange={onChange}
      />,
    )

    expect(screen.getByText('Wi-Fi')).toBeInTheDocument()

    // Open modal and copy from room
    fireEvent.click(
      screen.getByRole('button', { name: /Select Resort Amenities/i }),
    )
    expect(
      screen.getByRole('dialog', { name: 'Select Sanctuary Amenities' }),
    ).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Copy amenities from room'), {
      target: { value: 'room-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Apply to Sanctuary' }))

    expect(onChange).toHaveBeenCalledWith([
      'Wi-Fi',
      'Refrigerator',
      'Karaoke',
      'BBQ grill',
    ])

    // Add custom amenity
    fireEvent.change(
      screen.getByPlaceholderText(/Add a custom sanctuary amenity/i),
      { target: { value: 'Complimentary Morning Coffee' } },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(onChange).toHaveBeenLastCalledWith([
      'Wi-Fi',
      'Complimentary Morning Coffee',
    ])

    // Remove existing pill
    fireEvent.click(screen.getByRole('button', { name: 'Remove Wi-Fi' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })
})
