# NAAMPATA user-facing API contract (for the Flutter mobile app)

Derived from real code: `backend/src/**/*.controller.ts` + DTOs, `backend/src/main.ts`, `common/*`, and the web client `frontend-user/src/lib/api-client.ts`, `src/services/*.ts`, `src/app/api/auth/[...path]/route.ts`.
Admin/staff endpoints (`@Audience("ADMIN")`, `admin/*`, `@Roles`/`@Permissions`, `auth/admin-auth.controller.ts`, reports list/patch/actions, `settings`, `alerts`, `marketing` campaigns, `roles`, `permissions`, `audit`, `analytics`, `csam`, `system`, `catalog`, `admin-*`) are **excluded on purpose**.

Legend: **REAL** = implemented in backend. **MOCK** = web has a `NO BACKEND YET` / `useMocks=true` / `notAvailable()` branch and no backend route exists. Auth column: `Pub` = no token, `Opt` = token optional (identifies caller if valid, bad token = guest), `User` = Bearer user token required.

---
## 1. Global conventions

| Topic | Fact (source) |
|---|---|
| Base URL | `<host>/api/v1` (`main.ts`: `setGlobalPrefix("api/v1", {exclude:["health"]})`). Health: `GET <host>/health` (no prefix). Web env `NEXT_PUBLIC_API_URL` (client auto-appends `/api/v1`). |
| Swagger | `GET <host>/api/docs` (Bearer scheme). |
| Success envelope | `{ "success": true, "data": <T or null> }`; lists: `{ "success": true, "data": T[], "meta": {page,limit,total,totalPages} }` (`common/interceptors/response.interceptor.ts`). Void results give `data: null`. Backend never sends 204. |
| Error envelope | `{ "success": false, "error": { "statusCode": n, "code": "STRING", "message": "text", "details"?: any }, "path": "...", "timestamp": "ISO" }` (`common/filters/all-exceptions.filter.ts`). |
| Error `code` | Default = Nest HTTP status name (`BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `TOO_MANY_REQUESTS`, `GONE`...) unless the service sets its own (e.g. `NAME_CHANGE_LIMIT`, `COUNTRY_CHANGE_LIMIT`, `GOOGLE_NOT_CONFIGURED`, `APPLE_NOT_CONFIGURED`, `CODE_EXPIRED`). Prisma: P2002 -> 409 `CONFLICT`, P2025 -> 404 `NOT_FOUND`, other DB -> 500 `DATABASE_ERROR`; else 500 `INTERNAL_ERROR`. |
| Validation errors | HTTP 400, `code:"BAD_REQUEST"`, `message:"Validation failed"`, `details: string[]` (class-validator sentences such as `"firstName should not be empty"`; field name = first word; web `fieldErrors()` splits on first space). `ValidationPipe` = `whitelist + forbidNonWhitelisted + transform, enableImplicitConversion:false` -> **unknown body/query properties are rejected with 400**; send only documented fields. Booleans/numbers in query are coerced only where DTO declares it (`unread=true`, `openNow=true|1`, numbers via `@Type`). |
| Pagination | **page/limit**, not cursor: `?page=1&limit=20` (limit 1..100, default 20), optional `sortBy` (whitelisted per endpoint) and `sortOrder=asc|desc` (default desc). Response `meta:{page,limit,total,totalPages}`. Search also returns `meta.facets/didYouMean/corrected`. (`common/dto/pagination.dto.ts`, `common/utils/pagination.ts`) Some non-paged lists return plain arrays (categories, countries, regions, saved, following, preferences, sessions). |
| Dates | ISO-8601 UTC strings. Opening hours: `dayOfWeek` 0..6, `HH:mm` strings, IANA `timeZone`. |
| IDs | UUID strings (malformed -> 400). Public pages also use `slug`. Country = ISO alpha-2 `code`, upper-case. |
| Rate limits | Global ThrottlerGuard `THROTTLE_LIMIT=120` per `THROTTLE_TTL_SECONDS=60` per IP (env defaults). Per-route overrides listed below. Exceeded -> 429 `TOO_MANY_REQUESTS`. `trust proxy 1`. |
| Auth header | `Authorization: Bearer <accessToken>` (JWT, payload `{sub, typ:"user"|"admin", sid}`). `@Audience("USER")` routes give 403 to admin tokens. Default for any route without `@Public/@OptionalAuth` is "token required". |
| Optional headers | `x-viewer-key: <stable random string>` on `GET /search`, `GET /businesses/by-slug/:slug`, `POST /businesses/:id/views` (anonymous viewer attribution; web keeps it in localStorage `naampata.viewerKey`). `User-Agent` is stored on the session. CDN country headers are web-only; native sends `regionHint` in the body. |
| CORS | Irrelevant for native. |
| Static files | Uploaded images served from `<host>/uploads/...` or Cloudinary absolute URLs. |
| Images in payloads | All image fields are URLs (see 3.14). Only `POST /uploads` takes binary. |

---
## 2. Auth architecture (mobile)

### 2.1 Can a native client call `/auth/*` directly? **YES.**
The refresh token is an **opaque 32-byte random string returned in the JSON body** (`TokenPairDto{accessToken, refreshToken, expiresIn}`; `LoginResponseDto` adds `user`, `accountRestored`) and **accepted in the JSON body** of `POST /auth/refresh` (`RefreshDto{refreshToken}`, max 200 chars). The backend sets and reads **no cookie**. The HttpOnly cookie `naampata_rt` (path `/api/auth`, 90 d) and flag cookie `naampata_session` exist **only in the Next.js proxy** `frontend-user/src/app/api/auth/[...path]/route.ts`, which strips `refreshToken` from responses and re-injects it from the cookie on `refresh`, `logout`, `logout-all`. A Flutter client bypasses the proxy: call `<host>/api/v1/auth/*`, keep `refreshToken` in `flutter_secure_storage`, send it in the body. No client id, device header, CSRF token or Origin is required by the backend (the Origin check is in the Next proxy only). No device-info fields exist in DTOs; the session row stores `User-Agent` + IP automatically, so set a readable UA (e.g. `NAAMPATAMobile/1.0 (Android 14)`) for Settings > sessions.

### 2.2 Tokens and lifetimes
* Access token: JWT, `expiresIn` seconds in body, env `JWT_ACCESS_EXPIRES_IN` default `15m` (900 s). Web refreshes 20 s before `exp`.
* Refresh token: opaque, stored hashed, **rotating and single-use**; session lasts 90 days from issue (`USER_SESSION_IDLE_DAYS`), rotation keeps the same `familyId`.
* **Reuse of an already-rotated refresh token revokes the whole family** (`auth/session.service.ts rotate`) = user signed out. Mobile MUST: serialise refresh (one in-flight future), persist the new refresh token before relying on it, and treat a 401 from refresh as "signed out".
* Logout: `POST /auth/logout` (Bearer) ends the current session (taken from the token's `sid`; body `refreshToken` ignored). `POST /auth/logout-all` ends all. `DELETE /users/me/sessions/:id` ends one.
* Password reset ends all sessions; change-password ends other sessions.
* **401 behaviour**: bad/expired/revoked access token -> 401 `UNAUTHORIZED` ("Your session has ended. Sign in again." when the session is gone). Client rule (as web `api-client.ts`): authenticated call 401 -> refresh once -> retry once -> second 401 final. `Opt` routes treat a bad token as guest (no 401).
* Login: 401 invalid credentials (generic), 403 suspended, 429 locked (5 failed logins -> 15 min lock, `USER_MAX_FAILED_LOGINS`/`USER_LOCK_MINUTES`).
* Statuses that may hold a session: `ACTIVE`, `UNVERIFIED`, `RESTRICTED`. `DELETION_PENDING`: signing in within 30 days restores (`accountRestored:true`).

### 2.3 `/auth/*` endpoints
Bodies JSON, responses wrapped in `{success,data}`. **TokenResp** = `{accessToken, refreshToken, expiresIn, user:{id,email,firstName,lastName,displayName,status,emailVerified,roles[],permissions[],businessId?}, accountRestored}`. (After sign-in the web immediately calls `GET /users/me` for the full account; do the same.)

| Method path | Auth | Request body | Response `data` | Notes / errors | Status |
|---|---|---|---|---|---|
| POST `/auth/register` | Pub, 5/min | `email`(email, ≤254, lower-cased), `password`(8–64), `firstName`(1–60), `lastName`(1–60), `marketingOptIn`(bool, **required**), `regionHint?`(≤8 ISO country), `referralCode?`(≤40) | `CodeChallenge {challengeId, maskedEmail, delivery:"SENT"|"DELAYED", sends}` (201) | Account UNVERIFIED until code entered. An existing email returns the same shape (owner gets a notice). | REAL |
| POST `/auth/verify-code` | Pub, 5/min | `challengeId`(≤64), `code`(`^[0-9]{6}$`) | **TokenResp** (signs in) | Code TTL 10 min, 5 tries, resend cooldown 60 s, 5/h, 10/day. 410 `CODE_EXPIRED`, 400 wrong code. | REAL |
| POST `/auth/resend-code` | Pub, 5/min | `{challengeId}` | `CodeChallenge` | | REAL |
| POST `/auth/login` | Pub, 5/min | `email`, `password`(≤200) | **TokenResp** | | REAL |
| POST `/auth/google` | Pub, 5/min | `credential`(Google ID token ≤4000), `regionHint?` | **TokenResp** | 401 bad token; 503 `GOOGLE_NOT_CONFIGURED`. Backend checks `info.aud === GOOGLE_CLIENT_ID` (single id), verified email. | REAL (needs config) |
| POST `/auth/apple` | Pub, 5/min | `identityToken`(≤4000), `firstName?`,`lastName?`(≤60), `regionHint?` | **TokenResp** | 503 `APPLE_NOT_CONFIGURED`. `verifyAppleIdentityToken` requires `aud` to include `APPLE_CLIENT_ID` (web Services ID). | REAL (needs config) |
| POST `/auth/google/link` | User, 5/min | `{credential}` | `{message}` | 409 different email | REAL |
| POST `/auth/refresh` | Pub | `{refreshToken}` | `{accessToken, refreshToken, expiresIn}` | 401 = session ended | REAL |
| POST `/auth/logout` | User | `{refreshToken?}` ignored | `{message}` | | REAL |
| POST `/auth/logout-all` | User | – | `{message}` | | REAL |
| POST `/auth/forgot-password` | Pub, 5/min | `{email}` | `CodeChallenge` (always 200) | | REAL |
| POST `/auth/verify-reset-code` | Pub, 5/min | `{challengeId, code}` | `{resetToken}` | ticket valid 15 min | REAL |
| POST `/auth/reset-password` | Pub, 5/min | `{token(resetToken), newPassword(8–64)}` | `{message}` | 410 expired/used | REAL |
| POST `/auth/change-password` | User | `{currentPassword, newPassword(8–64)}` | `{message}` | 400 wrong current | REAL |
| POST `/auth/verify-email` | Pub | `{token}` (≤200, from emailed link) | `{message}` | 400 invalid/expired. Legacy link path; registration uses the 6-digit code. | REAL |
| POST `/auth/resend-verification` | Pub, 5/min | `{email}` | `{message}` (always 200) | | REAL |

2FA exists **only for admin accounts**. Normal users have none.

### 2.4 Session restore on launch (mirror of web)
refresh token in secure storage? no -> guest. yes -> `POST /auth/refresh` -> persist new pair -> `GET /users/me`. 401/403 -> wipe storage. Network failure -> keep session, show offline (web does not sign out on network errors).

### 2.5 Web-only / MOCK auth flows
`/auth/oauth/*` redirect flow, provider link/consent/pending-join screens, forced password change after leaked-password check, change email + undo-email, remove Google/Apple, delete-account by email code (public `/delete-account`), provider re-auth for delete, safety agreement, `/me/legal/*` consent. All MOCK. Sign-in methods come from `GET /users/me` -> `signInMethods`.

---
## 3. Modules

### 3.1 Account — `/users/me` (`users/users.controller.ts`, `@Audience("USER")`)
| Method path | Request | Response | Notes | Status |
|---|---|---|---|---|
| GET `/users/me` | – | `{id,email,emailVerified,signInMethods:("EMAIL"|"GOOGLE"|"APPLE")[],firstName,lastName,displayName,countryCode,countryChangeAvailableAt,phone,status("UNVERIFIED"|"ACTIVE"|"RESTRICTED"|"SUSPENDED"|"DELETION_PENDING"|"DELETED"),marketingOptIn,lastLoginAt,createdAt,profile:{avatarUrl,bio,timeZone,preferences}|null,roles[],permissions[],business:{id,name,slug,status}|null,businessRole}` | `business` also set for managers/staff | REAL |
| PATCH `/users/me` | optional: `firstName`(1–60), `lastName`(1–60), `countryCode`(2 letters; must exist), `phone`(`^\+?[0-9 ()-]{6,20}$`), `bio`(≤500), `timeZone`(≤60), `avatarUrl`(http/https URL ≤500), `preferences`(object) | updated account | 429 `NAME_CHANGE_LIMIT` (5 changes / 30 days), 429 `COUNTRY_CHANGE_LIMIT` (1 / 24 h; see `countryChangeAvailableAt`). Avatar = upload then PATCH `avatarUrl`. | REAL |
| DELETE `/users/me` | `{password}` | `{message, recoverUntil}` | 401 wrong password; 30-day recovery. Password-less (Google/Apple-only) accounts: **MOCK** (web `notAvailable()`) | REAL (password only) |
| GET `/users/me/activity` | Page | `{history:[…], sessions:[…]}` | | REAL |
| GET `/users/me/sessions` | – | `[{id,userAgent,ipAddress,createdAt,lastUsedAt,current}]` | | REAL |
| DELETE `/users/me/sessions/:id` | – | ok | 404 if not mine | REAL |
| PUT `/users/me/marketing` | `{optIn:boolean}` | `{marketingOptIn}` | | REAL |
| GET `/users/me/notifications/preferences` | – | `[{category,inApp,email}]` | | REAL |
| PATCH `/users/me/notifications/preferences` | `{preferences:[{category,inApp?,email?}]}` (≤20) | updated | 400 if disabling ACCOUNT/SECURITY. Categories: ACCOUNT, SECURITY, REVIEWS, REPORTS, APPEALS, SUPPORT, BUSINESS, LISTINGS, MARKETING, SYSTEM. Web sends `inApp` and `email` together. | REAL |
| GET `/users/me/notifications` | alias of `GET /notifications` | | | REAL |
| GET `/users/me/export`, POST `/users/me/export/email`, GET `/users/export/download` | `users/users-export.controller.ts`; 5/min, download 10/min | file / `{nextAvailableAt}` | one export per 7 days; web uses `api.download` (Bearer) | REAL |
| POST `/marketing/unsubscribe` | `{token}`, Pub, 20/min | ok | emailed unsubscribe link | REAL |
| change email, remove provider, safety agreement, legal consent | – | – | | MOCK |

### 3.2 Categories — `GET /categories` (Pub)
Tree `[{id,parentId,name,slug,sortOrder,children:[…]}]` (web caches 5 min). REAL. "Other" category cards, languages list, amenity options are web constants/MOCK.

### 3.3 Places — `/places` (Pub unless noted)
| Method path | Query | Response | Status |
|---|---|---|---|
| GET `/places/countries` | – | `[{code,name,slug}]` | REAL |
| GET `/places/countries/:code/regions` | `q?` | `[{id,name}]` | REAL |
| GET `/places/countries/:code/cities` | Page + `q`(≤60), `regionId`(uuid), `region`(≤80), `slug`(≤80) | Page of `{id,countryCode,regionId,name,slug,latitude,longitude,radiusKm,timeZone,hidden,region:{id,name}|null}` | REAL |
| GET `/places/nearest` | `lat`,`lng` required | nearest city or `null` (point not stored) | REAL |
| GET `/places/cities/:id` | – (Opt) | city | REAL |
| GET `/places/cities/:id/areas` | Page + `q` | Page of `{id,cityId,name}` | REAL |
| POST `/places/pin-map-loads` | User | `{allowed,used,limit}`; 429 when daily allowance spent | REAL (web gate for its Google-Maps-JS owner pin screen) |

Maps: the backend holds **no** Google Maps key and exposes no maps proxy. Web keys are frontend env (`NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY`). Business payloads carry `location.latitude/longitude/plusCode`; mobile uses its own Maps SDK key.

### 3.4 Search — `/search` (Opt)
| Method path | Query (all optional unless noted) | Response | Status |
|---|---|---|---|
| GET `/search` | Page + `q`(≤100), `categoryId`, `countryCode`(2), `cityId`, `regionId`, `lat`, `lng`, `radiusKm`(1–500, default 25), `priceRange`(comma list or repeated, ≤5, each ≤20), `openNow`, `onlineNow`, `area`(≤60), `amenities`(≤30), `workModes`(≤30), `sellsTo`(≤10) (repeat the param for arrays), `experience`(5 or 10), `includeOtherCities`(default true), `sort`=`relevance`(default)\|`nearest`\|`rating`\|`reviews`\|`newest`\|`fastest` | Page of `{id,slug,publicPath,name,tagline,categoryName,categoryId,area,cityName,countryCode,thumbnailUrl,ratingAverage,ratingCount,responseMinutes,fastResponse,priceRange,openNow,distanceKm,group:"NEARBY"|"ALSO_AVAILABLE"|null,contact?:{phone,whatsapp,email}}`; `meta.facets{priceRange,amenities,workModes,sellsTo:Record<string,number>, experience:{"5","10"}, openNow}`, `meta.didYouMean`, `meta.corrected`. 502 when the engine is down. | REAL |
| GET `/search/suggest` | `q`(2–100, **required**), `countryCode?` | ≤8 `{type:"didYouMean"|"business"|"category"|"product"|"popular",text,query?,categoryId?,slug?}` | REAL |

Recent searches are local on web (localStorage, max 10); keep local. Search by city/home feeds use `/search?sort=rating&limit=N`.

### 3.5 Business public pages — `/businesses`
| Method path | Auth | Notes | Status |
|---|---|---|---|
| GET `/businesses/by-slug/:slug` | Opt (+`x-viewer-key`) | LIVE only, else 404. Fields: `id,slug,publicPath,name,tagline,description,plan("FREE"|"PAID"),category{id,name,slug,parentId},contactEmail,contactPhone,whatsapp,website,languages[],products[],priceRange,yearEstablished,operatingModes[],serviceArea,ratingAverage,ratingCount,responseMinutes,fastResponse,publishedAt,location{countryCode,cityId,cityName,area,street,landmark,latitude,longitude,plusCode},hours[{dayOfWeek,open24h,closed,opensAt,closesAt,timeZone}],media[{id,kind:"LOGO"|"COVER"|"GALLERY",url,alt,sortOrder}]`. Numbers hidden after reports are omitted. Web URL shape `/{country}/{city}/{slug}`; slug may carry a code suffix (use `publicPath`). | REAL |
| GET `/businesses/:id` | Opt | same shape; members/admin get owner view (`status,code,myRole,…`) | REAL |
| POST `/businesses/:id/views` | Opt (+`x-viewer-key`) | fire-and-forget view count | REAL |
| POST `/businesses/:id/phone-reports` | Opt, 10/h | `{numberKey:"PHONE"|"WHATSAPP"|"EXTRA:n", reason:"WRONG_NUMBER"|"NOT_THIS_BUSINESS"|"SPAM_OR_SCAM"|"OTHER", note?(≤300)}` -> `{ok,hidden}` | REAL |
| GET `/engagement/businesses/:id/counts` | Pub | `{saves,followers}` | REAL |
| Business listings (offers/events…) | – | `GET /listings?businessId=` (3.8) | REAL |
| Reviews | – | `GET /reviews?businessId=` (3.7) | REAL |

There is **no FAQ endpoint** and no separate products/photos/hours/contact endpoints: they are fields of the business payload (`products` is a string list). Share counter, block business, "message reviewers": MOCK.

### 3.6 Owner features (website exposes these to normal accounts under `/account/business/*`; treat as a separate scope for mobile)
All need User token; role OWNER/MANAGER/STAFF as noted by service.
| Method path | Request | Response / notes | Status |
|---|---|---|---|
| POST `/businesses` | `name`(1–100), `location{countryCode(2),cityId?,cityName(≤100),area?(≤60),street?(≤200),landmark?(≤100),showStreetPublicly?,latitude?,longitude?,plusCode?(Open Location Code)}` required; optional `tagline`(≤150), `description`(≤2000), `categoryId`, `contactEmail`, `contactPhone`/`whatsapp`(phone regex), `website`(http/s ≤300), `languages`(≤10), `products`(≤25, each 3–50), `priceRange`(≤20), `yearEstablished`(1800–2100), `operatingModes`(≤10), `serviceArea`(object), `hours`(≤28), `media`(≤200), `draft` | 201 business `PENDING` or `DRAFT`; 409 account already has one | REAL |
| GET `/businesses/mine` | – | owner view or `null` | REAL |
| PATCH `/businesses/:id` | partial fields + `location?` | updated (LIVE stays LIVE) | REAL |
| DELETE `/businesses/:id` | `{confirmName}` exact name | soft delete (owner) | REAL |
| POST `/businesses/:id/deactivate`, `/reactivate` | – | | REAL |
| POST `/businesses/:id/plan` | `{plan:"FREE"|"PAID"}` | `{id,plan,changed}`; **no payment/IAP verification** | REAL |
| GET/POST `/businesses/:id/members`; PATCH/DELETE `/businesses/:id/members/:memberId` | add `{email,role:"MANAGER"|"STAFF"}`; patch `{role}` | | REAL |
| POST `/businesses/:id/media`; DELETE `/businesses/:id/media/:mediaId` | `{kind:"LOGO"|"COVER"|"GALLERY",url(http/s ≤2048),alt?(≤150),sortOrder?(0–10000)}` | Free 3 / Paid 200 gallery photos | REAL |
| PUT `/businesses/:id/hours` | `{hours:[{dayOfWeek 0–6,open24h?,closed?,opensAt?,closesAt? (HH:mm),timeZone?}]}` (≤28) | replaces schedule | REAL |
| GET `/businesses/:id/stats?window=7d|30d|all` | – | `{window,views,visitors,saves,shares,contacts,response?{medianMinutes,rate,leads}}` | REAL |
| GET `/businesses/:id/hidden-numbers` | members | `[{numberKey,number,label}]` | REAL |
| GET `/engagement/businesses/:id/followers` | owner | names + dates | REAL |
| GET `/chats/business` | Page + `businessId?`,`tab?` | inbox threads | REAL |
| Request feed: GET `/requests/feed` (Page + `businessId?`, `tab`=NEW\|RESPONDED\|CLOSED\|DISMISSED\|SENT), GET `/requests/feed/unread` -> `{count}`, POST `/requests/feed/seen`, POST `/requests/:id/respond` `{message(1–2000),businessId?}` -> `{threadId}` (20/min), POST `/requests/:id/dismiss`, `/restore` `{businessId?}` | | | REAL |
| Listings CRUD | see 3.8 | | REAL |
| Appeal a suspension | `POST /appeals` (3.13) | | REAL |
| Server-side step drafts, change history, per-post stats, paid albums, "fix & republish", end-early, type/product suggestions, other-category cards | – | web local only | MOCK |

### 3.7 Reviews — `/reviews`
| Method path | Auth | Request | Response | Status |
|---|---|---|---|---|
| GET `/reviews` | Opt | Page + `businessId` or `listingId`, `sort`=`newest`\|`highest`\|`lowest`\|`withPhotos` | Page of `{id,authorId,businessId,listingId,rating,body,status:"CHECKING"|"PUBLISHED"|"REMOVED"|"DELETED",createdAt,editedAt,author{id,displayName},photos[{id,url}],reply{id,body,createdAt,updatedAt}|null,helpfulCount,markedHelpful,business?{id,name,slug},listing?{id,title,slug}}` | REAL |
| GET `/reviews/mine` | User | Page + `status?` | Page of review | REAL |
| GET `/reviews/:id` | Opt | – | review | REAL |
| POST `/reviews` | User | `businessId` or `listingId`; `rating`(int 1–5 required); `body?`(≤2000); `photoUrls?`(≤5 URLs) | review | REAL |
| PATCH `/reviews/:id` | author | `rating?`,`body?`,`photoUrls?` | review | REAL |
| DELETE `/reviews/:id` | author | – | ok | REAL |
| POST `/reviews/:id/helpful` | User | – | toggles helpful | REAL |
| POST `/reviews/:id/report` | User | `{reason:ReportReason, note?(≤500)}` | ok | REAL |
| POST / PATCH `/reviews/:id/reply` | business member | `{body(1–1000)}` | | REAL |

### 3.8 Items = listings (offers / events / auctions / opportunities) — `/listings`
| Method path | Auth | Request | Response | Status |
|---|---|---|---|---|
| GET `/listings` | Pub | Page + `kind`(OFFER\|EVENT\|AUCTION\|OPPORTUNITY), `categoryId`, `businessId`, `countryCode`, `cityId`, `regionId`, `startsFrom`, `startsTo`, `q`(≤100), `sort`=`newest`\|`endingSoon`\|`startsSoon` | Page of `{id,businessId,kind,slug,title,description,status,categoryId,reachLevel,reachPlace,reachCountries[],reachCityOther,visibleFrom,visibleUntil,startsAt,endsAt,daysBought,daysUsed,searchTerms[],details:object|null,createdAt,updatedAt,media[{id,url,alt,sortOrder}],business{id,name,slug,location{countryCode,cityId,cityName,area}}}` (LIVE only publicly) | REAL |
| GET `/listings/:id` | Opt | – | listing | REAL |
| GET `/listings/mine` | User | Page + `kind?`, `status?`(DRAFT\|PENDING\|SCHEDULED\|LIVE\|CANCELLED\|ENDED\|ARCHIVED\|REMOVED\|DELETED) | Page | REAL (owner) |
| POST `/listings` | member | `businessId`, `kind`, `title`(1–80), `description`(1–2000), `draft?`, optional `categoryId`, `reachLevel`(≤30), `reachPlace`(≤100), `reachCountries`(≤250 ISO2), `reachCityOther`, `visibleFrom/Until`, `startsAt/endsAt`, `searchTerms`(≤10 single words ≤30), `images`(≤10 URLs), `details`(object) | listing | REAL (owner) |
| PATCH `/listings/:id` | member | same optional + `submit?:true` | listing | REAL (owner) |
| DELETE `/listings/:id`; POST `/listings/:id/duplicate`; POST `/listings/:id/cancel` | member | – | | REAL (owner) |

Save/unsave: 3.9. Report: `POST /reports`. Item detail also loads `GET /businesses/by-slug/:slug`. MOCK/absent: per-kind filters and counts (categories, reach, delivery, method, reserve, area), venue pin plausibility, nearby areas, day price (payments), contact/share counters, server-built `.ics`.

### 3.9 Saves / follows — `/engagement` (User unless noted)
| Method path | Response |
|---|---|
| GET `/engagement/businesses/:id` | `{saved,following,ownsListing}` |
| PUT / DELETE `/engagement/businesses/:id/save` | save / unsave |
| PUT / DELETE `/engagement/businesses/:id/follow` | follow / unfollow (400 for own business) |
| GET `/engagement/listings/:id` | `{saved}` |
| PUT / DELETE `/engagement/listings/:id/save` | `{saved}` |
| GET `/engagement/saved` | un-paged array of `{id,type:"BUSINESS"|"LISTING",…card fields}` |
| DELETE `/engagement/saved` | clears all saved |
| GET `/engagement/following` | un-paged array of followed businesses |

All REAL. Following a *listing* is MOCK.

### 3.10 Consumer requests — `/requests` (User)
| Method path | Request | Response | Status |
|---|---|---|---|
| POST `/requests` (10/min) | `title`(5–120), `description`(10–2000), `categoryId?`/`categoryIds?`(≤3), `cityId?`/`cityIds?`(≤3), `countryCode?`, `scope?`(LOCAL\|NATIONAL\|INTERNATIONAL), `radiusKm?`(1–500), `budget?`(≤100), `photos?`(≤3 URLs ≤500) | `{id,title,description,categoryId,cityId,countryCode,budget,status:"OPEN"|"CLOSED",createdAt,scope,categoryIds,cityIds,radiusKm,matchedCount,responseCount,expiresAt,photos,editedAt}` | REAL |
| GET `/requests/mine` | Page | Page of the above | REAL |
| PATCH `/requests/:id` (20/min) | same body | request (re-matches) | REAL |
| PATCH `/requests/:id/close` | – | closes (web "delete" also uses this) | REAL |

Businesses' replies arrive as **chat threads** (`GET /chats`); there is no "list responses" endpoint. Hard delete / clear closed: absent (web no-op). Daily post limit message in web mock = 3/day; server enforces its own (429).

### 3.11 Chats — `/chats` (User)
| Method path | Request | Response | Status |
|---|---|---|---|
| POST `/chats` (20/min) | `{businessId, text?(1–1000), imageUrl?}` (text OR imageUrl required) | thread `{id,businessId,businessName,userName,side:"USER"|"BUSINESS",lastMessage,lastMessageAt,unread}` | REAL |
| GET `/chats` | Page | my threads | REAL |
| GET `/chats/business` | Page + `businessId?`,`tab?` | my business's threads | REAL |
| GET `/chats/:id/messages` | Page (web limit 100) | Page of `{id,threadId,text,imageUrl,fromMe,sentAt}` (`imageUrl: string\|null`) | REAL |
| POST `/chats/:id/messages` (20/min) | `{text?(1–1000), imageUrl?}` (text OR imageUrl required) | message | REAL |

`imageUrl` must be a URL returned by `POST /uploads` (multipart field `file`, JPEG/PNG/WebP, max 5 MB, returns `{url}`). A thread's `lastMessage` is `'Photo'` when the last message is a photo without text. No archive, block, typing or receipts (web `noBackend()`).

### 3.12 Notifications — `/notifications` (User)
| Method path | Request | Response |
|---|---|---|
| GET `/notifications` | Page + `unread?=true` | Page of `{id,category,title,body,href|null,read,createdAt}` |
| GET `/notifications/unread-count` | – | `{count}` |
| PATCH `/notifications/:id/read` | – | `{id,read:true}` |
| PATCH `/notifications/read-all` | – | `{updated}` |

REAL. `href` is a **website path** (e.g. `/account/reviews`); map to native routes. Preferences: 3.1. No push/device-token endpoint exists.

### 3.13 Support, reports, appeals
| Method path | Auth | Request | Response | Status |
|---|---|---|---|---|
| POST `/support/tickets` | Opt, 5 per 10 min | `{name(1–100),email,topic(≤60),subject(1–120),message(1–2000)}` | `{ticketNumber,joined}` | REAL |
| GET `/support/tickets` | User | Page + `state?`(OPEN\|ANSWERED\|CLOSED), `topic?`, `search?` | Page of tickets | REAL |
| GET `/support/tickets/:id` | User | – | ticket + messages | REAL |
| POST `/support/tickets/:id/messages` | User | `{body(1–5000), attachmentUrls?(≤5, https only)}` | message | REAL |
| POST `/reports` | Opt, 10/min | `{targetType:BUSINESS\|LISTING\|REVIEW\|USER\|REQUEST\|CHAT, targetId(uuid), reason:FAKE_OR_MISLEADING\|SPAM\|SCAM\|INAPPROPRIATE\|COPYRIGHT\|BANNED_OR_REGULATED\|DEAD_OR_UNSAFE_LINK\|CHILD_SAFETY\|OTHER, note?(≤500)}` | ack | REAL |
| POST `/appeals` | User | `{targetType:BUSINESS\|LISTING\|REVIEW, targetId, text(1–1000), evidenceUrls?(≤5)}` | appeal | REAL |
| GET `/appeals/mine` | User | Page + `status?`,`targetType?` | Page | REAL |
| Copyright complaint form + its code step; appeal via item link | – | – | – | MOCK |

(`PATCH /support/tickets/:id`, GET/PATCH `/reports`, GET `/appeals`, decisions are admin-only: excluded.)

### 3.14 Uploads — `POST /uploads` (User)
`multipart/form-data`, one part named **`file`** (1 file max). JPEG, PNG or WebP only, **max 5 MB** (`MAX_IMAGE_BYTES`); real type sniffed from magic bytes, a sent mime type must still be one of the three. 201 `{url}` (absolute public URL). Errors: 400 "The image is larger than 5 MB." / "Only JPEG, PNG or WebP images can be uploaded." Then pass the URL into `avatarUrl`, review `photoUrls`, request `photos`, listing `images`, business media, ticket `attachmentUrls` (https only). Compress/resize on device first. Note: web's `business.service` only sends already-hosted https URLs for some owner flows; the upload endpoint itself is REAL.

### 3.15 Plans, affiliate, legal
| Item | Status |
|---|---|
| GET `/plans/prices?country=XX` (Pub) -> `{countryCode, price:{currency,monthlyMinor,yearlyMinor,savePercent,savedAt}|null}` | REAL route (web service forced to demo data `useMocks=true`) |
| `/plans/features`, `/me/subscription`, payments, store receipts | **MOCK / NO BACKEND**. Web tells owners to "Buy in the NAAMPATA app" (`NEXT_PUBLIC_APP_STORE_URL`) but **no IAP/receipt endpoint exists**. |
| `/affiliate/*` (settings, me, join, referrals, payouts, bank, leave, appeals) | **MOCK / NO BACKEND** (only admin `/admin/affiliates/*`). Real: `referralCode` field on register. |
| Legal pages, FAQs, About, How it works, cookies | **No API**; static website pages (`frontend-user/src/app/(public)/*`). `/me/legal/*` MOCK. |

---
## 4. Real vs mock summary
MOCK / NO BACKEND in web: OAuth redirect/link/consent flows, change email/undo, remove provider, public delete-by-email, provider re-auth for delete, safety agreement, legal consent, affiliate (all), plans features/subscription/payments, copyright complaint, follow listing, block business, reviewer private messages, share/contact counters, chat images/archive/block, request hard delete/clear closed, business drafts/history/per-post stats/albums/republish, item filter counts, `.ics`, category/amenity/language lists.
Note: some web comments say "NO BACKEND YET" for things that now exist (Google/Apple sign-in, consumer requests, pin-map limit): the **backend controllers are authoritative** and are what this document lists as REAL.

## 5. Real-time mechanisms
No WebSocket gateway, no SSE, no device/FCM/APNs token model or endpoint (grep of `backend/` and `prisma/schema.prisma`). Web polls via TanStack Query:
* chat messages `GET /chats/:id/messages` every **5 s** (`features/chat/conversation.tsx`)
* thread lists every **10 s** (`thread-list.tsx`, `account/(member)/messages/page.tsx`); business inbox/leads every **10 s** (`use-business.ts`)
* business leads unread `GET /requests/feed/unread` every **60 s**
* notification badge `GET /notifications/unread-count` every **60 s** (`POLL_MS`, only when signed in)
Mobile: replicate while foreground, pause in background.

## 6. Backend changes needed for a native client (strict)
There is **no hard blocker for core flows** (auth, search, browse, reviews, saves, requests, chat, notifications, support, uploads, profile). Refresh token is in the body; no cookie/CORS/CSRF/header dependency.
Conditional gaps:
1. **Apple sign-in on iOS native**: backend requires token `aud` == `APPLE_CLIENT_ID` (web Services ID); a native iOS identity token has `aud` = app bundle id and would be rejected. Needed only if Apple sign-in ships (App Store rule 4.8 requires it when Google sign-in is offered). Fix: accept a list of audiences (`apple-token.ts`, `auth.service.ts`).
2. **Google sign-in**: single `GOOGLE_CLIENT_ID` audience check. Works without change if Flutter requests the ID token with `serverClientId` = the web client id; otherwise accept extra client ids.
3. **Push notifications**: no device-token registration endpoint/model and no sender. Polling covers MVP; push would need `POST/DELETE /users/me/devices {token,platform}` + FCM/APNs sending.
4. **Email links** (`verify-email`, reset) point to the website `PUBLIC_SITE_URL`; registration/reset use 6-digit codes which work natively, so no change required.
5. Paid-plan billing, affiliate, password-less account deletion: no endpoints (feature gaps, not blockers).
