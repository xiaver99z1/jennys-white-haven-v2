import type { FormEvent } from 'react'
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

  it('does not submit an ancestor form when pressing Enter in selector search and supports keyboard checkboxes', () => {
    const onSubmit = vi.fn((e: FormEvent) => e.preventDefault())
    const onChange = vi.fn()

    render(
      <form onSubmit={onSubmit}>
        <CmsAmenitiesEditor selectedAmenities={[]} onChange={onChange} />
      </form>,
    )

    fireEvent.click(
      screen.getByRole('button', { name: /Select Resort Amenities/i }),
    )

    const searchInput = screen.getByPlaceholderText('Search amenities...')
    fireEvent.change(searchInput, { target: { value: 'Wi-Fi' } })
    fireEvent.keyDown(searchInput, { key: 'Enter' })
    expect(onSubmit).not.toHaveBeenCalled()

    const checkbox = screen.getByRole('checkbox', { name: 'Wi-Fi' })
    fireEvent.click(checkbox)
    fireEvent.click(screen.getByRole('button', { name: 'Apply to Sanctuary' }))
    expect(onChange).toHaveBeenCalledWith(['Wi-Fi'])
  })
})
