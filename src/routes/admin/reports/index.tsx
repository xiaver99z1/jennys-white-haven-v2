import { createFileRoute, redirect } from '@tanstack/react-router'
import {
  getFirstAllowedAdminRoute,
  getFirstAllowedReportRoute,
} from '#/lib/constants/rbac'

export const Route = createFileRoute('/admin/reports/')({
  beforeLoad: ({ context }) => {
    const target =
      getFirstAllowedReportRoute(context.rbac) ??
      getFirstAllowedAdminRoute(context.rbac)
    throw redirect({ to: target })
  },
})
