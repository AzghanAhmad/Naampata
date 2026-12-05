# Spec coverage — Business Listing & Profile (BL)

Scope: `frontend-user` (web app + public website). Paraphrases only; the spec text is confidential.
Paths are relative to `frontend-user/src/`. Abbreviations: `fb/` = `features/business/`, `fl/` = `features/listing/`, `svc/` = `services/`.

Status key: **Covered** (already correct) · **Added now** · **Fixed now** · **Backend-only** · **Not web** · **Out of my ownership** · **TODO(spec)** (spec silent/ambiguous; `// TODO(spec)` in code).

## Summary

| Status | Rows |
|---|---|
| Covered | 41 |
| Added now | 118 |
| Fixed now | 46 |
| Backend-only | 96 |
| Not web | 9 |
| Out of my ownership | 24 |
| TODO(spec) | 17 |

## The 20 steps overview

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| Steps table | Part 1 = Steps 1–8 required → Live; Part 2 = Steps 9–20 optional | Fixed now | `fb/wizard/listing-wizard.tsx`, `fb/editor/listing-editor.tsx` (sections numbered by step) |
| Steps table | 8 screens for a physical shop, 7 otherwise | Covered | `listing-wizard.tsx` (pin step only when Physical) |

## 1. Purpose

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 1.1 | One listing = one business, one location, one area; own profile, reviews, search place, inbox | Covered | data model `types/listing.ts` |
| BL 1.2 | Document scope | — | — |
| BL 1.3 | Offers/Events/Auctions/Opportunities/Requests attach to a listing | Out of my ownership | items (Auctions engineer) |
| BL 1.4 | Fast, light, works without own website | Covered | |
| BL 1.5 | Category tree is admin data; any depth; system adds "Other" | Added now | `svc/category.service.ts` (`tree()`, Other synthesis in mock), `svc/mock/categories.data.ts` multi-level |

## 2. Who uses it

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| Roles table | Guest view + contact; consumer save/follow/review/list; owner create/edit/pause/delete; admin | Fixed now | `fl/listing-actions.tsx` (guest → sign in), `fb/settings/settings-view.tsx` |
| BL 2.1 | One listing per account; a Draft counts | Fixed now | `fb/components/list-your-business.tsx` (Draft = "Finish your listing"), wizard owner guard |
| BL 2.2 | One Paid Plan, monthly + yearly | Covered | `fb/plan/plan-view.tsx` |
| BL 2.4 | Each branch its own account | Covered | wizard/owner copy |
| BL 2.5 | One address, one pin, one service area | Covered | data model |
| BL 2.6 | Listing never moves between accounts | Backend-only | |
| BL 2.7 | No staff logins | Covered | (none built) |

## 3. User flows

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 3.1 | Same flow on app and web app; website has no editing | Covered | |
| BL 3.2.1 | Signed-in account taps List My Business | Covered | `fb/components/list-your-business.tsx`, `app/(public)/business/page.tsx` |
| BL 3.2.2 | Email must be verified to list | Covered | `listing-wizard.tsx` guard (verify route owned by Accounts) |
| BL 3.2.3 | Part 1 all required, no Skip | Covered | `wizard-parts.tsx` |
| BL 3.2.4 | Duplicate detection | Backend-only | |
| BL 3.2.5 | Safety Gate on submit; Pending if gate can't run; no manual queue | Added now | `svc/business.service.ts` `submitDraft` (Live/Pending), `fb/wizard/after-publish.tsx` |
| BL 3.2.6 | Part 2 offered after submit, resumable from dashboard | Added now | `after-publish.tsx`, dashboard prompts |
| BL 3.3 | Steps 2 and 6 one tap each | Fixed now | Step 6 defaults to own city (`listing-wizard.tsx`) |
| BL 3.4 | Optional questions only after publishing | Covered | |
| BL 3.5 | Progress saved after every step; Draft loses nothing | Covered | `useSaveDraft` per step |
| BL 3.6 | Paid-only fields greyed with upgrade prompt; typed data kept | Fixed now | `LockedField` usage in category/contact/links/FAQs/albums |
| BL 3.7 | Exact "one listing per account" message | Fixed now | `listing-wizard.tsx` |
| BL 3.8 | Profile editable any time | Covered | `fb/editor/listing-editor.tsx` |
| BL 3.8A.1 | Listing stays Live during edit check | Covered | editor notice + save toast |
| BL 3.8A.2 | Only changed fields re-checked | Backend-only | |
| BL 3.8A.3 | Re-checked vs not re-checked field list | Backend-only | |
| BL 3.8A.4 | Old value stays public until new passes | Backend-only (copy shown) | `listing-editor.tsx` notice |
| BL 3.8A.5 | Failed edit names field + reason; text stays in form | Added now | `useSaveListing` error toast with field, mock FIELD_REJECTED, `heldChanges` notices |
| BL 3.8A.6 | Failed edit is not a violation | Backend-only | |
| BL 3.8A.7 | Pin/service area immediate; impersonation hold | Backend-only (held notice UI added) | `listing-editor.tsx` `heldChanges` |
| BL 3.8A.8 | Re-index & cache clear | Backend-only | |
| BL 3.9 | Pin/service area changes unlimited (admin settings) | Covered | no client limit |
| BL 3.10 | Deletion → section 5 | — | |
| BL 3.11 | No device fingerprinting | Covered | none used |
| BL 3.12 | Paid Plan bought only in app; map failure identical | Covered | `BuyInApp`, `pin-section.tsx` |
| BL 3.13.1 | English-only interface | Covered | |
| BL 3.13.2 | Every UI word in translation files | TODO(spec) / Out of my ownership | app has no i18n layer; needs project-wide decision |
| BL 3.13.3 | Business languages ≠ UI language | Covered | |
| BL 3.13.4 | Typed text shown as typed, RTL correct | Added now | `dir="auto"` on names, taglines, descriptions, products, FAQs, reviews |
| BL 3.13.5 | Layout survives long text | Fixed now | `break-words`, flex-wrap on profile header |
| BL 3.14.1 | Accessibility per Rulebook 12.5 | Covered / Added now | aria labels on new controls, radiogroups, alerts |
| BL 3.15.1 | Word-based permanent URL country/city/name-code | Covered | `listingPath` |
| BL 3.15.2 | 4-char non-sequential code | Backend-only | mock random code in `submitDraft` |
| BL 3.15.3 | URL never changes after rename/move | Fixed now | `urlPath` stored; `listingPath`, `publicListingHref`, `getByPath` |
| BL 3.15.4 | Category word address | Covered | `app/(public)/[country]/[city]/[slug]/page.tsx` browse |
| BL 3.16.1 | Server-rendered profile | Covered | server component page |
| BL 3.16.2 | schema.org LocalBusiness incl. hours | Fixed now | `fl/listing-page.tsx` JsonLd (hours added, street only if public) |
| BL 3.16.3 | Title/description from name, category, city | Fixed now | `generateMetadata` |
| BL 3.16.4 | Only Live indexed; others noindex + "not available" | Fixed now | `generateMetadata`, `ListingNotAvailable` |
| BL 3.16.5 | Deleted listing returns 410 | TODO(spec) / Out of my ownership | needs `middleware.ts` |
| BL 3.16.6 | Automatic sitemap | Covered | `app/sitemap.ts` (not mine) via `allPublicPaths` |
| BL 3.16.7 | One canonical address | Fixed now | canonical = permanent path |
| BL 3.16.8 | Outbound links nofollow noopener | Covered | links, WhatsApp, map links |
| BL 3.16.9 | No pages for unlisted businesses | Covered | |
| BL 3.17.1–4 | No seeded listings, no claim flow | Covered | none built |
| BL 3.18.1–4 | App links / universal links; never forces sign-in | Not web / Out of my ownership | `.well-known` files; profile is public (Covered) |
| BL 3.19.1–7 | Cookie consent banner, essential only, footer link | Out of my ownership | root layout/footer; map loads after one tap is Covered (`map-embed.tsx`) |
| BL 3.20.1 | Open page stays readable offline | Covered (browser) | |
| BL 3.20.2 | Failed load → message + Retry | Covered | `ErrorState`, map Retry |
| BL 3.20.3 | Contact details cached on device | TODO(spec) / Out of my ownership | needs service worker |
| BL 3.20.4 | Cache local only | — | |
| BL 3.20.5 | Online-only actions say so, never queued | Added now | `fl/listing-actions.tsx` `offline()`; offline save message `OFFLINE_MESSAGE` |
| BL 3.21.1–3 | Chat button on every listing; guest signs in and returns | Fixed now | `listing-actions.tsx` (hidden on own listing) |
| BL 3.21.4 | Rest in Chat doc | — | |
| BL 3.22.1–5 | Business export via Download my data, no other people's details | Out of my ownership | account data export page |

## 4. Screens & fields — general

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4.0.1 | No Google geocoding/places; GeoNames cities | Covered | `geo.service.ts`, `map-provider.ts` |
| BL 4.0.2 | Store city ID, pin, typed text | Covered | |
| BL 4.0.3 | Maps JS only on web pin screen | Covered | `pin-picker.tsx` |
| BL 4.0.4 | List answers stored structured | Covered | enums/arrays |
| BL 4.0.5 | Live counters; input stops at max | Covered | `Field count`, `maxLength` |
| BL 4.0.6 | No question asked twice | Fixed now | Step 2 pre-fills Step 6 declaration |
| BL 4.0.7 | Times UTC except hours | Covered | |

## Step 1

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| Name | Max 100, not blank; helper; error message | Covered | `fb/editor/basics-forms.tsx`, `listing.schema.ts` |
| Tagline | Max 150, helper | Covered | |
| Contact person | Title Mr/Ms/Dr/Other + text, max 100, private | Covered | |

## Step 2

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| Options | Five operating modes, multi-select | Covered | `OPERATING_MODES` |
| BL 4.2.1 | Decides Steps 4–6 | Covered | |
| BL 4.2.2 | Strictest wins (pin, public address) | Covered | `needsPin`, `toPublicListing` |
| BL 4.2.3 | Physical + Home-based warning line | Covered | `basics-forms.tsx` |
| BL 4.2.4 | Pre-fills Step 6 declaration | Covered | `declarationFromModes` |
| BL 4.2.5 | Error if skipped | Covered | |
| BL 4.2.6 | Shown in full on profile; card value first-match table | Fixed now | `DetailsCard` "Where they operate", `deliveryLabelFor`, `location-line.ts` |

## Step 3

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4.3.1 | Any number of levels | Added now | mock tree 4 levels |
| BL 4.3.2 | Pick at any level; levels above filled | Added now | `CategoryPicker` in `fb/editor/category-form.tsx` |
| Table | Free 1 primary, extras locked; Paid up to 3 extras | Covered | `LockedField` |
| BL 4.3.2.1 | Type or browse with › arrow; no arrow when empty | Added now | `CategoryPicker` |
| BL 4.3.3 | Matches show full path | Added now | |
| BL 4.3.4–4.3.6 | Two-way matching, tree-distance ranking, stored by ID | Backend-only | |
| BL 4.3.7 | System "Other" under every parent | Added now | `category.service.ts` `tree()` / `isOtherCategory` |
| BL 4.3.8 | Other → banned-business check | Backend-only | |
| BL 4.3.9 | Admin Other report | Out of my ownership | admin |
| BL 4.3.10 | Error if skipped | Covered | |
| BL 4.3.11 | No icons/emoji on categories | Covered | |
| BL 4.3.12.1–3 | Switch? matching job | Backend-only | |
| BL 4.3.12.4 | Switch? card text, Switch / No thanks, dashboard only | Added now | `fb/dashboard/dashboard-view.tsx` `SwitchCards` |
| BL 4.3.12.5 | Switch replaces one Other pick; No thanks forever | Added now | `businessService.answerSwitchCard` |
| BL 4.3.12.6 | Stack newest first; stays until acted | Added now | sorted cards |
| BL 4.3.12.7–8 | Free and Paid alike; abuse | Covered / Backend-only | |
| BL 4.3.13 | Typed type box under any Other pick, helper text | Added now | `TypedTypeField` (primary + each extra) |
| Typed type field | Min 3, max 50, allowed chars, one per Other | Fixed now | `categorySchema` (`extras[].otherType`) |
| BL 4.3.13.1–2 | Empty = plain Other; typed replaces "Other" in path | Added now | `categoryPathText`, profile breadcrumbs/category |
| BL 4.3.13.3 | Works like a category everywhere | Backend-only | stored as Other ID + text (`otherBusinessType`, `extraOtherTypes`) |
| BL 4.3.13.4 | No browse page for typed types | Fixed now | profile breadcrumb has no link for typed type |
| BL 4.3.13.5 | Free/Paid alike | Covered | |
| BL 4.3.14 | Four server checks | Added now | `businessService.checkBusinessType` (mock: existing + not-a-product) |
| BL 4.3.14.1 | Existing category shown, tap to pick | Added now | `TypedTypeField` "This category already exists:" + path button |
| BL 4.3.14.2 | Product categories not checked | Backend-only | |
| BL 4.3.15–4.3.15.5 | Auto-promotion at 10 listings, history row, digest | Backend-only | |

## Step 4

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4.4.1 | One form for all countries | Covered | `fb/editor/location-forms.tsx` |
| Country | Required dropdown; sets phone code | Fixed now | `DIAL_CODES` prefill in `contact-form.tsx` |
| City | Searchable GeoNames list, aliases | TODO(spec) | plain select; alias search needs geo search API |
| Area | Max 60, one area, suggestions, helper, error | Added now | `AreaInput` |
| Street | Max 200, public only per 4.4.6 | Covered | |
| Landmark | Max 100, helper | Covered | |
| Show street toggle | Only At customer / Mobile unit, default off | Covered | `canToggleStreet` |
| BL 4.4.2 | Country + city required, street optional | Covered | |
| BL 4.4.3 | City is home base | Covered | |
| BL 4.4.4 | Region never asked; comes with city | Fixed now | city option shows region; hint |
| BL 4.4.5 | No postal code | Covered | |
| BL 4.4.6 | Street visibility table | Fixed now | `toPublicListing`, JsonLd |
| BL 4.4.7 | Home address never published | Fixed now | `toPublicListing`; landmark hidden with street |
| BL 4.4.8 | No street → "Area, City"; dashboard prompts for street | Fixed now | `addressLine`, dashboard notice |
| BL 4.4.9 | City radius for reach | Backend-only | |
| BL 4.4.10 | Checked area joins card/filter/rank | Added now | `areaChecked` field, `location-line.ts` |
| BL 4.4.11 | Separators refused with message; spaces tidied | Fixed now | `AreaInput`, `fromAddress` |
| BL 4.4.12 | ≤5 suggestions after 2 chars, most-used, threshold | Added now | `businessService.areaSuggestions` |
| BL 4.4.13 | Synonyms | Backend-only | |
| BL 4.4.14 | Checked area on card after distance | Added now | `locationLine` |
| BL 4.4.15 | "Are you in [area]?" first screen after live; dashboard card with Not now | Added now | `fb/wizard/after-publish.tsx` `AreaQuestion`, dashboard Area card |

## Step 5

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4.5.1 | Pin required only for Physical | Covered | `needsPin` |
| BL 4.5.2 | Rationale | — | |
| BL 4.5.3 | Optional rows: no screen; add later from same place | Covered | editor pin section |
| BL 4.5.4 | Map centred on chosen city, no geocoding | Fixed now | `useCityContext` → `pin-section.tsx` |
| BL 4.5.5 | Save disabled until moved/confirmed and zoom ≥16 | Covered | `pin-picker.tsx` |
| BL 4.5.6–4.5.9 | No-pin distance words, Nearest sort, not on map | Backend-only / Covered | card words via `locationLine` |
| BL 4.5.10 | Home-based pin shown as circle | Fixed now | profile map `approximate`, no plus code |
| BL 4.5.11 | City chosen before pin | Covered | step order |
| BL 4.5.12 | Use my location only on tap | Covered | |
| BL 4.5.13 | Plausibility checks | Added now | `businessService.checkPin`, `pin-section.tsx` |
| BL 4.5.14 | Map fails → skip, message, dashboard banner | Fixed now | `MAP_FAILED`, "Continue without a pin", dashboard banner |
| BL 4.5.15 | Never place a pin the business didn't | Fixed now | manual-coordinates fallback removed from `pin-picker.tsx` |
| BL 4.5.16–4.5.19 | Duplicate detection timing/signals | Backend-only | |

## Step 6

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4.6.1–4.6.2 | Address ranks, service area admits | Backend-only | |
| BL 4.6.3 | Exactly one area; City/Regional/National name ONE place (default own); International countries or Worldwide | Added now | `ServiceArea` targets in `types/listing.ts`, `ServiceAreaForm` |
| BL 4.6.4 | Defaults to own city, changeable | Added now | wizard default, `toServiceArea` |
| BL 4.6.5–4.6.8 | Same price, Free may pick any, payment 0% | Covered | no lock |
| BL 4.6.9 | Declaration required when wider than own city; prefill from Step 2; no "Branch" | Fixed now | `makeServiceAreaSchema(ownCityId)` |
| BL 4.6.10 | Items never wider than listing | Out of my ownership | items |

## Step 7

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4.7.1 | Phone OR email | Covered | `makeContactSchema` |
| Primary phone | E.164, country code default, verified | Fixed now | `contact-form.tsx` (dial prefill, `VerifyControl`) |
| Email | Validated, verified | Added now | `VerifyControl kind=EMAIL` |
| WhatsApp | Same-as toggle or other number | Covered (+verify Added now) | |
| Extra numbers | Paid, up to 5, label max 60 | Covered (+verify Added now) | |
| BL 4.7.2 | Buttons per contact incl. SMS; Neither blocks publishing | Fixed now | `components/business/contact-buttons.tsx` (plain links) |
| BL 4.7.3–4.7.4 | All buttons on Free/Paid; only extras Paid | Covered | |
| BL 4.7.5 | Cards show only real buttons | Covered | |
| BL 4.7.6 | Website only at Step 19 | Covered | |
| BL 4.7.7 | Same number on several accounts | Backend-only | |
| BL 4.7.8 | 6-digit code; WhatsApp on Free, SMS fallback on Paid; 60 s resend; 10/day; "Not confirmed" + Send code; unverified never shown | Superseded by client decision: no codes (no SMS, WhatsApp or email code) for listing contacts. Numbers save and show at once; each number has a report flag, and enough distinct reporters hide it (`backend/src/businesses/phone-reports.ts`) | `listing/report-number.tsx`, `PhoneReportsService` |
| BL 4.7.9 | Email code; own account email needs none | Superseded by client decision: no code | — |

## Step 8

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4.8.1 | Three unticked checkboxes with links | Covered | `wizard-parts.tsx` |
| BL 4.8.2 | Date/time/version stored | Added now | `ListingConsent[]` sent on submit (version TODO(spec)) |
| BL 4.8.3 | Live or Pending; Part 2 offered | Added now | `after-publish.tsx` |

## Step 9 — Products

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| Table | Free 5, Paid 25 | Covered | |
| BL 4.13.1 | Tag input; 3–50; allowed chars | Fixed now | `ProductsForm` (invalid chars refused, Add disabled under 3) |
| BL 4.13.2 | First optional step after area question; title/helper/Skip for now | Added now | `after-publish.tsx` |
| BL 4.13.3 | 5 suggestions after 3rd char, "Product · Parent" (20 chars) | Added now | `businessService.productSuggestions` |
| BL 4.13.4 | Free typing never depends on suggestions | Covered | |
| BL 4.13.5 | Beyond 5 hidden on Free; owner picks which | Added now | "Show this one" in `ProductsForm`; `toPublicListing` slice |
| BL 4.13.6 | Ranking | Backend-only | |
| BL 4.13.7 | Public, after Description before Amenities; none → no section | Fixed now | `fl/listing-sections.tsx` |
| BL 4.13.8 | Suggestion promotion at 10 | Backend-only | |
| BL 4.13.9 | Delete and re-add, no edit | Covered | |
| BL 4.13.10–4.13.10.1 | Auto filing, Unsorted | Backend-only | |
| BL 4.13.11–4.13.11.6 | "Not a product" list and message | Added now (server mock) | `businessService.checkProduct`, `notAProduct` mock |

## Step 10 — Hours

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| Fields | Day toggles default off; times; midnight note; split hours; Open 24h; time zone dropdown from city | Fixed now | `fb/editor/hours-form.tsx` |
| BL 4.9.1 | Open/Closed status | Covered | |
| BL 4.9.2 | No hours → no status | Fixed now | form stores `undefined` when no day open; `HoursCard` |
| BL 4.9.3 | After Products | Covered | editor order |
| BL 4.9.4 | 24/7 only via toggle | Covered | |
| BL 4.9.5–4.9.6 | Local clock + zone, not UTC | Covered | |
| BL 4.9.7–4.9.8 | Shown/calculated in business zone | Fixed now | `lib/hours.ts` (midnight-crossing ranges) |
| BL 4.9.9 | "(City time)" when viewer elsewhere | Added now | `fl/hours-status.tsx`, `hoursSummary(…, cityName)` |
| BL 4.9.10 | Zone from city, editable | Added now | `cityContext`, editor city change updates zone |
| BL 4.9.11 | Zone name, never offset | Covered | |
| BL 4.9.12 | Pin in another city updates zone, times stay | Added now | `listing-editor.tsx` `savePin` |

## Step 11

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| Description | Rich text bold/bullets/breaks, 20–2000, error | Added now | `DescriptionEditor`, `fl/rich-text.tsx` |
| Languages | Searchable list + type own | Added now | `LanguagesInput`, `categoryService.languages` |
| BL 4.10.1, 4.10.3, 4.10.4 | List first; typed works at once; max 40; duplicates merged | Added now | |
| BL 4.10.2 | Profile only, never filter | Covered | |
| BL 4.10.5 | Admin list + typed report | Out of my ownership (admin) | |
| BL 4.10.6 | Safety Gate | Backend-only | |

## Step 12

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| Table | Logo/cover 1; gallery 3/200; 20 per batch; albums Paid 3–40 chars | Fixed now | `fb/editor/photos-form.tsx` |
| BL 4.11.1 | File rules Rulebook 7.3 | Added now | accepted types, 15 MB, 250 px check |
| BL 4.11.2 | Size helper directly under field | Covered | |
| BL 4.11.3 | First gallery photo = card thumbnail | Added now | "Card picture" marker + reordering |
| BL 4.11.4 | Safety Gate | Backend-only (mock "unsafe") | |
| BL 4.11.5 | Fourth in Part 2 | Covered | |
| BL 4.11.6 | Free taps New album → message | Added now | |
| BL 4.11.7 | ALBUMS_PAID hidden number; greyed + message at limit | Added now | `albumLimitReached` |
| BL 4.11.8 | Album name 3–40, gate, errors | Added now | `albumNameError` |
| BL 4.11.9 | Photo in one album; loose first; owner orders albums/photos | Added now | album select, move buttons, `PhotosSection` |
| BL 4.11.10 | Deleting album keeps photos | Added now | `deleteAlbum` |
| BL 4.11.11 | Plan ends → albums & photos >3 hidden; owner picks 3 | Added now | "Hidden on Free", `toPublicListing` |
| BL 4.11.12 | No ranking effect | Covered | |

## Steps 13–20

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4.12.1 | One-tap single select 4 options | Fixed now | `ProfileForm` radio chips |
| BL 4.12.2–4.12.5 | No currency; free; filter only; skipped not guessed | Covered | |
| Step 14 list | Five amenity groups, exact options | Fixed now | `amenityGroups` mock |
| BL 4.14.3–4.14.5 | Structured filter, claims not badges, admin data | Fixed now | profile shows plain text (no badges) |
| Step 15 list | Eight offering types | Covered | `OFFERING_TYPES` |
| BL 4.15.1–4.15.2 | Delivery asked at Step 6; remote ≠ online | Covered | |
| Step 16 list | Five groups + Legal structure single-select | Fixed now | `WORK_MODE_GROUPS`, `LEGAL_STRUCTURES` |
| BL 4.16.1 | No overlap with Steps 3/15 | Covered | |
| BL 4.16.2 | Franchisor/Franchisee helper text | Added now | `ProfileForm` |
| BL 4.16.3 | All but Legal structure feed filter | Added now | `fb/../search/filter-panel.tsx` "How they work" |
| BL 4.16.4 | Plain text claims | Fixed now | `DetailsCard` |
| Step 17 list | Five options | Covered | |
| BL 4.17.1–4.17.2 | Feeds "Who they sell to" filter | Added now | `filter-panel.tsx` |
| Step 18 | Year 1800–now dropdown; employee options exact | Fixed now | employee mock value fixed |
| BL 4.18.1 | "X years in business" plain | Added now | `DetailsCard` |
| BL 4.18.2 | Future year error | Covered | |
| BL 4.18.3 | Branches not asked | Covered | |
| Step 19 table | Link 1 free; 2–10 locked; https; label 60 | Fixed now | `LinksForm` |
| BL 4.19.1 | Label or URL shown | Fixed now | profile shows URL when no label |
| BL 4.19.2 | Locked greyed, typed kept | Fixed now | |
| BL 4.19.3 | Banned domains | Backend-only | |
| BL 4.19.4 | nofollow noopener | Covered | |
| Step 20 | FAQs Paid, 10, Q 200 / A 1000, drag to reorder | Fixed now | drag + up/down in `LinksForm` |
| BL 4.20.1–4.20.2 | Business writes both; no public Q&A | Covered | |

## BL 4.21 — Error messages

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4.21.1 | Developer never invents a message | Fixed now | invented messages removed (products min/chars, FAQ, links) |
| BL 4.21.2 | Over-length never an error | Covered | |
| 4.21.3 Step 2 | Nothing selected | Covered | |
| Step 3 ×6 | Primary missing; repeat; <3 chars; bad chars; exists; not-a-type | Fixed now | `categorySchema`, `category-form.tsx` |
| Step 5 ×7 | No pin; water; country; city pick list; zoom; offline check; daily map limit | Added now | `pin-section.tsx`, `pin-picker.tsx` |
| Step 6 ×7 | None; declaration; city; region; country; international none; one country | Fixed now | `makeServiceAreaSchema` |
| Step 7 ×5 | Phone; email; WhatsApp; number w/o label; label w/o number | Covered | |
| Step 8 | Consent | Covered | |
| Step 9 ×3 | Duplicate; Free 6th; Paid 26th | Fixed now | `productLimitError` |
| Step 10 | Overlap | Added now | `rangesOverlap` |
| Step 12 ×16 | Type; size; small; batch; Free 4th; Paid 201st; New album Free; album name ×4; limit; upload fail; scan fail; hourly; daily | Added now | `photos-form.tsx`, `uploadPhoto` (hour/day limits server-sent) |
| Step 19 ×4 | https; invalid; 11th; label w/o link | Fixed now | `linksSchema` |
| Step 20 ×2 | Q w/o A; A w/o Q | Fixed now | |
| Any ×2 | Offline save; held change | Added now | `OFFLINE_MESSAGE`, `heldChanges` notice |

## 4A. Consumer actions

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4A.1 | Who may share/save/follow/report/review | Fixed now | `listing-actions.tsx` |
| BL 4A.2 | Guest → sign in → same listing | Covered | `returnTo` |
| BL 4A.3.1–4A.3.2 | Follow = notify on posts | Covered (notifications Out of my ownership) | |
| BL 4A.3.3 | One tap each way, no confirmation | Fixed now | confirm dialog removed; unfollow added |
| BL 4A.3.4 | Following public; business sees list | Added now | `fb/followers/followers-view.tsx`, `/account/business/followers` |
| BL 4A.3.5 | Line under Follow until followed once | Fixed now | `listing-actions.tsx` (TODO(spec): per-account flag) |
| BL 4A.3.6 | Display name + date only | Added now | |
| BL 4A.3.7 | No export/bulk/API | Covered | none built |
| BL 4A.3.8 | No messaging followers | Covered | |
| BL 4A.3.9–4A.3.14 | Unfollow silent, block unaffected, count public, no buying, hidden listings | Added now / Backend-only | follower count on profile |
| BL 4A.4.1–4A.4.6 | Save private, count public, no notice | Fixed now | save toggle; count on profile |
| BL 4A.4.7, 4A.4.9 | Saved list greys gone items; clear all | Out of my ownership | `(member)` saved page |
| BL 4A.4.8 | Unsave lowers count | Fixed now | unsave added |
| BL 4A.5.1–4A.5.2 | Share via platform share; guests may | Covered | |
| BL 4A.5.3, 4A.5.7 | Anonymous; no tracking params | Fixed now | canonical URL shared |
| BL 4A.5.5, 4A.5.8 | Share count public; once per tap + one line to business | Added now | `countShare`, `stat-totals.tsx` line |
| BL 4A.5.6 | Hidden listing → plain not-available page | Added now | `ListingNotAvailable` |
| BL 4A.6.1–4A.6.2 | Report signed-in; BL 8.9 + shared reasons | Fixed now | 12 reasons |
| BL 4A.6.3 | Once per account, "already reported" | Added now | `listingService.report` |
| BL 4A.6.4–4A.6.8 | Weights, no visible change, reporter told only "received" | Fixed now / Backend-only | "Report received" |
| BL 4A.7.1–4A.7.8 | Blocking both ways; chat read-only; message; once-line; private | Added now (consumer side) | block/unblock + line + chat message in `listing-actions.tsx`; business-side blocking Out of my ownership (chat) |
| BL 4A.8.1–4A.8.6 | Delete account in app and on website; subscription note; reviews kept | Out of my ownership | account; review-screen line Added now (`reviews-section.tsx`) |

## 4B. History

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4B.1.1–4B.1.7 | User's own history, no browsing trail | Out of my ownership | account pages |
| BL 4B.2.1 | Business history kept | Backend-only | |
| BL 4B.2.1.1 | Reports never in business History | Covered | |
| BL 4B.2.2 | History tab, read-only | Covered | `fb/history/history-view.tsx` |
| BL 4B.2.3–4B.2.6 | Admin sees more; retention; never public | Backend-only / Covered | |
| BL 4B.3 | Shared pattern | — | |

## 4C. Reviews

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4C.1 | Signed-in only | Covered | |
| BL 4C.2, 4C.4 | One per account, edit 24 h, 5/day | Backend-only | |
| BL 4C.3 | Owner can't review own listing | Added now | `reviews-section.tsx` |
| BL 4C.5–4C.6 | Stars required, text 2000, photos 5, gate | Covered (photos owned by Reviews doc) | |
| BL 4C.7–4C.9 | Plain average 1 dp; none → no rating; count always shown | Covered | `RatingSummary` |
| BL 4C.10–4C.12 | Free reply, one, editable, re-checked | Fixed now | `fb/reviews/reviews-view.tsx` Edit reply |
| BL 4C.13 | Business can't delete; can report | Added now | "Report review" |
| BL 4C.14–4C.15 | Reviews follow states; never transferred | Backend-only | |
| BL 4C.16 | Two lines before submit | Fixed now | `reviews-section.tsx` |
| BL 4C.17 | Block never removes review | Backend-only | |
| BL 4C.18 | "edited" marker, never re-dated | Added now | `Review.edited` (engagement.ts, append) |
| BL 4C.19 | Rest in Reviews doc | — | |

## 4D. Items on profile

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 4D.1 | Four sections with exact names, only when non-empty, no badge/count | Fixed now | `ItemsSection` |
| BL 4D.2 | Soonest ending first | Covered | |

## 5. Lifecycle

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 5.1 | Shared state machine | Covered | `ListingState` |
| BL 5.2 | Per-state profile/search/dashboard table | Fixed now | `StateBanner` (Pending reason, Deactivated switch on, Suspended read-only + Appeal, Dormant), `ListingNotAvailable` |
| BL 5.2.1 | Overview vs Settings contents | Fixed now | dashboard Overview cards; Settings (edit, deactivate, delete, plans) |
| BL 5.3–5.3.3 | Draft private, never expires, deleted only by owner, counts | Added now | `ListYourBusiness`, `deleteDraft` |
| BL 5.4 | Part 2 has no state effect | Covered | |
| BL 5.5 | Deactivate one tap, never asks why | Fixed now | `settings-view.tsx` |
| BL 5.6 | Dormancy for Free at 24 months | Backend-only (banner Added now) | |
| BL 5.7 | Never transferable, stated at Step 1 | Covered | `basics-forms.tsx` |
| BL 5.8 | Delete states exact days lost, type name | Covered | `settings-view.tsx` |
| BL 5.9 | Retention elsewhere | — | |
| BL 5.10 | Suspended can't delete | Covered | |

## 6. Rules & limits

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 6.1–6.3 | Limits table | Covered | `constants/limits.ts` (+`LISTING_EXTRA_LIMITS`) |
| BL 6.4 | Free/Paid list word for word on Plans screen | Fixed now | `components/business/plan-table.tsx` `PlanComparison` (plan view + `/business`) |
| BL 6.4.1 | Rules win over table | — | |
| BL 6.5–6.7 | No ranking effect; locked shown; rate limits | Covered | |

## 7. Money

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 7.1–7.4 | Plan covers listing; no per-item purchases; service area free | Covered | |
| BL 7.5 | Payment only in app | Covered | `BuyInApp` |
| BL 7.6.1, 7.6.5, 7.7.3 | Drop to Free stays Live; nothing deleted; restored | Added now (notice) / Backend-only | `droppedToFree` notice |
| BL 7.6.6 | Items keep running; said before store cancel | Not web / Covered | plan note |
| BL 7.7.1–7.7.4 | Store handles renewals/refunds | Backend-only / Not web | |

## 8. Moderation

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 8.1–8.6 | Safety Gate scope, product check once, no queue, image scanning | Backend-only | |
| BL 8.7–8.8 | Weighted reports, thresholds | Backend-only | |
| BL 8.9 | Seven listing reasons | Fixed now | `listing-actions.tsx` |
| BL 8.10.1–8.10.5 | Permanently closed: never public; owner message at threshold | Added now (dashboard notice) / Backend-only | `notices` |
| BL 8.11–8.15 | Duplicates warn; false claims; re-check on list change; repair by editing | Backend-only / Covered | |
| BL 8.16 | Never "verified" wording/badge | Fixed now | amenities/claims plain text; "Confirmed" used for owner-only contact status |
| BL 8.17.1–8.17.10 | Appeals | Added now (Appeal button) / Backend-only | `useAppeal` |
| BL 8.18.1–8.18.4 | No-guarantee line, exact, once, below content | Covered | `NoGuaranteeLine` |
| BL 8.19 | Abuse table (no new rules) | — | |

## 9. Discovery & ranking

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 9.1–9.9 | Filter then rank; Nearby / Also available; no cap | Backend-only / Covered | search view (not my file) shows groups |
| BL 9.10 | Card location line variants | Fixed now | `components/business/location-line.ts` |
| BL 9.11 | Reach badge = service area | Fixed now | `reachBadge` |
| BL 9.12–9.16 | Matching, new listings, no pay-to-rank | Backend-only | |
| BL 9.17 | Filter list incl. How they work, Who they sell to | Added now | `features/search/filter-panel.tsx`, `search-params.ts` (provider filtering Out of my ownership) |
| BL 9.17.1–9.17.4, 9.18 | Switch semantics; no rating/photos/language filters | Covered | |
| BL 9.19–9.22 | Seven sorts | Covered | `search-params.ts` |
| BL 9.24 | Open now in business zone | Covered | `isOpenNow` |
| BL 9.25 | Online status heartbeat | Out of my ownership | Chat |
| BL 9.26.1–9.26.7 | Response time public, rate private, ≥5 leads, Fast response | Added now | dashboard/analytics response tiles (rate format TODO(spec)) |
| BL 9.27–9.29 | Surfaces; hidden states nowhere; profile public | Fixed now | browse/related filter Live only |

## 10. Notifications

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 10.1–10.4, 10.6–10.10 | Eleven listing notices, channels, no opt-out, no push | Out of my ownership / Backend-only | notification centre; dashboard shows in-app `notices` |
| BL 10.5 | Profile prompts on dashboard, e.g. photos line | Added now | dashboard notices |

## 11. Admin controls

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 11.1–11.11 | Admin roles, actions, screens, passive reports, settings | Out of my ownership | `frontend-admin` |
| BL 11.6 | Owner told of admin corrections; History "NAAMPATA team" | Covered | history mock row, notices |

## 12. Analytics

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| BL 12.1 | Own numbers, items, response on every plan | Added now | `fb/analytics/analytics-view.tsx` |
| BL 12.2 | Four whole-number counts, 7d/30d/all | Covered | `StatTotals` |
| BL 12.3 | Contacts/saves/shares public; views private | Fixed now | hints + profile counts |
| BL 12.4 | "A contact is a tap" line | Covered | |
| BL 12.5–12.6, 12.12.4 | Never shown: who viewed/shared, rank, score, competitors, search terms | Covered | |
| BL 12.5.1 | Followers named, others not | Added now | followers page |
| BL 12.7 | Profile Strength: Part 2 steps equal, % = filled/12, why line each | Covered / TODO(spec) | `fb/lib/profile-strength.ts` (why lines except photos unworded) |
| BL 12.8–12.14 | Admin-only analytics | Out of my ownership / Backend-only | |

## 13. Edge cases

| # | Situation | Status | Where |
|---|---|---|---|
| 13.1–13.3 | Map fails / recovers / per platform | Fixed now | `pin-section.tsx` |
| 13.4–13.7 | GPS refused/inaccurate; sea/country; city mismatch | Covered / Added now | pin checks |
| 13.8 | City missing → nearest city | Covered | |
| 13.9–13.11 | Shared address; second account | Backend-only | |
| 13.12 | Account deleted with listing | Out of my ownership | |
| 13.13, 13.15 | Plan lapses (also while suspended) | Backend-only | |
| 13.16 | City → National regrouping | Backend-only | |
| 13.17 | Pin to another city: confirm, zone updates | Added now | "Your pin is not in…" pick list |
| 13.18 | Physical can't remove pin | Added now | remove only for non-physical |
| 13.19–13.20 | Step 2 switches keep pin/street; banner | Covered | dashboard banner |
| 13.21 | Gate down → Pending, "being checked" | Added now | `after-publish.tsx` |
| 13.22–13.25 | Scan spend, text fails, blocked image, banned list | Backend-only | |
| 13.26 | Invalid phone shows expected format | Added now | per-country hint |
| 13.27 | Neither phone nor email | Covered | |
| 13.28–13.29 | Dead link; banned domain | Backend-only | |
| 13.30–13.31 | No category → Other/typed; banned Other | Added now / Backend-only | |
| 13.32–13.33 | No auto re-categorise; can't delete used category | Backend-only | |
| 13.34–13.36 | Two owners; sale; closed business | Covered / Backend-only | |
| 13.37 | Typed language | Added now | |
| 13.38–13.39 | Customer abroad sees business zone; DST | Added now / Covered | |
| 13.40–13.41 | Online status | Out of my ownership | |
| 13.42 | <5 replies → no figure | Added now | |
| 13.43–13.44 | Lost internet; phone→web shared Draft | Covered / Backend-only | |
| 13.45–13.53 | Follow/block/unfollow/clear/export/message/deleted/share hidden/saved deleted | Added now / Out of my ownership | |
| 13.54 | No public Q&A | Covered | |
| 13.55–13.59 | Search analytics | Backend-only | |
| 13.60–13.63 | Banned name edit; hours edit; repeated edits; failed edit | Added now / Backend-only | mock FIELD_REJECTED |
| 13.64–13.65 | One review shows 5.0 (1); none shows no rating | Covered | |
| 13.66–13.68 | Review removal; block; deactivated | Covered / Backend-only | |
| 13.69–13.71 | Appeals | Added now / Backend-only | |
| 13.72 | Abandoned Draft | Added now | |
| 13.73–13.74 | Accessibility; max text size | Covered | |
| 13.75–13.76 | Rename after printing link; same names | Fixed now | `urlPath` |
| 13.77 | Deleted page → 410 | TODO(spec) | middleware |
| 13.78 | Hidden page crawled → noindex | Fixed now | |
| 13.79–13.80 | App links; EU visitor | Not web / Out of my ownership | |
| 13.81–13.82 | Offline reading/saving | Covered / Added now | |
| 13.84–13.85 | Duplicates on two accounts; export | Backend-only / Out of my ownership | |
| 13.86 | No products → no section, dashboard prompt | Added now | |
| 13.87–13.90 | Slow suggestions; duplicate product (case/punct ignored); Cakes vs Chocolate Cakes; delete at 5 | Fixed now | `productKey` |
| 13.91–13.92 | Drop to Free: 5 oldest shown, owner told, next hidden shows on delete | Added now | `ProductsForm`, dashboard notice |
| 13.93–13.96 | Product names | Backend-only | |
| 13.94 | Phone number typed as product | Added now (mock server) | `checkProduct` |
| 13.97–13.101 | Former-user review; not-a-product list; Switch? edge cases | Backend-only / Added now | |
| 13.102 | Area empty → city alone; question may appear | Added now | |
| 13.103 | Separator in area | Fixed now | |
| 13.104 | Two spellings | Backend-only | |
| 13.105 | City change clears area | Added now | `fromAddress`, `AddressForm` |
| 13.106–13.108 | Area gate; small town circle; someone else's email | Backend-only / Added now | email verification |
| 13.109 | Factory ticks Handmade → plain text | Covered | |
| 13.110 | Typed type matches category → pick it | Added now | |
| 13.111–13.116 | Auto category creation | Backend-only | |
| 13.117–13.120 | Area check vs pin | Added now (mock) / Backend-only | `areaChecked`, area question |
| 13.121 | Not now hides card until pin moves | Added now | `answerAreaQuestion(null)`, `saveListing` |
| 13.122–13.124 | Area centre points; GeoNames moves; synonyms | Backend-only | |
| 13.125 | Non-physical may remove pin | Added now | `removePin` |
| 13.126 | Drop to Free with albums / >3 photos | Added now | photos form + public filter |

## 14. Dependencies

| Rule | Paraphrase | Status |
|---|---|---|
| BL 14.1–14.3 | Dependency lists | — (informational) |

## Open TODO(spec) items

1. BL 3.13.2 — no translation-file layer exists in the app.
2. BL 3.16.5 / 13.77 — HTTP 410 for deleted listings needs middleware.
3. BL 3.20.3 — on-device cache of contact details (service worker).
4. Step 4 City — searchable list with place aliases needs a geo search endpoint.
5. BL 4.3.7 — real tree delivers Other rows (mock synthesises).
6. BL 4.4.15 / ML 6.10 — whether the daily map limit lets the wizard skip the pin (treated like a map failure).
7. BL 4.8.2 — document version numbers come from the legal CMS.
8. BL 4.10.5 — language list is placeholder data.
9. BL 4A.3.5 — "followed once" flag should come from the account (kept per browser).
10. BL 4A.6 — optional report details field is not defined in BL.
11. BL 9.10 / Rulebook 4.9.1 — "Serves [viewer's country]" needs the viewer's country on the card.
12. BL 9.17 — Area filter only for a single-city viewer (current gate also allows regions).
13. BL 9.26.2 / 12.2 — response-rate display format.
14. BL 12.7 — "why it matters" lines unworded except photos.
15. BL 4D — no public URL for item detail pages.
16. BL 3.2.2 — verify-email route owned by Accounts.
17. Category data — real category tree file.
