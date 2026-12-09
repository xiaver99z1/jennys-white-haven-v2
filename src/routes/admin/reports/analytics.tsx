import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getAnalyticsReport } from '#/server/analytics-actions'
import { AnalyticsReportView } from '#/components/admin/reports/AnalyticsReportView'
import { parseReportSearch } from '#/lib/formatters'

export const Route = createFileRoute('/admin/reports/analytics')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'section.reports.analytics',
      'view:reports',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  head: () => ({
    meta: [{ title: "Website Analytics | Jenny's White Haven" }],
  }),
  validateSearch: parseReportSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getAnalyticsReport({ data: deps }),
  component: AnalyticsReportPage,
})

function AnalyticsReportPage() {
  const data = Route.useLoaderData()
  const navigate = useNavigate({ from: Route.fullPath })

  return (
    <AnalyticsReportView
      data={data}
      onRangeChange={(next) => navigate({ search: next })}
    />
  )
}
