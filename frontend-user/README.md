# NAAMPATA — website and web app (`frontend-user`)

One Next.js build for naampata.com: the public website (signed out) and the web app (signed in),
including the business-owner experience. The admin panel is a separate app (`../frontend-admin`).

## Run

```bash
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3000
npm run typecheck
npm run lint
npm run build
```

With `NEXT_PUBLIC_DATA_SOURCE=mock` (the default) every service answers from `src/services/mock`.
On the sign-in page, **Development preview** signs you in as a consumer or as a business owner
(Main Street Bakery, Paid). Any email with an 8+ character password also works; any 6-digit code
except `000000` passes. Searching for `error` shows the search error state.

## Structure

```
src/
  app/
    (public)/          website: home, search, listing + browse pages, /business, static and legal pages
    (auth)/            login, register, verify, forgot-password, reset-password
    account/
      (member)/        consumer account: overview, profile, security, notifications, history,
                       saved, following, messages, requests
      business/        business-owner dashboard (distinct navy shell)
    robots.ts, sitemap.ts, not-found.tsx, error.tsx
  components/ui        design-system primitives (Button, Field, Modal, Drawer, DataTable, Toast…)
  components/layout    header, footer, side nav, page header, breadcrumbs
  components/search    search box with suggestions, place selector
  components/business  listing card, rating, contact buttons, plan table
  components/maps      map-provider (the only Google-aware module), map embed, pin picker
  features/<area>      page sections, forms and hooks per feature
  services/            API layer (one file per domain) + services/mock
  lib/api-client.ts    the only place that performs HTTP
  lib/providers/       SearchProvider interface and implementations
  stores/              Zustand: auth identity, selected place
  types/ schemas/ constants/ config/
```

## Key decisions

- **Account roles.** There is no separate business account (Accounts & Login): an account that owns
  a listing is a `BUSINESS_OWNER`; everything else is a `USER`. `roleOf(user)` derives it.
- **Route protection.** `middleware.ts` redirects any `/account/*` request without a session cookie
  to `/login?returnTo=…`. The account layout re-checks on the client, and the business layout checks
  the role. The API remains the real authority.
- **Public URLs** follow BL 3.15–3.17: listings at `/{country}/{city}/{slug}-{code}`, category browse
  at `/{country}/{city}/{category}` (one dynamic route resolves both). These are server-rendered with
  metadata, canonical URLs, Open Graph and schema.org `LocalBusiness` JSON-LD.
- **Search** goes through `SearchProvider` (`lib/providers`). Default is the NAAMPATA API (OpenSearch),
  per Search S 1.5. A Google provider exists behind `NEXT_PUBLIC_SEARCH_PROVIDER=google` and calls a
  backend proxy, never Google from the browser — see the `DECISION(spec-conflict)` note in
  `google.search-provider.ts`.
- **Maps.** Only Maps Embed (one business, loaded on "Show map"), Maps JavaScript (pin screen only)
  and "Open in Google Maps". No results map on web; no Geocoding/Places/Routes.
- **Payments.** The web never takes payment; plan and day-pack screens show "Buy in the NAAMPATA app".

Search the code for `TODO(spec)` to find every point waiting on a client document or decision.
