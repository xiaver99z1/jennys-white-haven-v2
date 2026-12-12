# Client Design

Aman-inspired editorial calm paired with warm Camotes Island hospitality across all public visitor pages (`/`, `/rooms`, `/rooms/$id`, `/about`, `/explore`, `/gallery`, `/reviews`, `/contact`, `/booking-status`).

## Visual & Editorial Principles

- **Surfaces & Palette:** Warm sand and cream backgrounds (`#FAF8F4`, `#F3EFE7`), crisp white cards (`bg-white`), deep charcoal/stone typography (`text-stone-900`), and warm bronze/amber accents (`amber-800` / `amber-900`) for eyebrows and interactive highlights.
- **Typography:** Editorial serif display headings (`font-serif`) paired with clean, tracked uppercase eyebrows (`tracking-[0.18em]` to `tracking-[0.26em]`) and generous body line-height.
- **Imagery & Performance:** Hero and primary room photos load eagerly (`fetchPriority="high" decoding="async"`), while below-the-fold cards, thumbnails, and gallery grids lazy-load (`loading="lazy" decoding="async"`) via Cloudflare CDN URLs.

## Interactive Public Patterns

- **Navigation, Language, Currency & Socials:** Sticky translucent header with hover-and-keyboard accessible `More` menu (About Us, Photo Gallery, Guest Reviews, Google Map, Contact Us), `LanguageSelector` (`English`, `한국어`, `日本語`), and `CurrencySelector` powered by `Intl.NumberFormat` (no separate header `Reserve` button, keeping the navigation bar unhurried). Whenever a non-PHP currency is active, reservation summaries clearly note that final billing is settled in Philippine Pesos (`PHP`). The footer includes a CMS-validated Facebook page link (`resolveSafeFacebookUrl`).
- **Hero Carousel & Sanctuary Amenities:** `HeroCarouselSection` supports full-bleed photos and muted looping videos (`HeroSlideBackdrop`, respecting `prefers-reduced-motion`) with touch swipe navigation and full mobile height framing. In the Home Sanctuary section, **Included With Every Stay** shows up to 6 signature highlights inline alongside a **See All Amenities** button that opens the categorized, searchable `AmenitiesListModal` (also reused on `/rooms/$id` whenever a room lists more than 8 amenities).
- **Date, Guest & Country Phone Controls:** `StayDateRangePicker` renders a viewport-clamped dual-month calendar popover on desktop and a modal sheet on mobile, visually marking occupied/blocked nights and localizing month/weekday captions. `ExtraGuestsCounterField` stacks Adult and Child steppers cleanly, and `PhoneNumberInput` pairs a country calling-code selector (`PH +63`, `KR +82`, `JP +81`, `GB +44`, etc.) with national mobile digits normalized to digits-only international storage (`639568198715`).
- **Payments, Confirmations & Live Chat (`PublicChatWidget`):** Reservation confirmations send automatic booking emails containing the booking reference and guest contact lookup hint (`sendBookingConfirmationEmail`). Guests can upload bank transfer, GCash, or QR Ph payment receipts privately via `PaymentProofUploadCard` on both the post-booking confirmation step (`/rooms/$id`) and `/booking-status`. Calm bottom-right live chat pill displays staff presence (`Online` vs `Currently Away`), quick inquiry starters, saved visitor threads, and automatic staff app + email alerts.
- **Verified Reviews & Privacy:** Only completed, paid stays can submit reviews via `/booking-status`. `CookieConsentCenter` gates non-essential page-view analytics (`AnalyticsTracker`) until visitor consent is granted.
