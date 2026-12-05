# Spec coverage — Accounts & Login (AL)

Scope: `frontend-user` (consumer web app / website). Status values:

- **Covered** — already correct before this pass
- **Added now** / **Fixed now** — implemented or corrected in this pass
- **Backend-only** — the web app shows the correct UX; the API enforces the rule
- **Not web** — app-only per the spec
- **Out of my ownership** — needs a change in files owned by another stream (see the end)
- **TODO(spec)** — the spec is silent or ambiguous; a `// TODO(spec)` marks the code

Paths are relative to `frontend-user/src/`. Demo triggers for every error and state are listed in the
"Development preview" panel on `/login` (`features/auth/demo-accounts.tsx`, `services/mock/account.data.ts → mockAuthTriggers`).

## 1–2. Purpose, who uses it, words used

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 1 | One account = one person; join by email / Google / Apple; stay signed in; see sessions; new-sign-in warning; codes by email | Covered / Added now | `features/auth/*`, `features/account/*` |
| 2 Guest | Browse, search, view, Contact Us; cannot post | Covered | `app/(public)/contact`, middleware guards `/account` |
| 2 Unverified | Signed in, read-only, can finish verification, cannot post | Added now (banner, verify card, `/verify` start, `useCanPost`) | `components/account/account-state-banner.tsx`, `features/account/verify-email-card.tsx`, `features/account/use-can-post.ts`; posting gates in other features → Out of my ownership |
| 2 Verified | Full use; verification never shown as a badge | Fixed now (removed "Verified" badge from the email card) | `features/account/email-card.tsx` |
| 2 Admin | Admin sees accounts only in the Admin Panel | Out of my ownership | `frontend-admin` |
| 2 | No "business account" type; a business is a listing owned by the account | Covered | `types/user.ts` (`roleOf`) |
| 2 Words | Session, session token, known-device key, code | Backend-only (token in httpOnly cookie; known-device key server-made) | `services/auth.service.ts`, `constants/auth.ts` |

## 3. User flows

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 3 platform table | Web shows Email · Google · Apple | Covered | `features/auth/provider-buttons.tsx` |
| 3.1.1 | Join: email, first name, last name, password (Section 4 rules) | Fixed now (exact errors, counters, name normalising) | `features/auth/join-form.tsx`, `schemas/auth.schema.ts` |
| 3.1.2 | Marketing box, never pre-ticked, exact wording | Covered / Fixed now (wording from `AL_TEXT`) | `join-form.tsx` |
| 3.1.3 | "Agree and join" + 18+/Terms/Privacy line; consent and marketing recorded with wording | Fixed now (wording sent as consent record) | `join-form.tsx`, `consent-line.tsx`, `auth.service.ts → JoinInput.consent` |
| 3.1.4 | 6-digit code to the email → Verified | Covered / Fixed now | `verify-view.tsx`, `code-step.tsx` |
| 3.1.5 | Land signed in; from "Add your business" continue to BL Step 1 | Covered (returnTo carried through join → code → consent) | `join-form.tsx`, `use-auth-step.ts` |
| 3.1.6 | Unverified if code never entered; resend; no marketing; first proof ends other sessions | Added now (session kept as Unverified, banner, resend) / Backend-only (ending sessions, marketing gate) | `auth.service.ts`, `account-state-banner.tsx` |
| 3.1.7 | Country from device region or IP; capital time zone; nothing asked | Added now (region hint sent; time zone shown in Settings) | `use-auth-step.ts → regionHint`, `features/account/country-card.tsx` |
| 3.2.1–2 | Provider returns ID/email/name; linked ID signs in | Added now (callback page + mock chooser) | `provider-callback-view.tsx`, `provider-buttons.tsx` |
| 3.2.3 | Email match → password + email code (code only if no password); never merge on email alone | Added now | `features/auth/link-view.tsx`, `app/(auth)/link-account` |
| 3.2.4 | New account: verified email, no password, one age-and-terms screen with marketing box | Added now | `features/auth/consent-view.tsx`, `app/(auth)/join/consent` |
| 3.2.5 | Apple name only first time; ask names if missing | Added now | `consent-view.tsx` (needsName) |
| 3.2.6 | Apple relay address stored as normal email | Backend-only (accepted by email rule) | `schemas/auth.schema.ts` |
| 3.2.7 | Provider account may set a password later (AL 3.7) | Added now | `features/account/password-card.tsx` → `/forgot-password` |
| 3.2.8 | Linking sends a security notification and a History row | Backend-only | — |
| 3.3.1 | Email, password, "Sign in" | Covered | `sign-in-form.tsx` |
| 3.3.2 | Valid session token → signed in at once | Covered (middleware redirects `/login`, `/register` to `/account`) | `middleware.ts` |
| 3.3.3 | New session → email code | Covered / Fixed now | `auth.service.ts → signIn`, `verify-view.tsx` |
| 3.3.4 | New-sign-in alert from unknown installation | Backend-only (History row demoed) | `services/mock/account.data.ts` |
| 3.4 | Session lasts until sign-out / ended / 90 days idle; unlimited sessions | Backend-only (UX text shows 90 days) | `sessions-card.tsx` |
| 3.5 | Sign out: this session only; key stays | Added now (Settings row) / Covered (user menu) | `features/account/use-sign-out.ts`, `settings/page.tsx` |
| 3.6 | Session list: app/web, device label, city, last active, this-device; Sign out per row; Sign out of all others | Fixed now (new `Session` shape, per-row incl. this device, bottom button) | `sessions-card.tsx`, `types/user.ts` |
| 3.6 app version | Stored per session, app only | Not web (type carries `appVersion`) | `types/user.ts` |
| 3.7.1–2 | Forgot password: email; neutral message | Fixed now (exact wording) | `forgot-form.tsx` |
| 3.7.3 | Code, then new password | Fixed now (code screen first, then password) | `forgot-form.tsx`, `new-password-form.tsx` |
| 3.7.4 | Fresh session, others ended, notification | Fixed now (lands signed in) / Backend-only | `auth.service.ts → resetPassword` |
| 3.8 | Change password: current then new; "Wrong password."; others end; provider-only uses 3.7 | Fixed now (wording, no invented rule, set-password path) | `password-card.tsx` |
| 3.8.1 | Forced password change after leak check; cannot skip; New + Confirm → Save | Added now | `forced-password-view.tsx`, `app/(auth)/password-required` |
| 3.9.1 | Password (or provider re-sign-in) then new email; "Wrong password."; lock applies | Fixed now | `email-card.tsx`, `user.service.ts → requestEmailChange` |
| 3.9.2 | Code to new email; becomes login; others end; one neutral refusal message | Fixed now (code now actually verified; "This email can't be used.") | `email-card.tsx` |
| 3.9.3 | Old email works until step 2; old email locked 90 days | Covered (UX text) / Backend-only (lock) | `email-card.tsx` |
| 3.9.4 | Warning to old email with one-time 7-day Undo page: old email back, sessions & keys dropped, new password confirmed by code | Added now | `features/auth/undo-email-view.tsx`, `app/(auth)/undo-email` |
| 3.9.5 | Provider-only accounts can change but not remove email | Covered (no remove action exists) | `email-card.tsx` |
| 3.9.6 | Marketing choice follows new address | Backend-only | — |
| 3.9A | Sign-in methods list; Remove needs password + code (code only without password); last method greyed with exact line; History + notification | Fixed now (real remove flow with code; greyed line; Add) | `sign-in-methods-card.tsx` |
| 3.10 | Phone optional: stored, not verified, not login, never public; listing phones separate | Fixed now (own card; add/change/remove; "not verified") | `features/account/phone-card.tsx` |
| 3.10 listing phone reuse | Verified listing number stays verified on the account | Out of my ownership (BL) / Backend-only | — |
| 3.11 | Delete account per Deletion Logic & Rulebook 11.2; recovery only by fresh sign-in | Added now (recover screen after fresh sign-in; old sessions can't cancel) / TODO(spec) (Deletion Logic doc not supplied) | `data-card.tsx`, `recover-view.tsx`, `app/(auth)/recover` |
| 3.11 public page | Rulebook 11.10: public page, states deleted/kept, store subscriptions, email + code first, neutral answer | Added now | `app/(public)/delete-account/page.tsx`, `features/account/public-deletion-flow.tsx` |
| 3.12 | Contact Us: name, email, subject 120, message 2,000; one open ticket per email; bot check after rapid attempts; pre-filled when signed in; account ID attached; replies by email | Fixed now (counters on all fields, bot check, "joined your open ticket") | `features/support/contact-form.tsx`, `services/support.service.ts` |

## 4. Screens & fields

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 4 intro | Every field has a live counter and stops at the limit; errors under the field in English | Fixed now (counters on email, names, passwords, contact, phone) | all forms above |
| 4.1 Email | Format, max 254, lowercase; disposable rejected; Apple relay accepted; "Enter a valid email" / "This email service is not allowed" | Fixed now | `schemas/auth.schema.ts`, `features/auth/errors.ts` |
| 4.1 Names | 1–50, letters any script, spaces, hyphen, apostrophe; trimmed, spaces collapsed; stored as typed; "Enter your first/last name" | Fixed now / TODO(spec) (one message for empty and invalid) | `schemas/auth.schema.ts` |
| 4.1 Password | 8–64 any chars; compromised list; not the email; strength meter; three exact messages | Fixed now | `schemas/auth.schema.ts`, `password-input.tsx` |
| 4.1 Marketing / consent / providers | Box text, never pre-ticked; consent in button area; provider buttons per platform | Covered / Fixed now | `join-form.tsx` |
| 4.1 Name rules | Public as first name + last initial; ≤5 changes / 30 days; text moderation on save | Added now (limit message, moderation message) / Backend-only (check itself) | `features/account/name-card.tsx` |
| 4.2 | Six boxes, auto-submit, masked "We sent a code to h•••@gmail.com", Resend greyed 60 s with countdown, Change email, 3 exact errors, OS auto-fill | Fixed now (masked email, Change email, exact errors, boxes reset on every failure) | `code-input.tsx`, `code-step.tsx`, `mask.ts` |
| 4.3 | Sign-in screen elements incl. "New here? Join" | Fixed now | `sign-in-form.tsx` |
| 4.4 | Forgot screen: Email → Send code → code → New + Confirm → Save; "The two passwords don't match." | Fixed now | `forgot-form.tsx`, `new-password-form.tsx` |
| 4.5 | Settings → Account rows in order (name, email, country ≤1/24 h with capital TZ, phone "not verified", password set/change, methods, notifications, sessions, History, Sign out, About pages, Delete with Export beside it) | Fixed now | `app/account/(member)/settings/page.tsx`, `profile/page.tsx`, `security/page.tsx`, `country-card.tsx`, `data-card.tsx` |
| 4.6 | Sessions rows and confirm dialog for all-others | Fixed now | `sessions-card.tsx` |
| 4.7 | Contact form = AP 4.14 fields | Covered / Fixed now | `contact-form.tsx` |
| 4.8 | History: intro line, Rulebook 9.8.3 fields, 9.8.6 events only, newest first, 50/page, chips All·Security·Money·Safety·Changes (Changes = Account + Own posts), tap opens link, exact empty and error text with Retry, read-only | Fixed now (mock had listing events; chips mapping; exact copy; row fields; links) | `app/account/(member)/history/page.tsx`, `types/user.ts`, `services/user.service.ts → history` |

## 5. Lifecycle & states

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 5.1 Unverified | Banner "Verify to post" to owner | Added now | `account-state-banner.tsx` (site-wide via site header) |
| 5.1 Active | No badge | Fixed now | `email-card.tsx` |
| 5.1 Restricted / Suspended | Login works; posting limited/blocked; owner sees it; Under-18 blocks sign-in | Added now (banner) / TODO(spec) (banner and blocked-sign-in wording) | `account-state-banner.tsx`, `auth.service.ts` (`SIGN_IN_BLOCKED`) |
| 5.1 Deletion pending | Hidden and signed out; recover by fresh sign-in (window or held) | Added now | `recover-view.tsx` |
| 5.1 Deleted / Permanently removed | Cannot sign in | Backend-only | — |
| 5.1 transitions | Only the listed transitions; recovery restores previous state & end dates | Backend-only | — |
| 5.2 | Session states; dead token shows Sign-in with "Please sign in" only | Added now | `middleware.ts`, `hooks/use-require-auth.tsx`, `sign-in-form.tsx`, `flow-expired.tsx` |

## 6. Rules & limits

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 6.1 table | 6 digits; 10 min; 5 tries; 60 s resend; 5/h & 10/day per email; 20/h per IP | Added now (constants, resend timer, error mapping) / Backend-only (enforcement, expiry checked server-side only) | `constants/auth.ts → AL`, `code-input.tsx` |
| 6.1 over limit | "Too many attempts. Try again later." | Added now | `errors.ts` (`RATE_LIMITED`) |
| 6.1 counters | Codes hashed, never logged; two counters (Forgot / Sign-in) | Backend-only (mock mirrors two counters) | `auth.service.ts → countSend` |
| 6.2 | 8–64; lock 5 in 15 min for 30 min; known device not stopped; exact lock message, also for unknown emails; IP limit 50/h; hashing; "Wrong email or password" | Fixed now (exact messages, lock notice with Forgot link) / Backend-only (counting, IP, hashing) / TODO(spec) (IP-wait wording) | `sign-in-form.tsx`, `errors.ts` |
| 6.3 | 90-day idle; unlimited; token httpOnly cookie; known-device key; code for password sign-in | Covered / Backend-only | `api-client.ts` (credentials include), `auth.service.ts` |
| 6.4 | One account per email/Google/Apple; normalisation; release rules; never a badge; 18+ self-confirmation; Under-18 handled by admin | Backend-only / Covered (18+ consent line) / TODO(spec) (stored lowercase vs as typed) | `schemas/auth.schema.ts` |
| 6.5 | Bot challenge after rapid-fire attempts on Join, Sign-in, Forgot, Contact (never first) | Added now (placeholder widget + flow) / TODO(spec) (provider) | `features/auth/bot-challenge.tsx` |
| 6.6 | Only platform difference = sign-in buttons | Covered | `provider-buttons.tsx` |

## 7. Money

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 7 / 7.1 | Nothing sold; account codes by email only, never SMS | Covered (no SMS path in accounts) | — |
| 7.2 | Listing phone codes (WhatsApp/SMS, countries, limits, spend alerts) | Superseded by client decision: no listing codes, no SMS provider. The WhatsApp code stays only for the Affiliate join step | — |
| 7.2.1 | Listing email codes use AL 6.1 rules | Out of my ownership (BL) | — |
| 7.3 | Providers swappable by admin | Backend-only | — |

## 8. Moderation & safety

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 8.1 table | Automatic answers to each abuse path | Covered by the rows above (neutral messages, link needs password + code, lock, sessions list, name cap, marketing for Verified only) / Backend-only | — |
| 8.2 | AI text check on names at join and every change; no post-publish checks | Added now (refusal message) / Backend-only | `name-card.tsx`, `errors.ts` |
| 8.3 | Hashing; emails and phones shown masked; no fingerprints; city from IP; provider IDs never shown | Fixed now (masked email/phone on code screens, Settings, user menu) / Backend-only / TODO(spec) (scope of masking) | `features/auth/mask.ts`, `settings/page.tsx`, `components/layout/user-menu.tsx` |

## 9. Discovery

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 9 | Accounts not searchable/listed; name only inside own content; no public profile | Covered (no profile page; copy states it) | `profile/page.tsx` |

## 10. Notifications

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 10 table (all rows) | Account verified, new sign-in, reset requested, password changed, email changed (old address), provider added/removed, sessions ended by admin, name limit, 8.5 rows | Backend-only (sending) / Added now (name-limit message on screen; matching toasts and History reasons in mock) | `name-card.tsx`, `verify-email-card.tsx`, `sign-in-methods-card.tsx` |
| 10.1 | Known-device key logic and drop cases; alerts ignore quiet hours | Backend-only (UX copy on sessions card) | `sessions-card.tsx` |
| 10 codes | Code email wording; security notices can't be turned off; codes never in push/in-app | Backend-only / Added now ("can't be turned off" line) | `notifications/page.tsx` |
| 10.1.1 | Push before sessions end | Not web / Backend-only | — |
| 10.2 | Marketing collected at join and shown as a switch | Fixed now (Rulebook 8.3.1 single-switch page, marketing switch last, new consent record on change) | `notifications/page.tsx` |
| Rulebook 8.12.5 | One-click unsubscribe, no sign-in, no "are you sure?" | Fixed now (was a confirm button) | `features/account/unsubscribe-view.tsx`, `app/(public)/unsubscribe` |

## 11. Admin controls

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 11.1 | Account Detail identity/sessions/History blocks; "End all sessions" | Out of my ownership | `frontend-admin` |
| 11.2 | Search by email/phone/ID; provider IDs never shown | Out of my ownership | `frontend-admin` |
| 11.3 | Every constant editable, live within 5 min | Out of my ownership / TODO(spec) (web bundle copies constants) | `constants/auth.ts` |
| 11.4 | Alerts | Out of my ownership / Backend-only | — |
| 11.5 | Support agent reduced view | Out of my ownership | `frontend-admin` |

## 12. Analytics

| Rule | Paraphrase | Status | Where |
|---|---|---|---|
| 12 admin metrics | Sign-ups, verification rate, marketing yes, sign-in success, sessions, codes, locks, changes | Out of my ownership / Backend-only | — |
| 12 own sessions / own History | User sees own sessions and History | Covered | `sessions-card.tsx`, `history/page.tsx` |

## 13. Edge cases

| Situation | Status | Where |
|---|---|---|
| Code never arrives → resend after 60 s; after 3 sends "Check spam, or try another email" | Added now | `code-step.tsx` |
| Email provider down → "Code delayed, trying again"; sign-up saved as Unverified | Added now | `code-step.tsx`, `auth.service.ts → join` |
| Google/Apple down → button "Temporarily unavailable"; email still works | Added now | `provider-buttons.tsx` |
| Apple first sign-in without name → asked on next screen | Added now | `consent-view.tsx` |
| Apple relay bounces → banner asks for normal email; stays Verified | Added now / TODO(spec) (wording) | `account-state-banner.tsx` |
| Provider email match, wrong password ×5 → normal lock, not linked | Added now | `link-view.tsx`, `auth.service.ts → linkProvider` |
| Joined by email then Google/Apple → password + code once; marketing kept, box not shown | Added now | `link-view.tsx` |
| Joined by provider, Forgot password → works, both methods | Added now | `forgot-form.tsx`, `auth.service.ts → resetPassword` |
| Ticks marketing but never verifies → stored, nothing sent | Backend-only / Added now (hint on switch) | `notifications/page.tsx` |
| Unsubscribe then switch on → new consent record | Added now | `notifications/page.tsx`, `unsubscribe-view.tsx` |
| Stolen session token → owner ends it in sessions list | Covered | `sessions-card.tsx` |
| Locked while owner tries → exact message; Forgot still works | Fixed now | `sign-in-form.tsx` |
| Deletion pending, old session used → only fresh sign-in recovers | Added now | `recover-view.tsx` |
| Deletion pending, someone joins with same email → blocked (handled like "email in use") | Backend-only (mock treats as taken) | `auth.service.ts → join` |
| Join with email already on an account → normal code screen, no code works, nothing on screen says so | Added now | `auth.service.ts → join` |
| Join with locked/banned email → same as above | Added now (mock) / Backend-only | same |
| Listing phone/email belongs to someone else; WhatsApp/SMS failures; country lists | Out of my ownership (BL) | — |
| Code spend alerts | Backend-only | — |
| Name fails moderation → previous name kept, "This name isn't allowed." | Added now | `name-card.tsx` |
| Admin ends all sessions → Sign-in screen on next action | Added now ("Please sign in" on dead session) | `use-require-auth.tsx` |
| App reinstalled | Not web | — |
| Two sign-ups race | Backend-only | — |
| No email and no Google/Apple → cannot join | Covered | — |
| Takeover changes → History rows the intruder can't edit | Covered (History read-only) | `history/page.tsx` |
| Undo after 7 days or twice → "This link has expired. Contact us." | Added now | `undo-email-view.tsx` |
| Remove only sign-in method → not possible | Fixed now | `sign-in-methods-card.tsx` |
| History row can't be written → change fails with normal "try again" | Backend-only (every mutation surfaces its error) | — |

## 14. Dependencies

| Item | Status |
|---|---|
| Business Listing requires a verified account (BL 3.2) | Out of my ownership (wizard already checks `emailVerified`; its CTA links to `/account/profile`, which now holds the verify card) |
| Deletion Logic document | TODO(spec) — not supplied; deletion and recovery copy is placeholder |
| Technical Stack (password list, disposable list, phone library, bot challenge provider) | Backend-only / TODO(spec) for the bot provider and phone library |
| PRD-02 lawyer wording for consent and marketing box | TODO(spec) |

## Needs changes outside my ownership

1. **Posting gates for Unverified accounts (AL 2, AL 5.1, Rulebook 10.3.2)** — chat start (`features/listing/listing-actions.tsx` already checks), reviews, Requests (`features/requests/request-form.tsx`, `app/account/(member)/requests/new`), item/auction actions: use `useCanPost()` from `features/account/use-can-post.ts` and show "Verify to post" with a link to `/account/profile`.
2. **List My Business needs a verified email (BL 3.2, AL 3.1 step 5)** — `features/business/wizard/listing-wizard.tsx` already blocks; no change needed beyond keeping the `/account/profile` link (verify card lives there now).
3. **Admin Panel AL 11.1–11.5** (`frontend-admin`): Account Detail identity block (email verified/unverified, phone unverified, Google/Apple linked yes/no, join date & platform, 18+ date, marketing yes/no with date, state), read-only sessions list, History with admin names, Super Admin "End all sessions" with reason; search never shows provider IDs; Platform Settings for every AL constant; alerts; Support Agent reduced view with History showing "NAAMPATA team".
4. **Listing phone/email codes (AL 7.2, 7.2.1, AL 13 rows on WhatsApp/SMS)** — Business Listing stream: exact screens "We could not send the code to this number…" and "Phone codes are not available in this country yet."
5. **`src/schemas/support.schema.ts`** (shared): Contact Us email error says "Enter a valid email address." — AL's wording elsewhere is "Enter a valid email" (no AL rule for Contact; optional alignment).
6. **`src/features/support/unsubscribe-view.tsx`** is now unused (the page uses `features/account/unsubscribe-view.tsx`); its owner may delete it.
7. **`app/providers.tsx`**: `AuthBootstrap` treats any `me()` failure as signed out; a 401 from an ended session could also route to `/login?reason=session` (AL 5.2). Currently handled by the `/account` guard.

## TODO(spec) list

- AL 4.1: one error line for empty and invalid names — confirm a separate invalid-characters wording.
- AL 4.1 vs 6.4: email "stored lowercase" vs "stored exactly as typed".
- AL 4.3: no wording for an empty password on sign-in.
- AL 4.2: what "Change email" does to an Unverified account already created by a mistyped join (web signs out and refills Join).
- AL 4.5: no wording for the once-per-24-hours Country limit.
- AL 3.9A: adding Google/Apple from Settings is implied but not described.
- AL 3.9: no wording for the finished Undo page.
- AL 3.10: phone format/library not named (E.164 used).
- AL 3.11 / Deletion Logic: confirmation steps, recovery screen and public page wording.
- AL 3.12 / AP 4.14: no max length for the Contact name (100 used).
- AL 5.1: Restricted / Suspended banner wording; AL 6.4 Under-18 blocked sign-in wording.
- AL 6.2: no wording for the per-IP wait.
- AL 6.5: bot challenge provider (Technical Stack) — placeholder widget.
- AL 8.3: "Email and phone shown masked on screens" — applied to code screens, Settings, user menu; confirm whether the profile row should mask too (it does now).
- AL 11.3: constants live in Platform Settings; the web bundle carries copies until a settings endpoint exists.
- AL 13 Apple relay bounce banner wording.
- Rulebook 8.12.3 hint for accounts that can't receive marketing yet.
- Rulebook 11.8.5 export cooldown message.
