# NAAMPATA web user app: feature inventory for the Flutter mobile app

Source studied: `frontend-user/src` (Next 15, read-only). Backend cross-checks: `backend/src/**/*.controller.ts`.
API base: `{NEXT_PUBLIC_API_URL}/api/v1`. Envelope: `{ success, data, meta? }`; errors `{ success:false, error:{ statusCode, code, message, details } }`. Lists use `?page=&limit=` and return `meta { page, limit, total, totalPages }`.

Status legend: **REAL** = web calls the live NestJS API. **MOCK** = web serves `services/mock/*` demo data (no backend route used). **PARTIAL** = some calls real, some not. **NO BACKEND** = web shows "not available yet".

> Terminology: in web code a "listing" = a **business**; a business *post* (offer/event/auction/opportunity) is an "item". In the API: business = `/businesses`, post = `/listings` (`kind` = OFFER | EVENT | AUCTION | OPPORTUNITY). Keep the two apart in Dart models.

---
## 0. Headline findings

| Area | Count / state |
|---|---|
| Public route files | 28 (home, search x2, business page/category browse, 4 post indexes + 4 details, ~14 static/legal/support) |
| Auth route files | 12 |
| Member (`/account/(member)`) route files | 15 |
| Owner (`/account/business/*`) route files | 25 (~6,400 lines in `features/business`) |
| Mock-only on web (hard-coded `useMocks = true` or no endpoint) | affiliate programme, legal pending/consent, plan features + subscription, safety agreement, consumer appeal context/send, copyright complaint, business change history, per-post stats, public delete-account, undo-email, FAQ/legal content (static constants), amenity/language option lists |
| Real and mobile-ready | auth (email/password + code), profile, sessions, notification prefs, notifications, saved, following, search + suggest, business detail, reviews, requests (consumer + business feed), chats, support tickets, reports, places/geo, categories, uploads, owner business CRUD, post CRUD |
| Backend has, web does not use yet | `POST /auth/google`, `POST /auth/apple`, `POST /auth/google/link`; `GET/POST /support/tickets*` list/reply (web only creates) |
| Payments | The web never takes payment (Rulebook 2.2.2): plan/day-pack screens say **"Buy in the NAAMPATA app"**. No payment/IAP endpoint exists in the API, so mobile cannot implement purchases with the current backend. |

---
## 1. Route and screen inventory

Web auth model: Bearer access token in memory; refresh token in an HttpOnly cookie owned by Next route `/api/auth/*` (the proxy strips `refreshToken` from the JSON). **Mobile talks to the API directly**: `POST /auth/login`, `/auth/verify-code` and `POST /auth/refresh` return `{ accessToken, refreshToken, expiresIn }`; keep the refresh token in secure storage and send `{ refreshToken }` to `/auth/refresh`. Web refreshes ~20 s before expiry; on 401 it refreshes once and retries once; a refused refresh ends the session. Refresh tokens rotate (reuse kills the session family), so serialise refresh calls. `POST /auth/logout` ends the session.

### 1.1 Public pages (anyone)

| Route | Purpose / data | Actions | Service call(s) | Status |
|---|---|---|---|---|
| `/` Home | Hero "Find local **businesses** near you", search box + place selector, "Trending" chips (bakery, plumber near me, dentist, mobile repair, tutor, car wash, wedding photographer, web design), up to 20 category tiles, 3-step "how it works", promo popup + side tabs | Search, pick place, tap category, browse all | `categoryService.all` = `GET /categories` | REAL. No businesses shown on Home (PRD-02). No IP-based city guess, no location prompt on load |
| `/search`, `/search/[query]` | Results for `q` + place + filters + sort. Card: name, category, area/city, rating + count, price range, hours status, distance, NEARBY / ALSO_AVAILABLE groups, "did you mean", total ("500+" cap) | Filter, sort, load more, widen place | `searchService.search` = `GET /search` (anonymous) | REAL |
| `/{country}/{city}/{slug}-{code}` Business page | Cover, logo, name, tagline, category path, rating + star breakdown, reach badge, truth line, About (rich text), live posts, photos, FAQ, reviews, hours card, details card, location map, 3 similar businesses, saves/followers counts | Call, SMS, WhatsApp, Email, Save, Follow, Share, Report, Chat, Write review, Helpful, Report review, Map | `GET /businesses/by-slug/:slug`; `GET /engagement/businesses/:id/counts`; `GET /listings?businessId=`; `GET /reviews?businessId=`; `GET /search` (related); `POST /businesses/:id/views` (header `x-viewer-key`); viewer state `GET /engagement/businesses/:id` | REAL (block business and share counter: NO BACKEND) |
| `/{country}/{city}/{category}` | Category browse for a city (same dynamic route as business page). Empty state lists up to 6 nearby cities | Open business / nearby city | `GET /search?categoryId&countryCode&cityId&includeOtherCities=false&limit=100` | REAL |
| `/offers`, `/events`, `/opportunities` (+ `[id]`) | Browse + detail of business posts. Per-kind filters (categories, reach CITY/REGIONAL/NATIONAL/ALL, delivery IN_PERSON/WE_COME_TO_YOU/ONLINE, when TODAY/TOMORROW/WEEK/DATE, startingSoon, activeNow, endingSoon, area, entry, opportunity type + dynamic fields, noInvestment, negotiableOnly) and sorts (5.6) | Open, save, report, add event to calendar (.ics built client-side), contact business | `itemService.browseItems` = `GET /listings?kind&q&place&sort&page&limit` (+ when range); detail `GET /listings/:id` | PARTIAL. API honours only text, place (city/country), start window, sort. Other filters, per-filter counts, contact/share counters are NO BACKEND; web applies radius and "Nearest" client-side per loaded page using the venue pin |
| `/auctions` (+ `[id]`) | Same for auctions: bidding method, reserve, starting price, start/end, **external bidding link** | Open link (never tracked), add to calendar | `GET /listings?kind=AUCTION` | PARTIAL as above. **No bid, deposit or payment anywhere (AU 1.2)**; show "NAAMPATA is not the auctioneer" line |
| `/business` | Marketing page "For businesses": Free vs Paid table with store-copy prices, "Buy in the NAAMPATA app" | List my business CTA | `GET /plans/prices?countryCode` (real); features table MOCK | PARTIAL |
| `/about`, `/how-it-works`, `/credits` | Static copy | none | none | STATIC |
| `/faqs` | FAQ browser: search box + section tabs + accordion | search, expand | static data | STATIC |
| `/contact` | Contact form + support details (`support@naampata.com`, `+92 321 1116966`, "Ghakhar, Wazirabad / Punjab, Pakistan") | Submit ticket | `POST /support/tickets` | REAL |
| `/terms`, `/privacy`, `/cookies`, `/content-policy`, `/copyright`, `/business-terms`, `/affiliate-policy` | Legal docs; wording in `constants/legal.ts` (version `0.1-draft`, changedOn 2026-11-01, lawyer text pending). `/copyright` also has a **copyright complaint form** (name, email, link, what was copied <=2000, good-faith tick-box + email code) | Read; submit complaint | docs static; complaint `supportService.copyright/confirmCopyright` | Docs STATIC; complaint **MOCK / NO BACKEND**. `/refunds`, `/dpa` are redirects |
| `/affiliate` | Earn-with-NAAMPATA marketing | Join | `affiliateService` | MOCK |
| `/delete-account` | Public deletion by email code | email, code, confirm | `authService.publicDeletionStart/Confirm` | MOCK / NO BACKEND (signed-in deletion is real) |
| `/unsubscribe?token=` | One-click marketing opt-out from an email link | Confirm | `POST /marketing/unsubscribe {token}` (anonymous) | REAL |
| `/r/[code]`, robots, sitemap, OG images, 404, error | Referral redirect, SEO | none | none | WEB ONLY |

### 1.2 Auth screens (anonymous)

Limits (`constants/auth.ts` `AL`): email <=254, name <=50 (first and last), password 8-64, code 6 digits, expiry 10 min, 5 tries, resend every 60 s, 5 codes/hour/email, 10/day, lock after 5 failed logins in 15 min then 30 min, session idle 90 days.

| Route | Purpose | Fields + validation + exact copy | Service = endpoint | Status |
|---|---|---|---|---|
| `/login` | Email + password sign in; "Please sign in" banner when a session ended; "New here?" link | email (valid, <=254), password (<=64). Wrong creds: **"Wrong email or password"**; locked: "Too many attempts. Try again in 30 minutes, or reset your password."; 429: "Too many attempts. Try again later." | `POST /auth/login` then `GET /users/me` | REAL |
| `/register` | Create account ("Join") | email, firstName*, lastName* (1-50), password (8-64, not too common, not equal to email), checkbox **"Email me news and offers from NAAMPATA."**, line "By joining you confirm you are 18 or over and agree to the Terms of Service and Privacy Policy."; button **"Agree and join"**. Errors: "Enter a valid email", "This email service is not allowed", "Enter your first name", "Enter your last name", "Use at least 8 characters", "This password is too common", "Your password can't be your email" | `POST /auth/register` returns a code challenge `{challengeId,...}`; same answer for an existing email | REAL |
| `/verify` (code screen) | 6-digit code (join, etc.) | "We sent a code to {masked}"; **Resend code** (60 s), **Change email**; after 3 sends "Check spam, or try another email"; errors "That code isn't right. Check it and try again." / "This code has expired. Tap Resend code." / "Too many wrong tries. Tap Resend code for a new one." | `POST /auth/verify-code {challengeId, code}` returns tokens (signs in); `POST /auth/resend-code {challengeId}` | REAL |
| `/verify-email?token=` | Email-link verification | token | `POST /auth/verify-email`; `POST /auth/resend-verification {email}` | REAL (account can sign in while UNVERIFIED; banner "Verify to post") |
| `/forgot-password` | Reset code; always neutral: "If an account exists, a code has been sent." | email | `POST /auth/forgot-password`, `POST /auth/verify-reset-code {challengeId, code}` returns `{resetToken}` | REAL |
| `/reset-password` | New password | new + confirm ("The two passwords don't match."), same password rules | `POST /auth/reset-password {token, newPassword}` (ends all sessions) | REAL |
| `/join/consent`, `/link-account`, `/password-required`, `/provider-callback` | Google/Apple join, link, forced password | | `authService.providerResult` etc. | NO BACKEND on web. Backend exposes `POST /auth/google {credential}`, `/auth/apple {identityToken, firstName?, lastName?}`, `/auth/google/link`; native sign-in could use them (needs client-ID setup) |
| `/recover` | Deletion-window recovery | | API cancels deletion on next sign-in | N/A |
| `/undo-email` | Undo email change (7 days) | | none | NO BACKEND |

Account `status`: UNVERIFIED, ACTIVE, RESTRICTED (7-day), SUSPENDED, DELETION_PENDING (30-day recovery). `AccountStateBanner` shows state text; unverified/restricted users cannot post, review or message.

### 1.3 Member area (`/account/*`)

| Route | Purpose / data | Actions + forms | Service = endpoint | Status |
|---|---|---|---|---|
| `/account` | "Hello, {firstName}": unread chats, saved count, following count, requests; verify-email notice; List My Business / Open dashboard CTA | links | chats, saved, following, requests calls below | REAL |
| `/account/profile` | Cards: **Name** (first+last <=50; "up to 5 times in 30 days"; lock text "You can change your name again on {date}."; public as first name + last initial), **Email** (change: password + code), **Country** (once per 24 h, confirm dialog, time zone = country capital), **Phone** (optional, E.164, never public, remove confirm), **Verify email** card. Subtitle: "Nobody can search for or view a profile of you." | save each card | `PATCH /users/me {firstName,lastName}`, `{countryCode}`, `{phone}` | Name/Country/Phone REAL. **Email change NO BACKEND** |
| `/account/security` | **Password** (current + new; "8-64 characters. Changing it signs out your other devices."; Google/Apple-only accounts see no-password text), **Sign-in methods** (EMAIL/GOOGLE/APPLE, add/remove; "Add another way to sign in first." if last), **Where you're signed in** (device, IP, last used, current badge, APP/WEB, end one, end all others; "ends after 90 days without use") | change password, end sessions | `POST /auth/change-password {currentPassword,newPassword}`, `GET /users/me/sessions`, `DELETE /users/me/sessions/:id` | Password + sessions REAL; remove/link method NO BACKEND |
| `/account/settings` | Hub: Account (Notifications, Where you're signed in, History), About (Credits & Attributions, legal pages, FAQs & feedback), **Your data** card | | | REAL hub |
| Settings > Your data | **Export**: save now or email a link (one emailed link per 7 days). **Delete account**: password re-entry, signed out everywhere, 30-day recovery by signing in | | `POST /users/me/export/email` returns `{nextAvailableAt}`; file download; `DELETE /users/me {password}` returns `{message, recoverUntil}` | REAL. Web download calls `/users/me/export`, backend exposes `GET /users/export/download` (verify). Provider-only accounts cannot delete (NO BACKEND re-auth) |
| `/account/notifications` | **Preferences**: one switch per category (ACCOUNT and SECURITY locked on: "Messages about your account, payments, security and your own content can't be turned off."; REVIEWS, REPORTS, APPEALS, SUPPORT, BUSINESS, LISTINGS, SYSTEM = "Announcements"), marketing switch "News and offers from NAAMPATA (email)"; **Recent** list (20) + Mark all read | toggles, mark read | `GET/PATCH /users/me/notifications/preferences {preferences:[{category,inApp,email}]}`, `PUT /users/me/marketing {optIn}`, `GET /notifications?page&limit&unread`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | REAL. Header bell shows unread. Notification `href` is a web path; map to mobile routes |
| `/account/saved` | Saved businesses and posts, per-row remove, **Clear all** (confirm "Clear your saved list?"). Empty: "Nothing saved yet" / "Tap Save on a business or offer to keep it here." | unsave, clear | `GET /engagement/saved` (type BUSINESS or LISTING), `DELETE /engagement/(businesses|listings)/:id/save`, `DELETE /engagement/saved` | REAL |
| `/account/following` | "You'll hear about new offers, events and auctions from these businesses. They can see that you follow them." Unfollow confirm. Empty: "You're not following anyone yet" | unfollow | `GET /engagement/following`, `DELETE /engagement/businesses/:id/follow` | REAL |
| `/account/history` | "A record of changes to your account. It can't be edited or cleared." Chips ALL / CHANGES / others, 50 per page. Empty "Nothing here yet." Error "Couldn't load your history. Try again." | filter, load more | `GET /users/me/activity?page&limit=50` (filter is client-side) | REAL |
| `/account/messages` | Thread list (all/unread/archived; polled every 10 s) + conversation. Text <=2000. Rows combine chats I started (`/chats`) and chats customers started with my business (`/chats/business`). First-chat safety acknowledgement. Read-only line "This chat is read-only." (same for every cause) | send text; start chat from business page or request response | `GET /chats`, `GET /chats/business`, `GET /chats/:id/messages`, `POST /chats {businessId,text}`, `POST /chats/:id/messages {text}` | PARTIAL. Archive, block, report chat, message a reviewer, chat images: NO BACKEND; safety ack MOCK; no websocket (poll) |
| `/account/reviews` | My reviews with state tabs; state badge incl. CHECKING; edit window **24 h** after publication; delete; **Add review** modal (a business or a post) | create, edit, delete | `GET /reviews/mine`, `POST /reviews {businessId|listingId, rating, body, photoUrls}`, `PATCH /reviews/:id {rating, body}`, `DELETE /reviews/:id` | REAL. Photos upload first through `POST /uploads` (multipart, returns `{url}`); a failed upload drops that photo only ("Your review was posted, but some photos could not be uploaded.") |
| `/account/requests` | My consumer **Requests**. Tabs Active / Closed. Card: title, categories, reach badge (Local/National/Worldwide), location line, "Expires in ...", "N business(es) responded", state badge (Checking..., Live, Closed, Expired, Removed; flags Under review / Hidden - under review). Actions: Edit, Mark as solved (review prompt if it had responses), Delete (= close), Repost, Clear closed (no-op) | | `GET /requests/mine`, `PATCH /requests/:id/close` | REAL |
| `/account/requests/new`, `/[id]/edit` | Request form (limits in 2.2) | create / edit / repost (`?from=`) | `POST /requests`, `PATCH /requests/:id` | REAL |
| `/account/appeals/new?item=` | Appeal a moderation decision: decision context, text <=1000; copyright appeal adds address <=200, phone, good-faith tick-box, "details are sent to the person who complained" | send | `supportService.appealContext/sendAppeal` | **MOCK** for consumer item links. Backend `POST /appeals {targetType,targetId,text}` exists and owners use it for business/post appeals |
| `/account/affiliate` | Referral link, totals, referrals, payouts, bank (IBAN), leave | | `affiliateService` | **MOCK / NO BACKEND** |
| Safety agreement modal ("Safety checks", version `2026-11-a`) | Shown before first chat | agree | `userService.safetyAgreement/agreeSafety` | MOCK |
| Legal change notice / read-only mode | Banner "Read-only mode ... until you accept the updated {Terms}" | Review and accept | `/me/legal/pending`, `/me/legal/consent` | MOCK |

Cross-cutting: place dialog, search box with suggestions, report dialog (reasons + note <=500), cookie consent (web only), site status banner (`NEXT_PUBLIC_STATUS_MESSAGE`), floating promos.

### 1.4 Support tickets
Web only creates tickets (`POST /support/tickets` returns `{ticketNumber, joined}`; a second message from the same email joins the open ticket). Fields: name (<=100), email, topic, subject <=120, message <=2000. Topics fallback: My account, My listing, Payments, Report a problem, Feedback, Something else (API rejects unknown with 400). Signed-in users get the account attached from the session. Real endpoints with no web screen: `GET /support/tickets?state&page&limit`, `GET /support/tickets/:id`, `POST /support/tickets/:id/messages {body}`. A mobile "My tickets" screen is therefore possible.

### 1.5 Reports
`POST /reports {targetType: BUSINESS|LISTING, targetId, reason, note<=500}`; reviews use `POST /reviews/:id/report {reason, note}`. Reasons = 5 shared reasons (Rulebook 3.8.12) plus BL 8.9 extras for businesses. The reporter is told only that it was received.

---
## 2. Forms and limits (`constants/limits.ts`, `constants/auth.ts`)

**2.1 Review:** rating 1-5 required; text <=2000 optional; photos <=5; owner reply <=1000. Cannot review a business you own. Helpful: one vote per account, not on own business, guests cannot vote, tap again removes (`POST /reviews/:id/helpful` returns `{helpful, helpfulCount}`). Offline: "You need internet to post a review." (never queued). Held reviews show **"Checking..."**. Report: reason + note <=500. Sorts: newest, highest, lowest, photos (`withPhotos`); page size 10. Edit window 24 h (`POLICY.REVIEW_EDIT_HOURS`; API enforces). Removed reviews not editable.

**2.2 Request:** title 5-80, description 20-500, budget <=100 (free text, e.g. "50-80 USD"), photos <=3, categories 1-3, cities <=3 (required for local scope: "Tell us where you need it."), radius 1-50 km (default 10). **No links** in title/description ("Requests can't contain links."; regex `https?://` or `www.`). Life 7 days (use `expiresAt`). Messages: "Please give your request a short title - at least 5 characters.", "Please add a little more detail - at least 20 characters.", "Select 1 to 3 categories.", "You can choose up to 3 cities.". API scope LOCAL / NATIONAL / INTERNATIONAL maps to Local / National / Worldwide.

**2.3 Chat:** text <=2000 (images <=5 in the spec but not supported by the API). **2.4** Contact subject 120 / message 2000; copyright "what" 2000; appeal text 1000, address 200. **2.5** Search query <=100.

**2.6 Phone:** stored E.164 `^\+[1-9]\d{6,14}$`; building from country + national drops a leading 0; picker has 45 countries (PK default).

**2.7 Owner limits:** business name 100, tagline 150, description 20-2000, area 60, street 200, landmark 100, contact person 100, other category 3-50, product 3-50 chars each (5 free / 25 paid), photos (3 free / 200 paid), links (1 free / 10 paid), FAQs 10, extra phones 5, extra categories 3, phone label 60, link label 60, language 40; FAQ question 200 / answer 1000; album name 3-40; year established >= 1800; photo batch 20, max 15 MB, min 250 px, types jpeg/png/heic/heif/webp; item title 80, description 2000, images 10, search terms 10 x 30 chars; opportunity open max 180 days; pin min zoom 16.

---
## 3. Business-OWNER area (`/account/business/*`)

Any signed-in user can list a business (menu shows **"List My Business"**; once they own one the role is `BUSINESS_OWNER` and the header shows **Dashboard**). `GET /businesses/mine` returns the owned business or null. There is no separate business account. Team roles exist (`/businesses/:id/members`).

| Route(s) | What it is | Endpoints | Status | Size |
|---|---|---|---|---|
| `/new` | **Create-listing wizard**: 8 steps (7 when no physical location): Business name & tagline, Where does your business operate?, Category, Business address, Map pin, Service area, Contact details, Legal consent. All required, no Skip; draft kept per browser until created; optional questions after publish | `POST /businesses` | REAL create; server drafts and stored consent version NO BACKEND | L |
| `/dashboard` (`/account/business` redirects here) | Overview: state badge, profile strength, totals (views, saves, shares, contacts) by window | `GET /businesses/:id/stats?window` | REAL (shares/contacts NO BACKEND) | M |
| `/listing`, `/listing/edit` | Read view + **editor** with section tabs: basics, category, location/address, pin, service area, contact, hours, content (about, products, FAQs, links, languages, amenities), photos | `PATCH /businesses/:id`, `PUT /businesses/:id/hours`, `POST/DELETE /businesses/:id/media`, `POST /uploads`, `GET /listings/:id` | REAL (paid albums, pin plausibility, typed-type checks, product/area suggestions, "Other" category cards: NO BACKEND) | XL |
| `/offers`, `/offers/new`, `/offers/[id]`, `/offers/[id]/edit`; same for `/events/*`; `/items/*` (auctions + opportunities) | Post management: list by state, create (draft/submit), edit, duplicate, cancel, delete, appeal; kind fields (offer dates/discount, event venue/start/end, auction method/link/reserve/starting price, opportunity type/investment/negotiable), reach (city/regional/national), venue pin, <=10 images, <=10 search terms | `POST /listings {businessId, kind, draft?}`, `PATCH /listings/:id` (`submit:true`), `POST /listings/:id/duplicate`, `POST /listings/:id/cancel`, `DELETE /listings/:id`, `GET /listings/mine?kind`, `POST /appeals {targetType:LISTING}` | REAL CRUD; "fix and republish", "end live post early", per-post stats, day-pack price/payment NO BACKEND | XL |
| `/requests` | **Requests feed** (consumer needs delivered to the business), tabs, unread badge on nav, respond (starts chat), dismiss/restore | `GET /requests/feed?tab`, `/requests/feed/unread`, `POST /requests/feed/seen`, `POST /requests/:id/respond {message}`, `/dismiss`, `/restore` | REAL (report/block poster/clear: NO BACKEND) | M |
| `/reviews` | Reviews of my business; reply one per review, editable, <=1000 | `GET /reviews?businessId`, `POST/PATCH /reviews/:id/reply {body}` | REAL | S |
| `/inbox` | Chats customers started with my business | `GET /chats/business` + chat message endpoints | REAL | S |
| `/analytics` | Views/saves/shares/contacts + response stats (median minutes, rate, leads) | `GET /businesses/:id/stats?window` | PARTIAL | S |
| `/followers` | Who follows (never savers) | `GET /engagement/businesses/:id/followers` | REAL | S |
| `/plan` | Free vs Paid, subscription, features; **no payment on web** | `GET /plans/prices`, `POST /businesses/:id/plan {plan}`; features/subscription MOCK | PARTIAL | S |
| `/settings` | Deactivate/reactivate, delete (type business name), **team** (invite email + role, change, remove), phone reports, hidden numbers | `POST /businesses/:id/(de|re)activate`, `DELETE /businesses/:id {confirmName}`, `/businesses/:id/members`, `POST /businesses/:id/phone-reports`, `GET /businesses/:id/hidden-numbers` | REAL | M |
| `/history` | Owner-visible change history | none | NO BACKEND | S |

Totals: ~25 routes. Suggested phases: **v1 consumer only; v2 owner read + reply + requests feed + inbox + dashboard + followers; v3 post management + settings + plan view; v4 create wizard + full editor + photos + pin map.**

---
## 4. Navigation and information architecture

**Header (web):** logo (home), search box + place selector (hidden on Home), main nav: Offers, Events, Auctions, Opportunities, For businesses. Right: signed out = **Sign in** + **Join**; signed in = **Dashboard** (owners only) + notifications bell with unread badge + user menu. Small-screen drawer ("Menu"): Home, Offers, Events, Auctions, Opportunities, For businesses, How it works, About, Contact us, Sign in.

**User menu:** name + masked email (to /account), Profile, Messages, Saved, Business dashboard or List My Business, Settings, **Sign out**.

**Member side nav:** Overview, Profile, Security, Settings, Saved, Following, History, Messages, Notifications, My reviews, Requests, Earn with NAAMPATA. **Owner side nav (navy):** Overview, Listing, Offers, Events, Auctions & more, Requests (badge), Reviews, Inbox, Analytics, Followers; then Plan, Settings, History.

**Footer:** Discover (Restaurants, Health & Wellness, Education, Automotive, Offers, Events, Auctions, Business opportunities); For businesses (Sign Up, Business Login, Forgot Password); Company (About Us, How it works, For businesses, FAQs, Contact, Earn with NAAMPATA); contact block; legal links + Refunds + Customer data + Credits + Cookie settings; "(c) 2026 NAAMPATA (SMC-PRIVATE) LIMITED. All rights reserved."

**Suggested mobile bottom navigation (existing features only):**
1. **Home**: search, place, trending, category tiles.
2. **Explore**: Offers / Events / Auctions / Opportunities as tabs (web has them as top-nav items).
3. **Requests**: my requests + post a request (web has it only in the account area; promoting it is a layout choice).
4. **Messages**: chats with unread badge.
5. **Account**: profile, saved, following, my reviews, notifications, security, settings, history, contact/support, About/FAQs/legal, sign out; later "List My Business" / owner dashboard.
Bell lives in the app bar. Guests see Home, Explore, Account (sign in/join); Requests and Messages prompt sign-in (web redirects to `/login?returnTo=`).

---
## 5. Business rules the mobile app must respect

**5.1 Phone display** (`lib/phone.ts formatPhoneDisplay`): keep E.164 for `tel:`; display NANP (+1, 10 digits) as `+1 512-555-0101`, every other country in international format (`+92 42 35550103`). A number without `+` is read with the listing's country. Unreadable values shown as-is. `tel:`/`sms:` strip spaces, dashes and brackets, keep a leading `+`.

**5.2 Contact buttons:** show only what the business has: phone gives **Call** + **SMS**; WhatsApp number gives **WhatsApp** (`https://wa.me/<digits>`); email gives **Email** (`mailto:`).

**5.3 Hours and time zones:** Open/Closed is computed in the **business's** zone, never the viewer's (BL 4.9.8). A range whose close <= open passes midnight (open into next morning). Days can be `open24h` or `closed`. Time format `h:mm AM/PM`. Status: `Open now · 9:00 AM - 5:00 PM`, `Open 24 hours`, else closed text. The note **"Shown in {City} time"** (or suffix " ({City} time)") appears only when the viewer's zone really differs (canonical zone compare, then UTC offsets now, Jan, Jul). Unknown or empty zone: no note, no status. No hours: no status line. Zone aliases PKT / Pakistan / Lahore / Karachi / Islamabad -> `Asia/Karachi`. User `timeZone` = country capital's zone.

**5.4 Address privacy:** a business with `HOME_BASED` in `operatingModes` shows **"Area, City"** only, never the street or coordinates; its map is approximate (text query, no marker). Others show `street, area, city, country`. Map only if a pin exists and not all modes are ONLINE. Truth line: `Based in {city} · {serves words} · {On-site at the customer | Delivery | Online}`. A typed business type replaces "Other" in the category path.

**5.5 Search UX:**
- Query <=100; an **empty search is valid** (all businesses in the place, sorted Recommended).
- Suggestion order: empty box = **Recent searches first (signed-in only, max 10, removable, clear all), then Popular searches**, never blank (fallback popular: bakery, plumber, dentist). Typed >= 2 chars = server suggestions (didYouMean, category, product, popular, business) then a last row **Search "text"**, shown even when loading or failed. Recent searches are stored locally on web.
- Sorts: relevance (default when `q`), recommended (= relevance), nearest (needs a place), rating ("Highest rated"), reviews ("Most reviewed"), fastest ("Replies fastest"), newest. 20 per page; the cursor is the page number.
- Filters: category, radius (1, 5, 10, 25, 50 km; default 10 with a city; greyed with a hint when no city; **kilometres only**), price range (BUDGET, MID_RANGE, PREMIUM, LUXURY), open now, online now, area (only when the viewer has exactly one city), amenities, how they work (`workModes`), who they sell to (`sellsTo`), experience (5 / 10 years), include other cities. **No rating filter, on purpose.**
- **Filter hiding rule (S 4.5.8):** using facet counts, a zero-result value is **hidden** when its group has fewer than `HIDE_ZERO_RESULT_THRESHOLD` options; otherwise all stay shown but zero ones are not selectable. A value already picked is never treated as empty. `openNow`/`onlineNow` hidden when facet openNow = 0 and not active; experience 5/10 disabled at 0.
- Groups NEARBY vs ALSO_AVAILABLE (the latter only with a city). `meta.didYouMean` gives a suggestion. Count text: over 500 shows "500+".
- Mobile must use `GET /search` (a Google provider exists on web only behind a flag).

**5.6 Place selector ladder:** step 1 country (Worldwide first, "Find a country" search); step 2 one list: whole country, then regions, then cities (most populous first, "City, Region", 40 per page with server search; admin place aliases map typed names to official ones). Place kinds CITY, REGION, country-only, **Worldwide**. Label: place name, "All of {Country}", or "Worldwide". **Widen ladder** on no results: city, its region, its country, Worldwide ("Widen to {name}"; a city without a region goes straight to its country). API params: city gives `cityId`, region `regionId`, country `countryCode`, plus the city centre `lat/lng` for nearby/nearest. A remembered place unknown to the DB is dropped. "Use my location": device point sent to `GET /places/nearest?lat&lng` returns the nearest stored city; **the point is never stored**, only the city (ML 5.3.1); accuracy limit 5 km per spec (web tolerates 50 km). Ask for location only on tap with an explain dialog and fallbacks (denied, off, rough, no city). Never guess a city from IP.
Post sorts: OFFER default NEAREST (NEAREST, NEWEST, ENDING_SOON, POPULAR, RECOMMENDED); EVENT default SOONEST (SOONEST, NEAREST, NEWEST, POPULAR, RECOMMENDED); OPPORTUNITY default NEWEST (NEWEST, NEAREST, POPULAR).

**5.7 Counts and formats:** `countLabel`: compact number + word that follows the **real** count: "1 save", "2 saves", "1.2K saves". "1 business responded" / "N businesses responded". Dates `en-GB` ("5 Mar 2026", with time "5 Mar 2026, 3:05 pm"); relative: "just now", "N min ago", "N h ago", "N d ago" (<7 d), else the date. Money via the currency from the API; plan prices come in minor units (divide by 10^fraction digits).

**5.8 Requests:** expiry text: over 48 h = "Expires in N days" (floor); 1-48 h = "Expires in N hour(s)"; under 1 h = "Expires in N minute(s)" (min 1); past = "Expired". The poster is never named to a business ("A user in {City}" / "A user looking worldwide"). Business-side disclaimer: written by a customer, NAAMPATA does not verify the need, never send goods or money before agreeing terms. **Per-plan request limits are not implemented client-side.** The only limit in code is a web *mock* of 3 per day; the API enforces its own cap, so show the API's message.

**5.9 Reviews and reports:** see 2.1. One helpful vote, own business excluded, CHECKING state, 24 h edit window, reporter told only "received".

**5.10 Auctions:** never show bid, deposit or payment controls; the bidding link is external (`nofollow`) and never tracked; show the not-the-auctioneer disclaimer; an empty bidding method shows nothing (never "unknown").

**5.11 Owner rules:** `needsPin(operatingModes)` decides whether the pin step exists; home-based never publishes coordinates; FREE vs PAID limits in 2.7; "fast response" badge at 60 minutes with >= 5 leads. Maps: Embed (read-only, **only after tapping "Show map"**, 2 retries, 15 s timeout, offline note) and JS Maps for the owner pin screen only (`POST /places/pin-map-loads` is called; the daily limit is NO BACKEND). Plus code is computed locally from the pin, never fetched.

**5.12 Offline / safety:** reviews are never queued offline; internet-needing actions say so plainly; chat safety acknowledgement before the first chat; Report/Block/Appeal stay available in read-only mode.

---
## 6. Design system (`app/globals.css` `@theme`, `components/ui/*`, `app/layout.tsx`)

### 6.1 Colour tokens
| Token | Hex | Use |
|---|---|---|
| `canvas` | `#f8fafc` | page background |
| `surface` | `#ffffff` | cards, inputs |
| `brand-50` | `#fff7ed` | tints, hero gradient start |
| `brand-100` | `#ffedd5` | focus halo, hover border |
| **`brand-500`** | **`#ff7a30`** | primary orange: primary buttons, active accents, filled stars, focus outline |
| `brand-600` | `#e86920` | primary hover |
| `brand-700` | `#c2531a` | primary pressed, brand badge text |
| `navy-950` | `#071427` | deepest navy |
| **`navy-900`** | **`#112d4e`** | navy buttons, footer, owner shell, selected pills, sent chat bubble |
| `navy-800` | `#12294a` | navy hover |
| `navy-700` | `#163b63` | icon tint |
| `navy-600` | `#1f4f80` | |
| `navy-100` | `#e6edf5` | secondary hover |
| `navy-50` | `#f2f6fa` | secondary button bg, hover bg |
| **`ink`** | **`#0f172a`** | primary text |
| **`muted`** | **`#64748b`** | secondary text, icons |
| **`line`** | **`#e2e8f0`** | borders, dividers |
| `success` | `#16a34a` | badge: bg green-50 `#f0fdf4`, text green-700 `#15803d`, ring green-200 `#bbf7d0` |
| `warning` | `#d97706` | badge: amber-50 `#fffbeb`, amber-800 `#92400e`, ring amber-200 `#fde68a` |
| `danger` | `#dc2626` | destructive button (hover red-700 `#b91c1c`), error text; badge red-50 `#fef2f2`, red-700, ring red-200 `#fecaca` |
| `info` | `#2563eb` | badge blue-50 `#eff6ff`, blue-700 `#1d4ed8`, ring blue-200 `#bfdbfe` |
| neutral | slate-100 `#f1f5f9`, slate-700 `#334155`, ring slate-200 `#e2e8f0`; placeholder slate-400 `#94a3b8`; empty star slate-300 `#cbd5e1` | |

Hero gradient brand-50 to white; blobs brand-100, sky-200, amber-200; shimmer word `#ff7a30 -> #ffb26b -> #ff7a30`.

### 6.2 Typography
**Inter** (`next/font/google`, latin, var `--font-inter`, fallback `ui-sans-serif, system-ui, sans-serif`); body features `"cv11","ss01"`, antialiased. Page title 24/30 px semibold tight tracking (30 px at sm+); section title 18 px semibold; card title 16 px semibold; body 14 px / 24 px; meta 14 px muted; label 14 px medium; caption 12 px muted. Home H1 36-72 px **font-black**, tracking-tighter, line-height 1.05. Bundle Inter in Flutter for parity.

### 6.3 Shape, shadow, spacing, motion
- Radius: cards 16 (`rounded-2xl`); md/lg/icon buttons 12; sm buttons 8; inputs 12; badges, pills, chips full; category tile icon box 64x64 radius 16; chat bubbles radius 16 with the sender-side bottom corner 6.
- Shadows: **card** `0 1px 2px rgb(15 23 42/.04), 0 1px 3px rgb(15 23 42/.06)`; **raised** `0 4px 12px -2px rgb(15 23 42/.08), 0 2px 4px -2px rgb(15 23 42/.05)`; **overlay** `0 20px 40px -12px rgb(11 31 58/.25)`.
- Spacing: 4 px grid. Page gutter 16 (24/32 on larger), max width 1280. Card header padding 20 x 16; list rows 20 x 16; grid gaps 12-16; section vertical 40. Sticky header 64 px high, white 95 % with blur and a `line` bottom border.
- Motion: fade-in 150 ms, slide-in 200 ms, slide-up 180 ms, rise 600 ms `cubic-bezier(.22,1,.36,1)`; hover lift is web only. Respect reduced motion.

### 6.4 Components
- **Button**: primary (brand-500 bg, white text, shadow-sm), navy (navy-900), secondary (navy-50 bg, navy-900 text), outline (1 px line border, surface bg), ghost (ink text, hover navy-50), danger (danger bg, white text). Heights: sm 32 (radius 8), md 40 (radius 12), lg 48 (radius 12, 16 px text), icon 40x40. 14 px medium; disabled 50 % opacity; loading = spinner + busy.
- **Badge**: pill, 12 px medium, padding 8 x 2, inset 1 px ring, tones neutral / brand / navy / success / warning / danger / info, optional 6 px dot.
- **Card**: radius 16, 1 px `line` border, surface, shadow-card; header = title (16 semibold) + description (14 muted) + action slot + bottom border.
- **Input / Textarea / Select**: 40 px high, horizontal padding 14, border `line`, focus border `brand-500` + 4 px `brand-100` ring, invalid = red; optional left icon. `Field` wrapper: label (14 medium), required star brand-600, hint, error (12 medium danger), **character counter `{n}/{max}`** on every limited field.
- Pills/chips: `line` border, full radius, padding 14 x 6, active = navy-900 fill with white text, count badge in brand-500.
- Also: Notice (info/warning/danger), ConfirmDialog, Modal, Drawer, Toast (title + message), CardSkeleton / TableSkeleton, EmptyState (icon, title, description, action), ErrorState (retry), LoadMore, Tabs (pill). Focus ring 2 px `brand-500`, offset 2.

### 6.5 Icons
**lucide-react** (outline). In use: Menu, Search, Star (filled brand-500 when selected), MapPin, Phone, MessageSquareText, MessageCircle (WhatsApp), Mail, Bookmark, Share2, Users, TrendingUp (popular), Clock (recent), Globe (Worldwide), Settings, Briefcase, LogOut, User, MessageSquare, LayoutGrid, FileText, Megaphone, CalendarDays, Gavel, ClipboardList, BarChart3, CreditCard, History, Plus, ChevronDown, ExternalLink, RotateCw, Loader2. Category icons are chosen by category name in `lib/category-icons.ts`. Flutter: `lucide_icons_flutter`.

### 6.6 Assets
Wordmark (918 x 195, shown 32-36 px high): `frontend-user/public/logo.png` (colour) and `frontend-user/public/logo-white.png` (for navy). Mark: `frontend-user/public/icon-mark.png`. App/favicon: `frontend-user/src/app/icon.png`. (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg` are Next defaults; ignore.) The wordmark image reads lowercase "naampata"; copy uses **NAAMPATA**.

### 6.7 Tone and terminology
- Brand in text is **NAAMPATA** (caps); legal entity "NAAMPATA (SMC-PRIVATE) LIMITED".
- Plain, short, human sentences. Button verbs: "Agree and join", "Resend code", "Change email", "Post review", "Send appeal", "Clear all". Say **Join**, **Sign in** (not "log in"), **Sign out**. Empty states say the next step ("Tap Save on a business or offer to keep it here.").
- Never "Buy" on plan buttons (only "Buy in the NAAMPATA app" is allowed wording). Affiliate payouts never say "on the 20th". A removed business page never says why. A blocked chat shows the same read-only line for every cause. Existence-hiding answers stay neutral ("If an account exists, a code has been sent.").
- Status words: **"Checking..."** (moderation), Live, Closed, Expired, Removed, Under review. Say "business" for places; "Request" capitalised in titles ("Your Request"); Offers / Events / Auctions / Opportunities (business opportunities = franchises, dealerships, partnerships, businesses for sale).
- Counts follow the real number ("1 save"). Ratings show average + count with a 5-row breakdown.
- Errors never show stack traces or raw status lines: server message for 4xx; "Something went wrong. Try again in a moment." for 5xx; "Too many attempts. Please wait a moment and try again." for 429; "You do not have permission to do that." for 403. Field errors come from 400 `details` (strings "field message" or `{field, message}`).

---
## 7. FEATURE MATRIX

Key: **MUST** = MUST IMPLEMENT; **IF-API** = IMPLEMENT IF SUPPORTED BY EXISTING API; **NA** = NOT AVAILABLE IN MOBILE; **ADMIN** = ADMIN ONLY - EXCLUDE. Phase v1 = consumer release; v2-v4 = owner phases.

| # | Web user feature | Backend endpoint(s) | Proposed Flutter screen | Category | Notes |
|---|---|---|---|---|---|
| 1 | Home hero + search + trending + category tiles | `GET /categories`, `GET /search/suggest` | HomeScreen | MUST (v1) | No businesses on Home; no auto location |
| 2 | Place selector (country, region/city, Worldwide, widen) | `GET /places/countries`, `/places/countries/:c/regions`, `/places/countries/:c/cities`, `/places/cities/:id`, `/places/cities/:id/areas` | PlacePickerSheet | MUST (v1) | Persist chosen place locally |
| 3 | Use my location | `GET /places/nearest?lat&lng` | in PlacePicker | MUST (v1) | Ask on tap only; never store the point |
| 4 | Search suggestions + recent | `GET /search/suggest`, `GET /search` | SearchScreen + overlay | MUST (v1) | Recent local, signed-in only |
| 5 | Results, sort, filters, facets, groups, did-you-mean, widen | `GET /search` (q, categoryId, countryCode, cityId, regionId, lat, lng, radiusKm, priceRange, openNow, onlineNow, area, amenities, workModes, sellsTo, experience, includeOtherCities, sort, page, limit) | ResultsScreen + FilterSheet | MUST (v1) | Apply hiding rule 5.5 |
| 6 | Category browse by city | `GET /search?categoryId&cityId` | CategoryBrowse | MUST (v1) | Use ids, no slug URLs |
| 7 | Business detail | `GET /businesses/by-slug/:slug` or `/businesses/:id`, `/engagement/businesses/:id/counts`, `/listings?businessId`, `/reviews?businessId` | BusinessScreen | MUST (v1) | Hours/zone rule, home-based privacy, similar businesses |
| 8 | Contact: call / SMS / WhatsApp / email | none (url_launcher) | contact bar | MUST (v1) | Rules 5.1-5.2 |
| 9 | Business map | none (Google Maps) | MapPreview + open in Maps | MUST (v1) | Tap to load; approximate for home-based; key not committed |
| 10 | View tracking | `POST /businesses/:id/views` (+`x-viewer-key`) | silent | MUST (v1) | Anonymous viewer key stored locally |
| 11 | Save / unsave business | `POST/DELETE /engagement/businesses/:id/save`, `GET /engagement/businesses/:id` | save button | MUST (v1) | Needs sign-in |
| 12 | Follow / unfollow | `POST/DELETE /engagement/businesses/:id/follow` | follow button | MUST (v1) | Note that the business sees followers |
| 13 | Share business | none (native share) | share button | MUST (v1) | Canonical URL only, no tracking |
| 14 | Report business | `POST /reports` | ReportSheet | MUST (v1) | reason + note <=500 |
| 15 | Block business | none | none | NA | NO BACKEND |
| 16 | Reviews list / sort / helpful | `GET /reviews`, `POST /reviews/:id/helpful` | reviews section | MUST (v1) | page size 10 |
| 17 | Write / edit / delete review (+ photos) | `POST /reviews`, `PATCH /reviews/:id`, `DELETE /reviews/:id`, `GET /reviews/mine`, `POST /uploads` | WriteReviewSheet, MyReviewsScreen | MUST (v1) | <=5 photos, 24 h edit, CHECKING |
| 18 | Report review | `POST /reviews/:id/report` | sheet | MUST (v1) | |
| 19 | Chat with a business | `POST /chats`, `GET /chats`, `GET /chats/:id/messages`, `POST /chats/:id/messages` | MessagesScreen / ChatScreen | MUST (v1) | Poll; text only; read-only line |
| 20 | Chat archive/block/report, images, message reviewer | none | none | NA | NO BACKEND |
| 21 | Offers / Events / Opportunities browse + detail | `GET /listings?kind`, `GET /listings/:id` | Explore tabs + PostDetail | MUST (v1) | API supports q, place, sort, when only |
| 22 | Auctions browse + detail | `GET /listings?kind=AUCTION` | Auctions tab + detail | MUST (v1) | No bidding; external link; disclaimer |
| 23 | Save post / report post | `POST/DELETE /engagement/listings/:id/save`, `GET /engagement/listings/:id`, `POST /reports` | buttons | MUST (v1) | |
| 24 | Add to calendar (.ics) | none (client-built) | action | IF-API (v1.1) | Low priority |
| 25 | Register / verify code / resend | `POST /auth/register`, `/auth/verify-code`, `/auth/resend-code` | Register, Code screens | MUST (v1) | Exact copy in 1.2 |
| 26 | Sign in / out / session restore | `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `GET /users/me` | Login, Splash | MUST (v1) | Secure storage |
| 27 | Forgot / reset password | `POST /auth/forgot-password`, `/auth/verify-reset-code`, `/auth/reset-password` | 3-step flow | MUST (v1) | |
| 28 | Email verification + resend | `POST /auth/verify-email`, `/auth/resend-verification` | banner + deep link | MUST (v1) | |
| 29 | Google / Apple sign-in | `POST /auth/google`, `/auth/apple`, `/auth/google/link` (backend yes, web marks unavailable) | provider buttons | IF-API (v1.1) | Needs client IDs and backend audience check; Apple required on iOS if Google is offered |
| 30 | Provider consent/link/forced password screens | none | none | NA | NO BACKEND |
| 31 | Profile: name, country, phone | `PATCH /users/me` | ProfileScreen | MUST (v1) | Name 5 per 30 d; country 1 per 24 h |
| 32 | Change email / undo | none | none | NA | NO BACKEND |
| 33 | Change password | `POST /auth/change-password` | SecurityScreen | MUST (v1) | |
| 34 | Sessions list / end | `GET /users/me/sessions`, `DELETE /users/me/sessions/:id` | SecurityScreen | MUST (v1) | |
| 35 | Sign-in methods add/remove | none (Google link only) | none | NA / IF-API | follows #29 |
| 36 | Notifications list, prefs, unread, mark read | `GET /notifications`, `/notifications/unread-count`, `PATCH /notifications/:id/read`, `/read-all`, `GET/PATCH /users/me/notifications/preferences`, `PUT /users/me/marketing` | NotificationsScreen + bell | MUST (v1) | Map `href` to app routes |
| 37 | Push notifications | none found | none | NA | NO BACKEND (no device-token endpoint) |
| 38 | Saved list / clear | `GET /engagement/saved`, `DELETE /engagement/saved` | SavedScreen | MUST (v1) | |
| 39 | Following list / unfollow | `GET /engagement/following` | FollowingScreen | MUST (v1) | |
| 40 | Account history | `GET /users/me/activity` | HistoryScreen | MUST (v1) | 50 per page |
| 41 | My requests (list, close, repost, edit) | `GET /requests/mine`, `PATCH /requests/:id`, `/close` | RequestsScreen | MUST (v1) | |
| 42 | Post a request | `POST /requests` (+ `POST /uploads`) | RequestFormScreen | MUST (v1) | Rules 2.2 |
| 43 | Contact Us ticket | `POST /support/tickets` | ContactScreen | MUST (v1) | Prefill from account |
| 44 | My tickets + reply | `GET /support/tickets`, `GET /support/tickets/:id`, `POST /support/tickets/:id/messages` | TicketsScreen | IF-API (v1.1) | Endpoints exist; no web screen |
| 45 | Copyright complaint | none | link to web `/copyright` | NA | NO BACKEND |
| 46 | Consumer appeal | none for consumer items (`POST /appeals` needs a typed target) | none | IF-API (later) | Web is MOCK |
| 47 | Data export | `POST /users/me/export/email`, `GET /users/export/download` | Settings > Your data | IF-API (v1) | Verify path vs web |
| 48 | Delete account | `DELETE /users/me {password}` | Settings | MUST (v1) | Store policy needs in-app deletion; password accounts only |
| 49 | Public delete-account page | none | none | NA | NO BACKEND |
| 50 | Marketing switch / unsubscribe | `PUT /users/me/marketing`, `POST /marketing/unsubscribe` | Notifications screen | MUST (v1) | |
| 51 | FAQs, About, How it works, Credits | static | InfoScreens | MUST (v1) | Keep copy in sync with web |
| 52 | Legal pages | static (draft 0.1) | LegalScreen / webview | MUST (v1) | Text is placeholder; confirm final wording |
| 53 | Legal change acceptance / read-only mode | `/me/legal/*` (MOCK) | none | NA | Not in backend |
| 54 | Safety agreement before chat | none | local first-chat notice | IF-API | Web is mock; keep local |
| 55 | Affiliate programme | none | none | NA | MOCK on web |
| 56 | Plan prices (public) | `GET /plans/prices?countryCode` | plan info | IF-API (v2) | Display only |
| 57 | Purchase plan / day packs | none | none | NA | "Buy in the NAAMPATA app" but no payment/IAP API: flag to product |
| 58 | Cookie consent | n/a | none | NA | Web only |
| 59 | SEO routes, `/r/[code]` | n/a | none | NA | Web only |
| 60 | **Owner:** list a business (wizard) | `POST /businesses`, `/uploads`, places, categories | ListBusinessWizard | IF-API (v4) | XL; keep local draft |
| 61 | **Owner:** dashboard + analytics | `GET /businesses/mine`, `GET /businesses/:id/stats` | OwnerDashboard | IF-API (v2) | S/M |
| 62 | **Owner:** reviews + reply | `GET /reviews?businessId`, `POST/PATCH /reviews/:id/reply` | OwnerReviews | IF-API (v2) | S |
| 63 | **Owner:** inbox | `GET /chats/business` + chat endpoints | OwnerInbox | IF-API (v2) | Reuse chat UI |
| 64 | **Owner:** requests feed + respond | `GET /requests/feed`, `/feed/unread`, `POST /feed/seen`, `/:id/respond`, `/dismiss`, `/restore` | OwnerRequests | IF-API (v2) | M; report/block poster NO BACKEND |
| 65 | **Owner:** followers | `GET /engagement/businesses/:id/followers` | OwnerFollowers | IF-API (v2) | S |
| 66 | **Owner:** manage posts (CRUD) | `/listings` POST/PATCH/duplicate/cancel/DELETE, `GET /listings/mine` | OwnerPosts + forms | IF-API (v3) | XL; republish, end-early, stats NO BACKEND |
| 67 | **Owner:** edit business | `PATCH /businesses/:id`, `PUT /businesses/:id/hours`, `/media`, `/uploads` | OwnerListingEditor | IF-API (v4) | XL; pin picker needs Maps key |
| 68 | **Owner:** settings (deactivate, delete, team) | `/businesses/:id/(de|re)activate`, `DELETE /businesses/:id`, `/members` | OwnerSettings | IF-API (v3) | M |
| 69 | **Owner:** plan view / switch | `GET /plans/prices`, `POST /businesses/:id/plan` | OwnerPlan | IF-API (v3) | Features/subscription MOCK; no payment |
| 70 | **Owner:** change history | none | none | NA | NO BACKEND |
| 71 | Staff / Super Admin / moderation / admin analytics / platform settings | `/admin/*`, `audit-logs`, `roles`, `permissions`, `settings`, `csam`, `alerts` | none | **ADMIN - EXCLUDE** | Lives in `frontend-admin`; never ship or call from mobile |

---
## 8. Gaps and cautions for the mobile build

1. Do not treat web `useMocks` code paths as API contracts; the web default is `NEXT_PUBLIC_DATA_SOURCE=mock`. Use only calls marked REAL.
2. Mobile auth is simpler than web (no proxy). Confirm that login/verify-code JSON contains `refreshToken` and `/auth/refresh` accepts `{ refreshToken }` (backend `LoginResponseDto`, `TokenPairDto`, `RefreshDto`).
3. `GET /users/me` returns `{ id, email, emailVerified, signInMethods, firstName, lastName, displayName, countryCode, countryChangeAvailableAt, phone, status, marketingOptIn, createdAt, profile{avatarUrl,bio,timeZone,preferences}, roles, permissions, business{id,name,slug,status}|null }`. Owner = `business` present. Never surface admin roles/permissions.
4. Images are hosted via `POST /uploads` (multipart). Rules: <=15 MB, jpeg/png/heic/heif/webp, >=250 px.
5. Data-export download path differs between web (`/users/me/export`) and backend (`/users/export/download`).
6. Server-side limits (OTP rates, lock, daily request cap, name-change cap) must be shown from API errors; web constants only drive copy and timers.
7. Maps: web uses a Maps Embed key (`NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY`) for the detail map and a JS key (`NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY`) for the owner pin screen only; no results map, no Geocoding/Places/Routes. Mobile v1 should match: single-business map + "Open in Google Maps". Keys must not be committed.
8. Owner menu depends on `role === BUSINESS_OWNER`. In v1 show "List My Business" as a link to the website until the owner phases ship.
