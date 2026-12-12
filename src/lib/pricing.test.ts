import { describe, it, expect } from 'vitest'
import {
  computeDiscountSavings,
  expandIsoDateRange,
  formatDiscountBadge,
  getDiscountLifecycleStatus,
  nextIsoDay,
  resolveDayPricing,
  toIsoDayString,
} from './pricing'
import type { DiscountItem, RoomDateOverrideItem } from '#/types'

describe('pricing utilities', () => {
  const baseRoom = {
    id: 'room-1',
    pricePerNight: 3000,
    extraPersonFee: 500,
    extraChildFee: 300,
  }

  it('expands inclusive ISO date ranges, rejects invalid dates, and clamps at maxDays', () => {
    expect(expandIsoDateRange('2026-12-20', '2026-12-23')).toEqual([
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
    ])
    expect(expandIsoDateRange('2026-12-25', '2026-12-20')).toEqual([])
    expect(expandIsoDateRange('2026-02-31', '2026-03-02')).toEqual([])
    expect(expandIsoDateRange('2026-01-01', '2026-12-31', 5)).toHaveLength(5)
    expect(nextIsoDay('2026-12-31')).toBe('2027-01-01')
  })

  it('converts midnight +08:00 timestamps to Philippine calendar days without shifting backward', () => {
    expect(toIsoDayString('2026-12-20T00:00:00+08:00')).toBe('2026-12-20')
    expect(toIsoDayString(new Date('2026-12-19T16:00:00.000Z'))).toBe(
      '2026-12-20',
    )
    expect(toIsoDayString('2026-12-20')).toBe('2026-12-20')
  })

  it('resolves room defaults, date overrides, and best active discount for a date', () => {
    const override: RoomDateOverrideItem = {
      id: 'ov-1',
      roomId: 'room-1',
      date: '2026-12-24',
      pricePerNight: 4000,
      extraPersonFee: 700,
      extraChildFee: 400,
      status: 'AVAILABLE',
      note: 'Christmas Eve',
    }

    const discounts: DiscountItem[] = [
      {
        id: 'd-1',
        name: 'Holiday 10% Off',
        discountType: 'PERCENTAGE',
        value: 10,
        startDate: '2026-12-20T00:00:00+08:00',
        endDate: '2026-12-26T00:00:00+08:00',
        roomId: null,
        isActive: true,
      },
      {
        id: 'd-2',
        name: 'Suite ₱600 Off',
        discountType: 'FIXED_AMOUNT',
        value: 600,
        startDate: '2026-12-24T00:00:00+08:00',
        endDate: '2026-12-25T00:00:00+08:00',
        roomId: 'room-1',
        isActive: true,
      },
      {
        id: 'd-3',
        name: 'Paused 50% Off',
        discountType: 'PERCENTAGE',
        value: 50,
        startDate: '2026-12-20T00:00:00+08:00',
        endDate: '2026-12-26T00:00:00+08:00',
        roomId: null,
        isActive: false,
      },
    ]

    // Dec 24: override base = 4000; 10% = 400 savings vs ₱600 fixed -> best discount is ₱600
    const dec24 = resolveDayPricing({
      dateIso: '2026-12-24',
      room: baseRoom,
      override,
      discounts,
    })
    expect(dec24.basePrice).toBe(4000)
    expect(dec24.discountAmount).toBe(600)
    expect(dec24.finalPrice).toBe(3400)
    expect(dec24.extraPersonFee).toBe(700)
    expect(dec24.extraChildFee).toBe(400)
    expect(dec24.appliedDiscount?.id).toBe('d-2')

    // Dec 21: room base = 3000; only 10% all-rooms discount applies -> 2700
    const dec21 = resolveDayPricing({
      dateIso: '2026-12-21',
      room: baseRoom,
      discounts,
    })
    expect(dec21.basePrice).toBe(3000)
    expect(dec21.finalPrice).toBe(2700)
    expect(dec21.appliedDiscount?.id).toBe('d-1')
  })

  it('formats badges, computes clamped savings, and classifies discount lifecycle', () => {
    expect(
      formatDiscountBadge({ discountType: 'PERCENTAGE', value: 15 }),
    ).toBe('-15%')
    expect(
      formatDiscountBadge({ discountType: 'FIXED_AMOUNT', value: 500 }),
    ).toContain('500')
    expect(
      computeDiscountSavings(1000, { discountType: 'FIXED_AMOUNT', value: 2500 }),
    ).toBe(1000)

    expect(
      getDiscountLifecycleStatus(
        {
          isActive: false,
          startDate: '2026-12-01',
          endDate: '2026-12-31',
        },
        '2026-12-12',
      ),
    ).toBe('INACTIVE')
    expect(
      getDiscountLifecycleStatus(
        {
          isActive: true,
          startDate: '2026-12-20',
          endDate: '2026-12-31',
        },
        '2026-12-12',
      ),
    ).toBe('UPCOMING')
    expect(
      getDiscountLifecycleStatus(
        {
          isActive: true,
          startDate: '2026-12-01',
          endDate: '2026-12-10',
        },
        '2026-12-12',
      ),
    ).toBe('EXPIRED')
    expect(
      getDiscountLifecycleStatus(
        {
          isActive: true,
          startDate: '2026-12-01',
          endDate: '2026-12-31',
        },
        '2026-12-12',
      ),
    ).toBe('ACTIVE')
  })
})
