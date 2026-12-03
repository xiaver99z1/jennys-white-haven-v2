import { beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_ROOM_AMENITIES,
  LAST_SAVED_ROOM_AMENITIES_STORAGE_KEY,
  RESORT_AMENITY_CATEGORIES,
  hasSavedRoomAmenities,
  loadLastSavedRoomAmenities,
  normalizeAmenitiesList,
  saveLastRoomAmenities,
} from './rooms'

describe('RESORT_AMENITY_CATEGORIES', () => {
  it('contains zero duplicate amenities across all categories (case-insensitive)', () => {
    const allItems = RESORT_AMENITY_CATEGORIES.flatMap((group) => group.items)
    const normalized = allItems.map((item) => item.trim().toLowerCase())
    const unique = new Set(normalized)

    expect(unique.size).toBe(allItems.length)
    expect(allItems.length).toBeGreaterThan(0)
  })
})

describe('normalizeAmenitiesList', () => {
  it('maps legacy duplicate aliases to canonical names and deduplicates', () => {
    const result = normalizeAmenitiesList([
      'Rice Cooker',
      'Rice cooker',
      'Basic cleaning supplies',
      'Cleaning supplies',
      'Area rugs',
      'Area rug',
      'Extra bed pillows',
      'Extra pillows',
      'wi-fi',
      'Wi-Fi',
      '  ',
    ])

    expect(result).toEqual([
      'Rice cooker',
      'Cleaning supplies',
      'Area rug',
      'Extra pillows',
      'Wi-Fi',
    ])
  })

  it('canonicalizes legacy preset names and lowercase variants to exact category labels', () => {
    expect(
      normalizeAmenitiesList([
        'free wi-fi',
        'Air Conditioning',
        'HAIR DRYER',
        'dining table and chairs',
      ]),
    ).toEqual([
      'Wi-Fi',
      'Air conditioning / heating',
      'Hair dryer',
      'Dining table and chairs',
    ])
  })
})

describe('room amenities localStorage persistence', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('returns DEFAULT_ROOM_AMENITIES when no preset has been saved yet', () => {
    expect(hasSavedRoomAmenities()).toBe(false)
    expect(loadLastSavedRoomAmenities()).toEqual([...DEFAULT_ROOM_AMENITIES])
  })

  it('saves, normalizes, and loads saved amenities across rooms', () => {
    saveLastRoomAmenities([
      'Wi-Fi',
      'Area rugs',
      'Area rug',
      'Electric kettle',
    ])

    expect(hasSavedRoomAmenities()).toBe(true)
    expect(loadLastSavedRoomAmenities()).toEqual([
      'Wi-Fi',
      'Area rug',
      'Electric kettle',
    ])
  })

  it('preserves an explicitly cleared (empty) selection once saved', () => {
    saveLastRoomAmenities([])

    expect(hasSavedRoomAmenities()).toBe(true)
    expect(loadLastSavedRoomAmenities()).toEqual([])
  })

  it('falls back safely when stored JSON is corrupted or non-array', () => {
    window.localStorage.setItem(
      LAST_SAVED_ROOM_AMENITIES_STORAGE_KEY,
      '{bad-json',
    )
    expect(hasSavedRoomAmenities()).toBe(false)
    expect(loadLastSavedRoomAmenities()).toEqual([...DEFAULT_ROOM_AMENITIES])

    window.localStorage.setItem(
      LAST_SAVED_ROOM_AMENITIES_STORAGE_KEY,
      JSON.stringify({ not: 'an array' }),
    )
    expect(hasSavedRoomAmenities()).toBe(false)
    expect(loadLastSavedRoomAmenities()).toEqual([...DEFAULT_ROOM_AMENITIES])
  })
})
