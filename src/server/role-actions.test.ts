import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authSession } from '#/lib/auth-helpers'
import { logActivity } from '#/lib/logger'
import { prisma } from '#/lib/prisma'
import {
  clearRbacCache,
} from '#/server/rbac'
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

describe('role-actions', () => {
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
        if (where.key === 'super_admin') {
          return {
            id: 'role-super',
            key: 'super_admin',
            name: 'Super Admin',
            description: 'Full access',
            badgeClass: null,
            isSystem: true,
            permissions: ['manage:roles', 'manage:cms'],
            resourceAccess: [
              { resource: { key: 'page.roles' } },
              { resource: { key: 'page.settings' } },
              { resource: { key: 'section.settings.hero' } },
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
    mockPrisma.roleDefinition.findMany.mockResolvedValue([
      {
        id: 'role-super',
        key: 'super_admin',
        name: 'Super Admin',
        description: 'Full access',
        badgeClass: null,
        isSystem: true,
        permissions: ['manage:roles', 'manage:cms'],
        resourceAccess: [
          { resource: { key: 'page.settings' } },
          { resource: { key: 'section.settings.hero' } },
        ],
      },
    ])
    mockPrisma.$transaction.mockImplementation(async (cb: any) => cb(mockPrisma))
  })

  it('rejects non-privileged roles from managing roles and resources', async () => {
    vi.mocked(authSession).mockResolvedValue({
      user: { id: 'u-cms', role: 'cms_only' },
      session: {},
    } as any)
    mockPrisma.roleDefinition.findUnique.mockResolvedValueOnce({
      id: 'role-cms',
      key: 'cms_only',
      name: 'CMS Only',
      badgeClass: null,
      permissions: ['manage:cms'],
      resourceAccess: [{ resource: { key: 'page.settings' } }],
    })

    await expect(getRolesAndResourcesHandler()).rejects.toThrow(
      'Unauthorized: Role management access required.',
    )
  })

  it('returns DB roles and hierarchical resources for super_admin', async () => {
    const res = await getRolesAndResourcesHandler()
    expect(res.roles).toHaveLength(1)
    expect(res.roles[0].assignedUserCount).toBe(1)
    expect(res.resources).toHaveLength(1)
    expect(res.resources[0].sections[0].key).toBe('section.settings.hero')
  })

  it('protects super_admin from removing page.roles and manage:roles while saving Settings toggles', async () => {
    mockPrisma.roleDefinition.create.mockImplementation(
      async ({ data }: any) => ({
        id: `role-${data.key}`,
        ...data,
      }),
    )
    mockPrisma.roleDefinition.findUnique.mockImplementation(
      async ({ where }: any) => ({
        id: where.id ?? 'role-super',
        key: 'super_admin',
        name: 'Super Admin',
        description: null,
        badgeClass: null,
        isSystem: true,
        permissions: ['manage:roles', 'manage:cms'],
        resourceAccess: [
          { resource: { key: 'page.roles' } },
          { resource: { key: 'page.settings' } },
        ],
      }),
    )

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

  it('creates custom roles cloning from existing role access', async () => {
    mockPrisma.roleDefinition.create.mockImplementation(
      async ({ data }: any) => ({
        id: `role-${data.key}`,
        ...data,
      }),
    )
    mockPrisma.roleDefinition.findUnique.mockImplementation(
      async ({ where }: any) => {
        if (where.key === 'super_admin') {
          return {
            id: 'role-super',
            key: 'super_admin',
            name: 'Super Admin',
            badgeClass: null,
            permissions: ['manage:roles'],
            resourceAccess: [{ resource: { key: 'page.roles' } }],
          }
        }
        if (where.key === 'cms_only') {
          return {
            id: 'role-cms',
            key: 'cms_only',
            name: 'CMS Only',
            permissions: ['manage:cms'],
            resourceAccess: [{ resource: { key: 'page.settings' } }],
          }
        }
        return null
      },
    )
    mockPrisma.roleDefinition.create.mockResolvedValue({
      id: 'role-marketing',
      key: 'marketing_editor',
      name: 'Marketing Editor',
    })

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

  it('blocks deleting system roles or custom roles that still have assigned users', async () => {
    mockPrisma.roleDefinition.create.mockImplementation(
      async ({ data }: any) => ({
        id: `role-${data.key}`,
        ...data,
      }),
    )
    mockPrisma.roleDefinition.findUnique.mockImplementation(
      async ({ where }: any) => {
        if (where.key === 'super_admin') {
          return {
            id: 'role-super',
            key: 'super_admin',
            name: 'Super Admin',
            badgeClass: null,
            permissions: ['manage:roles'],
            resourceAccess: [{ resource: { key: 'page.roles' } }],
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
    ).rejects.toThrow('Cannot delete "Custom Editor" while 2 user(s) are assigned to it.')

    mockPrisma.user.count.mockResolvedValueOnce(0)
    await deleteCustomRoleHandler({ data: { roleId: 'role-custom' } })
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
