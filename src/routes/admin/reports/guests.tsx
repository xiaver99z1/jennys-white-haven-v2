import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getGuestsReport } from '#/server/report-actions'
import { GuestsReportView } from '#/components/admin/reports/GuestsReportView'
import { parseReportSearch } from '#/lib/formatters'

export const Route = createFileRoute('/admin/reports/guests')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'section.reports.guests',
      'view:reports',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  validateSearch: parseReportSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getGuestsReport({ data: deps }),
  component: GuestsReportPage,
})

function GuestsReportPage() {
  const data = Route.useLoaderData()
  const navigate = useNavigate({ from: Route.fullPath })

  return (
    <GuestsReportView
      data={data}
      onRangeChange={(next) => navigate({ search: next })}
    />
  )
}
