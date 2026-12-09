import { createServerOnlyFn } from '@tanstack/react-start'
import {
  ADMIN_RESOURCE_CATALOG,
  SYSTEM_ROLE_DEFAULTS,
  buildStaticRbacSnapshot,
} from '#/lib/constants/rbac'
import { prisma } from '#/lib/prisma'
import type { Permission, RoleRbacSnapshot } from '#/types'

const RBAC_CACHE_TTL_MS = 15_000
const RBAC_SYNC_TTL_MS = 60_000

let rbacCacheGeneration = 0
let lastSyncedAt = 0
let inFlightSyncPromise: Promise<void> | null = null
const roleSnapshotCache = new Map<
  string,
  { snapshot: RoleRbacSnapshot | null; expiresAt: number }
>()

/**
 * Clears cached RBAC sync state and role snapshots after role or permission updates.
 */
export function clearRbacCache(): void {
  rbacCacheGeneration += 1
  lastSyncedAt = 0
  roleSnapshotCache.clear()
}

function canQueryDatabaseRbac(): boolean {
  const fn = (
    prisma as unknown as {
      roleDefinition?: { findUnique?: unknown }
    }
  ).roleDefinition?.findUnique

  if (typeof fn !== 'function') return false
  if (process.env.VITEST === 'true') {
    return 'mock' in fn
  }
  return true
}

/**
 * Idempotently ensures every page and section in ADMIN_RESOURCE_CATALOG and every
 * built-in system role exists in PostgreSQL without overwriting customized grants.
 */
export const ensureRbacCatalogSynced = createServerOnlyFn(
  async (force = false): Promise<void> => {
    if (!canQueryDatabaseRbac()) return

    const now = Date.now()
    if (!force && now - lastSyncedAt < RBAC_SYNC_TTL_MS) {
      return
    }
    if (inFlightSyncPromise) {
      return inFlightSyncPromise
    }

    inFlightSyncPromise = (async () => {
      try {
        const resourceIdByKey = new Map<string, string>()

        for (const page of ADMIN_RESOURCE_CATALOG) {
          const pageRow = await prisma.adminResource.upsert({
            where: { key: page.key },
            create: {
              key: page.key,
              label: page.label,
              description: page.description,
              type: 'PAGE',
              routePath: page.routePath,
              parentId: null,
              sortOrder: page.sortOrder,
            },
            update: {
              label: page.label,
              description: page.description,
              type: 'PAGE',
              routePath: page.routePath,
              parentId: null,
              sortOrder: page.sortOrder,
            },
          })
          resourceIdByKey.set(page.key, pageRow.id)

          for (const section of page.sections) {
            const secRow = await prisma.adminResource.upsert({
              where: { key: section.key },
              create: {
                key: section.key,
                label: section.label,
                description: section.description,
                type: 'SECTION',
                routePath: section.routePath ?? null,
                parentId: pageRow.id,
                sortOrder: section.sortOrder,
              },
              update: {
                label: section.label,
                description: section.description,
                type: 'SECTION',
                routePath: section.routePath ?? null,
                parentId: pageRow.id,
                sortOrder: section.sortOrder,
              },
            })
            resourceIdByKey.set(section.key, secRow.id)
          }
        }

        const allResourceEntries = Array.from(resourceIdByKey.entries())

        for (const roleSeed of SYSTEM_ROLE_DEFAULTS) {
          let roleRow = await prisma.roleDefinition.findUnique({
            where: { key: roleSeed.key },
          })

          if (!roleRow) {
            roleRow = await prisma.roleDefinition.create({
              data: {
                key: roleSeed.key,
                name: roleSeed.name,
                description: roleSeed.description,
                badgeClass: roleSeed.badgeClass,
                isSystem: roleSeed.isSystem,
                permissions: [...roleSeed.permissions],
              },
            })
          }

          if (allResourceEntries.length > 0) {
            const existingAccess = await prisma.roleResourceAccess.findMany({
              where: { roleId: roleRow.id },
              select: { resourceId: true },
            })
            const existingResourceIds = new Set(
              existingAccess.map((item) => item.resourceId),
            )
            const visibleSet = new Set(roleSeed.visibleResourceKeys)
            const missingRows = allResourceEntries
              .filter(([, resourceId]) => !existingResourceIds.has(resourceId))
              .map(([resourceKey, resourceId]) => ({
                roleId: roleRow.id,
                resourceId,
                canView: visibleSet.has(resourceKey),
              }))

            if (missingRows.length > 0) {
              await prisma.roleResourceAccess.createMany({
                data: missingRows,
                skipDuplicates: true,
              })
            }
          }
        }

        lastSyncedAt = Date.now()
      } finally {
        inFlightSyncPromise = null
      }
    })()

    return inFlightSyncPromise
  },
)

/**
 * Resolves a user's live DB RBAC permissions and visible page/section keys by role key,
 * falling back cleanly to system defaults if DB lookup is unavailable.
 */
export const resolveRoleRbac = createServerOnlyFn(
  async (roleKey?: string | null): Promise<RoleRbacSnapshot | null> => {
    const normalized = roleKey?.trim().toLowerCase()
    if (!normalized) return null

    if (!canQueryDatabaseRbac()) {
      return buildStaticRbacSnapshot(normalized)
    }

    const now = Date.now()
    const cached = roleSnapshotCache.get(normalized)
    if (cached && now < cached.expiresAt) {
      return cached.snapshot
    }

    const readGeneration = rbacCacheGeneration

    try {
      await ensureRbacCatalogSynced()

      const dbRole = await prisma.roleDefinition.findUnique({
        where: { key: normalized },
        include: {
          resourceAccess: {
            where: { canView: true },
            include: {
              resource: {
                select: { key: true },
              },
            },
          },
        },
      })

      const snapshot: RoleRbacSnapshot | null = dbRole
        ? {
            roleKey: dbRole.key,
            roleName: dbRole.name,
            badgeClass: dbRole.badgeClass,
            permissions: dbRole.permissions as Permission[],
            allowedResources: dbRole.resourceAccess.map(
              (entry) => entry.resource.key,
            ),
          }
        : buildStaticRbacSnapshot(normalized)

      if (rbacCacheGeneration === readGeneration) {
        roleSnapshotCache.set(normalized, {
          snapshot,
          expiresAt: Date.now() + RBAC_CACHE_TTL_MS,
        })
      }

      return snapshot
    } catch (err) {
      console.warn(
        `Failed to resolve DB RBAC for role "${normalized}", using static fallback:`,
        err,
      )
      return buildStaticRbacSnapshot(normalized)
    }
  },
)
