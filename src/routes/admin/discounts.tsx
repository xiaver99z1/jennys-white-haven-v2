import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getDiscountsList } from '#/server/discount-actions'
import { DiscountsManagement } from '#/components/admin/discounts/DiscountsManagement'

export const Route = createFileRoute('/admin/discounts')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'page.discounts',
      'view:rooms',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  head: () => ({
    meta: [{ title: "Discounts & Promos | Jenny's White Haven" }],
    links: [{ rel: 'icon', href: '/logo.png' }],
  }),
  loader: async () => {
    return await getDiscountsList()
  },
  component: DiscountsPage,
})

function DiscountsPage() {
  const { discounts, rooms } = Route.useLoaderData()
  const router = useRouter()

  return (
    <DiscountsManagement
      initialDiscounts={discounts}
      rooms={rooms}
      router={router}
    />
  )
}
