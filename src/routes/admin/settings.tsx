import { createFileRoute, redirect } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import {
  getAdminCmsSections,
  getCmsRoomAmenityOptions,
} from '#/server/cms-actions'
import { CmsSettings } from '#/components/admin/settings/CmsSettings'
import { getErrorMessage } from '#/lib/formatters'

export const Route = createFileRoute('/admin/settings')({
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
  return (
    <CmsSettings
      initialSections={initialSections}
      availableRooms={availableRooms}
    />
  )
}
