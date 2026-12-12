import { CMS_SECTION_META } from '#/lib/constants/cms'
import type {
  CmsSectionKey,
  Permission,
  RoleRbacSnapshot,
} from '#/types'

export interface AdminResourceSectionDef {
  key: string
  label: string
  description: string
  routePath?: string
  sortOrder: number
}

export interface AdminResourcePageDef {
  key: string
  label: string
  description: string
  routePath: string
  sortOrder: number
  sections: readonly AdminResourceSectionDef[]
}

const CMS_SECTION_KEYS = Object.keys(CMS_SECTION_META) as CmsSectionKey[]

export const ADMIN_RESOURCE_CATALOG: readonly AdminResourcePageDef[] = [
  {
    key: 'page.dashboard',
    label: 'Dashboard',
    description: 'Daily arrivals, departures, occupancy, and monthly overview',
    routePath: '/admin',
    sortOrder: 0,
    sections: [
      {
        key: 'section.dashboard.occupancy_kpis',
        label: 'Today & Room Status KPIs',
        description:
          'Arrivals, departures, occupied rooms, and available room cards',
        sortOrder: 0,
      },
      {
        key: 'section.dashboard.revenue_kpis',
        label: 'Monthly Revenue KPIs',
        description:
          'Booked revenue, collected amount, and outstanding balance cards',
        sortOrder: 1,
      },
      {
        key: 'section.dashboard.arrivals_departures',
        label: "Today's Arrivals & Departures",
        description: 'Quick check-in and check-out action panels',
        sortOrder: 2,
      },
      {
        key: 'section.dashboard.recent_and_balances',
        label: 'Recent Bookings & Balances Due',
        description: 'Latest reservation activity and unpaid balance follow-ups',
        sortOrder: 3,
      },
    ],
  },
  {
    key: 'page.bookings',
    label: 'Bookings',
    description: 'Reservations table, stay calendar, and date blocking',
    routePath: '/admin/bookings',
    sortOrder: 1,
    sections: [
      {
        key: 'section.bookings.list_calendar',
        label: 'Reservations List & Calendar Views',
        description: 'Booking search, list/calendar switcher, and row actions',
        sortOrder: 0,
      },
      {
        key: 'section.bookings.blocked_dates',
        label: 'Blocked Dates Manager & Alerts',
        description: 'Property/room blackout ranges button and summary banner',
        sortOrder: 1,
      },
      {
        key: 'section.bookings.create_action',
        label: 'New Booking Action',
        description: 'Button and modal to create walk-in or manual bookings',
        sortOrder: 2,
      },
    ],
  },
  {
    key: 'page.rooms',
    label: 'Rooms',
    description: 'Room inventory, rates, galleries, and resort amenities',
    routePath: '/admin/rooms',
    sortOrder: 2,
    sections: [
      {
        key: 'section.rooms.inventory',
        label: 'Active Rooms Directory & Filters',
        description: 'Rooms search, category filter tabs, and rooms table',
        sortOrder: 0,
      },
      {
        key: 'section.rooms.archived',
        label: 'Archived Rooms View & Restore',
        description: 'Toggle archived rooms list and restore soft-deleted rooms',
        sortOrder: 1,
      },
      {
        key: 'section.rooms.create_action',
        label: 'Add Room Action',
        description: 'Button and modal to add a new room listing',
        sortOrder: 2,
      },
    ],
  },
  {
    key: 'page.discounts',
    label: 'Discounts',
    description: 'Date-based seasonal discounts and room promotions displayed on the booking calendar',
    routePath: '/admin/discounts',
    sortOrder: 3,
    sections: [
      {
        key: 'section.discounts.overview',
        label: 'Discounts List & Status Filters',
        description: 'Active, upcoming, expired, and paused seasonal promotions',
        sortOrder: 0,
      },
      {
        key: 'section.discounts.manage',
        label: 'Create & Edit Discounts',
        description: 'Create, edit, pause, or delete room & property-wide discounts',
        sortOrder: 1,
      },
    ],
  },
  {
    key: 'page.guests',
    label: 'Guests',
    description: 'Guest directory, ID records, and stay history',
    routePath: '/admin/guests',
    sortOrder: 3,
    sections: [
      {
        key: 'section.guests.directory',
        label: 'Active Guests Directory & Filters',
        description: 'Guest search bar, ID type filters, and guest table',
        sortOrder: 0,
      },
      {
        key: 'section.guests.archived',
        label: 'Archived Guests View & Restore',
        description: 'Toggle archived guests list and restore records',
        sortOrder: 1,
      },
      {
        key: 'section.guests.create_action',
        label: 'Add Guest Action',
        description: 'Button and modal to register a new guest profile',
        sortOrder: 2,
      },
    ],
  },
  {
    key: 'page.chat',
    label: 'Chat Support',
    description: 'Live guest support inbox and inquiry replies',
    routePath: '/admin/chat',
    sortOrder: 4,
    sections: [
      {
        key: 'section.chat.threads',
        label: 'Visitor Conversation Inbox',
        description: 'Open/resolved filter tabs, search, and message history',
        sortOrder: 0,
      },
      {
        key: 'section.chat.reply_box',
        label: 'Staff Reply & Quick-Replies Composer',
        description: 'Message composer, canned replies, and resolve controls',
        sortOrder: 1,
      },
    ],
  },
  {
    key: 'page.reports',
    label: 'Reports',
    description: 'Financial, occupancy, operational, and website analytics',
    routePath: '/admin/reports/revenue',
    sortOrder: 5,
    sections: [
      {
        key: 'section.reports.revenue',
        label: 'Revenue & Payments',
        description: 'Income totals, payment channels, and balances due',
        routePath: '/admin/reports/revenue',
        sortOrder: 0,
      },
      {
        key: 'section.reports.occupancy',
        label: 'Occupancy & Rooms',
        description: 'Room utilization rates and nights booked',
        routePath: '/admin/reports/occupancy',
        sortOrder: 1,
      },
      {
        key: 'section.reports.bookings',
        label: 'Bookings & Ops',
        description: 'Booking status funnel and operational lead-times',
        routePath: '/admin/reports/bookings',
        sortOrder: 2,
      },
      {
        key: 'section.reports.guests',
        label: 'Guests & Insights',
        description: 'Guest demographics and repeat-stay insights',
        routePath: '/admin/reports/guests',
        sortOrder: 3,
      },
      {
        key: 'section.reports.analytics',
        label: 'Website Analytics',
        description: 'Public visitor traffic, referrers, and page views',
        routePath: '/admin/reports/analytics',
        sortOrder: 4,
      },
    ],
  },
  {
    key: 'page.users',
    label: 'Users',
    description: 'Staff accounts, role assignment, and session security',
    routePath: '/admin/users',
    sortOrder: 6,
    sections: [
      {
        key: 'section.users.directory',
        label: 'Staff Accounts Directory & Filters',
        description: 'Staff list, role/status filters, and row actions',
        sortOrder: 0,
      },
      {
        key: 'section.users.create_action',
        label: 'Add Staff User Action',
        description: 'Button and modal to invite new staff accounts',
        sortOrder: 1,
      },
    ],
  },
  {
    key: 'page.reviews',
    label: 'Reviews',
    description: 'Verified guest testimonials moderation and host replies',
    routePath: '/admin/reviews',
    sortOrder: 7,
    sections: [
      {
        key: 'section.reviews.kpis',
        label: 'Review Summary KPIs',
        description: 'Total, pending approval, published count, and rating score',
        sortOrder: 0,
      },
      {
        key: 'section.reviews.moderation',
        label: 'Guest Reviews Moderation List',
        description: 'Approve/hide controls, host reply editor, and pinning',
        sortOrder: 1,
      },
    ],
  },
  {
    key: 'page.settings',
    label: 'Settings (Website CMS)',
    description: 'Public resort website copy, photography, and section visibility',
    routePath: '/admin/settings',
    sortOrder: 8,
    sections: CMS_SECTION_KEYS.map((key, index) => {
      const meta = CMS_SECTION_META[key]
      return {
        key: `section.settings.${key}`,
        label: meta.label,
        description: meta.description,
        sortOrder: index,
      }
    }),
  },
  {
    key: 'page.roles',
    label: 'Roles & Access',
    description: 'Database roles, page access, section visibility, and capabilities',
    routePath: '/admin/roles',
    sortOrder: 9,
    sections: [
      {
        key: 'section.roles.directory',
        label: 'Roles Directory & Custom Role Builder',
        description: 'Select roles, inspect assigned counts, or add custom roles',
        sortOrder: 0,
      },
      {
        key: 'section.roles.resource_matrix',
        label: 'Page & Section Visibility Matrix',
        description: 'Toggle viewing access per admin page and internal sections',
        sortOrder: 1,
      },
      {
        key: 'section.roles.capabilities',
        label: 'Action Capabilities Assignment',
        description: 'Assign server API permissions for creating/updating/deleting data',
        sortOrder: 2,
      },
    ],
  },
  {
    key: 'page.notifications',
    label: 'Notifications',
    description: 'Reservation alerts, payment proof notices, and system inbox',
    routePath: '/admin/notifications',
    sortOrder: 10,
    sections: [
      {
        key: 'section.notifications.feed',
        label: 'Notifications Feed & Read Controls',
        description: 'Unread/all alerts list and mark-as-read actions',
        sortOrder: 0,
      },
    ],
  },
] as const

export const PROTECTED_SUPER_ADMIN_RESOURCE_KEYS: ReadonlySet<string> = new Set([
  'page.roles',
  'section.roles.directory',
  'section.roles.resource_matrix',
  'section.roles.capabilities',
])

export const ALL_RESOURCE_KEYS: readonly string[] =
  ADMIN_RESOURCE_CATALOG.flatMap((page) => [
    page.key,
    ...page.sections.map((sec) => sec.key),
  ])

export const REPORT_SECTION_ROUTES: ReadonlyArray<{
  key: string
  to:
    | '/admin/reports/revenue'
    | '/admin/reports/occupancy'
    | '/admin/reports/bookings'
    | '/admin/reports/guests'
    | '/admin/reports/analytics'
  label: string
}> = [
  {
    key: 'section.reports.revenue',
    to: '/admin/reports/revenue',
    label: 'Revenue & Payments',
  },
  {
    key: 'section.reports.occupancy',
    to: '/admin/reports/occupancy',
    label: 'Occupancy & Rooms',
  },
  {
    key: 'section.reports.bookings',
    to: '/admin/reports/bookings',
    label: 'Bookings & Ops',
  },
  {
    key: 'section.reports.guests',
    to: '/admin/reports/guests',
    label: 'Guests & Insights',
  },
  {
    key: 'section.reports.analytics',
    to: '/admin/reports/analytics',
    label: 'Website Analytics',
  },
]

export const PERMISSION_GROUPS: ReadonlyArray<{
  group: string
  items: ReadonlyArray<{ key: Permission; label: string }>
}> = [
  {
    group: 'Bookings & Payments',
    items: [
      { key: 'view:bookings', label: 'View bookings & dashboard stats' },
      { key: 'create:bookings', label: 'Create bookings & block dates' },
      { key: 'update:bookings', label: 'Update stays, check-ins, and payments' },
      { key: 'delete:bookings', label: 'Archive/delete bookings & block ranges' },
    ],
  },
  {
    group: 'Rooms Inventory',
    items: [
      { key: 'view:rooms', label: 'View rooms' },
      { key: 'create:rooms', label: 'Create rooms' },
      { key: 'update:rooms', label: 'Edit rooms & upload photos' },
      { key: 'delete:rooms', label: 'Archive/delete rooms' },
    ],
  },
  {
    group: 'Guests',
    items: [
      { key: 'view:guests', label: 'View guests' },
      { key: 'create:guests', label: 'Create guests' },
      { key: 'update:guests', label: 'Edit guests & restore archived' },
      { key: 'delete:guests', label: 'Archive/delete guests' },
    ],
  },
  {
    group: 'Website CMS & Support',
    items: [
      { key: 'manage:cms', label: 'Manage Website CMS & Guest Reviews' },
      { key: 'manage:chat', label: 'Access Live Chat Support & visitor replies' },
    ],
  },
  {
    group: 'Reports & Insights',
    items: [{ key: 'view:reports', label: 'View operational & analytics reports' }],
  },
  {
    group: 'Users & Access Control',
    items: [
      { key: 'view:users', label: 'View staff user directory' },
      { key: 'create:users', label: 'Create staff users' },
      { key: 'update:users', label: 'Update staff profiles & passwords' },
      { key: 'delete:users', label: 'Delete staff users' },
      { key: 'resend-email:users', label: 'Resend staff verification emails' },
      { key: 'block-user:users', label: 'Block or unblock staff users' },
      { key: 'manage:roles', label: 'Manage roles, page access & section rules' },
    ],
  },
]

const FULL_SYSTEM_PERMISSIONS: readonly Permission[] = [
  'view:rooms',
  'create:rooms',
  'update:rooms',
  'delete:rooms',
  'view:bookings',
  'create:bookings',
  'update:bookings',
  'delete:bookings',
  'view:guests',
  'create:guests',
  'update:guests',
  'delete:guests',
  'view:users',
  'create:users',
  'update:users',
  'delete:users',
  'resend-email:users',
  'block-user:users',
  'view:reports',
  'manage:cms',
  'manage:chat',
  'manage:roles',
]

const MANAGER_PERMISSIONS: readonly Permission[] = [
  'view:rooms',
  'create:rooms',
  'update:rooms',
  'view:bookings',
  'create:bookings',
  'update:bookings',
  'view:guests',
  'create:guests',
  'update:guests',
  'view:users',
  'view:reports',
  'manage:cms',
  'manage:chat',
]

const RECEPTIONIST_PERMISSIONS: readonly Permission[] = [
  'view:rooms',
  'view:bookings',
  'create:bookings',
  'view:guests',
  'create:guests',
  'manage:chat',
]

const CMS_ONLY_PERMISSIONS: readonly Permission[] = ['manage:cms']

const RECEPTIONIST_RESOURCE_KEYS: readonly string[] = [
  'page.dashboard',
  'section.dashboard.occupancy_kpis',
  'section.dashboard.revenue_kpis',
  'section.dashboard.arrivals_departures',
  'section.dashboard.recent_and_balances',
  'page.bookings',
  'section.bookings.list_calendar',
  'section.bookings.blocked_dates',
  'section.bookings.create_action',
  'page.rooms',
  'section.rooms.inventory',
  'page.guests',
  'section.guests.directory',
  'section.guests.create_action',
  'page.chat',
  'section.chat.threads',
  'section.chat.reply_box',
  'page.notifications',
  'section.notifications.feed',
]

const MANAGER_RESOURCE_KEYS: readonly string[] = ALL_RESOURCE_KEYS.filter(
  (key) => key !== 'page.roles' && !key.startsWith('section.roles.'),
)

const CMS_ONLY_RESOURCE_KEYS: readonly string[] = [
  'page.settings',
  ...CMS_SECTION_KEYS.map((key) => `section.settings.${key}`),
]

export interface SystemRoleSeedDef {
  key: string
  name: string
  description: string
  badgeClass: string
  isSystem: boolean
  permissions: readonly Permission[]
  visibleResourceKeys: readonly string[]
}

export const SYSTEM_ROLE_DEFAULTS: readonly SystemRoleSeedDef[] = [
  {
    key: 'super_admin',
    name: 'Super Admin',
    description:
      'Full platform control including staff security, operations, CMS, and role access rules.',
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-300',
    isSystem: true,
    permissions: FULL_SYSTEM_PERMISSIONS,
    visibleResourceKeys: ALL_RESOURCE_KEYS,
  },
  {
    key: 'owner',
    name: 'Owner',
    description:
      'Complete resort administration, financial reports, CMS management, and role configuration.',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    isSystem: true,
    permissions: FULL_SYSTEM_PERMISSIONS,
    visibleResourceKeys: ALL_RESOURCE_KEYS,
  },
  {
    key: 'manager',
    name: 'Manager',
    description:
      'Operations, bookings, rooms, guests, reports, reviews, live chat, and Website CMS management.',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    isSystem: true,
    permissions: MANAGER_PERMISSIONS,
    visibleResourceKeys: MANAGER_RESOURCE_KEYS,
  },
  {
    key: 'receptionist',
    name: 'Receptionist',
    description:
      'Front-desk check-ins, room availability, reservations, guest directory, and live chat.',
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-300',
    isSystem: true,
    permissions: RECEPTIONIST_PERMISSIONS,
    visibleResourceKeys: RECEPTIONIST_RESOURCE_KEYS,
  },
  {
    key: 'cms_only',
    name: 'CMS Only',
    description:
      'Dedicated website content editor restricted exclusively to Settings (Website CMS).',
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
    isSystem: true,
    permissions: CMS_ONLY_PERMISSIONS,
    visibleResourceKeys: CMS_ONLY_RESOURCE_KEYS,
  },
] as const

const SYSTEM_ROLE_MAP = new Map<string, SystemRoleSeedDef>(
  SYSTEM_ROLE_DEFAULTS.map((role) => [role.key, role]),
)

const SECTION_PARENT_PAGE_MAP = new Map<string, string>(
  ADMIN_RESOURCE_CATALOG.flatMap((page) =>
    page.sections.map((section) => [section.key, page.key] as const),
  ),
)

/**
 * Normalizes a human-entered role name into a lowercase snake_case DB role key.
 */
export function slugifyRoleKey(rawName: string): string {
  return rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
}

/**
 * Builds an offline/fallback RoleRbacSnapshot from built-in system defaults when DB rules aren't loaded.
 */
export function buildStaticRbacSnapshot(
  roleKey?: string | null,
): RoleRbacSnapshot | null {
  const normalized = roleKey?.trim().toLowerCase()
  if (!normalized) return null
  const seed = SYSTEM_ROLE_MAP.get(normalized)
  if (!seed) return null
  return {
    roleKey: seed.key,
    roleName: seed.name,
    badgeClass: seed.badgeClass,
    permissions: [...seed.permissions],
    allowedResources: [...seed.visibleResourceKeys],
  }
}

/**
 * Checks if an RBAC snapshot allows viewing a given page or nested section resource key.
 * Section access automatically requires its parent page to also be enabled.
 */
export function canViewResource(
  rbac: RoleRbacSnapshot | null | undefined,
  resourceKey: string,
): boolean {
  if (!rbac) return false
  const allowedSet = new Set(rbac.allowedResources)
  if (!allowedSet.has(resourceKey)) return false

  const parentKey = SECTION_PARENT_PAGE_MAP.get(resourceKey)
  if (parentKey && !allowedSet.has(parentKey)) {
    return false
  }
  return true
}

/**
 * Checks whether a given DB/fallback RBAC snapshot grants an action capability permission.
 */
export function hasRbacCapability(
  rbac: RoleRbacSnapshot | null | undefined,
  permission: Permission,
): boolean {
  if (!rbac) return false
  return rbac.permissions.includes(permission)
}

/**
 * Returns the ordered list of CMS sections inside Settings that the role can view.
 */
export function getAllowedCmsSectionKeys(
  rbac: RoleRbacSnapshot | null | undefined,
): CmsSectionKey[] {
  if (!rbac || !canViewResource(rbac, 'page.settings')) {
    return []
  }
  return CMS_SECTION_KEYS.filter((key) =>
    canViewResource(rbac, `section.settings.${key}`),
  )
}

export type AdminRoutePath =
  | '/admin'
  | '/admin/login'
  | '/admin/setup'
  | '/admin/bookings'
  | '/admin/rooms'
  | '/admin/discounts'
  | '/admin/guests'
  | '/admin/chat'
  | '/admin/reports/revenue'
  | '/admin/reports/occupancy'
  | '/admin/reports/bookings'
  | '/admin/reports/guests'
  | '/admin/reports/analytics'
  | '/admin/users'
  | '/admin/roles'
  | '/admin/reviews'
  | '/admin/settings'
  | '/admin/notifications'
  | '/admin/profile'

/**
 * Returns the first allowed Reports sub-route for a role (requiring both page/section access and `view:reports`), or null if none.
 */
export function getFirstAllowedReportRoute(
  rbac: RoleRbacSnapshot | null | undefined,
): AdminRoutePath | null {
  if (
    !rbac ||
    !hasRbacCapability(rbac, 'view:reports') ||
    !canViewResource(rbac, 'page.reports')
  ) {
    return null
  }
  const match = REPORT_SECTION_ROUTES.find((item) =>
    canViewResource(rbac, item.key),
  )
  return match?.to ?? null
}

/**
 * Resolves the highest-priority landing route for a role inside `/admin`,
 * verifying BOTH page access AND the loader's required capability so redirects never loop.
 */
export function getFirstAllowedAdminRoute(
  rbac: RoleRbacSnapshot | null | undefined,
): AdminRoutePath {
  if (!rbac) return '/admin/profile'

  const candidateRoutes: Array<{
    pageKey: string
    path: AdminRoutePath
    requiredCapability?: Permission
  }> = [
    {
      pageKey: 'page.dashboard',
      path: '/admin',
      requiredCapability: 'view:bookings',
    },
    {
      pageKey: 'page.bookings',
      path: '/admin/bookings',
      requiredCapability: 'view:bookings',
    },
    {
      pageKey: 'page.rooms',
      path: '/admin/rooms',
      requiredCapability: 'view:rooms',
    },
    {
      pageKey: 'page.discounts',
      path: '/admin/discounts',
      requiredCapability: 'view:rooms',
    },
    {
      pageKey: 'page.guests',
      path: '/admin/guests',
      requiredCapability: 'view:guests',
    },
    {
      pageKey: 'page.chat',
      path: '/admin/chat',
      requiredCapability: 'manage:chat',
    },
    {
      pageKey: 'page.settings',
      path: '/admin/settings',
      requiredCapability: 'manage:cms',
    },
    {
      pageKey: 'page.reviews',
      path: '/admin/reviews',
      requiredCapability: 'manage:cms',
    },
    {
      pageKey: 'page.users',
      path: '/admin/users',
      requiredCapability: 'view:users',
    },
    {
      pageKey: 'page.roles',
      path: '/admin/roles',
      requiredCapability: 'manage:roles',
    },
    { pageKey: 'page.notifications', path: '/admin/notifications' },
  ]

  for (const item of candidateRoutes) {
    const hasCap = item.requiredCapability
      ? hasRbacCapability(rbac, item.requiredCapability)
      : true
    if (canViewResource(rbac, item.pageKey) && hasCap) {
      return item.path
    }
  }

  const reportRoute = getFirstAllowedReportRoute(rbac)
  if (reportRoute) return reportRoute

  return '/admin/profile'
}

/**
 * Returns a redirect path when a route's required resource/capability is denied,
 * or `null` when the user's DB RBAC snapshot permits viewing the route.
 */
export function resolveDeniedRedirectPath(
  rbac: RoleRbacSnapshot | null | undefined,
  requiredResourceKey: string,
  requiredCapability?: Permission,
): AdminRoutePath | null {
  if (!rbac) return '/admin/profile'

  const hasResource = canViewResource(rbac, requiredResourceKey)
  const hasCap = requiredCapability
    ? hasRbacCapability(rbac, requiredCapability)
    : true

  if (hasResource && hasCap) return null

  if (requiredResourceKey.startsWith('section.reports.')) {
    return getFirstAllowedReportRoute(rbac) ?? getFirstAllowedAdminRoute(rbac)
  }

  return getFirstAllowedAdminRoute(rbac)
}
