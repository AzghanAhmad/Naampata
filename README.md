# NAAMPATA

Local business directory: find nearby businesses, contact them, review them, post requests, and for
businesses to list themselves and post offers, events, auctions and business opportunities.

This repository holds the two web frontends. The backend is built separately.

| Folder | What | Local URL |
| --- | --- | --- |
| `frontend-user/` | naampata.com: public website + signed-in web app (consumers and business owners) | http://localhost:3000 |
| `frontend-admin/` | admin.naampata.com: internal staff panel (separate app) | http://localhost:3001 |
| `backend/` | Placeholder. NestJS + PostgreSQL/PostGIS API is built later | — |
| `docs/spec-coverage/` | Notes on how each client specification maps to the code, and what is still open | — |

## Stack

Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · TanStack Query ·
Zustand · React Hook Form + Zod · Lucide icons · Recharts (admin analytics only).

## Run locally

Requires Node.js 20+ (22 recommended).

```bash
# website + web app
cd frontend-user
npm install
cp .env.example .env.local
npm run dev            # http://localhost:3000

# admin panel (second terminal)
cd frontend-admin
npm install
cp .env.example .env.local
npm run dev            # http://localhost:3001
```

`npm run dev` reloads automatically when you save a file. `npm start` serves a fixed production
build and does not. Other scripts in each app: `npm run typecheck`, `npm run lint`, `npm run build`.

## Demo mode

Both apps ship with mock data (`NEXT_PUBLIC_DATA_SOURCE=mock`, the default) so every screen works
without a backend. All demo names, places and phone numbers are fictional.

- **User app:** on `/login` use the "Development preview" buttons for a consumer or a business owner.
  Any email with an 8+ character password works; any 6-digit code except `000000` passes.
- **Admin panel:** every demo account uses password `Naampata-Admin-2026` and authenticator code
  `246810`: `super@`, `moderator@`, `lists@`, `csam@`, `support@`, `operator@naampata.com`.
  See `frontend-admin/README.md` for what each role sees.

These are development-only values that exist only in the mock layer.

## Connecting the real backend

All HTTP goes through one client per app (`src/lib/api-client.ts`) and one service file per domain
(`src/services/*.service.ts`). Each service function shows the method and path it expects, and the
response types are in `src/types/`. To switch from mocks, set in `.env.local`:

```
NEXT_PUBLIC_DATA_SOURCE=api
NEXT_PUBLIC_API_URL=https://api.example.com
```

See `backend/README.md` for what the frontends expect (cookie sessions, CSRF header, cursor
pagination, error shape). Never commit `.env.local` or any secret; only `.env.example` is tracked.

## Project notes

- Search goes through a `SearchProvider` interface. The default uses the NAAMPATA API; a Google
  provider exists behind `NEXT_PUBLIC_SEARCH_PROVIDER=google` (see the `DECISION(spec-conflict)` note
  in `frontend-user/src/lib/providers/google.search-provider.ts`).
- The web app never takes payment; plan and day-pack screens send people to the mobile app.
- Admin permissions are keys, and roles are bundles of keys. Nothing checks a role name.
- Search the code for `TODO(spec)` to find every point waiting on a client document or decision.
- Not built yet: public pages for offers, events, auctions and opportunities (the specs define no
  URLs), real legal text, and anything that needs the live API.

## Confidential material

The client specification documents are confidential and are not part of this repository.
`docs/spec-coverage/` only references rule numbers and short paraphrases. Keep this repository private.
