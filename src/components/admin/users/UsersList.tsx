import { useEffect, useState, useMemo } from 'react'
import { AdminDataTable } from '#/components/common/AdminDataTable'
import type { Column } from '#/components/common/AdminDataTable'
import { AddUserModal } from '#/components/admin/users/AddUserModal'
import { EditUserProfileModal } from '#/components/admin/users/EditUserProfileModal'
import { UserActionsDropdown } from '#/components/admin/users/UserActionsDropdown'
import { ResendVerificationModal } from '#/components/admin/users/ResendVerificationModal'

import type { AdminRouter, AssignableRoleOption, User } from '#/types'
import { useCanViewResource } from '#/lib/admin-access'
import {
  STAFF_ROLE_OPTIONS,
  USER_PRESENCE_POLL_MS,
  formatLastSeenLabel,
  isUserOnline,
} from '#/lib/constants/auth'
import {
  formatRoleLabel,
  formatShortDate,
  getRoleBadgeClass,
} from '#/lib/formatters'
import { getUsersPresence } from '#/server/admin-actions'

export type { User }

type SortField = 'name' | 'role' | 'createdAt'
type SortOrder = 'asc' | 'desc'

interface UsersListProps {
  initialUsers: User[]
  assignableRoles?: AssignableRoleOption[]
  router: AdminRouter
}

export function UsersList({
  initialUsers,
  assignableRoles,
  router,
}: UsersListProps) {
  const canViewDirectory = useCanViewResource('section.users.directory')
  const canViewCreateAction = useCanViewResource('section.users.create_action')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [resendTargetUser, setResendTargetUser] = useState<User | null>(null)
  const [presenceById, setPresenceById] = useState<
    Record<string, Date | string | null>
  >({})
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now())

  useEffect(() => {
    if (!canViewDirectory) return
    let active = true
    let pollSeq = 0

    const pollPresence = () => {
      if (document.visibilityState === 'hidden') return
      const currentSeq = ++pollSeq
      getUsersPresence()
        .then((res) => {
          if (!active || currentSeq !== pollSeq) return
          const next: Record<string, Date | string | null> = {}
          for (const item of res.users) {
            next[item.id] = item.lastSeenAt
          }
          const serverMs = new Date(res.serverNow).getTime()
          setPresenceById(next)
          setPresenceNowMs(Number.isFinite(serverMs) ? serverMs : Date.now())
        })
        .catch(() => {
          /* ignore transient polling errors */
        })
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        pollPresence()
      }
    }

    const timer = window.setInterval(pollPresence, USER_PRESENCE_POLL_MS)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [canViewDirectory])

  const usersWithPresence = useMemo(
    () =>
      initialUsers.map((user) =>
        Object.prototype.hasOwnProperty.call(presenceById, user.id)
          ? { ...user, lastSeenAt: presenceById[user.id] }
          : user,
      ),
    [initialUsers, presenceById],
  )

  const onlineUsersCount = useMemo(
    () =>
      usersWithPresence.filter(
        (u) => !u.banned && isUserOnline(u.lastSeenAt, presenceNowMs),
      ).length,
    [usersWithPresence, presenceNowMs],
  )

  // Search & Filter state map
  const [searchValues, setSearchValues] = useState<Record<string, string>>({
    name: '',
    role: 'ALL',
    status: 'ALL',
    createdAt: '',
  })

  // Sorting & Pagination
  const [sortField, setSortField] = useState<SortField>('createdAt')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const handleSearchChange = (key: string, value: string) => {
    setSearchValues((prev) => ({ ...prev, [key]: value }))
    setCurrentPage(1)
  }

  const handleResetFilters = () => {
    setSearchValues({ name: '', role: 'ALL', status: 'ALL', createdAt: '' })
    setSortField('createdAt')
    setSortOrder('desc')
    setCurrentPage(1)
  }

  const resolveRoleDisplay = (roleKey?: string | null, fallback = 'Unassigned') => {
    const matched = assignableRoles?.find(
      (r) => r.key.toLowerCase() === (roleKey ?? '').toLowerCase(),
    )
    return {
      label: matched?.name ?? formatRoleLabel(roleKey, fallback),
      badgeClass: matched?.badgeClass || getRoleBadgeClass(roleKey),
    }
  }

  const handleSort = (field: string) => {
    const typedField = field as SortField
    setSortField(typedField)
    setSortOrder((prev) =>
      sortField === typedField && prev === 'asc' ? 'desc' : 'asc',
    )
  }

  // Reusable Action Handlers for Dropdown
  const handleDropdownOpen = () => {
    router.invalidate()
  }

  const handleEditUser = (targetUser: User) => {
    setEditingUser(targetUser)
  }

  const handleResendUser = (targetUser: User) => {
    setResendTargetUser(targetUser)
  }

  const handleDropdownSuccess = () => {
    router.invalidate()
  }

  const filteredAndSortedUsers = useMemo(() => {
    return usersWithPresence
      .filter((user) => {
        const userDetailsSearch = searchValues.name || ''
        const matchesUserDetails =
          !userDetailsSearch.trim() ||
          user.name.toLowerCase().includes(userDetailsSearch.toLowerCase()) ||
          user.email.toLowerCase().includes(userDetailsSearch.toLowerCase())

        const roleFilter = searchValues.role || 'ALL'
        const matchesRole =
          roleFilter === 'ALL' ||
          (user.role && user.role.toLowerCase() === roleFilter.toLowerCase())

        const statusFilter = searchValues.status || 'ALL'
        const onlineNow =
          !user.banned && isUserOnline(user.lastSeenAt, presenceNowMs)
        const matchesStatus =
          statusFilter === 'ALL' ||
          (statusFilter === 'online' && onlineNow) ||
          (statusFilter === 'blocked' && user.banned) ||
          (statusFilter === 'verified' && !user.banned && user.emailVerified) ||
          (statusFilter === 'pending' && !user.banned && !user.emailVerified)

        const dateFilter = searchValues.createdAt || ''
        const matchesDate = (() => {
          if (!dateFilter.trim()) return true
          const userDate = new Date(user.createdAt).toISOString().split('T')[0]
          return userDate === dateFilter
        })()

        return matchesUserDetails && matchesRole && matchesStatus && matchesDate
      })
      .sort((a, b) => {
        let valA: any = a[sortField as keyof User] || ''
        let valB: any = b[sortField as keyof User] || ''

        if (sortField === 'createdAt') {
          valA = new Date(valA).getTime()
          valB = new Date(valB).getTime()
        }

        const modifier = sortOrder === 'asc' ? 1 : -1
        return valA > valB ? modifier : valA < valB ? -1 * modifier : 0
      })
  }, [usersWithPresence, searchValues, sortField, sortOrder, presenceNowMs])

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSortedUsers.length / pageSize),
  )
  const safeCurrentPage = Math.min(currentPage, totalPages)

  const paginatedUsers = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize
    return filteredAndSortedUsers.slice(start, start + pageSize)
  }, [filteredAndSortedUsers, safeCurrentPage, pageSize])

  // Column definitions passed to the reusable table
  const columns: Column<User>[] = [
    {
      key: 'name',
      header: 'User Details',
      sortable: true,
      filterable: true,
      filterType: 'text',
      renderCell: (user) => {
        const online =
          !user.banned && isUserOnline(user.lastSeenAt, presenceNowMs)
        return (
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              {user.image ? (
                <img
                  src={user.image}
                  alt={user.name}
                  className="w-8 h-8 rounded-full object-cover border border-stone-200"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-900 font-bold flex items-center justify-center text-xs border border-amber-200">
                  {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                </div>
              )}
              <span
                title={
                  online
                    ? 'Online now'
                    : formatLastSeenLabel(user.lastSeenAt, presenceNowMs)
                }
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                  online ? 'bg-emerald-500 animate-pulse' : 'bg-stone-300'
                }`}
              />
            </div>
            <div>
              <div className="font-semibold text-stone-900 text-xs sm:text-sm flex items-center gap-1.5">
                <span>{user.name}</span>
                {online && (
                  <span className="inline-flex items-center px-1.5 py-0.2 rounded-full bg-emerald-50 border border-emerald-200 text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                    Online
                  </span>
                )}
              </div>
              <div className="text-[11px] text-stone-500">{user.email}</div>
            </div>
          </div>
        )
      },
      renderMobileCard: (user) => {
        const online =
          !user.banned && isUserOnline(user.lastSeenAt, presenceNowMs)
        const presenceLabel = online
          ? 'Online now'
          : formatLastSeenLabel(user.lastSeenAt, presenceNowMs)
        return (
          <div key={user.id} className="space-y-2.5 relative">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="relative shrink-0">
                  {user.image ? (
                    <img
                      src={user.image}
                      alt={user.name}
                      className="w-9 h-9 rounded-full object-cover border border-stone-200"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-900 font-bold flex items-center justify-center text-sm border border-amber-200">
                      {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                  )}
                  <span
                    title={presenceLabel}
                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                      online ? 'bg-emerald-500 animate-pulse' : 'bg-stone-300'
                    }`}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-stone-900 text-xs truncate flex items-center gap-1.5">
                    <span className="truncate">{user.name}</span>
                    {online && (
                      <span className="inline-flex items-center px-1.5 py-0.2 rounded-full bg-emerald-50 border border-emerald-200 text-[9px] font-bold uppercase text-emerald-700 shrink-0">
                        Online
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-stone-500 truncate">
                    {user.email}
                  </div>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-1">
                {(() => {
                  const roleBadge = resolveRoleDisplay(user.role, 'None')
                  return (
                    <span
                      className={`px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-md border ${roleBadge.badgeClass}`}
                    >
                      {roleBadge.label}
                    </span>
                  )
                })()}
                <UserActionsDropdown
                  user={user}
                  onOpen={handleDropdownOpen}
                  onEdit={handleEditUser}
                  onResendVerification={handleResendUser}
                  onSuccess={handleDropdownSuccess}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-stone-100 text-stone-500">
              <span>
                {online ? (
                  <span className="text-emerald-700 font-semibold">
                    ● Online now
                  </span>
                ) : (
                  <span>
                    {presenceLabel === 'Offline'
                      ? `Joined ${formatShortDate(user.createdAt)}`
                      : `Seen ${presenceLabel}`}
                  </span>
                )}
              </span>
              <span
                className={
                  user.banned
                    ? 'text-rose-600 font-semibold'
                    : user.emailVerified
                      ? 'text-emerald-600 font-semibold'
                      : 'text-stone-500'
                }
              >
                {user.banned
                  ? 'Blocked'
                  : user.emailVerified
                    ? 'Verified'
                    : 'Pending'}
              </span>
            </div>
          </div>
        )
      },
    },
    {
      key: 'role',
      header: 'Role',
      sortable: true,
      filterable: true,
      filterType: 'select',
      filterOptions: [
        { label: 'Role...', value: 'ALL' },
        ...(assignableRoles && assignableRoles.length > 0
          ? assignableRoles.map((r) => ({ label: r.name, value: r.key }))
          : STAFF_ROLE_OPTIONS.map((r) => ({
              label: r.label,
              value: r.value.toLowerCase(),
            }))),
      ],
      renderCell: (user) => {
        const roleBadge = resolveRoleDisplay(user.role, 'Unassigned')
        return (
          <span
            className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md border ${roleBadge.badgeClass}`}
          >
            {roleBadge.label}
          </span>
        )
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortable: false,
      filterable: true,
      filterType: 'select',
      filterOptions: [
        { label: 'Status...', value: 'ALL' },
        { label: 'Online Now', value: 'online' },
        { label: 'Verified', value: 'verified' },
        { label: 'Pending', value: 'pending' },
        { label: 'Blocked', value: 'blocked' },
      ],
      renderCell: (user) => {
        if (user.banned) {
          return (
            <span className="inline-flex items-center gap-1.5 text-xs text-rose-700 font-medium">
              <span className="w-2 h-2 rounded-full bg-rose-500" /> Blocked
            </span>
          )
        }
        const online = isUserOnline(user.lastSeenAt, presenceNowMs)
        const presenceLabel = formatLastSeenLabel(
          user.lastSeenAt,
          presenceNowMs,
        )
        return (
          <div className="flex flex-col gap-0.5">
            {user.emailVerified ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-stone-500 font-medium">
                <span className="w-2 h-2 rounded-full bg-stone-300" /> Pending
              </span>
            )}
            <span
              className={`text-[10px] font-medium ${
                online ? 'text-emerald-600' : 'text-stone-400'
              }`}
            >
              {online
                ? '● Online now'
                : presenceLabel === 'Offline'
                  ? 'Offline'
                  : `Last seen ${presenceLabel}`}
            </span>
          </div>
        )
      },
    },
    {
      key: 'createdAt',
      header: 'Created Date',
      sortable: true,
      filterable: true,
      filterType: 'date',
      renderCell: (user) => (
        <span className="text-stone-600 text-xs">
          {formatShortDate(user.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      filterable: false,
      renderCell: (user) => (
        <UserActionsDropdown
          user={user}
          onOpen={handleDropdownOpen}
          onEdit={handleEditUser}
          onResendVerification={handleResendUser}
          onSuccess={handleDropdownSuccess}
        />
      ),
    },
  ]

  return (
    <>
      {canViewDirectory ? (
        <div className="space-y-3">
          <div className="flex items-center justify-end">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {onlineUsersCount} {onlineUsersCount === 1 ? 'user' : 'users'}{' '}
              online now
            </span>
          </div>
          <AdminDataTable
          title="Users"
          data={paginatedUsers}
          columns={columns}
          keyField="id"
          sortField={sortField}
          sortOrder={sortOrder}
          onSort={handleSort}
          searchValues={searchValues}
          onSearchChange={handleSearchChange}
          onResetFilters={handleResetFilters}
          currentPage={safeCurrentPage}
          pageSize={pageSize}
          totalItems={filteredAndSortedUsers.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size)
            setCurrentPage(1)
          }}
          addLabel={canViewCreateAction ? 'Add User' : undefined}
          onAddClick={
            canViewCreateAction ? () => setIsAddModalOpen(true) : undefined
          }
        />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-2">
          <h1 className="text-lg font-bold text-stone-900">Users</h1>
          <p className="text-xs text-stone-500">
            Staff directory viewing is disabled for your role.
          </p>
          {canViewCreateAction && (
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="mt-2 px-4 py-2 rounded-xl bg-amber-800 text-white text-xs font-semibold cursor-pointer"
            >
              Add User
            </button>
          )}
        </div>
      )}

      <AddUserModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={() => router.invalidate()}
        assignableRoles={assignableRoles}
      />

      <EditUserProfileModal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        onSuccess={() => router.invalidate()}
        user={editingUser}
        assignableRoles={assignableRoles}
      />
      <ResendVerificationModal
        isOpen={Boolean(resendTargetUser)}
        onClose={() => setResendTargetUser(null)}
        onSuccess={() => {
          router.invalidate()
        }}
        user={resendTargetUser}
      />
    </>
  )
}
