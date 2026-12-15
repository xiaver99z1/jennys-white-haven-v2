# Rules conventions

- Make the smallest change that solves the task.
- Never invent schema fields, env vars, API shapes, or business rules — ask if unclear.
- Do not commit secrets or `.env*` files.
- Prefer existing patterns in the codebase over introducing new ones.
- Database access only through Prisma.
- Authentication is handled only by Better Auth.
- Prefer server functions (`createServerFn`) for data and mutations.

## Admin specific

- `/admin/login` and `/admin/setup` must never show the sidebar.
- After login, initial setup, or logout always use `window.location.replace()` (not `navigate`).
- Protect all `/admin/*` routes (except `/admin/login`, and `/admin/setup` only when 0 users exist).
- Enforce server-side RBAC permissions via `requirePermission(permission)` from `#/lib/require-permission` (never cross-import permission guards from unrelated `src/server/*-actions.ts` files).
- Never store hardcoded admin passwords or seeders in code; first-time Super Admin provisioning happens exclusively through `/admin/setup`.
- Client pages: large imagery, restrained text, subtle booking CTA, generous whitespace.
- Admin pages: clear sidebar, metric cards, simple charts, low visual noise.

## Reuse & code organization

- **Types:** Import and define shared domain, entity, and router types in `#/types` (`src/types/index.ts`). Do not duplicate interfaces across components.
- **Formatters, Currency, Phone & Guest i18n:**
  - Use `#/lib/formatters` (`PH_OFFSET_MS`, `formatInteger`, `formatPeso`, `formatDate`, `formatPhDate`, `formatDateInput`, `formatLocalDate`, `formatLongCalendarDate`, `parseLocalIsoDate`, `computeStayNights`, `formatShortDate`, `formatLocalDateOnly`, `formatLocalDateTime`, `formatChatTime`, `formatUtcTimestamp`, `formatCalendarDayHeader`, `formatFullName`, `getBookingStatusMeta`, `getPaymentStatusMeta`, `getRoomStatusMeta`, `getReviewStatusMeta`, `getChatStatusMeta`, `getRoleBadgeClass`, `getErrorMessage`). Do not inline `.toLocaleString()`, `.toLocaleDateString()`, `.toLocaleTimeString()`, or ad-hoc `UTC+8` offsets in UI components or server handlers.
  - On **public guest pages**, format room rates, extra-person fees, and booking totals with `useCurrency().formatPrice(phpAmount)` from `#/lib/currency` (while noting PHP as the billing currency when converted), and localize guest UI strings and stay dates through `useI18n()` from `#/lib/i18n` (`en`, `ko`, `ja`). On **admin pages, logs, and database writes**, always use `formatPeso` and raw PHP amounts.
  - Collect guest mobile numbers on both public and admin forms with `<PhoneNumberInput>` (`#/components/common/PhoneNumberInput`) and normalize server-side writes with `normalizePhoneForStorage()` from `#/lib/phone` so PostgreSQL stores digits-only international numbers without `+` (e.g., `639568198715`). Use `phonesMatch()` when comparing user-entered contact numbers against stored guest phones.
  - **Form Validation:** Validate human names (`Full Name`, `First Name`, `Last Name`, `Nationality`, `Visitor Name`), email addresses, country-scoped phone numbers, government IDs, room numbers/rates, stay dates, and free-text bounds via `#/lib/validation` and display inline errors with `<FieldError>` + `getFieldValidationClass()` from `#/components/common/FormFieldError` (with `noValidate` forms on client + matching server-side checks).
- **Constants & Labels:** Put domain constants in `#/lib/constants/`:
  - `auth.ts` — auth/security constants and password validators
  - `chat.ts` — live-chat timing, pagination, rate-limit, and quick-reply presets
  - `cms.ts` — CMS section defaults, brand logos, social links (`DEFAULT_FACEBOOK_URL`, `resolveSafeFacebookUrl`), hero config, About Us layout config serializers, Sanctuary amenities serializers (`parseCmsAmenities`, `serializeCmsAmenities`), and tourist spot serializers
  - `currencies.ts` — supported currencies, fallback rates, and storage keys
  - `labels.ts` — `ADMIN_LABELS`, `REVIEW_RATING_LABELS`, and `*_STATUS_META` badge maps
  - `locales.ts` — supported guest locales (`en`, `ko`, `ja`) and typed `TRANSLATIONS` dictionary
  - `media.ts` — allowed public image, hero video, and booking receipt MIME sets, `MAX_RECEIPT_FILE_BYTES`, `MAX_HERO_VIDEO_BYTES`, hero video duration bounds, and `normalizeMediaMimeType()`
  - `phone-countries.ts` — country calling codes, trunk-zero rules, and national phone length bounds
  - `releases.ts` — official author attribution (`APP_AUTHOR`), versioned release changelog (`APP_RELEASES`, `CURRENT_APP_VERSION`), and `filterReleases()`
  - `rooms.ts` — room/booking/amenity/blocked-date presets (`normalizeAmenitiesList`, `groupAmenitiesByCategory`), extra-guest fee helpers, and `buildOccupiedBookedRanges`
  - `seo.ts` — canonical domain URLs and Open Graph / Twitter metadata builder (`buildPublicSeoHead`)
- **Shared Hooks & Pricing Engine:** Reuse `useDialogA11y` (`#/lib/use-dialog-a11y`) for accessible modal focus-trapping, Escape handling, focus restoration, and body scroll lock; `useUndoHistory` (`#/lib/use-undo-history`) for bounded undo/redo; and `#/lib/pricing` (`toIsoDayString`, `expandIsoDateRange`, `prepareDiscountsForRoom`, `resolveDayPricing`, `MAX_ROOM_RATE_RANGE_DAYS`, `UNAVAILABLE_ROOM_DAY_STATUSES`) for rate/discount resolution and daily override validation.
- **Common Components:** Reuse `#/components/common/` (`StatusBadge`, `EmptyState`, `NotFoundPage`, `StatCard`, `Panel`, `ConfirmModal`, `PasswordChallengeModal`, `PasswordInput`, `PhoneNumberInput`, `ExtraGuestsCounterField`, `AdminDataTable`, `HeroSlideBackdrop`, `SocialIcons`) and `#/components/public/` (`AmenitiesListModal`, `CmsUnavailableSection`, `AboutEditorialContent`) and `#/components/admin/auth/AuthPageShell` (`AuthPageShell`, `PasswordField`) instead of duplicating badge, password eye-toggle, country phone selector, stepper, card, modal, auth shell, or empty-state markup.
- **Verification:** Before finishing changes, pass `pnpm exec tsc --noEmit`, `pnpm lint` (0 errors/warnings), unit tests (`pnpm vitest run`), and `pnpm build`.

## Media & File Storage (Cloudflare R2)

1. **Object keys only:** Store only object keys in PostgreSQL, never image binary data or Base64 data URLs.
2. **Cloudflare R2:** Use Cloudflare R2 for actual file storage and **Presigned URLs** for uploads.
3. **Public CDN URLs:** Use Cloudflare CDN URLs (`WebP` / `AVIF` optimized) for public room and website photos.
4. **Private storage:** Keep booking receipts and private documents in private storage (accessed only via signed URLs).
5. **Thumbnails:** Generate/serve thumbnails for room listing pages.
6. **Explicit relational tables:** Model media with explicit foreign keys:
   - `User -> Media` (profile image)
   - `Room -> RoomMedia -> Media`
   - `Booking -> BookingMedia -> Media`
   - `SiteSection -> BusinessMedia -> Media` (CMS / site media)
7. **Database transactions:** Always use database transactions (`prisma.$transaction`) when creating or updating media relationships.
8. **Safe deletion & cleanup:** Delete R2 files when media records are permanently deleted, but **never delete the actual R2 file before confirming the database operation**. Mark/queue deletions and use a cleanup process or background job to handle failed R2 deletions.
