import { createServerFn } from '@tanstack/react-start'
import { prisma } from '#/lib/prisma'
import { authSession } from '#/lib/auth-helpers'
import { logActivity } from '#/lib/logger'
import { requirePermission } from '#/lib/require-permission'
import {
  MAX_ROOM_RATE_RANGE_DAYS,
  expandIsoDateRange,
} from '#/lib/pricing'
import { validateMoneyField, validateTextField } from '#/lib/validation'
import type { RoomDateOverrideItem, RoomDayStatus } from '#/types'

const VALID_DAY_STATUSES = new Set<RoomDayStatus>([
  'AVAILABLE',
  'OCCUPIED',
  'MAINTENANCE',
  'CLEANING',
  'BLOCKED',
])

export interface UpsertRoomDateOverrideInput {
  roomId: string
  startDate: string
  endDate?: string
  pricePerNight?: number | null
  extraPersonFee?: number | null
  extraChildFee?: number | null
  status: RoomDayStatus
  note?: string
}

export interface DeleteRoomDateOverrideInput {
  roomId: string
  startDate: string
  endDate?: string
}

function parseOptionalFee(
  raw: number | null | undefined,
  label: string,
  allowZero: boolean,
): number | null {
  if (raw === null || raw === undefined) return null
  const num = Number(raw)
  const err = validateMoneyField(num, {
    label,
    min: allowZero ? 0 : 1,
    allowZero,
  })
  if (err) throw new Error(err)
  return Math.round(num * 100) / 100
}

function serializeOverride(row: {
  id: string
  roomId: string
  date: string
  pricePerNight: unknown
  extraPersonFee: unknown
  extraChildFee: unknown
  status: RoomDayStatus
  note: string | null
  updatedAt: Date
}): RoomDateOverrideItem {
  return {
    id: row.id,
    roomId: row.roomId,
    date: row.date,
    pricePerNight:
      row.pricePerNight !== null && row.pricePerNight !== undefined
        ? Number(row.pricePerNight)
        : null,
    extraPersonFee:
      row.extraPersonFee !== null && row.extraPersonFee !== undefined
        ? Number(row.extraPersonFee)
        : null,
    extraChildFee:
      row.extraChildFee !== null && row.extraChildFee !== undefined
        ? Number(row.extraChildFee)
        : null,
    status: row.status,
    note: row.note,
    updatedAt: row.updatedAt,
  }
}

export async function upsertRoomDateOverrideHandler({
  data,
}: {
  data: UpsertRoomDateOverrideInput
}) {
  const admin = await requirePermission('update:bookings')
  const roomId = data.roomId.trim()
  if (!roomId) throw new Error('Room ID is required.')

  const startDate = data.startDate.trim()
  const endDate = (data.endDate?.trim() || startDate).trim()
  const dates = expandIsoDateRange(
    startDate,
    endDate,
    MAX_ROOM_RATE_RANGE_DAYS + 1,
  )
  if (dates.length === 0) {
    throw new Error('Please choose a valid date or date range.')
  }
  if (dates.length > MAX_ROOM_RATE_RANGE_DAYS) {
    throw new Error(
      `You can update at most ${MAX_ROOM_RATE_RANGE_DAYS} days at a time on the rate calendar.`,
    )
  }

  if (!VALID_DAY_STATUSES.has(data.status)) {
    throw new Error('Invalid room day status.')
  }

  const pricePerNight = parseOptionalFee(
    data.pricePerNight,
    'Nightly price',
    false,
  )
  const extraPersonFee = parseOptionalFee(
    data.extraPersonFee,
    'Extra adult price',
    true,
  )
  const extraChildFee = parseOptionalFee(
    data.extraChildFee,
    'Extra child price',
    true,
  )

  const note = data.note?.trim() || null
  if (note) {
    const noteErr = validateTextField(note, {
      label: 'Note',
      maxLength: 160,
    })
    if (noteErr) throw new Error(noteErr)
  }

  const room = await prisma.room.findFirst({
    where: { id: roomId, deletedAt: null },
    select: { id: true, roomNumber: true, name: true },
  })
  if (!room) {
    throw new Error('Selected room was not found.')
  }

  const saved = await prisma.$transaction(async (tx) => {
    const results = []
    for (const date of dates) {
      const row = await tx.roomDateOverride.upsert({
        where: { roomId_date: { roomId, date } },
        create: {
          roomId,
          date,
          pricePerNight,
          extraPersonFee,
          extraChildFee,
          status: data.status,
          note,
          updatedById: admin.id,
        },
        update: {
          pricePerNight,
          extraPersonFee,
          extraChildFee,
          status: data.status,
          note,
          updatedById: admin.id,
        },
      })
      results.push(row)
    }
    return results
  })

  const session = await authSession()
  const rangeLabel =
    dates.length === 1 ? dates[0] : `${dates[0]} to ${dates[dates.length - 1]}`
  await logActivity({
    userId: admin.id,
    action: 'ROOM_DATE_OVERRIDE_SAVED',
    description: `Updated Room ${room.roomNumber} rate/status for ${rangeLabel} (${data.status})`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return {
    success: true,
    overrides: saved.map(serializeOverride),
  }
}

export const upsertRoomDateOverride = createServerFn({ method: 'POST' })
  .validator((d: UpsertRoomDateOverrideInput) => d)
  .handler(upsertRoomDateOverrideHandler)

export async function deleteRoomDateOverrideHandler({
  data,
}: {
  data: DeleteRoomDateOverrideInput
}) {
  const admin = await requirePermission('update:bookings')
  const roomId = data.roomId.trim()
  const startDate = data.startDate.trim()
  const endDate = (data.endDate?.trim() || startDate).trim()
  const dates = expandIsoDateRange(
    startDate,
    endDate,
    MAX_ROOM_RATE_RANGE_DAYS + 1,
  )
  if (!roomId || dates.length === 0) {
    throw new Error('Room ID and valid date range are required.')
  }
  if (dates.length > MAX_ROOM_RATE_RANGE_DAYS) {
    throw new Error(
      `You can reset at most ${MAX_ROOM_RATE_RANGE_DAYS} days at a time on the rate calendar.`,
    )
  }

  await prisma.roomDateOverride.deleteMany({
    where: {
      roomId,
      date: { in: dates },
    },
  })

  const session = await authSession()
  const rangeLabel =
    dates.length === 1 ? dates[0] : `${dates[0]} to ${dates[dates.length - 1]}`
  await logActivity({
    userId: admin.id,
    action: 'ROOM_DATE_OVERRIDE_RESET',
    description: `Reset room rate/status override for ${rangeLabel} back to room defaults`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return { success: true }
}

export const deleteRoomDateOverride = createServerFn({ method: 'POST' })
  .validator((d: DeleteRoomDateOverrideInput) => d)
  .handler(deleteRoomDateOverrideHandler)
