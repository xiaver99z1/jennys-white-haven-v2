import { createServerFn } from '@tanstack/react-start'
import { prisma } from '#/lib/prisma'
import { authSession } from '#/lib/auth-helpers'
import { isValidCalendarDate } from '#/lib/formatters'
import { logActivity } from '#/lib/logger'
import { requirePermission } from '#/lib/require-permission'
import { validateMoneyField, validateTextField } from '#/lib/validation'
import type { DiscountItem, DiscountType } from '#/types'

function parseDiscountDate(raw: string, label: string): Date {
  const trimmed = raw.trim()
  if (!isValidCalendarDate(trimmed)) {
    throw new Error(`${label} must be a valid YYYY-MM-DD date.`)
  }
  const parsed = new Date(`${trimmed}T00:00:00+08:00`)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`${label} is invalid.`)
  }
  return parsed
}

function serializeDiscount(row: {
  id: string
  name: string
  description: string | null
  discountType: DiscountType
  value: unknown
  startDate: Date
  endDate: Date
  roomId: string | null
  isActive: boolean
  createdAt: Date
  updatedAt: Date
  room?: { id: string; roomNumber: string; name: string } | null
}): DiscountItem {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    discountType: row.discountType,
    value: Number(row.value),
    startDate: row.startDate,
    endDate: row.endDate,
    roomId: row.roomId,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    room: row.room ?? null,
  }
}

export interface UpsertDiscountInput {
  id?: string
  name: string
  description?: string
  discountType: DiscountType
  value: number
  startDate: string
  endDate: string
  roomId?: string | null
  isActive: boolean
}

function validateDiscountPayload(data: UpsertDiscountInput) {
  const nameErr = validateTextField(data.name, {
    label: 'Discount name',
    required: true,
    minLength: 2,
    maxLength: 80,
  })
  if (nameErr) throw new Error(nameErr)

  if (data.description) {
    const descErr = validateTextField(data.description, {
      label: 'Description',
      maxLength: 300,
    })
    if (descErr) throw new Error(descErr)
  }

  const validDiscountTypes: ReadonlySet<string> = new Set([
    'PERCENTAGE',
    'FIXED_AMOUNT',
  ])
  if (!validDiscountTypes.has(data.discountType)) {
    throw new Error('Invalid discount type.')
  }

  const numVal = Number(data.value)
  if (!Number.isFinite(numVal) || numVal <= 0) {
    throw new Error('Discount value must be greater than zero.')
  }
  if (data.discountType === 'PERCENTAGE' && numVal > 100) {
    throw new Error('Percentage discount cannot exceed 100%.')
  }
  if (data.discountType === 'FIXED_AMOUNT') {
    const moneyErr = validateMoneyField(numVal, {
      label: 'Discount amount',
      min: 1,
    })
    if (moneyErr) throw new Error(moneyErr)
  }

  const startDate = parseDiscountDate(data.startDate, 'Start date')
  const endDate = parseDiscountDate(data.endDate, 'End date')
  if (endDate < startDate) {
    throw new Error('End date must be on or after the start date.')
  }

  return {
    name: data.name.trim(),
    description: data.description?.trim() || null,
    discountType: data.discountType,
    value: Math.round(numVal * 100) / 100,
    startDate,
    endDate,
    roomId: data.roomId?.trim() || null,
    isActive: Boolean(data.isActive),
  }
}

export async function getDiscountsListHandler() {
  await requirePermission('view:rooms')

  const [discounts, rooms] = await Promise.all([
    prisma.discount.findMany({
      include: {
        room: {
          select: { id: true, roomNumber: true, name: true },
        },
      },
      orderBy: [{ isActive: 'desc' }, { startDate: 'desc' }],
    }),
    prisma.room.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        roomNumber: true,
        name: true,
        type: true,
        pricePerNight: true,
      },
      orderBy: { roomNumber: 'asc' },
    }),
  ])

  return {
    discounts: discounts.map(serializeDiscount),
    rooms: rooms.map((r) => ({
      ...r,
      pricePerNight: Number(r.pricePerNight),
    })),
  }
}

export const getDiscountsList = createServerFn({ method: 'GET' }).handler(
  getDiscountsListHandler,
)

export async function createDiscountHandler({
  data,
}: {
  data: UpsertDiscountInput
}) {
  const admin = await requirePermission('update:rooms')
  const clean = validateDiscountPayload(data)

  if (clean.roomId) {
    const roomExists = await prisma.room.findFirst({
      where: { id: clean.roomId, deletedAt: null },
      select: { id: true },
    })
    if (!roomExists) {
      throw new Error('Selected room was not found.')
    }
  }

  const created = await prisma.discount.create({
    data: {
      ...clean,
      createdById: admin.id,
    },
    include: {
      room: { select: { id: true, roomNumber: true, name: true } },
    },
  })

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'DISCOUNT_CREATED',
    description: `Created discount "${created.name}" (${data.startDate} to ${data.endDate})`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return { success: true, discount: serializeDiscount(created) }
}

export const createDiscount = createServerFn({ method: 'POST' })
  .validator((d: UpsertDiscountInput) => d)
  .handler(createDiscountHandler)

export async function updateDiscountHandler({
  data,
}: {
  data: UpsertDiscountInput & { id: string }
}) {
  const admin = await requirePermission('update:rooms')
  const id = data.id.trim()
  if (!id) throw new Error('Discount ID is required.')
  const clean = validateDiscountPayload(data)

  if (clean.roomId) {
    const roomExists = await prisma.room.findFirst({
      where: { id: clean.roomId, deletedAt: null },
      select: { id: true },
    })
    if (!roomExists) {
      throw new Error('Selected room was not found.')
    }
  }

  const updated = await prisma.discount.update({
    where: { id },
    data: clean,
    include: {
      room: { select: { id: true, roomNumber: true, name: true } },
    },
  })

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'DISCOUNT_UPDATED',
    description: `Updated discount "${updated.name}" (${data.startDate} to ${data.endDate})`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return { success: true, discount: serializeDiscount(updated) }
}

export const updateDiscount = createServerFn({ method: 'POST' })
  .validator((d: UpsertDiscountInput & { id: string }) => d)
  .handler(updateDiscountHandler)

export async function toggleDiscountStatusHandler({
  data,
}: {
  data: { id: string; isActive: boolean }
}) {
  const admin = await requirePermission('update:rooms')
  const updated = await prisma.discount.update({
    where: { id: data.id },
    data: { isActive: Boolean(data.isActive) },
    include: {
      room: { select: { id: true, roomNumber: true, name: true } },
    },
  })

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'DISCOUNT_TOGGLED',
    description: `${updated.isActive ? 'Activated' : 'Paused'} discount "${updated.name}"`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return { success: true, discount: serializeDiscount(updated) }
}

export const toggleDiscountStatus = createServerFn({ method: 'POST' })
  .validator((d: { id: string; isActive: boolean }) => d)
  .handler(toggleDiscountStatusHandler)

export async function deleteDiscountHandler({
  data,
}: {
  data: { id: string }
}) {
  const admin = await requirePermission('update:rooms')
  const deleted = await prisma.discount.delete({
    where: { id: data.id },
  })

  const session = await authSession()
  await logActivity({
    userId: admin.id,
    action: 'DISCOUNT_DELETED',
    description: `Deleted discount "${deleted.name}"`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return { success: true }
}

export const deleteDiscount = createServerFn({ method: 'POST' })
  .validator((d: { id: string }) => d)
  .handler(deleteDiscountHandler)
