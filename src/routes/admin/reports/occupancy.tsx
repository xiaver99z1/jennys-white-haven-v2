import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getOccupancyReport } from '#/server/report-actions'
import { OccupancyReportView } from '#/components/admin/reports/OccupancyReportView'
import { parseReportSearch } from '#/lib/formatters'

export const Route = createFileRoute('/admin/reports/occupancy')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'section.reports.occupancy',
      'view:reports',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  validateSearch: parseReportSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getOccupancyReport({ data: deps }),
  component: OccupancyReportPage,
})

function OccupancyReportPage() {
  const data = Route.useLoaderData()
  const navigate = useNavigate({ from: Route.fullPath })

  return (
    <OccupancyReportView
      data={data}
      onRangeChange={(next) => navigate({ search: next })}
    />
  )
}
