import { createContext, useContext } from 'react'
import {
  buildStaticRbacSnapshot,
  canViewResource,
  getAllowedCmsSectionKeys,
  hasRbacCapability,
} from '#/lib/constants/rbac'
import type { CmsSectionKey, Permission, RoleRbacSnapshot } from '#/types'

const AdminAccessContext = createContext<RoleRbacSnapshot | null | undefined>(
  undefined,
)

export const AdminAccessProvider = AdminAccessContext.Provider

/**
 * Reads the current user's resolved DB RBAC snapshot (pages, sections, capabilities).
 * Falls back cleanly when rendered outside AdminAccessProvider (e.g. isolated component tests).
 */
export function useAdminRbac(
  fallbackRole?: string | null,
): RoleRbacSnapshot | null {
  const ctx = useContext(AdminAccessContext)
  if (ctx !== undefined) return ctx
  return buildStaticRbacSnapshot(fallbackRole ?? 'super_admin')
}

export function useCanViewResource(
  resourceKey: string,
  fallbackRole?: string | null,
): boolean {
  const rbac = useAdminRbac(fallbackRole)
  return canViewResource(rbac, resourceKey)
}

export function useHasCapability(
  permission: Permission,
  fallbackRole?: string | null,
): boolean {
  const rbac = useAdminRbac(fallbackRole)
  return hasRbacCapability(rbac, permission)
}

export function useAllowedCmsSections(
  fallbackRole?: string | null,
): CmsSectionKey[] {
  const rbac = useAdminRbac(fallbackRole)
  return getAllowedCmsSectionKeys(rbac)
}
