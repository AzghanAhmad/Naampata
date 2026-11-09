# Offers, Events, Business Opportunities: web coverage (gaps and fixes only)

## Fixed in this pass
- BO 4.2: all six types now have their full field sets (single/multi/text/whole-number/unit, Reseller "Amount" reveal,
  Staff count only when Staff ticked). One source: `features/items/lib/opportunity-fields.ts` (form, schema, card, detail, filters).
- BO 4.1: type radios with helper lines; "Change type? Your answers for [old type] will be cleared." confirm;
  Open until is a date closing 23:59 (zone-aware), default +180 days, 180-day check compares dates;
  description hint (BO 8.3); Capital-only hint (BO 8.5); legal confirmation (BO 6.4) kept.
- OF 6.1.2 category 7 hint; EV/OF/BO/AU 5.5 greyed-Edit hint per kind (`liveEditHint`); BO pack screen says "post" (BO 3.1 step 5).
- Owner detail: item rating card for every kind (OF/EV/BO 12.2), readable type-field labels, public-page preview for all kinds.
- Public: `ItemCard` (OF 4.2, EV 4.2, BO 4.3), `ItemDetailView` (OF 4.3, EV 4.3, BO 4.4, fixed lines OF 8.6/EV 8.6/BO 8.6,
  cancelled page, years in business, reviews heading), `ItemsBrowse` (OF 9.3-9.4, EV 9.3-9.4, BO 9.3-9.4: filters, chips, sorts, counts,
  Nearest greyed with no anchor), Add to calendar `.ics` for Events only (EV 4.3.1), mock `browseItems` / `publicItem`.

## Open gaps
- TODO(spec): no public URLs for the Offers/Events/Opportunities tabs or detail pages; components are built, routes are not
  (same decision as Auctions). `hrefForItem` is the hook.
- TODO(spec): no error text for BO text-length / whole-number validation, nor for Rule 4.5.1 / 4.7.1 (as with Auctions).
- BO 6.4.1: the exact confirmation text is not stored with the post in mock mode (only `confirmedAt`); the server must log
  UTC time, account, listing, post and text for CONSENT_RETENTION_YEARS.
- BO 6.5.1: the optional LIVE_OPPORTUNITIES_PER_LISTING cap message ("You can run [number] opportunities at a time...") is server-side; no UI path in mock.
- BO 4.6: "Business opportunities" section on the business profile belongs to the listing/profile files (not mine).
- BO 9.3: "Negotiable only" and "No investment needed" are toggles shown after a type is chosen; Property/Sale type use counts from the result.
- EV 4.1 field 7 home-address warning and OF/EV Rule 4.3.3 Online+City hint are delegated to the existing venue/reach fields (not re-audited here).
- Business-category filter is plain text (Rule 5.7.6 type-ahead needs the category search endpoint).
- Recommended/Soonness weights are mock copies of ADMIN values (OF 9.5, EV 9.5); server owns them.

## Needs changes outside my files
- Admin review queue cards: OF 11.4 (headline, thumbnail, business, reach, Deal starts/ends, days left, reports + weight + trust band, Safety Gate result),
  EV 11.4 (same plus venue city or "Online", Event starts/ends), BO 11.4/8 (type, confirmation log per BO 6.4.1 shown on the post record).
- Admin settings: OF/EV category lists (OF 6.1.1, EV 6.1.1), BO type list (BO 6.1.1, adding a type needs its fields and filters),
  OFFER_RECOMMENDED_WEIGHTS, EVENT_RECOMMENDED_WEIGHTS (Rule 7.8.3), ENDING_SOON_HOURS, EVENT_REMINDER_HOURS (EV 10.3),
  OPPORTUNITY_MAX_OPEN_DAYS and LIVE_OPPORTUNITIES_PER_LISTING (BO 6.5.1).
- Admin analytics: OF 12.3, EV 12.3 (Free vs Paid share, reminders sent/dropped), BO equivalents under Rule 9.6.
- Saved list (cancelled/"No longer available" states, OF 13.19, EV 13.25) and notifications (EV 10.3 reminder) belong to requests/account files.
