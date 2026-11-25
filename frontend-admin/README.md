# NAAMPATA Admin Panel (frontend)

Internal, web-only operations panel for NAAMPATA staff. Next.js 15 App Router, React 19, TypeScript (strict), Tailwind v4, TanStack Query, Zustand, react-hook-form + zod, Recharts. English only, never indexed (`robots` metadata, `X-Robots-Tag` header and `public/robots.txt`).

## Run

```bash
npm install
cp .env.example .env.local   # optional; defaults to mock data
npm run dev        # http://localhost:3001
npm run typecheck  # tsc --noEmit
npm run lint
npm run build && npm run start   # production on :3001
```

| Variable | Meaning |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Base URL of the future NestJS admin API. Empty = mocks. |
| `NEXT_PUBLIC_DATA_SOURCE` | `mock` (default) serves in-memory data from `src/services/mock`; `api` calls the API. |

## Demo logins (mock data only)

All accounts use password `Naampata-Admin-2026` and authenticator code `246810`.

| Email | Roles |
| --- | --- |
| `super@naampata.com` | Super Admin (first-created; recovery code `NPTA-7Q4K-M2XD-9WRC`) |
| `moderator@naampata.com` | Content Moderator |
| `lists@naampata.com` | List Manager |
| `csam@naampata.com` | CSAM Reviewer (sees only the CSAM Queue) |
| `support@naampata.com` | Support Agent |
| `affiliates@naampata.com` | Affiliate Manager (affiliate screens, masked CNIC/IBAN; no Mark Paid, CSV or settings) |
| `operator@naampata.com` | Solo operator — all six built-in roles (AP 2.4) |

Five wrong passwords/codes within 15 minutes lock the email for 30 minutes (AP 3.1). The account menu has a **Dev: preview as role** switcher (mock mode only) to see each built-in role's navigation without signing out. Mock state is in memory: a full page reload resets it.

Edge cases wired into the mocks: review item `rv-1004` returns "Already decided by another admin" on first confirm; appeal `ap-2001` was decided by Hira Baig (moderator login cannot decide it); `ap-2003` is the solo-operator case for Ayesha (24-hour cooling, reason hidden, written reason required).

Affiliate demo cases: `p7d2w5n8ce` (two strikes, bank changed 2 days ago, marked rows, open fake-mark appeal), `t4h8y1r6df` (Stopped, Policy breach, open Stop appeal), `j6v3b9m2gh` (Stopped, Joining condition: Ready money survives Removal), `r8f4g2t6no` (link unused 352 of 365 days: lower AFFILIATE_INACTIVE_DAYS in Settings → Affiliates and open the list to see the daily job close it), `e3a6u9i2rs` (big first payout), `y5b1c8v3pq` (watch list, bounced transfer). AFFILIATE_TAX_PERCENT is empty on purpose, so Mark Paid is blocked until it is set. Copyright appeal `ap-2004`; under-18 suspension: see Accounts → state Suspended.

## Architecture

```
src/
  app/                 routes; (panel)/ group wraps every signed-in screen in <AppShell>
  components/ui        design-system primitives (Button, DataTable, Modal, Tabs, …)
  components/layout    sidebar, mobile drawer, top bar, user menu, global search
  components/admin     shared admin pieces (ReasonDialog, QueryBoundary, KeyValues, …)
  components/analytics filter bar, window picker, tiles, charts (Recharts via next/dynamic)
  components/auth      <Can>, <RequirePermission>, <NoAccess>
  components/forms     OtpInput
  features/<feature>/  hooks, components and schemas per feature
  services/*.service   one file per domain; each call is `if (useMocks) mock… else api.get('/admin/…')`
  services/mock        mutable in-memory data so actions visibly change state
  constants            permissions, roles, nav, reasons, reports, analytics sections, geo
  stores               Zustand: session (identity + keys) and UI (sidebar collapsed) only
  types                modular domain types
```

* All server data goes through TanStack Query; no `fetch` outside `lib/api-client.ts`.
* `middleware.ts` redirects to `/login` without the `naampata_admin_session` cookie (the mock sets it on sign-in; the real API will set an HttpOnly cookie).

## Permission system

"Permissions are keys, roles are keyrings" (AP 1.4).

* `constants/permissions.ts` — every key from AP 6.2, grouped, labelled and with its spec reference.
* `constants/roles.ts` — the five built-in keyrings. Super Admin = every key except `VIEW_CSAM`.
* `usePermission(key)`, `useAnyPermission(keys)`, `<Can permission>` and `<RequirePermission>` gate UI. Nothing ever checks a role name.
* `constants/nav.ts` — every sidebar item declares the keys that show it; the first allowed item is the landing page.
* Custom roles never offer `VIEW_CSAM` / `VIEW_CSAM_COUNT`.

## Spec TODOs / decisions

* `DECISION(spec-conflict)`: AP 12.2.1 names Chart.js; Recharts is used per owner request (swap inside `components/analytics/charts`).
* `VIEW_CSAM_COUNT` key: AP 4.1 shows the CSAM count to Super Admin, but AP 6.2 has no row for it.
* Reason lists missing in AP 4.4 for Escalate to CSAM, Dead Links, CSAM Confirm/Clear, account actions other than "Under 18", chat-open reasons, pin move / category correction.
* Rule-Hidden actions are not named in AP 4.2 (Clear and Remove offered).
* Admin notes have no AP 6.2 row (gated on `INVESTIGATE`).
* Settings table seeds a representative subset of Rulebook 7.8 and the per-spec settings lists.
* Legal footer text for news emails is supplied by the lawyer (placeholder).
* Work-email domain for new admins assumed `@naampata.com`.
* `DECISION(spec-conflict)`: the brief lists an admin "Remove" for affiliates; AF 5.1.1 has none (Removed only follows a lost or unanswered Stop), so none is built. Reports about affiliate behaviour (AF 6.8) sit on the Watch list screen because AP 4.19 allows exactly four affiliate screens.
* `TODO(spec)`: no AP 6.2 key for acknowledging alerts or for "Confirm under 18"; fixed reason lists for the affiliate and copyright actions are placeholders.
* Passive report pages (`/reports/[slug]`) show the shared filter bar and wait for their API rows.
* Business-language removal stays unbuilt (BL 11.8 only allows adding).
* Idle (30 min) / 12-hour limits are enforced by the API; the client warns two minutes before.
