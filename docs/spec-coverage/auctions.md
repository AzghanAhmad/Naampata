# Auctions (AU) coverage

Status: Covered (already right), Added, Fixed, Backend-only, Not web, Out (outside my ownership), TODO (TODO(spec) in code).
Files are under `frontend-user/src`.

| Rule | Summary | Status | Where |
|---|---|---|---|
| AU 1.1-1.3 | Purpose; Cancelled leaves public surfaces; no bidding in app; separate feature | Added | features/items/auction-detail.tsx (no bid button), items-view.tsx |
| AU 2 | Owner can create/submit/cancel/end/delete/duplicate/copy; visitor and guest abilities | Added | item-actions.tsx, item-rules.ts, items/auction-actions.tsx |
| AU 2.1 | No staff logins | Backend-only | |
| AU 3.1 steps 1-3 | Create, Save as Draft, Submit to Pending, no loading screen | Added | item-create.tsx, business.service.ts (createDraftItem, submitItem) |
| AU 3.1 step 4 | Fail returns to Pending with reason and Appeal; pass gives Live/Scheduled + Days exhausted | Added | item-detail.tsx, advanceMockItems |
| AU 3.1 steps 5-6 | Buy days preview, days box, total, lines, phone step; web opens the app | Added | business/items/pack-screen.tsx |
| AU 3.2 | More days any time for Live/Scheduled; cancel before start, end after; locks | Added | item-rules.ts allowedActions |
| AU 3.3 | Visitor find flow, place banner, default sort | Added | items/auctions-browse.tsx |
| AU 4.1 fields 1-5 | Title, description, images, category, search terms with counters and errors | Fixed | fields/shared-fields.tsx, item.schema.ts |
| AU 4.1 field 6 | Delivery type, stored Hybrid shown "In person and online" | Fixed | types/item.ts, shared-fields.tsx |
| AU 4.1 field 7 | Venue at our address / somewhere else, home warning, pin picker, tests, area | Added | fields/venue-field.tsx |
| AU 4.1 fields 8-14 | Bidding link, method, reserve, starting price, viewing, take part, terms | Fixed | fields/kind-fields.tsx |
| AU 4.1 field 15 | Reach, pre-filled venue city, greyed levels, hint, warning, real place picker | Fixed | fields/reach-field.tsx |
| AU 4.1 fields 16-18 | Visible from/starts/ends, 23:59 default, required at 23:59, zone label | Fixed | shared-fields.tsx DateFields, item.schema.ts |
| AU 4.1.1-4.1.2 | Pack screen lines; Visible until computed | Added | pack-screen.tsx, features/items/lib/time.ts |
| AU 4.1.3 | Online hides venue; soft hint; no-pin hint | Added | venue-field.tsx, reach-field.tsx |
| AU 4.1.4 | Far-city declaration | Added | reach-field.tsx |
| AU 4.1.5 | Search terms any language | Covered | validateSearchTerm |
| AU 4.1.6 | Method hints, optional, never "unknown", reserve required | Added | kind-fields.tsx, auction-detail.tsx |
| AU 4.1.7 | Venue area, checked against venue pin, suggestions and question | Added | venue-field.tsx, item.service.ts |
| AU 4.2 | Card contents, one timing badge, reserve line, Cancelled in Saved | Added | items/auction-card.tsx |
| AU 4.3 | Detail page contents, truth line, reviews of this auction, no-guarantee line | Added | items/auction-detail.tsx |
| AU 4.3.1 | Add to calendar .ics, Live only, nothing recorded | Added | auction-actions.tsx, lib/ics.ts, item.service.ts |
| AU 4.4 | Dashboard grouped by state, labels, Past, days exhausted wording, removed reason + Appeal | Fixed | items-view.tsx, item-rules.ts |
| AU 5.1-5.2 | State machine; cancel vs end; cancelled page | Added | business.service.ts, auction-detail.tsx |
| AU 5.3-5.4 | Publish time, flags | Added | item-rules.ts FLAG_NOTICE, advanceMockItems |
| AU 5.5 | Edit rules and greyed Edit hint | Added | item-actions.tsx |
| AU 5.6 | Zone, computed end stored in UTC | Added | item-mapping.ts, time.ts |
| AU 6.1 | Twelve categories | Covered | types/item.ts |
| AU 6.1.1 | Admin-editable category list | TODO | types/item.ts; admin out of scope |
| AU 6.2-6.3 | Limits and permissions | Covered | item.schema.ts AUCTION_LIMITS |
| AU 7.1-7.4 | Money, day packs, refunds | Not web / Backend-only | pack screen shows total only |
| AU 8.1, 8.3-8.5 | Safety Gate, lists, abuse table | Backend-only | |
| AU 8.2 | Basic checks | Added | item.schema.ts |
| AU 8.6, 8.6.1 | No-guarantee and role lines | Added | auction-detail.tsx |
| AU 9.1-9.2 | Scope, visibility, field-strength order | Added | item.service.ts browseAuctions (mock) |
| AU 9.3 | Filters | Added | auctions-browse.tsx |
| AU 9.4-9.5 | Sorts, Recommended | Added | item.service.ts (mock scoring) |
| AU 9.6 | Cards and badges | Added | auction-card.tsx |
| AU 10 | Notifications | Backend-only | Out: notification list/settings |
| AU 11 | Admin controls and queue card | Out | see report |
| AU 12.1-12.2 | Owner totals in three windows; days, visible until, rating breakdown | Added | item-detail.tsx |
| AU 12.3 | Admin analytics | Out | |
| AU 12.4 | Not recorded: saves, calendar, bidding link | Covered | no calls made |
| 13.1-13.5A, 13.14-13.16, 13.21-13.22 | Server clock/flag cases | Backend-only | mock approximates |
| 13.6 | No end typed | Added | time.ts, schema |
| 13.7, 13.12 | Online auction, distance | Added | item.service.ts, location.ts |
| 13.8-13.11 | Venue outside area, frozen reach, kept venue, pin failure | Added | reach-field.tsx, venue-field.tsx |
| 13.17-13.18 | Re-published link, calendar hidden | Added | auction-detail.tsx |
| 13.19-13.20 | Cancel when sold; no edit | Covered | item-rules.ts |
| 13.23 | Two devices on one Draft | Added | item-create.tsx ConflictDialog |
| 13.24-13.27 | Viewer zone, no GPS, empty, hidden category | Added | auctions-browse.tsx |
| 13.28 | Deleted shows "No longer available" | Out | saved list (account) |
| 13.30 | Who won | Not web | |
| 13.31-13.34 | Frozen reach, venue area, home warning | Added | venue-field.tsx |
| Reviews RV 3.7 | Who may review and when | TODO | auction-detail.tsx |
| URL | Public auction browse/detail URLs | TODO | no route; components ready |
