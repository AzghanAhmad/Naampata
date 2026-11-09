# Website, Deletion Logic, PRD-03/04: web coverage

## Done
- Legal pages: structure, version + last-changed display, entity and contact line, English-governs line (PRD-02 4.3). Section bodies are marked draft until the lawyer supplies text. Refund page (4.4) and Cookie page (4.5, list from `SITE_COOKIES`) have real bodies. /affiliate-policy reserved, unpublished, unlinked (4.7).
- Copyright page (4.8): policy sections above the existing form.
- robots.txt follows 3.1 (only /account/ blocked; noindex pages crawlable). noindex present on search, credits, delete-account, unsubscribe, auth.
- Material-change notice component `features/legal/legal-change-notice.tsx` (Accept, Not now, Delete my account; 5.5.3-5.5.5).
- Recover screen: "Welcome back." + Restore, held-deletion wording (DL 4.3, 3.9). Public delete page: reviews, no-refund, held, restore lines (DL 4.2, 3.9).
- How it works: 3 + 3 steps. Credits: open-source section. Status banner via NEXT_PUBLIC_STATUS_MESSAGE. HSTS and Permissions-Policy headers.

## Gaps and fixes needed outside my files
- Mount `LegalChangeNotice` in the signed-in account layout and implement read-only mode ("Please accept the updated terms to do this." on blocked taps); needs API field for pending material version and a consent-record endpoint.
- 410 Gone for deleted listings: must be returned by the listing route (`[country]/[city]/[slug]`) via a `deleted` result from listing.service; middleware cannot call the mock.
- Sitemap index (PRD-02 3.2): a single sitemap.ts remains; split with generateSitemaps once listing/browse sitemaps exist.
- /business plan prices (PRD-02 2.4.1, 4.11): confirm the page reads the saved store-price copy and hides prices when missing or older than 30 days.
- DL 4.1/4.2 delete-listing (type name) and account delete screens live in other engineers' files: verify the line-by-line wording and the store-cancel step (DL 3.7).
- Open-source licence list (PRD-04 7.11) must be generated at build time.
- CSP not set (needs final script origins). HTTP to HTTPS and www redirects belong to Cloudflare.
- Admin side: Super Admin "Publish a legal page version (material or small)" (AP 6.2), held-deletion queue, deletion analytics.
- Lawyer inputs pending: entity name, data-protection contact, copyright agent, marketing-email wording.
