import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { authSession } from '#/lib/auth-helpers'
import {
  ALL_RESOURCE_KEYS,
  PERMISSION_GROUPS,
  PROTECTED_SUPER_ADMIN_RESOURCE_KEYS,
  SYSTEM_ROLE_DEFAULTS,
  canViewResource,
  hasRbacCapability,
  slugifyRoleKey,
} from '#/lib/constants/rbac'
import { logActivity } from '#/lib/logger'
import { prisma } from '#/lib/prisma'
import { clearRbacCache, ensureRbacCatalogSynced, resolveRoleRbac } from '#/server/rbac'
import type {
  AdminResourcePageNode,
  AssignableRoleOption,
  CreateCustomRoleInput,
  DbRoleRecord,
  Permission,
  RoleIdInput,
  RoleManagementData,
  SaveRoleAccessInput,
} from '#/types'

const VALID_RESOURCE_KEY_SET = new Set<string>(ALL_RESOURCE_KEYS)
const VALID_PERMISSION_SET = new Set<string>(
  PERMISSION_GROUPS.flatMap((g) => g.items.map((item) => item.key)),
)
const SYSTEM_ROLE_ORDER = new Map<string, number>(
  SYSTEM_ROLE_DEFAULTS.map((r, idx) => [r.key, idx]),
)

async function requireRoleManagerSession() {
  const session = await authSession(
    'Unauthorized: Authentication required to manage roles.',
  )
  const rbac = await resolveRoleRbac(session.user.role)
  if (
    !rbac ||
    !hasRbacCapability(rbac, 'manage:roles') ||
    !canViewResource(rbac, 'page.roles')
  ) {
    throw new Error('Unauthorized: Role management access required.')
  }
  return { session, rbac }
}

async function buildRoleManagementData(): Promise<RoleManagementData> {
  await ensureRbacCatalogSynced()

  const [roleRows, resourceRows, userCounts] = await Promise.all([
    prisma.roleDefinition.findMany({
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
      orderBy: { createdAt: 'asc' },
    }),
    prisma.adminResource.findMany({
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    }),
    prisma.user.groupBy({
      by: ['role'],
      _count: { _all: true },
    }),
  ])

  const countByRoleKey = new Map<string, number>()
  for (const row of userCounts) {
    const key = row.role?.trim().toLowerCase()
    if (!key) continue
    countByRoleKey.set(key, (countByRoleKey.get(key) ?? 0) + row._count._all)
  }

  const pageNodes: AdminResourcePageNode[] = resourceRows
    .filter((r) => r.type === 'PAGE')
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((page) => ({
      id: page.id,
      key: page.key,
      label: page.label,
      description: page.description,
      routePath: page.routePath,
      sortOrder: page.sortOrder,
      sections: resourceRows
        .filter((s) => s.type === 'SECTION' && s.parentId === page.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((sec) => ({
          id: sec.id,
          key: sec.key,
          label: sec.label,
          description: sec.description,
          routePath: sec.routePath,
          sortOrder: sec.sortOrder,
        })),
    }))

  const roles: DbRoleRecord[] = roleRows
    .map((role) => ({
      id: role.id,
      key: role.key,
      name: role.name,
      description: role.description,
      badgeClass: role.badgeClass,
      isSystem: role.isSystem,
      permissions: role.permissions,
      visibleResourceKeys: role.resourceAccess.map((acc) => acc.resource.key),
      assignedUserCount: countByRoleKey.get(role.key.toLowerCase()) ?? 0,
    }))
    .sort((a, b) => {
      const aSys = SYSTEM_ROLE_ORDER.get(a.key)
      const bSys = SYSTEM_ROLE_ORDER.get(b.key)
      if (aSys !== undefined && bSys !== undefined) return aSys - bSys
      if (aSys !== undefined) return -1
      if (bSys !== undefined) return 1
      return a.name.localeCompare(b.name)
    })

  return { roles, resources: pageNodes }
}

export const getRolesAndResourcesHandler = createServerOnlyFn(
  async (): Promise<RoleManagementData> => {
    await requireRoleManagerSession()
    return buildRoleManagementData()
  },
)

export const getRolesAndResources = createServerFn({ method: 'GET' }).handler(
  getRolesAndResourcesHandler,
)

export const getAssignableRolesHandler = createServerOnlyFn(
  async (): Promise<AssignableRoleOption[]> => {
    await authSession()
    await ensureRbacCatalogSynced()

    const roleRows = await prisma.roleDefinition.findMany({
      select: { key: true, name: true, badgeClass: true },
      orderBy: { createdAt: 'asc' },
    })

    if (roleRows.length === 0) {
      return SYSTEM_ROLE_DEFAULTS.map((r) => ({
        key: r.key,
        name: r.name,
        badgeClass: r.badgeClass,
      }))
    }

    return roleRows.sort((a, b) => {
      const aSys = SYSTEM_ROLE_ORDER.get(a.key)
      const bSys = SYSTEM_ROLE_ORDER.get(b.key)
      if (aSys !== undefined && bSys !== undefined) return aSys - bSys
      if (aSys !== undefined) return -1
      if (bSys !== undefined) return 1
      return a.name.localeCompare(b.name)
    })
  },
)

export const getAssignableRoles = createServerFn({ method: 'GET' }).handler(
  getAssignableRolesHandler,
)

export function validateSaveRoleAccess(data: SaveRoleAccessInput) {
  return data
}

export const saveRoleResourceAccessHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: SaveRoleAccessInput
  }): Promise<RoleManagementData> => {
    const { session, rbac } = await requireRoleManagerSession()
    const canEditResources = canViewResource(
      rbac,
      'section.roles.resource_matrix',
    )
    const canEditCapabilities = canViewResource(
      rbac,
      'section.roles.capabilities',
    )
    const canEditDirectory = canViewResource(rbac, 'section.roles.directory')

    if (!canEditResources && !canEditCapabilities) {
      throw new Error(
        'Unauthorized: Insufficient role-management section permissions.',
      )
    }

    await ensureRbacCatalogSynced()

    const targetRole = await prisma.roleDefinition.findUnique({
      where: { id: data.roleId },
    })
    if (!targetRole) {
      throw new Error('Role not found.')
    }

    const sanitizedPermissions = canEditCapabilities
      ? Array.from(
          new Set(
            data.permissions.filter((p): p is Permission =>
              VALID_PERMISSION_SET.has(p),
            ),
          ),
        )
      : [...targetRole.permissions]

    const sanitizedResourceKeys = new Set(
      data.visibleResourceKeys.filter((k) => VALID_RESOURCE_KEY_SET.has(k)),
    )

    // Guard against locking Super Admin out of role access management
    if (targetRole.key === 'super_admin') {
      if (!sanitizedPermissions.includes('manage:roles')) {
        sanitizedPermissions.push('manage:roles')
      }
      for (const protectedKey of PROTECTED_SUPER_ADMIN_RESOURCE_KEYS) {
        sanitizedResourceKeys.add(protectedKey)
      }
    }

    const cleanName = canEditDirectory ? data.name?.trim() : undefined
    if (cleanName !== undefined && cleanName.length < 2) {
      throw new Error('Role display name must be at least 2 characters.')
    }

    const allResources = canEditResources
      ? await prisma.adminResource.findMany({
          select: { id: true, key: true },
        })
      : []

    await prisma.$transaction(async (tx) => {
      await tx.roleDefinition.update({
        where: { id: targetRole.id },
        data: {
          name: cleanName || targetRole.name,
          description:
            canEditDirectory && data.description !== undefined
              ? data.description?.trim() || null
              : targetRole.description,
          permissions: sanitizedPermissions,
        },
      })

      if (canEditResources) {
        for (const resource of allResources) {
          const canView = sanitizedResourceKeys.has(resource.key)
          await tx.roleResourceAccess.upsert({
            where: {
              roleId_resourceId: {
                roleId: targetRole.id,
                resourceId: resource.id,
              },
            },
            create: {
              roleId: targetRole.id,
              resourceId: resource.id,
              canView,
            },
            update: {
              canView,
            },
          })
        }
      }
    })

    clearRbacCache()

    await logActivity({
      userId: session.user.id,
      action: 'ROLE_ACCESS_UPDATED',
      description: `Updated page, section, and permission rules for role "${targetRole.name}" (${targetRole.key})`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    return buildRoleManagementData()
  },
)

export const saveRoleResourceAccess = createServerFn({ method: 'POST' })
  .validator(validateSaveRoleAccess)
  .handler(saveRoleResourceAccessHandler)

export function validateCreateCustomRole(data: CreateCustomRoleInput) {
  return data
}

export const createCustomRoleHandler = createServerOnlyFn(
  async ({
    data,
  }: {
    data: CreateCustomRoleInput
  }): Promise<{ data: RoleManagementData; createdRoleKey: string }> => {
    const { session, rbac } = await requireRoleManagerSession()
    if (!canViewResource(rbac, 'section.roles.directory')) {
      throw new Error(
        'Unauthorized: Role directory access required to create roles.',
      )
    }
    await ensureRbacCatalogSynced()

    const cleanName = data.name.trim()
    if (cleanName.length < 2 || cleanName.length > 40) {
      throw new Error('Role name must be between 2 and 40 characters.')
    }

    const roleKey = slugifyRoleKey(cleanName)
    if (!roleKey || roleKey.length < 2 || !/^[a-z][a-z0-9_]*$/.test(roleKey)) {
      throw new Error(
        'Role name must start with a letter and include alphanumeric characters.',
      )
    }

    const existing = await prisma.roleDefinition.findUnique({
      where: { key: roleKey },
    })
    if (existing) {
      throw new Error(`A role with key "${roleKey}" already exists.`)
    }

    let starterPermissions: string[] = []
    let starterResourceKeys = new Set<string>()

    if (data.cloneFromRoleKey?.trim()) {
      const template = await prisma.roleDefinition.findUnique({
        where: { key: data.cloneFromRoleKey.trim().toLowerCase() },
        include: {
          resourceAccess: {
            where: { canView: true },
            include: { resource: { select: { key: true } } },
          },
        },
      })
      if (template) {
        starterPermissions = [...template.permissions]
        starterResourceKeys = new Set(
          template.resourceAccess.map((item) => item.resource.key),
        )
      }
    }

    const allResources = await prisma.adminResource.findMany({
      select: { id: true, key: true },
    })

    await prisma.$transaction(async (tx) => {
      const created = await tx.roleDefinition.create({
        data: {
          key: roleKey,
          name: cleanName,
          description: data.description?.trim() || null,
          badgeClass: 'bg-stone-100 text-stone-800 border-stone-300',
          isSystem: false,
          permissions: starterPermissions,
        },
      })

      if (allResources.length > 0) {
        await tx.roleResourceAccess.createMany({
          data: allResources.map((res) => ({
            roleId: created.id,
            resourceId: res.id,
            canView: starterResourceKeys.has(res.key),
          })),
        })
      }
    })

    clearRbacCache()

    await logActivity({
      userId: session.user.id,
      action: 'ROLE_CREATED',
      description: `Created custom role "${cleanName}" (${roleKey})`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    return {
      data: await buildRoleManagementData(),
      createdRoleKey: roleKey,
    }
  },
)

export const createCustomRole = createServerFn({ method: 'POST' })
  .validator(validateCreateCustomRole)
  .handler(createCustomRoleHandler)

export function validateRoleIdInput(data: RoleIdInput) {
  return data
}

export const deleteCustomRoleHandler = createServerOnlyFn(
  async ({ data }: { data: RoleIdInput }): Promise<RoleManagementData> => {
    const { session, rbac } = await requireRoleManagerSession()
    if (!canViewResource(rbac, 'section.roles.directory')) {
      throw new Error(
        'Unauthorized: Role directory access required to delete roles.',
      )
    }

    const deletedRole = await prisma.$transaction(
      async (tx) => {
        const role = await tx.roleDefinition.findUnique({
          where: { id: data.roleId },
        })
        if (!role) {
          throw new Error('Role not found.')
        }
        if (role.isSystem) {
          throw new Error('System roles cannot be deleted.')
        }

        const assignedUsers = await tx.user.count({
          where: { role: { equals: role.key, mode: 'insensitive' } },
        })
        if (assignedUsers > 0) {
          throw new Error(
            `Cannot delete "${role.name}" while ${assignedUsers} user(s) are assigned to it.`,
          )
        }

        await tx.roleDefinition.delete({ where: { id: role.id } })
        return role
      },
      { isolationLevel: 'Serializable' },
    )

    clearRbacCache()

    await logActivity({
      userId: session.user.id,
      action: 'ROLE_DELETED',
      description: `Deleted custom role "${deletedRole.name}" (${deletedRole.key})`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    return buildRoleManagementData()
  },
)

export const deleteCustomRole = createServerFn({ method: 'POST' })
  .validator(validateRoleIdInput)
  .handler(deleteCustomRoleHandler)

export const resetSystemRoleDefaultsHandler = createServerOnlyFn(
  async ({ data }: { data: RoleIdInput }): Promise<RoleManagementData> => {
    const { session, rbac } = await requireRoleManagerSession()
    if (
      !canViewResource(rbac, 'section.roles.resource_matrix') ||
      !canViewResource(rbac, 'section.roles.capabilities')
    ) {
      throw new Error(
        'Unauthorized: Both resource matrix and capabilities access are required to reset defaults.',
      )
    }
    await ensureRbacCatalogSynced()

    const role = await prisma.roleDefinition.findUnique({
      where: { id: data.roleId },
    })
    if (!role) {
      throw new Error('Role not found.')
    }

    const defaultSeed = SYSTEM_ROLE_DEFAULTS.find((r) => r.key === role.key)
    if (!defaultSeed) {
      throw new Error('Only built-in system roles have factory defaults.')
    }

    const defaultVisible = new Set(defaultSeed.visibleResourceKeys)
    const allResources = await prisma.adminResource.findMany({
      select: { id: true, key: true },
    })

    await prisma.$transaction(async (tx) => {
      await tx.roleDefinition.update({
        where: { id: role.id },
        data: {
          name: defaultSeed.name,
          description: defaultSeed.description,
          permissions: [...defaultSeed.permissions],
        },
      })

      for (const res of allResources) {
        await tx.roleResourceAccess.upsert({
          where: {
            roleId_resourceId: {
              roleId: role.id,
              resourceId: res.id,
            },
          },
          create: {
            roleId: role.id,
            resourceId: res.id,
            canView: defaultVisible.has(res.key),
          },
          update: {
            canView: defaultVisible.has(res.key),
          },
        })
      }
    })

    clearRbacCache()

    await logActivity({
      userId: session.user.id,
      action: 'ROLE_RESET',
      description: `Reset role "${defaultSeed.name}" (${defaultSeed.key}) to default access rules`,
      ipAddress: session.session.ipAddress ?? null,
      userAgent: session.session.userAgent ?? null,
    })

    return buildRoleManagementData()
  },
)

export const resetSystemRoleDefaults = createServerFn({ method: 'POST' })
  .validator(validateRoleIdInput)
  .handler(resetSystemRoleDefaultsHandler)
