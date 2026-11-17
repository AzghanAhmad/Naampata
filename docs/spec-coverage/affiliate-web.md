# Affiliate Programme (web) - coverage gaps

Built: /affiliate (public), /r/[code] (route handler), /account/affiliate (join flow + dashboard), nav entry, types, service, mocks, constants.

## Gaps and TODO(spec)
- Landing page (AF 4.5): /r/[code] redirects to the existing /business page. A dedicated landing (Sign up first, store buttons below) is not built; /business is indexed, so only the redirect carries noindex.
- Tap recording: endpoint assumed as POST /affiliate/taps returning { live }. Not defined in the spec.
- Consent-required country list (AF 6.2): placeholder EU/EEA/UK/CH in CONSENT_REQUIRED_COUNTRIES; detection uses x-vercel-ip-country / cf-ipcountry headers.
- Cookie banner currently says "only essential cookies": the website engineer must add the referral cookie (np_ref, 90 days, non-essential) to the Cookie Policy and call setReferralCookieAfterConsent(accepted, linkDays) from the banner.
- Sign-up must call readReferralCode() and send it with account creation (not wired; sign-up is not owned here). Android/iPhone routes are app-only.
- Share button: web has Copy only (AF 4.2 says web copies the link).
- "No purchase within 180 days" is hard-coded text from AF 5.3, not read from AFFILIATE_EARN_DAYS.
- Appeal decision SLA text "7 days" comes from Rulebook 3.10.2, not an AFFILIATE_ setting. Appeal screen is a button only (Rulebook 3.10 "one appeal screen" not available here).
- Bank change: stricter IBAN checks (uniqueness) and the Safety Gate word check on holder name are server-side; mock covers uniqueness only.
- Joining: email-verified check (AF 2.1a) is not surfaced; assumed the account guard handles it. AFFILIATE_COUNTRIES is not used by the UI beyond the setting.
- AFFILIATE_TAX_PERCENT is not shown (accountant value pending, AF 7.5); payout tax comes from the API.
- Referral date for Earned/Paid and payout rows are API-provided; "Programme ended" notice uses the AF 10 text when settings.enabled is false.
- Mock demo records: ?demo=new|active|stopped|removed|left (mock mode only). Mock triggers: code 000000 wrong; phone 3001234567, CNIC 4210112345671 and IBAN PK36SCBL0000001123456702 report "already used".
