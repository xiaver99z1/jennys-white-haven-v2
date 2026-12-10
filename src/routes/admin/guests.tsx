import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getGuestsList } from '#/server/guest-actions'
import { GuestsList } from '#/components/admin/guests/GuestsList'

export const Route = createFileRoute('/admin/guests')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'page.guests',
      'view:guests',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  head: () => ({
    meta: [{ title: "Guests | Jenny's White Haven" }],
  }),
  loader: async () => {
    const guests = await getGuestsList()
    return { guests }
  },
  component: AdminGuestsPage,
})

function AdminGuestsPage() {
  const { guests } = Route.useLoaderData()
  const router = useRouter()

  return <GuestsList initialGuests={guests} router={router} />
}
