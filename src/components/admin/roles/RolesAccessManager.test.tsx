import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RolesAccessManager } from './RolesAccessManager'
import {
  createCustomRole,
  saveRoleResourceAccess,
} from '#/server/role-actions'
import type { RoleManagementData } from '#/types'

const mockInvalidate = vi.fn().mockResolvedValue(undefined)

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate: mockInvalidate }),
}))

vi.mock('#/server/role-actions', () => ({
  saveRoleResourceAccess: vi.fn(),
  createCustomRole: vi.fn(),
  deleteCustomRole: vi.fn(),
  resetSystemRoleDefaults: vi.fn(),
}))

const sampleData: RoleManagementData = {
  roles: [
    {
      id: 'r-super',
      key: 'super_admin',
      name: 'Super Admin',
      description: 'Full access',
      badgeClass: 'bg-purple-100 text-purple-900 border-purple-300',
      isSystem: true,
      permissions: ['manage:roles', 'manage:cms'],
      visibleResourceKeys: [
        'page.settings',
        'section.settings.hero',
        'section.settings.story',
        'page.roles',
      ],
      assignedUserCount: 1,
    },
    {
      id: 'r-cms',
      key: 'cms_only',
      name: 'CMS Only',
      description: 'Website CMS editor only',
      badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
      isSystem: true,
      permissions: ['manage:cms'],
      visibleResourceKeys: ['page.settings', 'section.settings.hero'],
      assignedUserCount: 2,
    },
  ],
  resources: [
    {
      id: 'res-settings',
      key: 'page.settings',
      label: 'Settings (Website CMS)',
      description: 'Manage copy and visibility',
      routePath: '/admin/settings',
      sortOrder: 8,
      sections: [
        {
          id: 'res-hero',
          key: 'section.settings.hero',
          label: 'Hero Banner',
          description: 'Carousel hero slides',
          routePath: null,
          sortOrder: 0,
        },
        {
          id: 'res-story',
          key: 'section.settings.story',
          label: 'Our Sanctuary (Story)',
          description: 'Sanctuary intro',
          routePath: null,
          sortOrder: 1,
        },
      ],
    },
  ],
}

describe('RolesAccessManager', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists DB roles and lets admin toggle section visibility inside Settings page and save', async () => {
    const user = userEvent.setup({ delay: null })
    const updatedData: RoleManagementData = {
      ...sampleData,
      roles: [
        {
          ...sampleData.roles[0],
          visibleResourceKeys: [
            'page.settings',
            'section.settings.story',
            'page.roles',
          ],
        },
        sampleData.roles[1],
      ],
    }
    vi.mocked(saveRoleResourceAccess).mockResolvedValueOnce(updatedData)

    const dispatchSpy = vi.spyOn(window, 'dispatchEvent')

    render(<RolesAccessManager initialData={sampleData} />)

    expect(screen.getByText('Hero Banner')).toBeInTheDocument()
    expect(screen.getByText('Our Sanctuary (Story)')).toBeInTheDocument()

    const heroToggle = screen.getByLabelText('Can view section Hero Banner')
    expect(heroToggle).toBeChecked()

    await user.click(heroToggle)
    expect(heroToggle).not.toBeChecked()

    await user.click(screen.getByRole('button', { name: /Save Access Rules/i }))

    await waitFor(() => {
      expect(saveRoleResourceAccess).toHaveBeenCalledWith({
        data: {
          roleId: 'r-super',
          name: 'Super Admin',
          description: 'Full access',
          permissions: ['manage:roles', 'manage:cms'],
          visibleResourceKeys: [
            'page.settings',
            'section.settings.story',
            'page.roles',
          ],
        },
      })
    })

    expect(dispatchSpy).toHaveBeenCalledWith(expect.any(Event))
    dispatchSpy.mockRestore()
  })

  it('creates a custom role from the modal', async () => {
    const user = userEvent.setup({ delay: null })
    vi.mocked(createCustomRole).mockResolvedValueOnce({
      createdRoleKey: 'content_reviewer',
      data: {
        ...sampleData,
        roles: [
          ...sampleData.roles,
          {
            id: 'r-new',
            key: 'content_reviewer',
            name: 'Content Reviewer',
            description: 'Reviews copy',
            badgeClass: null,
            isSystem: false,
            permissions: ['manage:cms'],
            visibleResourceKeys: ['page.settings'],
            assignedUserCount: 0,
          },
        ],
      },
    })

    render(<RolesAccessManager initialData={sampleData} />)

    await user.click(screen.getByRole('button', { name: /New Role/i }))
    await user.type(screen.getByLabelText(/Role Name/i), 'Content Reviewer')
    await user.type(screen.getByLabelText(/Description/i), 'Reviews copy')
    await user.click(screen.getByRole('button', { name: /Create Role/i }))

    await waitFor(() => {
      expect(createCustomRole).toHaveBeenCalledWith({
        data: {
          name: 'Content Reviewer',
          description: 'Reviews copy',
          cloneFromRoleKey: 'cms_only',
        },
      })
    })
  })
})
