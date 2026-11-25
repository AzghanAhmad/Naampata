# NAAMPATA Backend

REST API for the NAAMPATA website, signed-in web app and admin panel.
NestJS 11 · TypeScript · PostgreSQL · Prisma 6 · JWT (access + rotating refresh) · Swagger.

## Quick start

```bash
cd backend
cp .env.example .env          # then edit: DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, SEED_ADMIN_*
npm install
npx prisma generate
npx prisma migrate dev        # applies prisma/migrations (creates the schema)
npx prisma db seed            # roles, permissions, categories, places, alert rules, dev Super Admin
npm run start:dev             # http://localhost:4000
```

Swagger UI: `http://localhost:4000/api/docs` · Health: `http://localhost:4000/health`.
All API routes live under `/api/v1`.

A local Postgres in Docker:

```bash
docker run -d --name naampata-pg -e POSTGRES_USER=naampata -e POSTGRES_PASSWORD=devpass -e POSTGRES_DB=naampata -p 5432:5432 postgres:16-alpine
# DATABASE_URL=postgresql://naampata:devpass@localhost:5432/naampata
```

## Commands

| Command | Purpose |
| --- | --- |
| `npm run start:dev` | Watch mode |
| `npm run build` / `npm run start:prod` | Compile / run `dist/main.js` |
| `npm run test` | Unit tests (Jest, mocked Prisma) |
| `npm run test:e2e` | End-to-end tests (needs a database) |
| `npx prisma migrate dev` | Create/apply migrations in development |
| `npx prisma migrate deploy` | Apply migrations in production |
| `npx prisma db seed` | Idempotent seed |
| `npx prisma validate` | Validate the schema |

## Environment variables

Validated at start-up (`src/config/validation.ts`); the app refuses to boot on a bad value. Nothing is hard-coded.

| Variable | Notes |
| --- | --- |
| `NODE_ENV`, `PORT`, `LOG_LEVEL` | Runtime |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Required, long random strings, different from each other |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | Token lifetimes |
| `CORS_ORIGINS` | Comma-separated allowed origins |
| `FRONTEND_USER_URL`, `FRONTEND_ADMIN_URL` | Used to build links in emails |
| `THROTTLE_TTL_SECONDS`, `THROTTLE_LIMIT` | Global rate limit (auth routes are stricter) |
| `ADMIN_LOCK_ATTEMPTS`, `ADMIN_LOCK_WINDOW_MINUTES`, `ADMIN_LOCK_MINUTES` | Admin lockout (5 / 15 / 30 by default) |
| `ADMIN_TOTP_ISSUER` | Name shown in authenticator apps |
| `SEARCH_PROVIDER` | `database` (default), `opensearch` or `google` |
| `OPENSEARCH_URL` | For the OpenSearch provider |
| `GOOGLE_API_KEY`, `GOOGLE_SEARCH_ENGINE_ID` | For the Google provider; never logged or returned |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_FROM` | SMTP. With no host, emails are written to the log instead |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | Development Super Admin created by the seed. Skipped when unset |

## Architecture

```
src/
  common/        decorators, guards, filters, interceptors, pagination, permission catalogue
  config/        typed configuration + Joi validation
  prisma/        PrismaService (global)
  audit/ email/ notifications/ health/      shared infrastructure
  auth/ users/                               accounts, sessions, admin sign-in + 2FA
  businesses/ listings/ places/ search/      directory
  reviews/ reports/ appeals/ support/        trust & safety, support
  admin/ roles/ permissions/ analytics/ alerts/ marketing/ settings/   admin panel
  integrations/  Google / OpenSearch clients (isolated, swappable)
prisma/          schema, migrations, seed
```

Request pipeline: Throttler → JWT auth (`@Public()` / `@OptionalAuth()` opt out) → Audience (`@Audience('ADMIN'|'USER')`) → Roles → Permissions → ValidationPipe (whitelist, no unknown fields) → controller → `{ "success": true, "data": … }`.
Lists return `{ success, data: [...], meta: { page, limit, total, totalPages } }`.
Errors return `{ success: false, error: { statusCode, code, message, details? }, path, timestamp }`.

## Authentication and authorization

- **Two separate identity tables**: `User` (public/app) and `AdminUser` (staff). Tokens carry `typ: user|admin`; the audience guard stops one being used on the other's routes.
- **Passwords**: Argon2id. Users 8–64 characters, admins at least 12.
- **Sessions**: short-lived access JWT plus an opaque refresh token stored only as a SHA-256 hash. Refresh rotates the token; reusing a revoked token revokes the whole family. Users: 90-day sliding idle expiry. Admins: 12 h absolute, 30 min idle.
- **Admin sign-in**: email + password + 6-digit TOTP (`otplib`), recovery code for the first Super Admin, 5 failures in 15 minutes lock the account for 30 minutes (configurable). Invites expire after 24 h.
- **RBAC is data-driven**: `Role`, `Permission`, `RolePermission` tables. System roles (`SUPER_ADMIN`, `CONTENT_MODERATOR`, `LIST_MANAGER`, `SUPPORT_AGENT`, `USER`, `BUSINESS_OWNER`, `BUSINESS_MEMBER`) are re-synced by the seed and cannot be edited through the API. Custom admin roles are limited to 20 and can never hold a CSAM permission.
- **Audit log**: every sensitive action (sign-ins, role and permission changes, suspensions, moderation decisions, setting changes) is written in the same transaction as the change. Passwords, tokens and secrets are redacted before storage.

## API summary (`/api/v1`)

| Area | Main routes |
| --- | --- |
| Auth | `POST /auth/register, login, refresh, logout, logout-all, forgot-password, reset-password, change-password, verify-email, resend-verification` · `/auth/admin/login, login/2fa, recovery-login, invite/accept, 2fa/setup, 2fa/confirm, refresh, logout, me` |
| Users | `/users/me` (GET/PATCH/DELETE), `/activity`, `/sessions`, `/marketing`, `/notifications[/preferences]` |
| Notifications | `GET /notifications`, `/unread-count`, `PATCH /read-all`, `PATCH /:id/read` |
| Businesses | `POST /businesses`, `/mine`, `/:id`, `/by-slug/:slug`, members, media, hours, deactivate/reactivate; admin `approve, reject, suspend, restore`; `/categories` |
| Listings | `/listings` (offers, events, auctions, opportunities): CRUD, `/mine`, `duplicate`, `cancel`; admin `remove, restore` |
| Places | `/places/countries`, `/regions`, `/cities`, `/areas` (public read, admin write) |
| Search | `GET /search`, `GET /search/suggest` |
| Reviews | `/reviews` CRUD, `/mine`, `reply`, `helpful`, `report`, admin `moderate` |
| Reports | `POST /reports`, admin `GET /reports`, `PATCH /:id`, `POST /:id/actions` |
| Appeals | `POST /appeals`, `/mine`, admin queue, `POST /:id/decision` |
| Support | `/support/tickets` (guests and users), messages, admin close/assign |
| Marketing | `/marketing/campaigns`, `test`, `preview`, `send`, `pause`, `restart`, `report`, public `unsubscribe` |
| Admin | `/admin/dashboard, users, businesses, listings, reviews, reports, appeals, people, analytics` |
| Roles, alerts, settings, audit | `/roles`, `/permissions`, `/alerts`, `/settings`, `/audit-logs` |

Full request/response schemas are in Swagger.

## Search providers

`SearchController → SearchService → SearchProvider`. The provider is chosen by `SEARCH_PROVIDER` in a factory in `SearchModule`:

- `database` (default): PostgreSQL via Prisma, live businesses only, no paid ranking.
- `opensearch`: reads a `businesses` index that a separate indexing job must build.
- `google`: Programmable Search; keys come from configuration only.

## Notes and known gaps

- Offers/events/auction **requests**, chat, affiliate programme and payments are not in this stage. Listings have no endpoint that takes a PENDING listing live (that belongs to the payment step).
- `twoFactorSecret` is stored unencrypted; add an encryption key before production.
- The database search provider ranks up to 1,000 candidates in memory per query; move to OpenSearch for large catalogues.
- Frontends still use mock data (`NEXT_PUBLIC_DATA_SOURCE=mock`). Their service layers need adapting to these routes.
