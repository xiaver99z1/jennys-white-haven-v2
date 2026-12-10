import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getRoomsList } from '#/server/room-actions'
import { RoomsList } from '#/components/admin/rooms/RoomsList'

export const Route = createFileRoute('/admin/rooms')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'page.rooms',
      'view:rooms',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  loader: async () => {
    const rooms = await getRoomsList()
    return { rooms }
  },
  component: AdminRoomsPage,
})

function AdminRoomsPage() {
  const { rooms } = Route.useLoaderData()
  const router = useRouter()

  return <RoomsList initialRooms={rooms} router={router} />
}
