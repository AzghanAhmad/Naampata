# Deploying NAAMPATA on Railway

Three services in one Railway project, plus a database:

```
Browser -> frontend-user  (Next.js)  --\
Browser -> frontend-admin (Next.js)  ---+--> backend (NestJS API) --> PostgreSQL
```

Sign-in and refresh requests go through each frontend's own server (`/api/auth/*`), which keeps the refresh token in an
HttpOnly cookie. Every other API call goes from the browser straight to the backend, so the backend must allow both
frontend addresses (CORS).

## 1. Database

Project -> **New** -> **Database** -> **PostgreSQL**. Nothing else to configure. Its `DATABASE_URL=postgresql://postgres:<password>@<host>.railway.internal:5432/railway` is referenced below.

## 2. Backend service

1. **New** -> **GitHub Repo** -> this repository. Name the service `backend`.
2. Settings -> **Root Directory**: `backend`. Railway finds `backend/Dockerfile` and `backend/railway.json`
   (start command `npm run start:railway`, health check `/health`).
3. Settings -> **Networking** -> **Generate Domain**. Note the address, for example `https://backend-production-1234.up.railway.app`.
4. **Variables** (Raw Editor). Generate each secret on your computer with
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` (two different values):

```
NODE_ENV=production
DATABASE_URL=${{Postgres.DATABASE_URL}}
JWT_ACCESS_SECRET=<generated, 32+ characters>
JWT_REFRESH_SECRET=<a different generated value>
# Must contain https://naampata.com (and https://www.naampata.com if used). CORS_ORIGINS is only for browsers; email links use PUBLIC_SITE_URL.
CORS_ORIGINS=https://naampata.com,https://<frontend-admin-domain>
# The one address every email link uses (also set in production by default). Must be the real public site, never *.up.railway.app.
PUBLIC_SITE_URL=https://naampata.com
FRONTEND_USER_URL=https://naampata.com
FRONTEND_ADMIN_URL=https://<frontend-admin-domain>
# Admin sign-in: false = email + password only (testing). Set true before launch.
ADMIN_2FA_REQUIRED=false
LOG_LEVEL=info

# First admin (created once by the seed; the password must be 16+ characters in production)
SEED_ADMIN_EMAIL=admin@test.com
SEED_ADMIN_PASSWORD=Admin1234
SEED_ADMIN_NAME=Test Admin

# Optional sample businesses so testers see a living directory
SEED_DEMO_DATA=true
SEED_DEMO_PASSWORD=<12+ characters, shared with testers>
```

   `${{Postgres.DATABASE_URL}}` assumes the database service is called `Postgres`; use its real name. Do not put
   `PORT` in the variables: Railway sets it.

5. Deploy. In the logs you should see the migration applied, `Seed complete.`, and `NAAMPATA API listening`.
   Open `https://<backend-domain>/health` (expect `"status":"ok"`) and `https://<backend-domain>/api/docs` (Swagger).

### What the deploy inserts

Every deploy runs `prisma migrate deploy` (creates or updates tables) and then the seed. The seed is safe to repeat:
it adds anything missing and never overwrites your data.

- Roles and permissions (Super Admin, Content Moderator, List Manager, Support Agent, Business Owner and so on)
- Business categories (8 groups with sub-categories)
- Countries and cities (United States, Pakistan, United Kingdom; a few cities each)
- Default alert rules
- The Super Admin from `SEED_ADMIN_*` (only if that account does not exist yet)
- With `SEED_DEMO_DATA=true`: three verified demo owners, each with one LIVE business (bakery in Austin, plumber in New
  York, dentist in Lahore). Their emails are `owner.bakery@`, `owner.plumber@`, `owner.dental@` `demo.naampata.example`
  and the password is `SEED_DEMO_PASSWORD`.

Turn `SEED_DEMO_DATA` off (or delete it) for the real launch, and delete the demo accounts from the admin panel.

### Image uploads (photos)

The API accepts images at `POST /api/v1/uploads` (JPEG, PNG or WebP, up to 5 MB, signed-in accounts only), stores them on
disk under `UPLOAD_DIR` and serves them at `/uploads/<random-name>`. **A Railway container's disk is ephemeral**: files
written to it vanish on every deploy or restart, and every photo link would break. So:

1. Backend service -> **Settings** -> **Volumes** -> **New Volume**, mount path `/data`.
2. Add variables:

```
UPLOAD_DIR=/data/uploads
PUBLIC_API_URL=https://<backend-domain>
```

`PUBLIC_API_URL` is the API's public origin; it is put in front of `/uploads/...` in the URL the API returns. A Volume is
attached to one instance, so run a single backend replica while you use it. Storage sits behind the small `FileStorage`
interface (`backend/src/uploads/storage.ts`); to move to S3 or Cloudflare R2 later, add an implementation and switch it in
`uploads.module.ts`, with no change to the web apps.

## 3. Frontends

Deploy the backend first: some public pages fetch data from the API while the frontend is being built. For **each** frontend service: root directory `frontend-user` / `frontend-admin`, generate a domain, then set variables.
`NEXT_PUBLIC_*` values are baked in at build time, so **redeploy after changing them**.

`frontend-user`:
```
NEXT_PUBLIC_API_URL=https://naampata-backend-production.up.railway.app/
NEXT_PUBLIC_DATA_SOURCE=api
NEXT_PUBLIC_SITE_URL=https://<frontend-user-domain>
NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY=          (Maps Embed API key, listing detail map; empty = address + "Open in Google Maps" link)
NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY=             (Maps JavaScript API key, owner pin screen only; empty = OpenStreetMap)
```

Google Maps keys (client-provided, HTTP-referrer restricted to `localhost:3000` and `naampata-user-production.up.railway.app`; values go only in Railway/local env, never in source). Places and Geocoding APIs are OFF and unused; the admin panel has no map and no key.

| Key | Env var | API | Used for |
|---|---|---|---|
| Web app map | `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` | Maps Embed API | read-only map on listing/event/auction detail pages |
| Web app pin screen | `NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY` | Maps JavaScript API | business owner's pin-location screen only |
| Website map | (not used here) | - | separate marketing site naampata.com |

The old `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is still read as a fallback for the JS key only.

`frontend-admin`:
```
NEXT_PUBLIC_API_URL=https://naampata-backend-production.up.railway.app/
NEXT_PUBLIC_DATA_SOURCE=api
```

Optional, both: `API_INTERNAL_URL=http://backend.railway.internal:<backend PORT>/api/v1` makes the server-side sign-in calls use
Railway's private network. Skip it if unsure; the public address works.

Then go back to the backend and make sure `CORS_ORIGINS`, `FRONTEND_USER_URL` and `FRONTEND_ADMIN_URL` hold the real frontend
addresses (no trailing slash), and redeploy the backend.

## 4. First sign-in (admin)

1. Open the admin site, sign in with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.
2. It asks for a new password (12+ characters) and shows a QR code. Scan it with an authenticator app, enter the 6-digit
   code, and save the recovery code it shows once.
3. After that, **delete `SEED_ADMIN_PASSWORD`** from the backend variables.

## 5. Email (Brevo)

Until email is configured the backend only writes emails (verification links, password resets, admin invites) to its **log**,
so nobody receives anything. Railway also blocks SMTP on its smaller plans, so use Brevo's HTTPS API:

1. Create a free Brevo account (300 emails a day).
2. Brevo -> **Senders, Domains & Dedicated IPs** -> **Senders** -> add the address you will send from and click the link Brevo
   emails you. Only a verified address can send. (For real launch, authenticate your whole domain too, so mail does not land in spam.)
3. Brevo -> your name (top right) -> **SMTP & API** -> **API Keys** -> **Generate a new API key**. Copy it (starts with `xkeysib-`).
4. Railway -> backend -> Variables:

```
EMAIL_PROVIDER=brevo
EMAIL_API_KEY=<your new Brevo key, starts with xkeysib->
EMAIL_FROM=NAAMPATA <an address you verified in Brevo>
EMAIL_REPLY_TO=support@naampata.com
```

`EMAIL_REPLY_TO` (default `support@naampata.com`) is set as the reply-to of every outgoing email, so replies never go to the
account that sends the mail. The **From** address must also be moved off any personal account: verify a naampata.com sender in Brevo
(or later Amazon SES, TS 7.1) and set `EMAIL_FROM=NAAMPATA <no-reply@naampata.com>`.

Amazon SES (no SDK, SES v2 over HTTPS): `EMAIL_PROVIDER=ses`, `AWS_REGION=<e.g. eu-west-1>`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
(an IAM user allowed `ses:SendEmail`), and `EMAIL_FROM` on a domain or address verified in SES.

5. Redeploy the backend. The log should say `Email provider: brevo`. Then use **Send again** on the "Verify to post" banner.

If a mail does not arrive, the backend log shows `Sending "..." via brevo failed: brevo answered 400/401...`: 401 means a wrong key,
400 usually means the sender address is not verified. Also check Brevo -> Transactional -> Logs and the spam folder.

## Before launch (checklist)

- `ADMIN_2FA_REQUIRED=true` (it is `false` while the client tests; the backend logs "Admin two-step sign-in is OFF" at every start until you change it).
- `ALLOW_FREE_PLAN_SWITCH=false` and reset test Paid plans (see "Paid plan and the free test switch").
- `PUBLIC_SITE_URL=https://naampata.com`, and `CORS_ORIGINS` lists `https://naampata.com`.
- `EMAIL_FROM=NAAMPATA <no-reply@naampata.com>` on a verified naampata.com sender, `EMAIL_REPLY_TO=support@naampata.com`.
- Real email delivery: Brevo with an authenticated domain, or Amazon SES (production access, not sandbox).

## 6. Quick checks

- User site -> Join -> create an account -> you land signed in; a verification email (or log line) appears.
- Home page search shows the demo businesses (when demo data is on).
- Admin site -> sign in with the code -> dashboard shows real counts.
- If every data call returns 500 `DATABASE_ERROR` while `/health` says ok: the tables do not exist. The backend is running without
  `prisma migrate deploy` (an old deploy, or the start command is not `npm run start:railway`). Redeploy the latest commit.
- If the browser says "No 'Access-Control-Allow-Origin'": `CORS_ORIGINS` on the backend must contain the exact frontend origin
  (`https://name.up.railway.app`, no path, no trailing slash). Check it with
  `curl -i -H "Origin: https://<frontend>" https://<backend>/api/v1/categories` and look for `access-control-allow-origin`.
- If a request goes to `https://<backend>/listings` (no `/api/v1`): `NEXT_PUBLIC_API_URL` is missing the suffix. The apps now add it
  automatically, but the frontend must be rebuilt.
- If sign-in says the service is unavailable: check the frontend variables (`NEXT_PUBLIC_API_URL` must end in `/api/v1`) and
  that the frontend was redeployed after you set them.
- If sign-in or sign-up says "We couldn't reach NAAMPATA" right after the code/password was accepted: the browser could not call
  `GET {NEXT_PUBLIC_API_URL}/users/me`. That is almost always `CORS_ORIGINS` not containing the site's real address (for example after
  moving the site to `https://naampata.com`) or a wrong `NEXT_PUBLIC_API_URL` baked into the frontend build (rebuild after changing it).
- If the browser console shows a CORS error: the frontend address is missing or has a trailing slash in `CORS_ORIGINS`.
- If the first sign-in fails after repeated tries: login is rate limited (about 5 a minute per visitor); wait a minute.

## 7. Not covered yet

Backups (enable Railway database backups), your own domains, Google Maps key, and the features that have no backend yet
(chat, saved, following, requests, affiliate, payments, photo upload). See the project report for the full list.

## 8. Google sign-in

1. Google Cloud Console -> APIs & Services -> **Credentials** -> **Create credentials** -> **OAuth client ID** -> type **Web application**.
   (First time: configure the OAuth consent screen, user type External, add your email as a test user while testing.)
2. **Authorized JavaScript origins**: add `https://<frontend-user-domain>` (and `http://localhost:3000` for local testing). No redirect URI is needed.
3. Copy the **Client ID** (ends in `.apps.googleusercontent.com`; it is not a secret).
4. Railway: backend variable `GOOGLE_CLIENT_ID=<client id>`; frontend-user variable `NEXT_PUBLIC_GOOGLE_CLIENT_ID=<same client id>`. Redeploy both (the frontend must be rebuilt).
5. The Join and Sign in pages then show the Google button. An existing account with the same email is signed in; a new one is created with the email already confirmed.

If the Google button does not appear or says the origin is not allowed: the frontend domain must be listed exactly under Authorized JavaScript origins (changes take a few minutes), and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` must be set at build time. Without it the page shows a disabled "Google sign-in is not set up yet" button.

### Apple sign-in

1. developer.apple.com -> Certificates, Identifiers & Profiles. Create an **App ID** with the *Sign in with Apple* capability, then **Identifiers -> Services IDs** -> new Services ID (for example `com.naampata.web`). This Services ID is the client ID.
2. Edit the Services ID, enable *Sign in with Apple* -> Configure: Primary App ID = the App ID above; **Domains** = `<frontend-user-domain>` (no https://); **Return URLs** = `https://<frontend-user-domain>/` (the popup flow needs one registered HTTPS URL; localhost is not accepted, so test on the deployed domain).
3. Railway: backend `APPLE_CLIENT_ID=<services id>`; frontend-user `NEXT_PUBLIC_APPLE_CLIENT_ID=<same services id>` and `NEXT_PUBLIC_APPLE_REDIRECT_URI=https://<frontend-user-domain>/`. Redeploy both (the frontend must be rebuilt).
4. Apple sends the user's name only on the first sign-in, and may give a private relay email (`...@privaterelay.appleid.com`); both are handled. Without the variables the page shows a disabled "Apple sign-in is not set up yet" button.

## Image storage with Cloudinary (recommended)

Set these on the **backend** service (no Railway Volume is needed). When all three are set, uploads go to Cloudinary and the returned URL is a `https://res.cloudinary.com/...` link:

```
CLOUDINARY_CLOUD_NAME=<cloud name>
CLOUDINARY_API_KEY=<api key>
CLOUDINARY_API_SECRET=<api secret>   # secret: never commit it, never put it on the frontend
CLOUDINARY_FOLDER=naampata           # optional
```

Without them the API falls back to local disk (`UPLOAD_DIR`), which needs a Volume.

## Delete test accounts (maintenance script)

`backend/scripts/delete-users.ts` removes user accounts by email together with their sessions, tokens, codes, notifications, owned businesses, requests, reviews, chat messages, saved items and follows, in one transaction (all or nothing). Audit rows are left intact. It is a dry run unless `--yes` is given.

Run it in the backend service shell (Railway: backend service, "Shell", or `railway run` locally with the production `DATABASE_URL`), from the `backend` folder.

1. Dry run (prints what would be deleted, changes nothing):

```
npm run users:delete -- muhamed.humayun@gmail.com muhamed.humayun.test@gmail.com muhamed.humayun.fake@gmail.com hassan.humayun121@gmail.com
```

2. Check the list, then execute:

```
npm run users:delete -- muhamed.humayun@gmail.com muhamed.humayun.test@gmail.com muhamed.humayun.fake@gmail.com hassan.humayun121@gmail.com --yes
```

Emails that do not exist are reported and skipped. Deleting cannot be undone.

## Paid plan and the free test switch (ALLOW_FREE_PLAN_SWITCH)

A business becomes Paid only from a verified store purchase (Business Listing 11.4). The old test shortcut, `POST /businesses/:id/plan` (the Upgrade button in the business dashboard), sets Paid with no payment. It is controlled by one environment variable on the backend service:

| Value | Meaning |
|---|---|
| `ALLOW_FREE_PLAN_SWITCH=true` | the free switch to Paid works (keep this on the current Railway test environment) |
| `ALLOW_FREE_PLAN_SWITCH=false` | the switch to Paid is refused (`PLAN_REQUIRES_PURCHASE`); going back to Free always works |
| not set | allowed when `NODE_ENV` is not `production`, refused in production |

**Set `ALLOW_FREE_PLAN_SWITCH=false` before launch.** Every business shows its plan source (Store purchase, Test switch or Seed) read-only in the admin panel. No admin screen or endpoint can change a plan.

To put businesses that show Paid without a purchase (for example Syam Cafe, DevXion) back on Free, run in the backend shell. Dry run first; nothing is changed without `--yes`; an audit row is written for each:

```
npm run plans:reset -- "Syam Cafe" "DevXion"
npm run plans:reset -- "Syam Cafe" "DevXion" --yes
```

### Plan source

The admin shows where each Paid plan came from. "Store purchase" is the only real one. "Test switch (set by the owner without a store purchase; not a real purchase)" and "Seed" are test data, and the admin shows the warning "This Paid plan did not come from a store purchase. It must be reset before launch." To clear it, run `npm run plans:reset -- "Business name"` in the backend shell (dry run), then add `--yes` to apply. The business goes back to Free and the change is audited. Also set `ALLOW_FREE_PLAN_SWITCH=false` so it cannot come back.

## Import the full place list (GeoNames)

The place picker (country, then regions and cities, rows like "Gujranwala, Punjab") is fed by the GeoNames files from Rulebook 4.4.2.1:
`countryInfo.txt` (countries), `admin1CodesASCII.txt` (regions), `admin2Codes.txt` (district names) and `cities1000.txt` (cities, about 150,000).
Data from GeoNames (geonames.org), licensed CC BY 4.0, is credited on the public **Credits** page (already in place).

The importer is `backend/scripts/import-geonames.ts`. It is safe to run more than once: rows are matched by GeoNames id, rows that already
exist (seeded or bootstrapped cities) are matched by country + name (+ region) and filled in rather than duplicated, so ids used by businesses stay valid.
It never deletes anything and never changes the name, slug or radius of an existing place. Run the migration `20261207000100_geonames_places` first (`npm run prisma:deploy`; the Railway start command does this).

```bash
cd backend

# Count what would change, write nothing (needs the files already in a folder)
npm run geonames:import -- --dir ./geonames --dry-run

# Files already downloaded into ./geonames (countryInfo.txt, admin1CodesASCII.txt, admin2Codes.txt, cities1000.txt or cities1000.zip)
npm run geonames:import -- --dir ./geonames

# Download from https://download.geonames.org/export/dump/ into a temp folder, then import
npm run geonames:import -- --download

# Download into a folder you choose, then import
npm run geonames:import -- --download --dir ./geonames
```

To load only some countries (faster, smaller), add `--countries` with ISO codes: `npm run geonames:import -- --download --countries PK IN US GB`
(space or comma separated). Run it again later without the option, or with other codes, to add more; existing rows are never duplicated.

The zip is unpacked with `unzip`, `tar` or PowerShell, whichever the machine has; if none work, unzip `cities1000.zip` yourself and re-run.

**On Railway** (runs from your computer against the Railway database; needs the Railway CLI, logged in and linked to the project):

```bash
railway link                      # once, choose the project and the backend service
railway run --service <backend-service-name> npm --prefix backend run geonames:import -- --download
```

`railway run` injects the service variables (including `DATABASE_URL`), so use the database's **public** URL if the internal one does not resolve from your machine.
Alternatively open a one-off shell on the deployed backend (`railway ssh`, or the service's shell in the dashboard) and run `npm run geonames:import -- --download` there.
The first import takes a few minutes (about 150,000 rows in batches of 1,000).

Searching the place list (`GET /places/countries/:code/cities?q=&region=&page=&limit=`) is paged and server-side, so the 150,000 rows are never sent at once.

## Places: GeoNames auto-import and the map button

**GEONAMES_AUTO_IMPORT** (backend). On start, about 20 seconds after the app is listening, a background job loads GeoNames regions and cities for the chosen countries, but only for a country that has no regions yet. Each city gets its region, so the picker reads "Wazirabad, Punjab".

- Unset: the same as `PK` (Pakistan loads by itself, using the full per-country file `PK.zip`, every town).
- `PK,IN,GB`: comma separated ISO codes, one per-country file each. To add a country, add its code and redeploy.
- `ALL`: the worldwide `cities1000.zip` (towns over 1000 people); runs only while fewer than 1000 regions exist.
- `off`: never import.

It is safe to leave on: it takes a Postgres advisory lock (two instances never import together), upserts (re-running changes nothing), logs `GeoNames import ...` lines, and on any failure only logs and tries again on the next start. It needs outbound internet to download.geonames.org and the DB migration `20261207000100_geonames_places` applied. Manual run, with `DATABASE_URL` set: `npm run geonames:import -- --download --countries PK IN` (add `--dry-run` to count only; use `--dir <folder>` for files already downloaded). The same function (`src/places/geonames-import.ts`) is used by both.

**Map (frontend-user).** The business page always shows the address, "Open in Google Maps" and the "Show map" button. With `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` set, a tap loads the keyed Maps Embed API; without it, the keyless Google embed. Both need `https://maps.google.com` and `https://www.google.com` in the CSP `frame-src` (already set in `next.config.ts`). `NEXT_PUBLIC_*` values are baked in at build time: redeploy the frontend after changing it.
