import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getBookingsReport } from '#/server/report-actions'
import { BookingsReportView } from '#/components/admin/reports/BookingsReportView'
import { parseReportSearch } from '#/lib/formatters'

export const Route = createFileRoute('/admin/reports/bookings')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'section.reports.bookings',
      'view:reports',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  validateSearch: parseReportSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getBookingsReport({ data: deps }),
  component: BookingsReportPage,
})

function BookingsReportPage() {
  const data = Route.useLoaderData()
  const navigate = useNavigate({ from: Route.fullPath })

  return (
    <BookingsReportView
      data={data}
      onRangeChange={(next) => navigate({ search: next })}
    />
  )
}
