# Google Maps setup

NAAMPATA uses exactly two Google map products on the web, plus a plain link (Technical Stack 5.1):

| Product | Where | Why |
| --- | --- | --- |
| **Maps Embed API** | One business on its public page (and event/auction venues) | Free, unlimited. Loads only after the visitor taps "Show map". |
| **Maps JavaScript API** | The owner's pin screen only | Lets the owner drag a pin. Billed per load after 10,000 free a month, so the API limits opens per account (`PIN_MAP_LOADS_PER_DAY`, 20; 10 for accounts under 7 days). |
| "Open in Google Maps" link | Business page | A plain link, no API. |

Never used: Geocoding, Places (autocomplete), Routes. Cities and areas come from NAAMPATA's own database.
There is **no server-side Google Maps key**: the backend never calls a Google Maps API.

## One browser key

Set `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in `frontend-user/.env.local` (never commit it). Without it the site still works: pages show the
address and the pin screen uses a basic OpenStreetMap map.

In Google Cloud Console (APIs & Services):
1. Create or choose a project and **enable billing** (Maps JavaScript needs it, even inside the free allowance).
2. Enable **Maps Embed API** and **Maps JavaScript API**. Enable nothing else for maps.
3. Credentials -> Create API key, then restrict it:
   - **Application restrictions: Websites (HTTP referrers)** `https://naampata.com/*`, `https://www.naampata.com/*`, and while developing `http://localhost:3000/*`.
   - **API restrictions: Restrict key** to *Maps Embed API* and *Maps JavaScript API* only.
4. Billing -> Budgets & alerts: set a monthly budget alert (alerts only, per the spec).

A browser key is visible to anyone who opens the site, so the restrictions above are the protection.

## Content-Security-Policy
`frontend-user/next.config.ts` already allows the Google scripts, tiles, fonts and the embed frame.

## If the key is wrong
- Pin screen: Google calls back that the key was refused, and the owner continues on the basic map with a notice.
- Business page: Google shows its own error inside the map frame (browsers give no way to detect it). Fix the key or clear it.
