import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getRoomsList } from '#/server/room-actions'
import { RoomsList } from '#/components/admin/rooms/RoomsList'

interface AdminRoomsSearch {
  editRoom?: string
}

export const Route = createFileRoute('/admin/rooms')({
  validateSearch: (search: Record<string, unknown>): AdminRoomsSearch => ({
    editRoom:
      typeof search.editRoom === 'string' && search.editRoom.trim().length > 0
        ? search.editRoom.trim().slice(0, 120)
        : undefined,
  }),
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
  const { editRoom } = Route.useSearch()
  const router = useRouter()

  return (
    <RoomsList
      initialRooms={rooms}
      router={router}
      initialEditRoomId={editRoom}
    />
  )
}
