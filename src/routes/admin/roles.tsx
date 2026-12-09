import { createFileRoute, redirect } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getRolesAndResources } from '#/server/role-actions'
import { RolesAccessManager } from '#/components/admin/roles/RolesAccessManager'

export const Route = createFileRoute('/admin/roles')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'page.roles',
      'manage:roles',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  loader: async () => await getRolesAndResources(),
  head: () => ({
    meta: [{ title: "Roles & Access | Jenny's White Haven" }],
  }),
  component: AdminRolesPage,
})

function AdminRolesPage() {
  const initialData = Route.useLoaderData()
  return <RolesAccessManager initialData={initialData} />
}
