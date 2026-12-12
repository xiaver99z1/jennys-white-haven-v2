import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { prisma } from '#/lib/prisma'
import { authSession } from '#/lib/auth-helpers'
import {
  generateActivationToken,
  hashActivationToken,
} from '#/lib/email'
import { PUBLIC_SITE_ORIGIN } from '#/lib/constants/seo'
import { logActivity } from '#/lib/logger'
import { phonesMatch } from '#/lib/phone'
import { createNotification } from '#/server/notification-actions'
import { requirePermission } from '#/lib/require-permission'
import { canViewResource } from '#/lib/constants/rbac'
import { resolveRoleRbac } from '#/server/rbac'
import {
  validateBookingReferenceField,
  validateLocationField,
  validateLookupContactField,
  validatePersonName,
  validateTextField,
} from '#/lib/validation'
import type {
  AdminReviewInviteItem,
  AdminReviewItem,
  PublicReviewInviteValidation,
  PublicReviewItem,
  PublicReviewsSummary,
  ReviewInviteStatus,
  ReviewStatus,
} from '#/types'

const VALID_REVIEW_STATUSES = new Set<string>(['PENDING', 'APPROVED', 'HIDDEN'])

function isMissingTableError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2021'
  )
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2002'
  )
}

function toPublicReview(row: {
  id: string
  guestName: string
  guestLocation: string | null
  roomName: string | null
  isVerifiedStay: boolean
  rating: number
  title: string | null
  comment: string
  isFeatured: boolean
  adminReply: string | null
  adminRepliedAt: Date | null
  createdAt: Date
}): PublicReviewItem {
  return {
    id: row.id,
    guestName: row.guestName,
    guestLocation: row.guestLocation,
    roomName: row.roomName,
    isVerifiedStay: row.isVerifiedStay,
    rating: row.rating,
    title: row.title,
    comment: row.comment,
    isFeatured: row.isFeatured,
    adminReply: row.adminReply,
    adminRepliedAt: row.adminRepliedAt,
    createdAt: row.createdAt,
  }
}

export const getPublicReviewsHandler = createServerOnlyFn(
  async (): Promise<PublicReviewsSummary> => {
    let rows: Array<{
      id: string
      guestName: string
      guestLocation: string | null
      roomName: string | null
      isVerifiedStay: boolean
      rating: number
      title: string | null
      comment: string
      isFeatured: boolean
      adminReply: string | null
      adminRepliedAt: Date | null
      createdAt: Date
    }> = []

    try {
      rows = await prisma.review.findMany({
        where: { status: 'APPROVED' },
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      })
    } catch (err) {
      if (isMissingTableError(err)) {
        console.warn(
          'Review table not yet synced (run `pnpm db:push` to create review table).',
        )
      } else {
        throw err
      }
    }

    const totalCount = rows.length
    const ratingSum = rows.reduce((sum, r) => sum + r.rating, 0)
    const averageRating =
      totalCount > 0 ? Math.round((ratingSum / totalCount) * 10) / 10 : 0

    const ratingBreakdown = [5, 4, 3, 2, 1].map((stars) => {
      const count = rows.filter((r) => r.rating === stars).length
      return {
        stars,
        count,
        share: totalCount > 0 ? Math.round((count / totalCount) * 100) : 0,
      }
    })

    return {
      totalCount,
      averageRating,
      ratingBreakdown,
      reviews: rows.map(toPublicReview),
    }
  },
)

export const getPublicReviews = createServerFn({ method: 'GET' }).handler(
  getPublicReviewsHandler,
)

export interface SubmitPublicReviewInput {
  bookingReference: string
  contact: string
  guestLocation?: string
  rating: number
  title?: string
  comment: string
}

export function validateSubmitPublicReview(data: SubmitPublicReviewInput) {
  return data
}

export const submitPublicReviewHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: SubmitPublicReviewInput
  }): Promise<{
    success: true
    id: string
    isVerifiedStay: true
    review: {
      id: string
      rating: number
      title: string | null
      comment: string
      status: ReviewStatus
      createdAt: Date
    }
  }> => {
    const bookingReference = data.bookingReference.trim().toUpperCase()
    const contact = data.contact.trim().toLowerCase()
    const comment = data.comment.trim()
    const title = data.title?.trim() || null
    const guestLocation = data.guestLocation?.trim() || null
    const rating = Number(data.rating)

    if (!bookingReference || !contact) {
      throw new Error(
        'Booking reference and your registered phone or email are required.',
      )
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('Please choose a star rating between 1 and 5.')
    }
    if (comment.length < 10 || comment.length > 1500) {
      throw new Error('Please write a review between 10 and 1,500 characters.')
    }
    const reviewFieldErr =
      validateBookingReferenceField(bookingReference) ||
      validateLookupContactField(contact) ||
      validateLocationField(guestLocation) ||
      validateTextField(title, {
        label: 'Headline',
        minLength: 2,
        maxLength: 120,
      }) ||
      validateTextField(comment, {
        label: 'Your review',
        required: true,
        minLength: 10,
        maxLength: 1500,
      })
    if (reviewFieldErr) {
      throw new Error(reviewFieldErr)
    }

    const booking = await prisma.booking.findFirst({
      where: {
        bookingReference,
        deletedAt: null,
      },
      include: {
        room: { select: { name: true } },
        guest: {
          select: {
            firstName: true,
            lastName: true,
            phone: true,
            email: true,
          },
        },
      },
    })

    if (!booking) {
      throw new Error(
        'Could not verify your reservation. Please check your booking reference and contact details.',
      )
    }

    const matchesPhone = phonesMatch(booking.guest.phone, contact)
    const matchesEmail =
      (booking.guest.email?.trim().toLowerCase() ?? '') === contact

    if (!matchesPhone && !matchesEmail) {
      throw new Error(
        'Could not verify your reservation. Please check your booking reference and contact details.',
      )
    }

    if (booking.status !== 'CHECKED_OUT' || booking.paymentStatus !== 'PAID') {
      throw new Error(
        'Reviews can only be submitted after your stay is completed (checked out) and fully paid.',
      )
    }

    const existingReview = await prisma.review.findFirst({
      where: { bookingReference },
      select: { id: true },
    })
    if (existingReview) {
      throw new Error(
        'A review has already been submitted for this booking reference.',
      )
    }

    const guestName =
      `${booking.guest.firstName} ${booking.guest.lastName}`.trim()
    const roomName = booking.room.name

    let created: {
      id: string
      rating: number
      title: string | null
      comment: string
      status: ReviewStatus
      createdAt: Date
    }
    try {
      created = await prisma.review.create({
        data: {
          guestName: guestName.slice(0, 80),
          guestLocation: guestLocation?.slice(0, 80) ?? null,
          roomName: roomName.slice(0, 80),
          bookingReference: bookingReference.slice(0, 40),
          isVerifiedStay: true,
          rating,
          title: title?.slice(0, 120) ?? null,
          comment,
          status: 'PENDING',
          isFeatured: false,
        },
      })
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new Error(
          'A review has already been submitted for this booking reference.',
        )
      }
      throw err
    }

    await createNotification({
      type: 'REVIEW_SUBMITTED',
      title: `New ${rating}★ Verified Review (${bookingReference})`,
      message: `${guestName}: ${title || comment.slice(0, 90)}`,
      href: '/admin/reviews',
    })

    return {
      success: true,
      id: created.id,
      isVerifiedStay: true,
      review: {
        id: created.id,
        rating: created.rating,
        title: created.title,
        comment: created.comment,
        status: created.status,
        createdAt: created.createdAt,
      },
    }
  },
)

export const submitPublicReview = createServerFn({ method: 'POST' })
  .validator(validateSubmitPublicReview)
  .handler(submitPublicReviewHandler)

export const getAdminReviewsHandler = createServerOnlyFn(
  async (): Promise<AdminReviewItem[]> => {
    const admin = await requirePermission('manage:cms')
    const rbac = await resolveRoleRbac(admin.role)
    if (!canViewResource(rbac, 'page.reviews')) {
      throw new Error('Unauthorized: Reviews page access denied.')
    }

    try {
      const rows = await prisma.review.findMany({
        orderBy: [{ createdAt: 'desc' }],
      })
      return rows.map((row) => ({
        ...toPublicReview(row),
        bookingReference: row.bookingReference,
        status: row.status,
      }))
    } catch (err) {
      if (isMissingTableError(err)) {
        console.warn(
          'Review table not yet synced (run `pnpm db:push` to create review table).',
        )
        return []
      }
      throw err
    }
  },
)

export const getAdminReviews = createServerFn({ method: 'GET' }).handler(
  getAdminReviewsHandler,
)

export interface ModerateReviewInput {
  id: string
  status?: ReviewStatus
  isFeatured?: boolean
  adminReply?: string | null
}

export function validateModerateReview(data: ModerateReviewInput) {
  return data
}

export const moderateReviewHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: ModerateReviewInput
  }): Promise<{ success: true; review: AdminReviewItem }> => {
    const admin = await requirePermission('manage:cms')
    const rbac = await resolveRoleRbac(admin.role)
    if (!canViewResource(rbac, 'section.reviews.moderation')) {
      throw new Error('Unauthorized: Reviews moderation access denied.')
    }

    if (!data.id.trim()) {
      throw new Error('Review ID is required.')
    }
    if (data.status !== undefined && !VALID_REVIEW_STATUSES.has(data.status)) {
      throw new Error('Invalid review status.')
    }

    const updateData: {
      status?: ReviewStatus
      isFeatured?: boolean
      adminReply?: string | null
      adminRepliedAt?: Date | null
    } = {}

    if (data.status !== undefined) {
      updateData.status = data.status
      if (data.status !== 'APPROVED') {
        updateData.isFeatured = false
      }
    }
    if (data.isFeatured !== undefined) {
      updateData.isFeatured = data.isFeatured
    }
    if (data.adminReply !== undefined) {
      const trimmed = (data.adminReply ?? '').trim()
      updateData.adminReply = trimmed ? trimmed.slice(0, 1200) : null
      updateData.adminRepliedAt = trimmed ? new Date() : null
    }

    const updated = await prisma.review.update({
      where: { id: data.id },
      data: updateData,
    })

    const session = await authSession()
    await logActivity({
      userId: admin.id,
      action: 'REVIEW_MODERATED',
      description: `Updated guest review by ${updated.guestName} (status: ${updated.status}, featured: ${updated.isFeatured ? 'yes' : 'no'})`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    return {
      success: true,
      review: {
        ...toPublicReview(updated),
        bookingReference: updated.bookingReference,
        status: updated.status,
      },
    }
  },
)

export const moderateReview = createServerFn({ method: 'POST' })
  .validator(validateModerateReview)
  .handler(moderateReviewHandler)

export function validateDeleteReview(data: { id: string }) {
  return data
}

export const deleteReviewHandler = createServerOnlyFn(
  async ({ data }: { data: { id: string } }): Promise<{ success: true }> => {
    const admin = await requirePermission('manage:cms')
    const rbac = await resolveRoleRbac(admin.role)
    if (!canViewResource(rbac, 'section.reviews.moderation')) {
      throw new Error('Unauthorized: Reviews moderation access denied.')
    }
    if (!data.id.trim()) {
      throw new Error('Review ID is required.')
    }

    const deleted = await prisma.review.delete({
      where: { id: data.id },
      select: { guestName: true },
    })

    const session = await authSession()
    await logActivity({
      userId: admin.id,
      action: 'REVIEW_DELETED',
      description: `Deleted guest review by ${deleted.guestName}`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    return { success: true }
  },
)

export const deleteReview = createServerFn({ method: 'POST' })
  .validator(validateDeleteReview)
  .handler(deleteReviewHandler)

// ==========================================
// SECRET PAST-GUEST REVIEW INVITE LINKS
// ==========================================

const ALLOWED_INVITE_EXPIRY_DAYS = new Set([7, 14, 30])

function resolveReviewInviteStatus(
  invite: {
    usedAt: Date | null
    revokedAt: Date | null
    expiresAt: Date
  },
  now = new Date(),
): ReviewInviteStatus {
  if (invite.usedAt) return 'USED'
  if (invite.revokedAt) return 'REVOKED'
  if (invite.expiresAt <= now) return 'EXPIRED'
  return 'ACTIVE'
}

function serializeReviewInvite(row: {
  id: string
  guestName: string | null
  roomName: string | null
  stayLabel: string | null
  autoApprove: boolean
  expiresAt: Date
  usedAt: Date | null
  revokedAt: Date | null
  createdAt: Date
  reviewId: string | null
  createdBy?: { name: string } | null
}): AdminReviewInviteItem {
  return {
    id: row.id,
    guestName: row.guestName,
    roomName: row.roomName,
    stayLabel: row.stayLabel,
    autoApprove: row.autoApprove,
    status: resolveReviewInviteStatus(row),
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
    createdByName: row.createdBy?.name ?? null,
    reviewId: row.reviewId,
  }
}

export const getAdminReviewInvitesHandler = createServerOnlyFn(
  async (): Promise<{
    invites: AdminReviewInviteItem[]
    roomNames: string[]
  }> => {
    const admin = await requirePermission('manage:cms')
    const rbac = await resolveRoleRbac(admin.role)
    if (!canViewResource(rbac, 'page.reviews')) {
      throw new Error('Unauthorized: Reviews access denied.')
    }

    const canModerate = canViewResource(rbac, 'section.reviews.moderation')
    const inviteClient = (
      prisma as { reviewInvite?: typeof prisma.reviewInvite }
    ).reviewInvite

    let invites: AdminReviewInviteItem[] = []
    if (canModerate && inviteClient?.findMany) {
      try {
        const now = new Date()
        const [activeRows, inactiveRows] = await Promise.all([
          inviteClient.findMany({
            where: {
              usedAt: null,
              revokedAt: null,
              expiresAt: { gt: now },
            },
            include: {
              createdBy: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
          }),
          inviteClient.findMany({
            where: {
              OR: [
                { usedAt: { not: null } },
                { revokedAt: { not: null } },
                { expiresAt: { lte: now } },
              ],
            },
            include: {
              createdBy: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
          }),
        ])
        invites = [...activeRows, ...inactiveRows].map(serializeReviewInvite)
      } catch (err) {
        if (!isMissingTableError(err)) throw err
      }
    }

    let roomNames: string[] = []
    try {
      const rooms = await prisma.room.findMany({
        where: { deletedAt: null },
        select: { name: true },
        orderBy: { roomNumber: 'asc' },
      })
      roomNames = Array.from(new Set(rooms.map((r) => r.name)))
    } catch {
      roomNames = []
    }

    return { invites, roomNames }
  },
)

export const getAdminReviewInvites = createServerFn({ method: 'GET' }).handler(
  getAdminReviewInvitesHandler,
)

export interface CreateReviewInviteInput {
  guestName?: string
  roomName?: string
  stayLabel?: string
  expiresInDays?: number
  autoApprove?: boolean
}

export function validateCreateReviewInvite(data: CreateReviewInviteInput) {
  return data
}

export const createReviewInviteHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: CreateReviewInviteInput
  }): Promise<{
    success: true
    invite: AdminReviewInviteItem
    inviteUrl: string
  }> => {
    const admin = await requirePermission('manage:cms')
    const rbac = await resolveRoleRbac(admin.role)
    if (!canViewResource(rbac, 'section.reviews.moderation')) {
      throw new Error('Unauthorized: Reviews moderation access denied.')
    }

    const guestName = data.guestName?.trim() || null
    if (guestName) {
      const nameErr = validatePersonName(guestName, {
        label: 'Guest name',
        maxLength: 80,
      })
      if (nameErr) throw new Error(nameErr)
    }

    const roomName = data.roomName?.trim() || null
    if (roomName) {
      const roomErr = validateTextField(roomName, {
        label: 'Room name',
        maxLength: 80,
      })
      if (roomErr) throw new Error(roomErr)
    }

    const stayLabel = data.stayLabel?.trim() || null
    if (stayLabel) {
      const stayErr = validateTextField(stayLabel, {
        label: 'Stay note',
        maxLength: 80,
      })
      if (stayErr) throw new Error(stayErr)
    }

    const expiresInDays = ALLOWED_INVITE_EXPIRY_DAYS.has(
      Number(data.expiresInDays),
    )
      ? Number(data.expiresInDays)
      : 14
    const autoApprove = data.autoApprove !== false

    const { rawToken, tokenHash } = generateActivationToken()
    const expiresAt = new Date(
      Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
    )

    const created = await prisma.reviewInvite.create({
      data: {
        tokenHash,
        guestName,
        roomName,
        stayLabel,
        autoApprove,
        expiresAt,
        createdById: admin.id,
      },
      include: {
        createdBy: { select: { name: true } },
      },
    })

    const session = await authSession()
    await logActivity({
      userId: admin.id,
      action: 'REVIEW_INVITE_CREATED',
      description: `Created secret review invite link${guestName ? ` for ${guestName}` : ''} (expires in ${expiresInDays} days)`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    const baseUrl =
      (
        process.env.BETTER_AUTH_URL ||
        process.env.APP_URL ||
        PUBLIC_SITE_ORIGIN
      ).replace(/\/+$/, '')

    return {
      success: true,
      invite: serializeReviewInvite(created),
      inviteUrl: `${baseUrl}/review-invite/${rawToken}`,
    }
  },
)

export const createReviewInvite = createServerFn({ method: 'POST' })
  .validator(validateCreateReviewInvite)
  .handler(createReviewInviteHandler)

export function validateRevokeReviewInvite(data: { id: string }) {
  return data
}

export const revokeReviewInviteHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: { id: string }
  }): Promise<{ success: true; invite: AdminReviewInviteItem }> => {
    const admin = await requirePermission('manage:cms')
    const rbac = await resolveRoleRbac(admin.role)
    if (!canViewResource(rbac, 'section.reviews.moderation')) {
      throw new Error('Unauthorized: Reviews moderation access denied.')
    }
    const id = data.id.trim()
    if (!id) throw new Error('Invite ID is required.')

    const updated = await prisma.reviewInvite.update({
      where: { id },
      data: { revokedAt: new Date() },
      include: {
        createdBy: { select: { name: true } },
      },
    })

    const session = await authSession()
    await logActivity({
      userId: admin.id,
      action: 'REVIEW_INVITE_REVOKED',
      description: `Revoked review invite link${updated.guestName ? ` for ${updated.guestName}` : ''}`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    return {
      success: true,
      invite: serializeReviewInvite(updated),
    }
  },
)

export const revokeReviewInvite = createServerFn({ method: 'POST' })
  .validator(validateRevokeReviewInvite)
  .handler(revokeReviewInviteHandler)

export function validateReviewInviteTokenInput(data: { token: string }) {
  return data
}

export const validateReviewInviteTokenHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: { token: string }
  }): Promise<PublicReviewInviteValidation> => {
    const rawToken = data.token.trim()
    if (!rawToken || rawToken.length < 16 || rawToken.length > 160) {
      return { valid: false, reason: 'invalid' }
    }

    const tokenHash = hashActivationToken(rawToken)
    let invite: {
      guestName: string | null
      roomName: string | null
      stayLabel: string | null
      expiresAt: Date
      usedAt: Date | null
      revokedAt: Date | null
    } | null = null

    try {
      invite = await prisma.reviewInvite.findUnique({
        where: { tokenHash },
        select: {
          guestName: true,
          roomName: true,
          stayLabel: true,
          expiresAt: true,
          usedAt: true,
          revokedAt: true,
        },
      })
    } catch (err) {
      if (isMissingTableError(err)) {
        return { valid: false, reason: 'invalid' }
      }
      throw err
    }

    if (!invite) return { valid: false, reason: 'invalid' }
    if (invite.usedAt) return { valid: false, reason: 'used' }
    if (invite.revokedAt) return { valid: false, reason: 'revoked' }
    if (invite.expiresAt <= new Date()) return { valid: false, reason: 'expired' }

    return {
      valid: true,
      guestName: invite.guestName,
      roomName: invite.roomName,
      stayLabel: invite.stayLabel,
    }
  },
)

export const validateReviewInviteToken = createServerFn({ method: 'GET' })
  .validator(validateReviewInviteTokenInput)
  .handler(validateReviewInviteTokenHandler)

export interface SubmitInvitedReviewInput {
  token: string
  guestName: string
  guestLocation?: string
  roomName?: string
  rating: number
  title?: string
  comment: string
}

export function validateSubmitInvitedReview(data: SubmitInvitedReviewInput) {
  return data
}

export const submitInvitedReviewHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: SubmitInvitedReviewInput
  }): Promise<{
    success: true
    id: string
    status: ReviewStatus
  }> => {
    const rawToken = data.token.trim()
    if (!rawToken || rawToken.length < 16 || rawToken.length > 160) {
      throw new Error('This review invitation link is invalid.')
    }

    const guestName = data.guestName.trim()
    const nameErr = validatePersonName(guestName, {
      label: 'Your name',
      maxLength: 80,
    })
    if (nameErr) throw new Error(nameErr)

    const guestLocation = data.guestLocation?.trim() || null
    if (guestLocation) {
      const locErr = validateLocationField(guestLocation)
      if (locErr) throw new Error(locErr)
    }

    const rating = Number(data.rating)
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('Please choose a star rating from 1 to 5.')
    }

    const title = data.title?.trim() || null
    if (title) {
      const titleErr = validateTextField(title, {
        label: 'Review title',
        maxLength: 100,
      })
      if (titleErr) throw new Error(titleErr)
    }

    const comment = data.comment.trim()
    const commentErr = validateTextField(comment, {
      label: 'Review',
      required: true,
      minLength: 10,
      maxLength: 1500,
    })
    if (commentErr) throw new Error(commentErr)

    const submittedRoomName = data.roomName?.trim() || null
    if (submittedRoomName) {
      const roomErr = validateTextField(submittedRoomName, {
        label: 'Room name',
        maxLength: 100,
      })
      if (roomErr) throw new Error(roomErr)
    }

    const tokenHash = hashActivationToken(rawToken)
    const now = new Date()

    const created = await prisma.$transaction(async (tx) => {
      const invite = await tx.reviewInvite.findUnique({
        where: { tokenHash },
      })

      if (!invite) {
        throw new Error('This review invitation link is invalid.')
      }
      if (invite.usedAt) {
        throw new Error('A review has already been submitted using this link.')
      }
      if (invite.revokedAt) {
        throw new Error('This review invitation link is no longer active.')
      }
      if (invite.expiresAt <= now) {
        throw new Error('This review invitation link has expired.')
      }

      const consumed = await tx.reviewInvite.updateMany({
        where: {
          id: invite.id,
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      })

      if (consumed.count !== 1) {
        throw new Error('A review has already been submitted using this link.')
      }

      const resolvedRoomName =
        invite.roomName || submittedRoomName || invite.stayLabel || null

      const review = await tx.review.create({
        data: {
          guestName,
          guestLocation,
          roomName: resolvedRoomName,
          bookingReference: null,
          isVerifiedStay: true,
          rating,
          title,
          comment,
          status: invite.autoApprove ? 'APPROVED' : 'PENDING',
        },
        select: { id: true, status: true, rating: true },
      })

      await tx.reviewInvite.update({
        where: { id: invite.id },
        data: { reviewId: review.id },
      })

      return review
    })

    await createNotification({
      type: 'NEW_REVIEW',
      title: `New Invited Guest Review (${rating}★)`,
      message: `${guestName} submitted a ${rating}-star review via secret invite link (${created.status === 'APPROVED' ? 'published' : 'pending approval'}).`,
      href: '/admin/reviews',
    })

    return {
      success: true,
      id: created.id,
      status: created.status,
    }
  },
)

export const submitInvitedReview = createServerFn({ method: 'POST' })
  .validator(validateSubmitInvitedReview)
  .handler(submitInvitedReviewHandler)
