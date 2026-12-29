<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# lauks24.lv — project context

A map-first agricultural marketplace for Latvia: businesses get a profile pinned
on the map, and list things for sale or wanted (sludinājumi). Next.js 16 (App
Router, Turbopack), Supabase (Postgres + Auth + Storage + Realtime), hosted on
Vercel, localized with next-intl (`lv` default, `en`).

## Related repo

`izsole-lauks24` (a live cattle-auction app) is a **separate
repo with no GitHub remote** — it deploys straight via `vercel --prod --yes`,
not git push. It shares this project's Supabase project (same Postgres
instance, same `auth.users`). The `auctions`, `lots`, `bids`, and
`bidder_profiles` tables live in this same database.

It currently lives only at `izsole-lauks24.vercel.app` — `izsole.lauks24.lv`
is *not* attached to the Vercel project yet (it returns
DEPLOYMENT_NOT_FOUND). Until it is, the `.lauks24.lv` shared login cookie
doesn't apply and the two sites have separate sessions. Moving it there
means attaching the domain in Vercel *and* adding the hostname to the
Turnstile widget (below).

## Deploy workflow

- This repo (`agromarket-platform`): GitHub-integrated with Vercel — push to
  `origin/main` and Vercel auto-deploys. **Push immediately after every
  commit, no confirmation needed** (standing preference).
- `izsole-lauks24`: no remote, no CI. Deploy with `vercel --prod --yes` from
  that repo's directory, immediately after committing there too.
- CI here (`.github/workflows/ci.yml`): typecheck (`tsc --noEmit`) → unit
  tests (`npm test`) → `npm run build`, on every push/PR to `main`, then an
  `e2e` job (Playwright smoke tests in `e2e/` against the real Supabase, read
  only; its repo secrets are the public Supabase URL/anon key and a test
  account). The tests find live data through the catalog (`e2e/helpers.ts`),
  so a catalog/map design change can break them. The build itself needs no
  secrets — every route in this app renders on
  demand (`ƒ` in the build output, not `○` static), so the Supabase/Resend/
  Turnstile env reads never execute during `next build`.
- `izsole-lauks24` has no CI (no remote to run it on) — a `prebuild` npm
  script runs `vitest run` before `next build`, so a failing test fails the
  Vercel build itself instead.

## Testing

Vitest (`npm test` / `npx vitest run`), tests live beside their source as
`*.test.ts` (e.g. `src/lib/categories.test.ts`). Coverage today is the pure
category-tree logic only — most of the app has none yet. Playwright is
installed but used ad hoc for manual visual verification (screenshot a local
`npm run build && npm run start -- -p 3100` against the design prototypes in
`design_handoff_v2/`), not as an automated suite.

## Domain / DNS / email

- lauks24.lv's DNS is managed in **Vercel Domains**, not an external
  registrar. Canonical site URL (`NEXT_PUBLIC_SITE_URL`) is
  `https://www.lauks24.lv` — the bare apex 308-redirects to `www`, matching
  that canonical.
- `info@lauks24.lv` forwards via **ImprovMX** (MX/SPF records live in Vercel
  DNS) to a personal inbox. Outbound transactional email goes through
  **Resend** (backed by AWS SES).

## Data model essentials

- `categories`: a self-referencing tree, **3–4 levels deep in reality**.
  `src/lib/categories.ts` has the traversal helpers — use
  `flattenCategoryTree` when you need every descendant, never just
  `.children` (that only gets direct children).
- `listings` belongs to a `profiles` row + a `categories` row. `site_settings`
  is a flat key/value table (e.g. logo URL).
- **Pro profiles + shop import** (migration 0050): `profiles.is_pro` is
  admin-set (a paid plan later). `/admin/import` reads a WooCommerce shop's
  public Store API (`src/lib/shop-import.ts`) and creates/updates listings
  matched on `(profile_id, external_source, external_id)`; `external_url`
  drives the "Pirkt e-veikalā" button. Imported listings are `auto_renew`.
  Once a description is edited on lauks24.lv (`description_edited`),
  re-imports leave it alone. Only admins can write `is_pro` / `external_*`
  (triggers in 0050).
- **Listing grouping** (catalog, home "Jaunākie", map list): a seller's listings are put on
  the same shelves as their Pro profile (`groupListingsIntoSections`), and
  any shelf of 3+ becomes one group card linking to
  `/profiles/<slug>?plaukts=<category-slug>` (`src/lib/catalog-units.ts`).
  Grouping is off for searches, attribute filters and leaf categories. Home also caps it at 2
  cards per seller. The catalog paginates by cards (48 per page, `?page=N`).
- **`updated_at`** on listings and profiles (migration 0053) feeds the
  sitemap's `lastmod`. A trigger (`touch_updated_at`) bumps it only when
  something a visitor sees changes: it ignores a list of bookkeeping columns
  (view counters, `expires_at`, `expiry_notified_at`, the `search_*`
  columns...). **Any new counter/bookkeeping column on these tables must be
  added to that ignore list** (a new migration replacing the function), or
  every page view will look like an edit. Changing a listing's photos bumps
  the listing too.
- **`search_*` columns** (migration 0054: `listings.search_title`,
  `search_body`; `profiles.search_name`, `search_place`, `search_body`) are
  lower-cased, accent-free copies made by `public.fold_text()`. They are
  generated columns: never write to them.
- **Location privacy** (migration 0056, `src/lib/location-privacy.ts`): `profiles.location_mode` is `exact` / `approx` / `hidden`. For approx the saved lat/lng is already a ~5 km grid-cell centre and `profiles.address` only the municipality; hidden has no lat/lng. The full address is owner-only in `profile_contacts.street_address`. Listings copy the profile point, so the profile save moves them too: **never write an exact point or street address into a public column for an approx/hidden profile.**
- **Expiry:** a listing expires by `expires_at` passing; nothing sets
  `status = 'expired'`. An expired listing shows a "no longer active" page
  (noindex, similar listings, owner gets a renew link) for
  `INACTIVE_GRACE_DAYS` (60) after expiry, then 404. Removed/pending
  listings and hidden sellers are a straight 404.

## Free vs Pro

`src/lib/plan.ts`. Free profiles may have **4 live listings** (pending, or
active and unexpired); Pro and admins are unlimited. The same cap is a
database trigger (`enforce_free_listing_cap`, migration 0055): change
`FREE_LISTING_CAP` and the SQL constant together. Businesses apply at
`/dashboard/pro`; admins approve at `/admin/pro`, which sets `is_pro`,
`pro_since` and `pro_until` (6 free months). `pro_until` is informational:
Pro never switches off by itself; admins extend or remove it. Only admins
can write `is_pro`/`pro_since`/`pro_until` (trigger). Hiding a listing sets
`hidden_at`; hidden listings never get the public "no longer active" page.

## Search

`src/lib/search.ts` (used by the map and the catalog; tests beside it). A
query is split into words, filler dropped ("pārdodu", "lēti", "ar"...),
Latvian endings stemmed and diacritics folded; **every word must match**.
A word that names a category (by its name, any word form, LV or EN) matches
that category and everything under it -- and then *not* descriptions (or
"liellopi" finds grass seed "for cattle"). Place words match sellers'
address/region. Clear matches (title, category, place) rank before
description-only ones. It reads category names from the database, so new
categories need no code change. Apply it with `applyListingSearch` /
`applyProfileSearch`, never a raw `ilike` on one column.

## SEO rules

- Category pages (`/map/<mode>/<root>[/<sub>]`) are `noindex, follow`
  while they have nothing on them and leave the sitemap; both switch back by
  themselves once something is listed (`src/lib/category-content.ts`).
- Their canonical is always the clean URL: filter, sort, search and
  `?lat=&lng=&zoom=` params never make a separate page.
- The sitemap reads every listing/profile page by page (no row cap).

## Sharp edges hit in production (don't reintroduce these)

- **Double-counting in multi-select category pickers.** When both a category
  and one of its own descendants can be checked at once, only the topmost
  checked node in a branch should count toward a total — an ancestor's count
  already rolls up its checked descendants. See `hasCheckedAncestor` /
  `sumTopmostCheckedCounts` in `categories.ts`, and their tests.
- **A root category can bundle heterogeneous branches.** E.g. Lopkopība
  contains animals *and* several unrelated equipment groups. Don't pick a
  filter panel from the root category id alone — the most specific selected
  subcategory is the real signal (see `effectiveCategoryId` in
  `map-view.tsx`).
- **Querying a not-yet-migrated column fails the whole Supabase query**, not
  just that column. When a new DB column might not exist yet in every
  environment, fetch it in an independent query from the rest, or the
  already-working fields silently break too.
- **Supabase returns at most 1000 rows per request, silently.** A query
  that loads "everything" (the map, the catalog) must page with
  `fetchAllRows` (`src/lib/supabase/fetch-all.ts`) and a stable order, or
  results past row 1000 just vanish. Likewise a `.in("id", ids)` over an
  unbounded id list goes in the URL and breaks at a few thousand ids: use
  `fetchAllByIds` (chunks of 150, paged).
- **The sticky header is taller on desktop pages with the category bar.**
  `CategoryBar` (`src/components/category-bar.tsx`, inside `SiteHeader`, sm
  and up, hidden on `/map`) adds 49px, exposed as `--cat-bar` in
  `globals.css` (0 when absent). Anything sticky or scroll-margined below the
  header must add it: `sm:top-[calc(65px_+_var(--cat-bar))]`. The home page's
  old desktop industry tiles are kept, unused, in
  `src/components/industry-tiles.tsx` in case they come back.
- **React bubbles synthetic events by component tree, not DOM tree.** A
  `createPortal`-ed child's native events (e.g. `wheel`) still reach an
  ancestor's handler in the component tree even though the DOM node lives
  elsewhere (`document.body`). Guard portaled-dropdown event handlers
  accordingly (see `category-filter-bar.tsx`'s wheel handler).
- **A derived timestamp that lives in a column has to be kept in sync by
  every write path that touches it.** `auctions.current_end_at` (izsole-
  lauks24) is the actual countdown target, separate from
  `scheduled_end_at`; an edit that changes the schedule without resyncing
  `current_end_at` leaves a "live" auction showing as ended. See
  `auction-edit-form.tsx`.
- **Supabase captcha protection is on, for both sites.** Every auth call
  that Supabase captcha-gates (sign-up, password sign-in, password reset,
  OTP/magic link) must send a Turnstile token or it's rejected — and
  `resetPasswordForEmail` errors are easy to swallow silently. Use
  `TurnstileWidget` (explicit render; implicit mode never renders on
  client-navigated pages, and a bare `turnstile.reset()` with no widget
  throws and crashes the page). Each domain the forms run on must be in the
  Turnstile widget's hostname list, or the widget fails with error 110200.
  E2E logs in via `e2e/session.ts` (admin-minted session), not the form.

## Colours

Use the colour tokens in `src/app/globals.css` (`bg-brand`, `text-action`,
`border-line`, `text-muted`, ...), never hex values in class names. The site
has **one accent colour, the brand blue** (since 2026-12-14; it used to have
green buttons). Each colour family has one job:

- **brand** (blue): identity and structure: header, footer, dark banners,
  the map panel.
- **action** (the same blue, `#3b5166`): "press here": primary buttons, links,
  active filters, keyboard focus. On a blue surface an action is a white
  button with blue text; focus outlines turn white there. Map pins use the
  lighter `--color-pin`, the selected pin `action-hover`.
- **Buttons** are flat with 6px corners (`rounded-md`): solid `bg-action`
  for the main action, `border-action`/`border-line-strong` outlined for
  secondary ones. Pills (`rounded-full`) are for chips, filters and badges,
  not buttons.
- **accent** (wheat/amber): "Pērk" (wanted) and "Rezervācijai" badges.
- **pro** (coral): the Pro business mark only, via `ProAvatar` / `ProPill`
  (`src/components/pro-avatar.tsx`): a metallic ring around the logo on the
  profile page header only; everywhere else just the PRO pill by the name.
- **verified** (lighter blue-grey, not action): `VerifiedPill`, same pill shape
  as PRO, after the name (never on the logo). The admin shield stays on the
  logo corner. A Pro profile shows only the PRO pill. No looping animation; a glint plays once on the profile page
  and on hover. Pro status comes from `getProProfileIds` (`src/lib/pro.ts`).

The admin panel has its own warm palette and is not tokenized yet.

The design prototypes and specs in `design_handoff_v2/` predate the switch
to one accent colour: their **green** buttons and pins are out of date. Take
layout, spacing and motion from them, colours from the rules above.

**Home hero:** a photo background (`public/hero-desktop.jpg`,
`public/hero-mobile.jpg`, art-directed with `getImageProps` + `<picture>`,
the tractor's number plate blurred). The crops and the phone's pixel
`object-position` are tuned so the tractor clears the copy and search:
re-check the screenshots at 360/390/430 and 1024/1440/1920 px after
changing either. After swapping the photo, request each `srcSet` size once
so Vercel's image cache is warm.

## Tooling notes

- PowerShell `cd`/`Set-Location` does **not** persist across tool calls in
  this harness — it resets to the primary working directory every time. For
  any command that must run in `izsole-lauks24` (or anywhere else), use
  `cmd /c "cd /d <path> && <command>"` as one atomic invocation.
- `design_handoff_v2/` holds the design prototypes (`.dc.html` files) and
  written specs (e.g. `MAP_PANEL_SPEC.md`, `FLUID.md`) — treat these as the
  literal source of truth for pixel values. When a written spec is
  ambiguous, open the actual prototype with Playwright and read its
  `getComputedStyle()`/`getBoundingClientRect()` rather than guessing.
