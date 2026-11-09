# NAAMPATA backend

Placeholder. The backend (NestJS + PostgreSQL/PostGIS, OpenSearch, Valkey, BullMQ) is built separately.

Both frontends already call it through a single API client (`src/lib/api-client.ts`) using REST paths
defined in each app's `src/services/*.service.ts`. Those service files are the working contract:
every function shows the method and path it expects (for example `POST /search`,
`GET /me/listing/stats?window=7d`, `POST /admin/queues/review/:id/decision`). Response shapes are
the TypeScript types in each app's `src/types/`.

Expectations the frontends rely on:

- Sessions are HttpOnly, Secure, SameSite=Lax cookies; state-changing requests carry `X-CSRF-Token`
  read from a `csrf_token` cookie (Technical Stack 6.10).
- CORS allows only naampata.com and admin.naampata.com.
- Lists use keyset pagination: `?cursor=<last id>&limit=` returning `{ items, nextCursor, total? }`.
- Errors return JSON `{ code, message, details? }` with a meaningful HTTP status.
