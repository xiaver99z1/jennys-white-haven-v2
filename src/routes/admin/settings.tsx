import { createFileRoute, redirect } from '@tanstack/react-router'
import { CMS_SECTION_META } from '#/lib/constants/cms'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import {
  getAdminCmsSections,
  getCmsRoomAmenityOptions,
} from '#/server/cms-actions'
import { CmsSettings } from '#/components/admin/settings/CmsSettings'
import { getErrorMessage } from '#/lib/formatters'
import type {
  CmsSectionKey,
  CmsSettingsDeepLinkSearch,
  CmsSettingsFocusArea,
} from '#/types'

const VALID_FOCUS_AREAS: ReadonlySet<CmsSettingsFocusArea> = new Set([
  'header',
  'details',
  'spots',
  'amenities',
  'images',
  'logos',
  'editorial',
])

function parseNonNegativeInt(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0) return raw
  if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
    const parsed = Number.parseInt(raw.trim(), 10)
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined
  }
  return undefined
}

export const Route = createFileRoute('/admin/settings')({
  validateSearch: (
    search: Record<string, unknown>,
  ): CmsSettingsDeepLinkSearch => {
    const rawSection =
      typeof search.section === 'string' ? search.section.trim() : undefined
    const section =
      rawSection && Object.prototype.hasOwnProperty.call(CMS_SECTION_META, rawSection)
        ? (rawSection as CmsSectionKey)
        : undefined

    const rawFocus =
      typeof search.focus === 'string' ? search.focus.trim() : undefined
    const focus =
      rawFocus && VALID_FOCUS_AREAS.has(rawFocus as CmsSettingsFocusArea)
        ? (rawFocus as CmsSettingsFocusArea)
        : undefined

    const item =
      typeof search.item === 'string' && search.item.trim().length > 0
        ? search.item.trim().slice(0, 120)
        : undefined

    const slide = parseNonNegativeInt(search.slide)
    const image = parseNonNegativeInt(search.image)

    return {
      ...(section ? { section } : {}),
      ...(focus ? { focus } : {}),
      ...(item ? { item } : {}),
      ...(slide !== undefined ? { slide } : {}),
      ...(image !== undefined ? { image } : {}),
    }
  },
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'page.settings',
      'manage:cms',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  loader: async () => {
    const [initialSections, availableRooms] = await Promise.all([
      getAdminCmsSections(),
      getCmsRoomAmenityOptions(),
    ])
    return { initialSections, availableRooms }
  },
  pendingComponent: () => (
    <div className="p-8 text-center text-sm text-stone-500">
      Loading website settings...
    </div>
  ),
  errorComponent: ({ error, reset }) => (
    <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-rose-200 p-6 space-y-3 text-center">
      <h2 className="text-base font-bold text-stone-900">
        Unable to load Website Settings
      </h2>
      <p className="text-xs text-rose-600">
        {getErrorMessage(error, 'Failed to load website settings.')}
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold cursor-pointer"
      >
        Retry
      </button>
    </div>
  ),
  component: AdminSettingsPage,
})

function AdminSettingsPage() {
  const { initialSections, availableRooms } = Route.useLoaderData()
  const search = Route.useSearch()
  return (
    <CmsSettings
      initialSections={initialSections}
      availableRooms={availableRooms}
      initialTarget={search}
    />
  )
}
