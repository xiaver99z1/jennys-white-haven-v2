import type {
  AppAuthorInfo,
  AppReleaseEntry,
  ReleaseChangeCategory,
  ReleaseScope,
} from '#/types'

export const APP_AUTHOR: AppAuthorInfo = {
  name: 'John April Serafico',
  role: 'Lead Software Engineer & Web Architect',
  location: 'Cebu, Philippines',
  stack: [
    'TanStack Start',
    'React 19',
    'TypeScript',
    'Tailwind CSS',
    'Prisma & PostgreSQL',
    'Cloudflare R2',
    'Better Auth',
  ],
} as const

export const RELEASE_CATEGORY_ORDER: readonly ReleaseChangeCategory[] = [
  'added',
  'improved',
  'fixed',
  'security',
] as const

export const RELEASE_SCOPE_ORDER: readonly ReleaseScope[] = [
  'guest',
  'admin',
  'platform',
] as const

export const RELEASE_CATEGORY_STYLE: Record<
  ReleaseChangeCategory,
  { badgeClass: string; dotClass: string }
> = {
  added: {
    badgeClass:
      'bg-emerald-50 text-emerald-800 border border-emerald-200/80',
    dotClass: 'bg-emerald-500',
  },
  improved: {
    badgeClass: 'bg-amber-50 text-amber-900 border border-amber-200/80',
    dotClass: 'bg-amber-500',
  },
  fixed: {
    badgeClass: 'bg-sky-50 text-sky-800 border border-sky-200/80',
    dotClass: 'bg-sky-500',
  },
  security: {
    badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200/80',
    dotClass: 'bg-rose-500',
  },
}

export const APP_RELEASES: readonly AppReleaseEntry[] = [
  {
    version: '1.9.0',
    date: '2026-12-15',
    title: 'Website Changelog & Developer Credits',
    summary:
      'Launched a transparent release notes timeline documenting platform milestones from v1.0.0 onward, alongside official developer attribution across the site and admin portal.',
    isLatest: true,
    changes: [
      {
        category: 'added',
        scope: 'guest',
        title: 'Release Notes & Development Changelog Page (/updates)',
        detail:
          'Added a searchable, filterable version history page covering every milestone from v1.0.0 to the latest release with category and area filters.',
      },
      {
        category: 'added',
        scope: 'platform',
        title: 'Author & Developer Attribution',
        detail:
          'Added structured metadata, public footer credits, admin sidebar version badge, and changelog attribution for John April Serafico.',
      },
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-15',
    title: 'Interactive Camotes Map & Cebu Airport Travel Guide',
    summary:
      'Helped guests visualize island attractions before arrival and plan step-by-step transit from Mactan-Cebu International Airport to Santiago Bay.',
    changes: [
      {
        category: 'added',
        scope: 'guest',
        title: 'Home Page Travel Guide from Cebu Airport (CEB)',
        detail:
          'Added a localized travel guide comparing active Danao Port RoRo and Mactan Wharf Fastcraft routes to Santiago Bay with WAI-ARIA keyboard-accessible tabs and ferry tips.',
      },
      {
        category: 'added',
        scope: 'guest',
        title: 'Interactive Camotes Islands Tourist Map',
        detail:
          'Added an illustrated island map on Explore Camotes featuring a pulsing Jenny’s White Haven resort pin, hoverable tourist hotspots, and smooth scroll-to-card highlighting.',
      },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-14',
    title: 'Inline WYSIWYG Editing, Staff Presence & Review Invites',
    summary:
      'Eliminated back-and-forth CMS switching with direct client-side rich text editing, plus real-time staff presence tracking and private past-guest review links.',
    changes: [
      {
        category: 'added',
        scope: 'admin',
        title: 'Direct Inline WYSIWYG CMS Editing',
        detail:
          'Integrated lazy-loaded Tiptap v3 inline text editing with strict AST-based sanitization and an inline Upload/Replace Image popper directly on the live site.',
      },
      {
        category: 'added',
        scope: 'admin',
        title: 'Public Viewing / Edit Mode Toggle & Deep-Link Highlight',
        detail:
          'Added an RBAC-aware top bar toggle for logged-in staff with floating edit triggers that deep-link straight to the corresponding Admin CMS card.',
      },
      {
        category: 'added',
        scope: 'admin',
        title: 'One-Time Secret Review Invitation Links',
        detail:
          'Enabled admins to generate tokenized /review-invite links so verified past guests can submit reviews even without an online booking reference.',
      },
      {
        category: 'security',
        scope: 'admin',
        title: 'Super Admin Login Alerts & Real-Time Staff Presence',
        detail:
          'Added real-time online status indicators in User Management and automated Super Admin alerts whenever a staff account signs in.',
      },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-12',
    title: 'Dynamic Rate Calendar, Seasonal Discounts & Social Sharing',
    summary:
      'Upgraded room revenue controls with per-day pricing/status calendars, date-range discounts, and conversion-ready social sharing tools.',
    changes: [
      {
        category: 'added',
        scope: 'admin',
        title: 'Interactive Monthly Room Rate & Status Calendar',
        detail:
          'Added click-to-edit daily pricing (base, extra adult, extra child) and availability status (Available, Blocked, Occupied, Maintenance, Cleaning) alongside the Weekly view.',
      },
      {
        category: 'added',
        scope: 'admin',
        title: 'Seasonal Discounts Manager & Copy Amenities',
        detail:
          'Built a dedicated Discounts admin module displayed directly on the booking calendar and added a one-click Copy Amenities selector when editing rooms.',
      },
      {
        category: 'added',
        scope: 'guest',
        title: 'Sanctuary Amenities Modal & Social Marketing Toolkit',
        detail:
          'Added an expandable "See More Amenities" modal, CMS-backed Open Graph share previews, a Share Page Bar, and consent-gated Meta Pixel tracking.',
      },
      {
        category: 'improved',
        scope: 'platform',
        title: 'Codebase Reuse, Performance & Documentation Audit',
        detail:
          'Centralized shared pricing resolvers, modal accessibility hooks, and updated developer convention docs.',
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-10',
    title: 'Database RBAC, About Us CMS & Hero Canvas Studio',
    summary:
      'Introduced granular database-backed role permissions, a visual hero banner editor with video support and undo history, and an editorial About Us page.',
    changes: [
      {
        category: 'added',
        scope: 'admin',
        title: 'Visual Hero Banner Canvas Editor & Video Slides',
        detail:
          'Added click-to-edit canvas poppers for typography, zoom/pan image framing, mobile text popper, swipe carousel navigation, MP4/WebM video uploads, and bounded Undo/Redo.',
      },
      {
        category: 'security',
        scope: 'admin',
        title: 'Database-Driven RBAC & CMS-Only Role',
        detail:
          'Migrated roles to PostgreSQL with per-page and per-section visibility toggles in Roles & Access, plus a dedicated CMS Only staff role.',
      },
      {
        category: 'added',
        scope: 'guest',
        title: 'Editorial About Us CMS Page & Facebook Integration',
        detail:
          'Added a dedicated /about storytelling page with configurable editorial layouts and official Facebook page links across the site.',
      },
      {
        category: 'improved',
        scope: 'admin',
        title: 'Categorized Room Amenities & Preset Memory',
        detail:
          'Deduplicated and grouped room amenities by category with automatic localStorage persistence for faster new-room setup.',
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-01',
    title: 'Multi-Language i18n, Bank Transfer Receipts & Domain SEO',
    summary:
      'Expanded international guest hospitality with English, Korean, and Japanese translations, verified payment proof uploads, and automated email confirmations.',
    changes: [
      {
        category: 'added',
        scope: 'guest',
        title: 'Multi-Language Experience (EN, 한국어, 日本語)',
        detail:
          'Localized navigation, booking forms, stay calendars, validation messages, and international country-code phone inputs across English, Korean, and Japanese.',
      },
      {
        category: 'added',
        scope: 'guest',
        title: 'Bank Transfer & GCash Receipt Upload + Confirmation Emails',
        detail:
          'Guests can upload payment proof securely to private R2 storage on /booking-status and receive automated HTML booking confirmation emails.',
      },
      {
        category: 'improved',
        scope: 'platform',
        title: 'Canonical Domain SEO & Unified Form Validation',
        detail:
          'Configured canonical URLs for www.jennyswhitehaven.com with Open Graph/Twitter cards and shared client + server field validation.',
      },
      {
        category: 'fixed',
        scope: 'admin',
        title: 'Booking Media Field Reliability',
        detail:
          'Resolved edge cases when attaching media fields during booking creation.',
      },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-11-27',
    title: 'Live Chat Support, Multi-Currency, Gallery & Reviews',
    summary:
      'Rounded out the complete resort storefront with real-time guest chat, live PHP currency conversion, curated photo galleries, and verified reviews.',
    changes: [
      {
        category: 'added',
        scope: 'guest',
        title: 'Real-Time Guest Live Chat Support',
        detail:
          'Added a floating guest chat widget backed by an Admin Chat Support inbox with online presence detection, unread badges, and offline email alerts.',
      },
      {
        category: 'added',
        scope: 'guest',
        title: 'Multi-Currency Rate Converter & Dedicated Pages',
        detail:
          'Added instant PHP display conversion across 9 currencies (USD, EUR, GBP, AUD, CAD, SGD, JPY, KRW) plus dedicated Photo Gallery, Guest Reviews, and Contact & Map pages.',
      },
      {
        category: 'added',
        scope: 'admin',
        title: 'Whole-House Conflicts, Extra Guest Fees & Blocked Dates',
        detail:
          'Added whole-house overlap validation, separate extra adult and child nightly fees, property/room blackout date management, and CMS brand logo uploads.',
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-11-23',
    title: 'Explore Camotes Guide, Luxury Calendar & Visitor Analytics',
    summary:
      'Elevated island discovery and booking usability with a curated Camotes guide, luxury date-range picker, privacy controls, and traffic analytics.',
    changes: [
      {
        category: 'added',
        scope: 'guest',
        title: 'Explore Camotes Island Guide & Hero Carousel',
        detail:
          'Launched the /explore tourist spots guide with full-screen photo modals and a multi-slide hero carousel with mobile customizer controls.',
      },
      {
        category: 'added',
        scope: 'guest',
        title: 'Luxury Stay Date-Range Calendar & Cookie Preferences',
        detail:
          'Introduced a custom date-range picker highlighting booked and blocked dates, paired with a privacy-first Cookie Consent Preferences Center.',
      },
      {
        category: 'added',
        scope: 'admin',
        title: 'Admin Visitor Analytics Report',
        detail:
          'Added privacy-respecting page view, device, browser, and referrer analytics inside Admin Reports.',
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-11-20',
    title: 'Cloudflare R2 Media Pipeline & Hardened Staff Security',
    summary:
      'Established cloud-native media storage with client WebP optimization and enterprise-grade staff onboarding and password security.',
    changes: [
      {
        category: 'added',
        scope: 'platform',
        title: 'Cloudflare R2 Storage & Client WebP Compression',
        detail:
          'Implemented presigned R2 uploads with automatic client-side image compression and relational media tracking in PostgreSQL.',
      },
      {
        category: 'security',
        scope: 'admin',
        title: 'Guided Super Admin Setup, Password Reset & Rate Limits',
        detail:
          'Replaced default seed accounts with /admin/setup provisioning, added password complexity rules, password challenge modals, and Nodemailer SMTP cooldown limits.',
      },
      {
        category: 'fixed',
        scope: 'admin',
        title: 'Mobile CMS Uploads & Server-Only Email Boundary',
        detail:
          'Fixed mobile image upload handling in CMS settings and enforced strict server-only bundling for Nodemailer.',
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-11-14',
    title: 'Initial Platform Launch',
    summary:
      'First production release of Jenny’s White Haven — pairing an Aman-inspired public staycation website with a clean Shopify-style hotel operations dashboard.',
    changes: [
      {
        category: 'added',
        scope: 'guest',
        title: 'Boutique Coastal Storefront & Dynamic CMS',
        detail:
          'Launched the responsive public homepage, room listings, direct reservation flow, and database-driven CMS sections.',
      },
      {
        category: 'added',
        scope: 'admin',
        title: 'Admin Dashboard, Bookings, Rooms, Guests & Reports',
        detail:
          'Built core hospitality modules for daily arrivals/departures, reservation management, room inventory, guest directory, and revenue/occupancy reports.',
      },
      {
        category: 'added',
        scope: 'platform',
        title: 'TanStack Start Architecture & Automated Test Suite',
        detail:
          'Set up TanStack Start SSR, Better Auth authentication, Prisma PostgreSQL schema, and Vitest unit/component test coverage.',
      },
    ],
  },
] as const

export const CURRENT_APP_RELEASE: AppReleaseEntry = APP_RELEASES[0]
export const CURRENT_APP_VERSION: string = CURRENT_APP_RELEASE.version

export interface FilterReleasesOptions {
  category?: ReleaseChangeCategory | 'all'
  scope?: ReleaseScope | 'all'
  query?: string
}

export function filterReleases(
  releases: readonly AppReleaseEntry[],
  options: FilterReleasesOptions = {},
): AppReleaseEntry[] {
  const category = options.category ?? 'all'
  const scope = options.scope ?? 'all'
  const normalizedQuery = options.query?.trim().toLowerCase() ?? ''

  const result: AppReleaseEntry[] = []

  for (const release of releases) {
    const matchesReleaseMeta =
      normalizedQuery.length > 0 &&
      (release.version.toLowerCase().includes(normalizedQuery) ||
        `v${release.version}`.toLowerCase().includes(normalizedQuery) ||
        release.title.toLowerCase().includes(normalizedQuery) ||
        release.summary.toLowerCase().includes(normalizedQuery))

    const matchingChanges = release.changes.filter((item) => {
      if (category !== 'all' && item.category !== category) return false
      if (scope !== 'all' && item.scope !== scope) return false
      if (!normalizedQuery || matchesReleaseMeta) return true
      return (
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.detail.toLowerCase().includes(normalizedQuery)
      )
    })

    if (matchingChanges.length > 0) {
      result.push({
        ...release,
        changes: matchingChanges,
      })
    }
  }

  return result
}
