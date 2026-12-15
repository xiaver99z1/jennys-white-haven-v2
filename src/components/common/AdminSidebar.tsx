import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  History,
  MessageSquare,
  Settings,
  ShieldCheck,
  Star,
  Tag,
} from 'lucide-react'
import {
  APP_AUTHOR,
  CURRENT_APP_VERSION,
} from '#/lib/constants/releases'
import {
  REPORT_SECTION_ROUTES,
  canViewResource,
  hasRbacCapability,
} from '#/lib/constants/rbac'
import { hasPermission } from '#/lib/permissions'
import type { Permission, RoleRbacSnapshot } from '#/types'

interface AdminSidebarProps {
  currentUser: any
  rbac?: RoleRbacSnapshot | null
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  handleLogout: () => void
  unreadChatCount?: number
}

export function AdminSidebar({
  currentUser,
  rbac,
  sidebarOpen,
  setSidebarOpen,
  handleLogout,
  unreadChatCount = 0,
}: AdminSidebarProps) {
  const [reportsOpen, setReportsOpen] = useState(() =>
    typeof window !== 'undefined'
      ? window.location.pathname.startsWith('/admin/reports')
      : false,
  )

  const canShowPage = (
    pageKey: string,
    requiredCapability?: Permission,
    fallbackPermission?: Permission,
    defaultVisibleWhenUnconfigured = true,
  ) => {
    if (rbac) {
      const hasCap = requiredCapability
        ? hasRbacCapability(rbac, requiredCapability)
        : true
      return canViewResource(rbac, pageKey) && hasCap
    }
    const roleSlug = currentUser?.role?.toLowerCase?.()
    if (roleSlug === 'cms_only') {
      return pageKey === 'page.settings'
    }
    if (fallbackPermission) {
      return hasPermission(currentUser, fallbackPermission)
    }
    return defaultVisibleWhenUnconfigured
  }

  const visibleReportRoutes = rbac
    ? REPORT_SECTION_ROUTES.filter((item) => canViewResource(rbac, item.key))
    : REPORT_SECTION_ROUTES

  const showDashboard = canShowPage('page.dashboard', 'view:bookings')
  const showBookings = canShowPage('page.bookings', 'view:bookings')
  const showRooms = canShowPage('page.rooms', 'view:rooms')
  const showDiscounts = canShowPage(
    'page.discounts',
    'view:rooms',
    'update:rooms',
    false,
  )
  const showGuests = canShowPage('page.guests', 'view:guests')
  const showChat = canShowPage('page.chat', 'manage:chat')
  const showReports =
    canShowPage('page.reports', 'view:reports', 'view:reports', false) &&
    visibleReportRoutes.length > 0
  const showUsers = canShowPage('page.users', 'view:users', 'view:users', false)
  const showRoles = rbac
    ? canViewResource(rbac, 'page.roles') &&
      hasRbacCapability(rbac, 'manage:roles')
    : hasPermission(currentUser, 'manage:roles')
  const showReviews = canShowPage(
    'page.reviews',
    'manage:cms',
    'manage:cms',
    false,
  )
  const showSettings = canShowPage(
    'page.settings',
    'manage:cms',
    'manage:cms',
    false,
  )
  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 top-16 z-30 bg-black/50 lg:hidden cursor-pointer transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Responsive Sidebar (Mobile Drawer & Desktop Sidebar) */}
      <aside
        className={`
          fixed top-16 bottom-0 left-0 z-40 bg-stone-900 text-stone-100 flex flex-col border-r border-stone-800
          transition-all duration-300 ease-in-out shrink-0 overflow-hidden
          lg:relative lg:top-0 lg:h-full lg:z-20
          ${sidebarOpen ? 'w-64 translate-x-0' : 'w-64 -translate-x-full lg:w-0 lg:translate-x-0 lg:border-r-0'}
        `}
      >
        <div className="w-64 flex flex-col h-full">
          {/* Mobile Close Button Header */}
          <div className="px-5 py-4 border-b border-stone-800 flex items-center justify-between lg:hidden">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-100">
              Navigation
            </span>
            <button
              onClick={() => setSidebarOpen(false)}
              className="p-1.5 rounded-md hover:bg-stone-800 text-stone-100 transition cursor-pointer"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          {/* Navigation Items */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto mt-2">
            {showDashboard && (
              <NavItem
                to="/admin"
                label="Dashboard"
                exact={true}
                icon={
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                    />
                  </svg>
                }
              />
            )}
            {showBookings && (
              <NavItem
                to="/admin/bookings"
                label="Bookings"
                icon={
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                }
              />
            )}
            {showRooms && (
              <NavItem
                to="/admin/rooms"
                label="Rooms"
                icon={
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5m0 0v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                    />
                  </svg>
                }
              />
            )}
            {showDiscounts && (
              <NavItem
                to="/admin/discounts"
                label="Discounts"
                icon={<Tag className="w-5 h-5" />}
              />
            )}
            {showGuests && (
              <NavItem
                to="/admin/guests"
                label="Guests"
                icon={
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                    />
                  </svg>
                }
              />
            )}
            {showChat && (
              <NavItem
                to="/admin/chat"
                label="Chat Support"
                badgeCount={unreadChatCount}
                icon={<MessageSquare className="w-5 h-5" />}
              />
            )}

            {/* Conditionally show Reports submenu based on RBAC permissions */}
            {showReports && (
              <div className="space-y-1">
                <button
                  type="button"
                  aria-expanded={reportsOpen}
                  onClick={() => setReportsOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm text-stone-100 hover:bg-stone-800 hover:text-white transition cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <BarChart3 className="w-5 h-5 shrink-0" />
                    <span>Reports</span>
                  </span>
                  {reportsOpen ? (
                    <ChevronDown className="w-4 h-4 text-stone-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-stone-400" />
                  )}
                </button>
                {reportsOpen && (
                  <div className="pl-8 space-y-1">
                    {visibleReportRoutes.map((subItem) => (
                      <SubNavItem
                        key={subItem.key}
                        to={subItem.to}
                        label={subItem.label}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Conditionally show Users based on RBAC permissions */}
            {showUsers && (
              <NavItem
                to="/admin/users"
                label="Users"
                icon={
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                    />
                  </svg>
                }
              />
            )}

            {showRoles && (
              <NavItem
                to="/admin/roles"
                label="Roles & Access"
                icon={<ShieldCheck className="w-5 h-5" />}
              />
            )}

            {/* Conditionally show Guest Reviews & Settings (Website CMS) based on RBAC permissions */}
            {showReviews && (
              <NavItem
                to="/admin/reviews"
                label="Reviews"
                icon={<Star className="w-5 h-5" />}
              />
            )}
            {showSettings && (
              <NavItem
                to="/admin/settings"
                label="Settings"
                icon={<Settings className="w-5 h-5" />}
              />
            )}
          </nav>

          {/* Version Changelog & Sign Out */}
          <div className="p-4 border-t border-stone-800 shrink-0 space-y-2.5">
            <Link
              to="/updates"
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-stone-800/60 hover:bg-stone-800 text-xs text-stone-300 hover:text-white transition"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <History className="size-4 text-amber-400 shrink-0" />
                <span className="truncate">What&apos;s New</span>
              </span>
              <span className="px-1.5 py-0.5 rounded bg-stone-900 border border-stone-700 font-mono text-[10px] text-amber-300 shrink-0">
                v{CURRENT_APP_VERSION}
              </span>
            </Link>
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 text-sm text-stone-100 hover:text-white transition px-3 py-2 rounded-md hover:bg-stone-800 cursor-pointer"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
              <span>Log out</span>
            </button>
            <p className="px-3 pt-1 text-[10px] text-stone-400 leading-relaxed">
              Built by{' '}
              <span className="text-stone-300 font-medium">
                {APP_AUTHOR.name}
              </span>
            </p>
          </div>
        </div>
      </aside>
    </>
  )
}

function NavItem({
  to,
  label,
  icon,
  exact = false,
  badgeCount = 0,
}: {
  to: string
  label: string
  icon: React.ReactNode
  exact?: boolean
  badgeCount?: number
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact }}
      inactiveProps={{
        className:
          'flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-sm text-stone-100 hover:bg-stone-800 hover:text-white transition cursor-pointer',
      }}
      activeProps={{
        className:
          'flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-sm bg-stone-800 text-white font-medium cursor-pointer',
      }}
    >
      <span className="flex items-center gap-3 min-w-0">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      {badgeCount > 0 && (
        <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold shrink-0">
          {badgeCount}
        </span>
      )}
    </Link>
  )
}

function SubNavItem({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      inactiveProps={{
        className:
          'block px-3 py-2 rounded-md text-xs text-stone-300 hover:bg-stone-800 hover:text-white transition cursor-pointer',
      }}
      activeProps={{
        className:
          'block px-3 py-2 rounded-md text-xs bg-stone-800 text-amber-300 font-semibold cursor-pointer',
      }}
    >
      {label}
    </Link>
  )
}
