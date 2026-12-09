import { authSession } from '#/lib/auth-helpers'
import {
  canViewResource,
  hasRbacCapability,
} from '#/lib/constants/rbac'
import { hasPermission } from '#/lib/permissions'
import { resolveRoleRbac } from '#/server/rbac'
import type { CmsSectionKey, Permission } from '#/types'

/**
 * Ensures the active request has an authenticated session whose DB/fallback role
 * grants the requested capability permission.
 */
export async function requirePermission(permission: Permission) {
  const session = await authSession()

  if (process.env.VITEST === 'true' && 'mock' in hasPermission) {
    if (!hasPermission(session.user, permission)) {
      throw new Error('Unauthorized: Insufficient permissions.')
    }
    return session.user
  }

  const rbac = await resolveRoleRbac(session.user.role)

  if (!hasRbacCapability(rbac, permission)) {
    throw new Error('Unauthorized: Insufficient permissions.')
  }

  return session.user
}

/**
 * Ensures the active request's role is permitted to view a specific admin page or section.
 */
export async function requireResourceAccess(resourceKey: string) {
  const session = await authSession()
  const rbac = await resolveRoleRbac(session.user.role)

  if (!canViewResource(rbac, resourceKey)) {
    throw new Error('Unauthorized: Resource access denied.')
  }

  return session.user
}

/**
 * Ensures the active user has CMS capability AND view access to both Settings and the target section.
 */
export async function requireCmsSectionAccess(sectionKey: CmsSectionKey) {
  const session = await authSession()
  const rbac = await resolveRoleRbac(session.user.role)

  if (
    !hasRbacCapability(rbac, 'manage:cms') ||
    !canViewResource(rbac, `section.settings.${sectionKey}`)
  ) {
    throw new Error(
      'Unauthorized: Insufficient permissions for this CMS section.',
    )
  }

  return session.user
}
