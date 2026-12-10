import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getDashboardStats } from '#/server/dashboard-actions'
import { AdminDashboard } from '#/components/admin/dashboard/AdminDashboard'

export const Route = createFileRoute('/admin/')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'page.dashboard',
      'view:bookings',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  head: () => ({
    meta: [{ title: "Dashboard | Jenny's White Haven" }],
    links: [{ rel: 'icon', href: '/logo.png' }],
  }),
  loader: async () => await getDashboardStats(),
  component: DashboardPage,
})

function DashboardPage() {
  const stats = Route.useLoaderData()
  const router = useRouter()

  return <AdminDashboard stats={stats} router={router} />
}
