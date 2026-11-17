# Website (PRD-02 req2) coverage

Done
- /faqs (2.8): 88 entries from tools/extract-faqs.py -> src/content/faqs.json; four tabs, live search across tabs, all answers server-rendered (hidden, not removed); rule references stripped; links to /business, /affiliate, /contact. Footer + sitemap carry it.
- Redirects /refunds, /dpa (301) in next.config.ts; page folders and JSON deleted; footer texts "Refunds", "Customer data"; legal renderer `anchors` prop gives fixed ids `paying`, `customer-data` on /business-terms.
- Seven legal pages named 01-07 in constants/legal.ts ("Terms of Service", "Copyright Policy"); footer reworked.
- "List My Business" everywhere (contact page skipped, not ours); "Download my data" on two account labels.
- /credits: exact GeoNames line (R24).
- Cookies: constants/cookies.ts (one list, B22 lifetimes), lib/consent.ts, banner stores choice in a 6-month cookie, footer "Cookie settings" reopens and switches both non-essential cookies off (B21), city cookie written from place store, map button wording (B23), "no ads at launch" wording (B26).

Gaps / TODO(spec)
- Banner shows to everyone; region test (BL 3.19.1) needs the API. canSetNonEssentialCookies() returns true only after an explicit yes.
- Counting-cookie name (`np_vc`) and session-cookie name are placeholders.
- Cookie Policy page text comes from src/content/cookies.json; a launch test that compares it with constants/cookies.ts (PRD-03 4.3) is not written.
- 5.5 material-change notice wording and 6.7 pre-submission checklist: not built (launch-checklist / account area, owned elsewhere).
- 4.8 /copyright form not touched (other engineer).
- Stale .next/types still mention dpa/refunds until the next dev/build run.
