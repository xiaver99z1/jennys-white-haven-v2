import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { hashPassword } from 'better-auth/crypto'
import { auth } from '#/lib/auth'
import { authSession, getServerHeaders } from '#/lib/auth-helpers'
import {
  canViewResource,
  getAllowedCmsSectionKeys,
  hasRbacCapability,
} from '#/lib/constants/rbac'
import {
  DAY_WINDOW_MS,
  EMAIL_REGEX,
  GENERIC_RESEND_MESSAGE,
  MAX_PASSWORD_RESET_EMAILS_PER_DAY,
  MAX_VERIFICATION_EMAILS_PER_DAY,
  PASSWORD_RESET_COOLDOWN_MINUTES,
  PASSWORD_RESET_COOLDOWN_MS,
  PASSWORD_RESET_COOLDOWN_SECONDS,
  PASSWORD_RESET_EXPIRES_MINUTES,
  PASSWORD_RESET_PREFIX,
  PASSWORD_RESET_QUOTA_PREFIX,
  PASSWORD_RESET_TTL_MS,
  RESEND_COOLDOWN_MS,
  VERIFICATION_EXPIRES_MINUTES,
  VERIFICATION_TOKEN_TTL_MS,
  extractRequestClientMeta,
  validateStrongPassword,
} from '#/lib/constants/auth'
import {
  generateActivationToken,
  hashActivationToken,
  sendPasswordResetEmail,
  sendStaffLoginAlertEmail,
  sendVerificationEmail,
} from '#/lib/email'
import {
  formatPhDateTime,
  formatRoleLabel,
  getErrorMessage,
} from '#/lib/formatters'
import { logActivity } from '#/lib/logger'
import { parseUserAgent } from '#/lib/parse-user-agent'
import { prisma } from '#/lib/prisma'
import { createNotification } from '#/server/notification-actions'
import { resolveRoleRbac } from '#/server/rbac'
import type {
  PublicEditAccess,
  ResendVerificationByEmailInput,
  ResetPasswordWithTokenInput,
  VerifyActivationTokenInput,
} from '#/types'

export type {
  ResendVerificationByEmailInput,
  ResetPasswordWithTokenInput,
  VerifyActivationTokenInput,
}

export function validateVerifyActivationToken(
  data: VerifyActivationTokenInput,
) {
  return data
}

export const verifyActivationTokenHandler = createServerOnlyFn(
  async ({ data }: { data: VerifyActivationTokenInput }) => {
  const token = data.token.trim()
  if (!token) {
    throw new Error('Verification token is missing.')
  }

  const now = new Date()
  const tokenHash = hashActivationToken(token)

  const user = await prisma.user.findFirst({
    where: {
      emailVerified: false,
      activationToken: tokenHash,
      activationTokenExpires: { gte: now },
    },
  })

  if (!user) {
    throw new Error(
      'This activation link is invalid or has already been consumed.',
    )
  }

  const updated = await prisma.user.updateMany({
    where: {
      id: user.id,
      emailVerified: false,
      activationToken: tokenHash,
      activationTokenExpires: { gte: now },
    },
    data: {
      emailVerified: true,
      activationToken: null,
      activationTokenExpires: null,
    },
  })

  if (updated.count !== 1) {
    throw new Error(
      'This activation link is invalid or has already been consumed.',
    )
  }

  const { ipAddress, userAgent } = extractRequestClientMeta(getServerHeaders())

  await logActivity({
    userId: user.id,
    action: 'ACCOUNT_ACTIVATED',
    description: `Successfully activated account via email verification (${user.email})`,
    ipAddress,
    userAgent,
  })

  return {
    success: true,
    message: 'Email verified successfully!',
  }
})

export const verifyActivationToken = createServerFn({ method: 'POST' })
  .validator(validateVerifyActivationToken)
  .handler(verifyActivationTokenHandler)

export function validateResendVerificationByEmail(
  data: ResendVerificationByEmailInput,
) {
  return data
}

export const resendVerificationByEmailHandler = createServerOnlyFn(
  async ({ data }: { data: ResendVerificationByEmailInput }) => {
  const email = data.email.trim().toLowerCase()
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Please enter a valid email address.')
  }

  const user = await prisma.user.findUnique({
    where: { email },
  })

  // Anti-enumeration: never disclose whether an email exists or is already verified
  if (!user || user.emailVerified || user.banned) {
    return {
      success: true,
      message: GENERIC_RESEND_MESSAGE,
    }
  }

  const now = new Date()
  const lastSent = user.lastActivationEmailSentAt
    ? new Date(user.lastActivationEmailSentAt)
    : null

  if (lastSent && now.getTime() - lastSent.getTime() < RESEND_COOLDOWN_MS) {
    console.warn('Resend verification skipped: cooldown active for user', user.id)
    return {
      success: true,
      message: GENERIC_RESEND_MESSAGE,
    }
  }

  const isSameDayWindow =
    lastSent && now.getTime() - lastSent.getTime() < DAY_WINDOW_MS
  const currentCount = isSameDayWindow ? (user.activationEmailCount || 0) : 0

  if (currentCount >= MAX_VERIFICATION_EMAILS_PER_DAY) {
    console.warn(
      'Resend verification skipped: daily limit reached for user',
      user.id,
    )
    return {
      success: true,
      message: GENERIC_RESEND_MESSAGE,
    }
  }

  const nextCount = currentCount + 1
  const { rawToken, tokenHash } = generateActivationToken()
  const tokenExpires = new Date(now.getTime() + VERIFICATION_TOKEN_TTL_MS)

  // Atomically reserve resend eligibility against observed token and rate-limit state
  const reserved = await prisma.user.updateMany({
    where: {
      id: user.id,
      emailVerified: false,
      banned: user.banned,
      activationToken: user.activationToken,
      activationEmailCount: user.activationEmailCount,
      lastActivationEmailSentAt: user.lastActivationEmailSentAt,
    },
    data: {
      activationToken: tokenHash,
      activationTokenExpires: tokenExpires,
      activationEmailCount: nextCount,
      lastActivationEmailSentAt: now,
    },
  })

  if (reserved.count !== 1) {
    console.warn(
      'Resend verification skipped: concurrent state change for user',
      user.id,
    )
    return {
      success: true,
      message: GENERIC_RESEND_MESSAGE,
    }
  }

  try {
    await sendVerificationEmail({
      to: user.email,
      name: user.name,
      rawToken,
      expiresInMinutes: VERIFICATION_EXPIRES_MINUTES,
    })
  } catch (error: unknown) {
    // Only restore previous metadata if the stored token still matches this request's tokenHash
    try {
      await prisma.user.updateMany({
        where: {
          id: user.id,
          emailVerified: false,
          activationToken: tokenHash,
        },
        data: {
          activationToken: user.activationToken,
          activationTokenExpires: user.activationTokenExpires,
          activationEmailCount: user.activationEmailCount,
          lastActivationEmailSentAt: user.lastActivationEmailSentAt,
        },
      })
    } catch {
      // Ignore rollback database failure
    }

    console.error('Failed to deliver verification email:', error)
    return {
      success: true,
      message: GENERIC_RESEND_MESSAGE,
    }
  }

  const { ipAddress, userAgent } = extractRequestClientMeta(getServerHeaders())

  await logActivity({
    userId: user.id,
    action: 'RESEND_VERIFICATION',
    description: `Requested new email verification link (${user.email})`,
    ipAddress,
    userAgent,
  })

  return {
    success: true,
    message: GENERIC_RESEND_MESSAGE,
  }
})

export const resendVerificationByEmail = createServerFn({ method: 'POST' })
  .validator(validateResendVerificationByEmail)
  .handler(resendVerificationByEmailHandler)

export const logUserLoginHandler = createServerOnlyFn(async () => {
  try {
    const session = (await authSession()) as Awaited<
      ReturnType<typeof authSession>
    > | null

    if (!session) {
      throw new Error('No active session found.')
    }

    const now = new Date()
    const ipAddress = session.session.ipAddress ?? null
    const userAgent = session.session.userAgent ?? null

    await logActivity({
      userId: session.user.id,
      action: 'LOGIN_SUCCESS',
      description: `Successfully signed in to account (${session.user.email})`,
      ipAddress,
      userAgent,
    })

    // Mark user immediately online on login
    if (typeof prisma.user.update === 'function') {
      try {
        await prisma.user.update({
          where: { id: session.user.id },
          data: { lastSeenAt: now },
        })
      } catch (err) {
        console.warn('Failed to stamp user lastSeenAt on login:', err)
      }
    }

    // Notify all active Super Admins when another staff account signs in
    if (typeof prisma.user.findMany === 'function') {
      let superAdmins: Array<{
        id: string
        name: string | null
        email: string
      }> = []

      try {
        const rows = await prisma.user.findMany({
          where: {
            id: { not: session.user.id },
            role: { equals: 'super_admin', mode: 'insensitive' },
            banned: { not: true },
          },
          select: { id: true, name: true, email: true },
        })
        superAdmins = Array.isArray(rows) ? rows : []
      } catch (err) {
        console.warn('Failed to query super admins for login alert:', err)
        superAdmins = []
      }

      if (superAdmins.length > 0) {
        const rawName =
          typeof session.user.name === 'string' ? session.user.name.trim() : ''
        const displayName = rawName || session.user.email
        const deviceSummary = parseUserAgent(userAgent) || 'Unknown device'
        const roleLabel = formatRoleLabel(session.user.role, 'Staff')
        const ipSuffix = ipAddress ? ` (IP: ${ipAddress})` : ''
        const signedInAt = formatPhDateTime(now)

        await Promise.all(
          superAdmins.map(async (admin) => {
            const notificationTask = (async () => {
              try {
                await createNotification({
                  type: 'USER_LOGIN',
                  title: `Staff Sign-In: ${displayName}`,
                  message: `${displayName} (${roleLabel} · ${session.user.email}) signed in via ${deviceSummary}${ipSuffix}.`,
                  href: '/admin/users',
                  userId: admin.id,
                })
              } catch (err) {
                console.warn('Failed to create staff login notification:', err)
              }
            })()

            const emailTask = admin.email
              ? (async () => {
                  try {
                    await sendStaffLoginAlertEmail({
                      to: admin.email,
                      superAdminName: admin.name,
                      staffName: displayName,
                      staffEmail: session.user.email,
                      staffRole: roleLabel,
                      deviceSummary,
                      ipAddress,
                      signedInAt,
                    })
                  } catch (err) {
                    console.warn('Failed to send staff login alert email:', err)
                  }
                })()
              : Promise.resolve()

            await Promise.all([notificationTask, emailTask])
          }),
        )
      }
    }

    return { success: true }
  } catch (error: any) {
    console.error('Failed to log user login:', error)
    return { success: false, error: error.message }
  }
})

export const logUserLogin = createServerFn({ method: 'POST' }).handler(
  logUserLoginHandler,
)

export const logUserLogoutHandler = createServerOnlyFn(async () => {
  try {
    const session = await authSession()

    await logActivity({
      userId: session.user.id,
      action: 'LOGOUT',
      description: `Successfully signed out from account (${session.user.email})`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    // Immediately show user offline on logout
    if (typeof prisma.user.update === 'function') {
      try {
        await prisma.user.update({
          where: { id: session.user.id },
          data: { lastSeenAt: null },
        })
      } catch (err) {
        console.warn('Failed to clear user lastSeenAt on logout:', err)
      }
    }

    return { success: true }
  } catch (error: any) {
    console.error('Failed to log user logout:', error)
    return { success: false, error: error.message }
  }
})

export const logUserLogout = createServerFn({ method: 'POST' }).handler(
  logUserLogoutHandler,
)

export const heartbeatUserPresenceHandler = createServerOnlyFn(async () => {
  const session = await authSession()
  if (session.user.banned) {
    throw new Error('Unauthorized: Account is suspended.')
  }
  const now = new Date()
  await prisma.user.updateMany({
    where: {
      id: session.user.id,
      banned: { not: true },
    },
    data: { lastSeenAt: now },
  })
  return { ok: true, serverNow: now.toISOString() }
})

export const heartbeatUserPresence = createServerFn({ method: 'POST' }).handler(
  heartbeatUserPresenceHandler,
)

const EMPTY_PUBLIC_EDIT_ACCESS: PublicEditAccess = {
  canEdit: false,
  canManageRooms: false,
  canManageReviews: false,
  allowedCmsSections: [],
}

/**
 * Non-throwing staff capability check for the public site's optional Edit Mode toggle.
 * Returns empty access for unauthenticated guests or banned accounts without leaking session metadata.
 */
export const getPublicEditAccessHandler = createServerOnlyFn(
  async (): Promise<PublicEditAccess> => {
    try {
      const headers = getServerHeaders()
      const session = await auth.api.getSession({ headers })
      if (!session?.user || session.user.banned) {
        return EMPTY_PUBLIC_EDIT_ACCESS
      }

      const rbac = await resolveRoleRbac(session.user.role)
      const allowedCmsSections =
        canViewResource(rbac, 'page.settings') &&
        hasRbacCapability(rbac, 'manage:cms')
          ? getAllowedCmsSectionKeys(rbac)
          : []
      const canManageRooms =
        canViewResource(rbac, 'page.rooms') &&
        canViewResource(rbac, 'section.rooms.inventory') &&
        hasRbacCapability(rbac, 'view:rooms') &&
        hasRbacCapability(rbac, 'update:rooms')
      const canManageReviews =
        canViewResource(rbac, 'page.reviews') &&
        hasRbacCapability(rbac, 'manage:cms')

      return {
        canEdit:
          allowedCmsSections.length > 0 || canManageRooms || canManageReviews,
        canManageRooms,
        canManageReviews,
        allowedCmsSections,
      }
    } catch {
      return EMPTY_PUBLIC_EDIT_ACCESS
    }
  },
)

export const getPublicEditAccess = createServerFn({ method: 'GET' }).handler(
  getPublicEditAccessHandler,
)

async function reserveDailyPasswordResetSlot(
  quotaIdentifier: string,
  tokenHash: string,
  now: Date,
): Promise<{ slot: number; slotId: string }> {
  const quotaExpiresAt = new Date(now.getTime() + DAY_WINDOW_MS)

  for (let slot = 1; slot <= MAX_PASSWORD_RESET_EMAILS_PER_DAY; slot++) {
    const slotId = `${quotaIdentifier}:${slot}`

    const reclaimed = await prisma.verification.updateMany({
      where: {
        id: slotId,
        identifier: quotaIdentifier,
        expiresAt: { lte: now },
      },
      data: {
        value: tokenHash,
        createdAt: now,
        expiresAt: quotaExpiresAt,
      },
    })

    if (reclaimed.count === 1) {
      return { slot, slotId }
    }

    try {
      await prisma.verification.create({
        data: {
          id: slotId,
          identifier: quotaIdentifier,
          value: tokenHash,
          createdAt: now,
          expiresAt: quotaExpiresAt,
        },
      })
      return { slot, slotId }
    } catch {
      // Slot is already active and unexpired; try next slot
    }
  }

  throw new Error(
    `Maximum limit reached. You can only request up to ${MAX_PASSWORD_RESET_EMAILS_PER_DAY} password reset emails per day.`,
  )
}

export const requestPasswordResetHandler = createServerOnlyFn(async () => {
  const session = await authSession(
    'Unauthorized: You must be logged in to request a password reset.',
  )

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  })

  if (!user) {
    throw new Error('User account not found.')
  }

  const identifier = `${PASSWORD_RESET_PREFIX}${user.id}`
  const quotaIdentifier = `${PASSWORD_RESET_QUOTA_PREFIX}${user.id}`
  const now = new Date()
  const cooldownCutoff = new Date(now.getTime() - PASSWORD_RESET_COOLDOWN_MS)
  const { rawToken, tokenHash } = generateActivationToken()
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS)

  const { slot: reservedSlot, slotId: reservedSlotId } =
    await reserveDailyPasswordResetSlot(quotaIdentifier, tokenHash, now)

  // Atomically replace an existing reset record only when its 5-minute cooldown has elapsed
  const rotated = await prisma.verification.updateMany({
    where: {
      identifier,
      createdAt: { lte: cooldownCutoff },
    },
    data: {
      value: tokenHash,
      expiresAt,
      createdAt: now,
    },
  })

  if (rotated.count === 0) {
    const existingReset = await prisma.verification.findFirst({
      where: { identifier },
      orderBy: { createdAt: 'desc' },
    })

    if (existingReset) {
      await prisma.verification.deleteMany({
        where: { id: reservedSlotId, value: tokenHash },
      })
      const elapsedMs =
        now.getTime() - new Date(existingReset.createdAt).getTime()
      const remainingMinutes = Math.max(
        1,
        Math.ceil((PASSWORD_RESET_COOLDOWN_MS - elapsedMs) / 60_000),
      )
      throw new Error(
        `Please wait ${remainingMinutes} ${remainingMinutes === 1 ? 'minute' : 'minutes'} before requesting another password reset email.`,
      )
    }

    try {
      await prisma.verification.create({
        data: {
          id: identifier,
          identifier,
          value: tokenHash,
          expiresAt,
          createdAt: now,
        },
      })
    } catch {
      await prisma.verification.deleteMany({
        where: { id: reservedSlotId, value: tokenHash },
      })
      throw new Error(
        `Please wait ${PASSWORD_RESET_COOLDOWN_MINUTES} minutes before requesting another password reset email.`,
      )
    }
  }

  try {
    await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      rawToken,
      expiresInMinutes: PASSWORD_RESET_EXPIRES_MINUTES,
    })
  } catch (error: unknown) {
    try {
      await prisma.verification.deleteMany({
        where: {
          id: { in: [identifier, reservedSlotId] },
          value: tokenHash,
        },
      })
    } catch {
      // Preserve original email error
    }

    throw new Error(
      getErrorMessage(error, 'Failed to send password reset email.'),
    )
  }

  await logActivity({
    userId: user.id,
    action: 'PASSWORD_RESET_REQUESTED',
    description: `Requested password reset link via account profile (${user.email})`,
    ipAddress: session.session.ipAddress ?? null,
    userAgent: session.session.userAgent ?? null,
  })

  return {
    success: true,
    cooldownSeconds: PASSWORD_RESET_COOLDOWN_SECONDS,
    count: reservedSlot,
    max: MAX_PASSWORD_RESET_EMAILS_PER_DAY,
    message: `Password reset link sent to ${user.email}. Please check your inbox.`,
  }
})

export const requestPasswordReset = createServerFn({ method: 'POST' }).handler(
  requestPasswordResetHandler,
)

export function validateResetPasswordWithToken(
  data: ResetPasswordWithTokenInput,
) {
  return data
}

export const resetPasswordWithTokenHandler = createServerOnlyFn(
  async ({ data }: { data: ResetPasswordWithTokenInput }) => {
  const token = data.token.trim()
  if (!token) {
    throw new Error('Password reset token is missing.')
  }

  const { newPassword, confirmPassword } = data
  const passwordError = validateStrongPassword(newPassword)
  if (passwordError) {
    throw new Error(passwordError)
  }

  if (newPassword !== confirmPassword) {
    throw new Error('Passwords do not match.')
  }

  const now = new Date()
  const tokenHash = hashActivationToken(token)

  const verification = await prisma.verification.findFirst({
    where: {
      value: tokenHash,
      expiresAt: { gte: now },
      identifier: { startsWith: PASSWORD_RESET_PREFIX },
    },
  })

  if (!verification) {
    throw new Error(
      'This password reset link is invalid or has already been used.',
    )
  }

  const userId = verification.identifier.slice(PASSWORD_RESET_PREFIX.length)
  const hashedPassword = await hashPassword(newPassword)
  const { ipAddress, userAgent } = extractRequestClientMeta(getServerHeaders())

  await prisma.$transaction(async (tx) => {
    const consumedAt = new Date()
    const consumed = await tx.verification.deleteMany({
      where: {
        id: verification.id,
        value: tokenHash,
        expiresAt: { gte: consumedAt },
      },
    })

    if (consumed.count !== 1) {
      throw new Error(
        'This password reset link is invalid or has already been used.',
      )
    }

    const updatedAccounts = await tx.account.updateMany({
      where: {
        userId,
        providerId: 'credential',
      },
      data: {
        password: hashedPassword,
      },
    })

    if (updatedAccounts.count === 0) {
      throw new Error('User credential account not found.')
    }

    await tx.session.deleteMany({
      where: { userId },
    })

    await tx.activityLog.create({
      data: {
        userId,
        action: 'PASSWORD_RESET_COMPLETED',
        description:
          'Reset account password via email verification link and revoked active sessions',
        ipAddress,
        userAgent,
      },
    })
  })

  return {
    success: true,
    message:
      'Your password has been reset successfully. Please sign in with your new password.',
  }
})

export const resetPasswordWithToken = createServerFn({ method: 'POST' })
  .validator(validateResetPasswordWithToken)
  .handler(resetPasswordWithTokenHandler)
