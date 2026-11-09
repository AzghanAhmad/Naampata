# Search, Ranking, Maps and Location: coverage (web app)

Only gaps and fixes. Everything else already matched.

## Fixed in this pass
- Card (S 4.4.3): description removed (not in the list); only a shut card shows a line, in the form `Closed · Opens 9:00 am`; card is one labelled item (S 3.10.1).
- Suggestions (S 4.3.3, 4.3.6, 4.3.7): empty box shows recent (signed in only; guests have none) then popular; Clear all moved to the bottom; products show their parent; empty search is valid (S 13.2).
- Results (S 3.2, 3.5): flat list with no headings when no place and no GPS; each group heading only when it has rows; Nearby/Also available built from the pin, radius shrinks Nearby only, reach level leads Also available under Recommended/Nearest, ID tie-break.
- Sorts (S 4.6.2): Relevance hidden on an empty box and default flips to Recommended; hint "Choose a place to sort by distance." when no place.
- Filter panel (S 4.5.3): Open now, Online now, custom radius 1 to 50 km, radius greyed with hint for region/country/no place, Area only for one city. Removable chips plus Clear all (S 4.5.9); radius chip only when not 10 km.
- Zero results (S 4.7.1): words searched first, then widen radius (only where it applies), search wider area (drops the place, not the "other cities" switch), post a Request; "Clear all filters" first when filters are set.
- Failures: "Search isn't working right now..." never looks like empty; stale cursor "Your results have moved on..." with Refresh; offline banner with greyed last results and Retry; scroll position restored on browser back.
- Location (ML 3.3, 5.3.2, 4.5): own explanation first, Not now is not a refusal, refusal never shows the browser box again, browser-only wording for Open Settings, rough (over 5 km) and device-off messages, asked on first results open / Nearest / Use my current location only. The GPS point is dropped at once; only the resolved city is kept in memory.
- Place selector: aliases (e.g. "NYC"), Use my current location button.
- Maps: local Open Location Code util `src/lib/plus-code.ts` (checked against published test vectors); embed computes the plus code from the pin when none is stored; 2 retries then address only; offline message; home-based shows area/city only with no Google link; pin screen daily-limit guard and the refused-location wording.

## Gaps and TODO(spec)
- Rate-limit message and bot puzzle (S 8.4.5): wording not in the Search text.
- Viewing banner while a place is chosen (Rulebook 4.11.9) and BL 4.21.3 pin-limit text: Rulebook/BL not provided.
- "Offline" card line for online-only listings and "Online now": need an online-status flag on `ListingSummary` (`types/listing.ts`, not mine).
- Filter values that would return nothing hidden/greyed (S 4.5.8) and per-value counts (S 4.5.10): need backend facet counts.
- Recent searches are stored on this device; the spec says on the account (S 4.3.7).
- Server-only and not shown in the UI: score weights, candidate pool, no-review cap, grace, rate limits, cache lifetimes, index states, search log.
- Results map is mobile-app only; none on web (ML 3.2.0). Browse pages by city/category live in `src/app/(public)/[country]` (not mine): S 3.8.5 needs "no results here yet" plus noindex there.
- Nearest is not disabled in the dropdown: tapping it with no place starts the location flow (ML 3.3) instead of greying it (S 3.4.6); the hint is shown next to the sort.

## Outside my files
- Listing page should pass `plusCode`/`point` and a home-based flag to `MapEmbed`; for home-based it must pass area and city as `address`, never the street (ML 3.1.3, 5.1.1).
- Admin: S 11.1 (synonyms, banned words, "not a product" list, ranking weights and versions, ADMIN constants in S 6.1.2, cache lifetimes, rebuild, cache clear, rate-limit override), S 11.2/12.3 (zero-result, top searches, health, index status), ML 11.1 (pin move with notice ML 10.4, city/region/area/alias edits with affected-listing confirm ML 11.3, map keys screen ML 11.6, GeoNames/Natural Earth updates), ML 12.3 metrics. No admin ranking override anywhere (S 11.3).
