import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { auth } from '#/lib/auth'
import {
  canViewResource,
  hasRbacCapability,
  resolveDeniedRedirectPath,
} from '#/lib/constants/rbac'
import { prisma } from '#/lib/prisma'
import { resolveRoleRbac } from '#/server/rbac'
import { getAssignableRolesHandler } from '#/server/role-actions'
import { UsersList } from '#/components/admin/users/UsersList'

const getUsersPageData = createServerFn({ method: 'GET' }).handler(async () => {
  const { getRequestHeaders } = await import('@tanstack/react-start/server')
  const session = await auth.api.getSession({ headers: getRequestHeaders() })
  const rbac = await resolveRoleRbac(session?.user.role)

  if (
    !session?.user ||
    !rbac ||
    !hasRbacCapability(rbac, 'view:users') ||
    !canViewResource(rbac, 'page.users')
  ) {
    throw new Error('Unauthorized')
  }

  const canReadDirectory = canViewResource(rbac, 'section.users.directory')

  const [users, assignableRoles] = await Promise.all([
    canReadDirectory
      ? prisma.user.findMany({
          select: {
            id: true,
            name: true,
            email: true,
            emailVerified: true,
            image: true,
            role: true,
            banned: true,
            lastSeenAt: true,
            createdAt: true,
            updatedAt: true,
          },
          orderBy: { createdAt: 'desc' },
        })
      : Promise.resolve([]),
    getAssignableRolesHandler(),
  ])

  return { users, assignableRoles }
})

export const Route = createFileRoute('/admin/users')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'page.users',
      'view:users',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  loader: async () => await getUsersPageData(),
  component: AdminUsersPage,
})

function AdminUsersPage() {
  const { users, assignableRoles } = Route.useLoaderData()
  const router = useRouter()

  return (
    <UsersList
      initialUsers={users}
      assignableRoles={assignableRoles}
      router={router}
    />
  )
}
