import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getBookingsList } from '#/server/booking-actions'
import { BookingsList } from '#/components/admin/bookings/BookingsList'

export const Route = createFileRoute('/admin/bookings')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'page.bookings',
      'view:bookings',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  head: () => ({
    meta: [{ title: "Bookings Management | Jenny's White Haven" }],
    links: [{ rel: 'icon', href: '/logo.png' }],
  }),
  loader: async () => {
    const data = await getBookingsList()
    return data
  },
  component: BookingsPage,
})

function BookingsPage() {
  const {
    bookings,
    rooms,
    guests,
    blockedDates,
    roomDateOverrides,
    discounts,
  } = Route.useLoaderData()
  const router = useRouter()

  return (
    <BookingsList
      initialBookings={bookings}
      rooms={rooms}
      guests={guests}
      blockedDates={blockedDates}
      roomDateOverrides={roomDateOverrides}
      discounts={discounts}
      router={router}
    />
  )
}
