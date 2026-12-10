import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authSession } from '#/lib/auth-helpers'
import { logActivity } from '#/lib/logger'
import { prisma } from '#/lib/prisma'
import { clearRbacCache, resolveRoleRbac } from '#/server/rbac'
import {
  createCustomRoleHandler,
  deleteCustomRoleHandler,
  getRolesAndResourcesHandler,
  resetSystemRoleDefaultsHandler,
  saveRoleResourceAccessHandler,
} from './role-actions'

vi.mock('#/lib/auth-helpers', () => ({
  authSession: vi.fn(),
}))

vi.mock('#/lib/logger', () => ({
  logActivity: vi.fn(),
}))

const mockPrisma = vi.hoisted(() => ({
  roleDefinition: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  adminResource: {
    upsert: vi.fn(),
    findMany: vi.fn(),
  },
  roleResourceAccess: {
    findMany: vi.fn(),
    upsert: vi.fn(),
    createMany: vi.fn(),
  },
  user: {
    groupBy: vi.fn(),
    count: vi.fn(),
  },
  $transaction: vi.fn(),
}))

vi.mock('#/lib/prisma', () => ({
  prisma: mockPrisma,
}))

const SUPER_ADMIN_ROLE_RESOURCES = [
  { resource: { key: 'page.roles' } },
  { resource: { key: 'section.roles.directory' } },
  { resource: { key: 'section.roles.resource_matrix' } },
  { resource: { key: 'section.roles.capabilities' } },
  { resource: { key: 'page.settings' } },
  { resource: { key: 'section.settings.hero' } },
]

describe('role-actions and DB RBAC enforcement', () => {
  const superAdminSession = {
    user: { id: 'u-super', role: 'super_admin', email: 'super@resort.com' },
    session: { ipAddress: '127.0.0.1', userAgent: 'Vitest' },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    clearRbacCache()

    vi.mocked(authSession).mockResolvedValue(superAdminSession as any)
    mockPrisma.adminResource.upsert.mockImplementation(
      async ({ where }: any) => ({
        id: `res-${where.key}`,
        key: where.key,
      }),
    )
    mockPrisma.roleResourceAccess.findMany.mockResolvedValue([])
    mockPrisma.roleResourceAccess.createMany.mockResolvedValue({ count: 0 })
    mockPrisma.roleResourceAccess.upsert.mockResolvedValue({})
    mockPrisma.user.groupBy.mockResolvedValue([
      { role: 'super_admin', _count: { _all: 1 } },
    ])
    mockPrisma.adminResource.findMany.mockResolvedValue([
      {
        id: 'res-page.settings',
        key: 'page.settings',
        label: 'Settings (Website CMS)',
        description: null,
        type: 'PAGE',
        routePath: '/admin/settings',
        parentId: null,
        sortOrder: 8,
      },
      {
        id: 'res-section.settings.hero',
        key: 'section.settings.hero',
        label: 'Hero Banner',
        description: null,
        type: 'SECTION',
        routePath: null,
        parentId: 'res-page.settings',
        sortOrder: 0,
      },
    ])
    mockPrisma.roleDefinition.create.mockImplementation(
      async ({ data }: any) => ({
        id: `role-${data.key}`,
        ...data,
      }),
    )
    mockPrisma.roleDefinition.findUnique.mockImplementation(
      async ({ where }: any) => {
        if (where.key === 'super_admin' || where.id === 'role-super') {
          return {
            id: 'role-super',
            key: 'super_admin',
            name: 'Super Admin',
            description: 'Full access',
            badgeClass: null,
            isSystem: true,
            permissions: ['manage:roles', 'manage:cms'],
            resourceAccess: SUPER_ADMIN_ROLE_RESOURCES,
          }
        }
        if (where.id === 'role-cms' || where.key === 'cms_only') {
          return {
            id: 'role-cms',
            key: 'cms_only',
            name: 'CMS Only',
            description: 'CMS only',
            badgeClass: null,
            isSystem: true,
            permissions: ['manage:cms'],
            resourceAccess: [{ resource: { key: 'page.settings' } }],
          }
        }
        return null
      },
    )
    mockPrisma.roleDefinition.findMany.mockResolvedValue([
      {
        id: 'role-super',
        key: 'super_admin',
        name: 'Super Admin',
        description: 'Full access',
        badgeClass: null,
        isSystem: true,
        permissions: ['manage:roles', 'manage:cms'],
        resourceAccess: SUPER_ADMIN_ROLE_RESOURCES,
      },
    ])
    mockPrisma.$transaction.mockImplementation(async (cb: any) => cb(mockPrisma))
  })

  it('rejects non-privileged roles and roles with page.roles but without manage:roles', async () => {
    vi.mocked(authSession).mockResolvedValue({
      user: { id: 'u-limited', role: 'view_only_roles' },
      session: {},
    } as any)
    mockPrisma.roleDefinition.findUnique.mockImplementation(
      async ({ where }: any) =>
        where.key === 'view_only_roles'
          ? {
              id: 'role-limited',
              key: 'view_only_roles',
              name: 'View Only Roles',
              badgeClass: null,
              permissions: [],
              resourceAccess: [{ resource: { key: 'page.roles' } }],
            }
          : null,
    )

    await expect(getRolesAndResourcesHandler()).rejects.toThrow(
      'Unauthorized: Role management access required.',
    )
  })

  it('fails closed (returns null) when DB RBAC resolution throws', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockPrisma.adminResource.upsert.mockRejectedValueOnce(
      new Error('DB connection lost'),
    )

    await expect(resolveRoleRbac('manager')).resolves.toBeNull()
    errorSpy.mockRestore()
  })

  it('returns DB roles and hierarchical resources for super_admin', async () => {
    const res = await getRolesAndResourcesHandler()
    expect(res.roles).toHaveLength(1)
    expect(res.roles[0].assignedUserCount).toBe(1)
    expect(res.resources).toHaveLength(1)
    expect(res.resources[0].sections[0].key).toBe('section.settings.hero')
  })

  it('protects super_admin from removing page.roles and manage:roles while saving Settings toggles', async () => {
    await saveRoleResourceAccessHandler({
      data: {
        roleId: 'role-super',
        permissions: [],
        visibleResourceKeys: ['page.settings'],
      },
    })

    expect(mockPrisma.roleDefinition.update).toHaveBeenCalledWith({
      where: { id: 'role-super' },
      data: expect.objectContaining({
        permissions: ['manage:roles'],
      }),
    })
    expect(logActivity).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ROLE_ACCESS_UPDATED' }),
    )
  })

  it('preserves existing permissions when caller lacks section.roles.capabilities', async () => {
    vi.mocked(authSession).mockResolvedValue({
      user: { id: 'u-matrix', role: 'matrix_admin' },
      session: { ipAddress: '127.0.0.1', userAgent: 'Vitest' },
    } as any)
    mockPrisma.roleDefinition.findUnique.mockImplementation(
      async ({ where }: any) => {
        if (where.key === 'matrix_admin') {
          return {
            id: 'role-matrix',
            key: 'matrix_admin',
            name: 'Matrix Admin',
            badgeClass: null,
            isSystem: false,
            permissions: ['manage:roles'],
            resourceAccess: [
              { resource: { key: 'page.roles' } },
              { resource: { key: 'section.roles.resource_matrix' } },
            ],
          }
        }
        if (where.id === 'role-cms') {
          return {
            id: 'role-cms',
            key: 'cms_only',
            name: 'CMS Only',
            description: 'CMS only',
            badgeClass: null,
            isSystem: true,
            permissions: ['manage:cms'],
          }
        }
        return null
      },
    )

    await saveRoleResourceAccessHandler({
      data: {
        roleId: 'role-cms',
        permissions: ['manage:roles', 'delete:rooms'],
        visibleResourceKeys: ['page.settings'],
      },
    })

    // Existing permissions must stay ['manage:cms'], NOT overwritten by unauthorized capabilities payload
    expect(mockPrisma.roleDefinition.update).toHaveBeenCalledWith({
      where: { id: 'role-cms' },
      data: expect.objectContaining({
        permissions: ['manage:cms'],
      }),
    })
  })

  it('creates custom roles cloning from existing role access', async () => {
    const res = await createCustomRoleHandler({
      data: {
        name: 'Marketing Editor',
        description: 'Edits landing copy',
        cloneFromRoleKey: 'cms_only',
      },
    })

    expect(res.createdRoleKey).toBe('marketing_editor')
    expect(mockPrisma.roleDefinition.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        key: 'marketing_editor',
        permissions: ['manage:cms'],
      }),
    })
  })

  it('blocks deleting system roles or custom roles with assigned users inside a serializable transaction', async () => {
    mockPrisma.roleDefinition.findUnique.mockImplementation(
      async ({ where }: any) => {
        if (where.key === 'super_admin') {
          return {
            id: 'role-super',
            key: 'super_admin',
            name: 'Super Admin',
            badgeClass: null,
            isSystem: true,
            permissions: ['manage:roles'],
            resourceAccess: SUPER_ADMIN_ROLE_RESOURCES,
          }
        }
        if (where.id === 'role-custom') {
          return {
            id: 'role-custom',
            key: 'custom_editor',
            name: 'Custom Editor',
            isSystem: false,
          }
        }
        return {
          id: 'role-cms',
          key: 'cms_only',
          name: 'CMS Only',
          isSystem: true,
        }
      },
    )

    await expect(
      deleteCustomRoleHandler({ data: { roleId: 'role-cms' } }),
    ).rejects.toThrow('System roles cannot be deleted.')

    mockPrisma.user.count.mockResolvedValueOnce(2)
    await expect(
      deleteCustomRoleHandler({ data: { roleId: 'role-custom' } }),
    ).rejects.toThrow(
      'Cannot delete "Custom Editor" while 2 user(s) are assigned to it.',
    )

    mockPrisma.user.count.mockResolvedValueOnce(0)
    await deleteCustomRoleHandler({ data: { roleId: 'role-custom' } })
    expect(mockPrisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    })
    expect(prisma.roleDefinition.delete).toHaveBeenCalledWith({
      where: { id: 'role-custom' },
    })
  })

  it('resets built-in system role defaults cleanly', async () => {
    await resetSystemRoleDefaultsHandler({ data: { roleId: 'role-cms' } })
    expect(mockPrisma.roleDefinition.update).toHaveBeenCalledWith({
      where: { id: 'role-cms' },
      data: expect.objectContaining({
        name: 'CMS Only',
        permissions: ['manage:cms'],
      }),
    })
  })
})
