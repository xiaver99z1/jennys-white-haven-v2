import { describe, expect, it } from 'vitest'
import { CMS_SECTION_META } from '#/lib/constants/cms'
import {
  ADMIN_RESOURCE_CATALOG,
  ALL_RESOURCE_KEYS,
  buildStaticRbacSnapshot,
  canViewResource,
  getAllowedCmsSectionKeys,
  getFirstAllowedAdminRoute,
  getFirstAllowedReportRoute,
  resolveDeniedRedirectPath,
  slugifyRoleKey,
} from './rbac'

describe('RBAC resource catalog and CMS-only defaults', () => {
  it('defines unique keys across every admin page and nested section', () => {
    expect(new Set(ALL_RESOURCE_KEYS).size).toBe(ALL_RESOURCE_KEYS.length)
    expect(ADMIN_RESOURCE_CATALOG.length).toBeGreaterThanOrEqual(10)

    const settingsPage = ADMIN_RESOURCE_CATALOG.find(
      (page) => page.key === 'page.settings',
    )
    expect(settingsPage).toBeDefined()
    expect(settingsPage!.sections.map((s) => s.key)).toEqual(
      Object.keys(CMS_SECTION_META).map((k) => `section.settings.${k}`),
    )
  })

  it('grants cms_only access exclusively to Settings and all CMS sections', () => {
    const cmsRbac = buildStaticRbacSnapshot('cms_only')
    expect(cmsRbac).not.toBeNull()
    expect(cmsRbac!.permissions).toEqual(['manage:cms'])

    expect(canViewResource(cmsRbac, 'page.settings')).toBe(true)
    expect(canViewResource(cmsRbac, 'section.settings.hero')).toBe(true)
    expect(canViewResource(cmsRbac, 'section.settings.story')).toBe(true)

    expect(canViewResource(cmsRbac, 'page.dashboard')).toBe(false)
    expect(canViewResource(cmsRbac, 'page.bookings')).toBe(false)
    expect(canViewResource(cmsRbac, 'page.users')).toBe(false)
    expect(canViewResource(cmsRbac, 'page.reviews')).toBe(false)
    expect(canViewResource(cmsRbac, 'page.roles')).toBe(false)

    expect(getFirstAllowedAdminRoute(cmsRbac)).toBe('/admin/settings')
    expect(resolveDeniedRedirectPath(cmsRbac, 'page.dashboard')).toBe(
      '/admin/settings',
    )
    expect(resolveDeniedRedirectPath(cmsRbac, 'page.settings')).toBeNull()
  })

  it('denies section access automatically when parent page is disabled', () => {
    const partialRbac = {
      roleKey: 'custom',
      roleName: 'Custom',
      permissions: ['manage:cms'] as any,
      // section enabled in array, but page.settings missing
      allowedResources: ['section.settings.hero', 'page.dashboard'],
    }

    expect(canViewResource(partialRbac, 'page.settings')).toBe(false)
    expect(canViewResource(partialRbac, 'section.settings.hero')).toBe(false)
    expect(getAllowedCmsSectionKeys(partialRbac)).toEqual([])
  })

  it('filters allowed CMS section keys cleanly when only selected sections are enabled', () => {
    const subsetRbac = {
      roleKey: 'hero_editor',
      roleName: 'Hero Editor',
      permissions: ['manage:cms'] as any,
      allowedResources: [
        'page.settings',
        'section.settings.hero',
        'section.settings.story',
      ],
    }

    expect(getAllowedCmsSectionKeys(subsetRbac)).toEqual(['hero', 'story'])
  })

  it('slugifies custom role names into safe snake_case keys', () => {
    expect(slugifyRoleKey('  Content & Brand Lead  ')).toBe(
      'content_brand_lead',
    )
    expect(slugifyRoleKey('CMS-Editor 2')).toBe('cms_editor_2')
  })

  it('checks required capabilities when picking fallback and report routes to avoid redirect loops', () => {
    const missingCapsRbac = {
      roleKey: 'misconfigured',
      roleName: 'Misconfigured',
      permissions: [] as any,
      allowedResources: [
        'page.settings',
        'page.reports',
        'section.reports.revenue',
        'page.bookings',
      ],
    }

    expect(getFirstAllowedReportRoute(missingCapsRbac)).toBeNull()
    expect(getFirstAllowedAdminRoute(missingCapsRbac)).toBe('/admin/profile')
    expect(
      resolveDeniedRedirectPath(
        missingCapsRbac,
        'page.settings',
        'manage:cms',
      ),
    ).toBe('/admin/profile')
    expect(resolveDeniedRedirectPath(null, 'page.dashboard')).toBe(
      '/admin/profile',
    )
  })
})
