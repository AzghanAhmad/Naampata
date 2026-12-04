# Coverage: Plans, Requests, Reviews, Chat (web app)

Only gaps and fixes. Mock-first; unknowns are `TODO(spec)` in code.

## Subscription Plans (SP)
- SP 4.2 row 1: toggle default was Yearly -> Monthly. FIXED
- SP 4.2 row 3 / 4.2.4: current badge now per billing period; billed amount largest, yearly monthly-equivalent smaller below. FIXED
- SP 4.2 row 8: Terms / Privacy / Refund Policy links added. FIXED
- SP 4.2 row 9 / 13.3: duplicate-store warning (type + UI; mock has none). FIXED
- SP 4.2.3: no saved price -> no price, only the "Final price is confirmed in the app." line. FIXED
- SP 4.2.3 both stores' prices when they differ: TODO(spec) (needs per-store copy from API).
- SP 4.4: Billing rewritten: "Paid Plan - Yearly" + store, listing name / "No listing yet", renewal date + price, "Ends on [date]. It will not renew.", grace banner, price-change banner (SP 10.2). FIXED
- SP 4.4 Fix Payment button / Manage link: app-only deep links, text instructions only. TODO(spec)
- SP 3.6 cancel line is Rulebook 2.3.13 wording, not in SP: TODO(spec)
- SP 11: admin read-only plan view, purchase-block appeals, watch list -> admin app (outside).

## Requests (RQ)
- RQ 4.1 error messages, placeholders, helper text, live counters: exact wording. FIXED
- RQ 4.1.3.1 emergency line exact, above Post; RQ 4.1.2 line under Post. FIXED
- RQ 4.1.3 live message; capped / no-match variants need delivery count: TODO(spec)
- RQ 4.1 photos (0-3): BUILT (optional, JPEG/PNG/WebP, 5 MB, thumbnails with remove, stored on the request; Paid sees them, Free sees a photo count). The RQ 13.16 upload-time scanner is still TODO(spec). "Use my current location": not built. TODO(spec)
- RQ 4.1 category picker is a flat chip list, not a searchable multi-level tree. TODO(spec)
- RQ 8.1 links blocked in text ("Requests can't contain links."). FIXED
- RQ 6.2 / 13.3 daily limit message (3/day Free, 10/day Paid per BL 6.4, all rows count), RQ 6.3 duplicate-text message. FIXED (API and mock)
- RQ 5.2 Repost: new form pre-filled from old request (?from=). FIXED
- RQ 4.4 My Requests: tabs, reach badge, categories, location, "Expires in" rounding (RQ 4.2.1), "[N] businesses responded", Checking... + held text, Under review / Hidden labels, Clear closed and expired (exact confirm). FIXED
- RQ 5.3 actions per state; Repost locked under review / emergency-hidden; Rule-hidden Live shows Repost; Removed has none. FIXED
- RQ 10 row 12: Mark as Solved popup when >=1 response. FIXED; target is a placeholder until the RV 3.2 picker screen exists. TODO(spec)
- RQ 4.5 business tabs (5): New / Responded / Closed-Expired / Dismissed / Sent. Dismiss one tap no confirm, Restore, Clear all (New, Closed-Expired), ended leads greyed with badge, newest first. FIXED
- RQ 4.3 / 4.3.1 lead page: Free summary vs Paid full, first photo, reach badge, poster line, no-guarantee line (exact), Report with reasons, Block. FIXED
- RQ 6.4 button states: Respond / Open your chat / upgrade / "This listing can't reply to this poster.". FIXED
- RQ 10 rows 1-11 notifications: no account notifications page in my paths to host them. NOT BUILT
- RQ 11, RQ 8 matching, RQ 9.3 ranking, RQ 12.3: backend / admin.

## Reviews (RV)
- RV 4.4 star breakdown only when count > 0; "(count)" next to rating. FIXED
- RV 4.3 "Edited" label (review and reply), reply date shown. FIXED
- RV 6.5 Helpful: guest -> sign in, disabled on own listing, tap again removes. FIXED (vote not persisted; TODO(api))
- RV 8.2 report reasons incl. "Not a real customer" / "Not about this business or item" (listing and business views). FIXED; reason not sent (listingService.reportReview takes id only; file not mine).
- RV 3.1 single combined disclosure line; offline message (RV 13.14); posting shows "Checking...". FIXED
- RV 4.1 review photos (0-5): TODO(spec), uploads off.
- RV 13.13 second review on same listing, RV 6.1 daily cap: need server state. TODO(spec)
- RV 12 business dashboard: reply rate + unanswered count, Edited and Helpful shown; 7/30-day windows: TODO(spec)
- RV 3.3 My Reviews (edit 24 h, delete confirm, state): no page exists under my paths; needs a member page. NOT BUILT
- RV 3.7 / 5.4 item reviews: item files (outside).
- RV 10 notifications, RV 11 admin, RV 8.3 fraud: backend / admin.

## Chat (CH)
- CH 4.3 safety popup once per account (service flag), tapping the strip re-opens it. FIXED
- CH 4.2 menu: Report, Block (confirm), Archive; online dot; pinned Request card with own state / "Request no longer available". FIXED
- CH 4.5 poster mask line, read-only line (same for every cause, CH 6.6). FIXED
- CH 4.1 first 60 chars, online dot, empty "No chats yet.". FIXED
- CH 6.2 20/min then "Please wait 60 seconds." with countdown; text stays on all failures; offline "You're offline."; word / link refusals. FIXED (mock rules)
- CH 8.3 report toast "Thanks. A moderator will review this chat."; one per chat. FIXED
- Respond deep-link `?thread=` opens the chat. FIXED
- CH 4.2 image button: off with the switched-off wording (CH 8.1). TODO(spec)
- CH 6.8 heartbeat / typing / delivered ticks (needs realtime API). TODO(spec)
- CH 4.1 business inbox (same three tabs) lives in business messages (not in my paths).
- CH 6.3 new-chat daily limit message and CH 11.6 pause: backend (start-chat lives on listing page).
- CH 10 notifications: no host page. NOT BUILT
