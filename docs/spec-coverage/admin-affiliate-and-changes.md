# Admin: Affiliates and the recent AP/Rulebook changes

Scope: `frontend-admin` (mock-first). Gaps and fixes only.

## Built
- Affiliates section (Affiliates, Payouts, Watch list, detail at `/affiliates/[id]`), the four screens of AP 4.19; sidebar entries gated by `VIEW_AFFILIATES`.
- Built-in role "Affiliate Manager" (six built-in roles; the operator holds all six). Nine Rulebook 14.6.1 keys plus `MARK_COMPLAINANT_COURT`, `FILE_COPYRIGHT_NOTICE`, `CONFIRM_UNDER_18`.
- Stop with kind (Policy breach / Joining condition), Close, Restart, Mark fake / Clear, payout Hold / Release (incl. bounced), marked-referral Pay / Hold 30 days / Mark fake, Mark Paid + 24-hour reference edit, CSV (Super Admin, logged), full CNIC/IBAN reveal (logged). Every action: list reason + typed reason + confirm + audit row, with a line saying what the affiliate is told (AF 10).
- Daily job in the mock (inactive close, unanswered Stop to Removed), payout recompute and minimum rules (AF 5.4.1), Removed rules for both Stop kinds (AF 5.1.2), programme-off effects (AF 11.6).
- Settings → Affiliates tab: every AFFILIATE_ setting; `AFFILIATE_TAX_PERCENT` empty and shown "Not set". Plus `SUPPORT_TOPICS`, `COPYRIGHT_RESTORE_HOLD_DAYS` (12 weekdays).
- Alerts: payout list built (Super Admin), watch-list row (Affiliate Manager).
- Appeals queue: Affiliate filter, Uphold/Overturn applied to the affiliate; copyright appeal card (address, phone, tick-box, emailed time, weekdays left, "Complainant went to court"); no "Send to complainant".
- Review card: "Good-faith statement: ticked" + date. Support Inbox: topic column/filter, read-only topic on the ticket, "File a copyright report for a notice" (Super Admin).
- Accounts: "Confirm under 18" (Deletion pending, no restore, email not locked); affiliate link and referred-by code in the identity block.
- S3 "Decided automatically / by a person" on appeal, rule-hidden, dead-link and hidden review cards; removal template carries `{decided_by}`.

## Gaps and decisions
- No admin "Remove" for affiliates: AF 5.1.1 has none; Removed follows a lost or unanswered Stop.
- Affiliate reports (AF 6.8) live on the Watch list screen (AP 4.19 allows four screens only).
- TODO(spec): no AP 6.2 key to acknowledge alerts for the Affiliate Manager (affiliate alerts are read-only for that role).
- TODO(spec): no AP 6.2 row quoted for "Confirm under 18"; own key used.
- TODO(spec): fixed reason lists for affiliate, copyright-notice and under-18 actions (typed reason is always required).
- TODO(spec): the copyright-notice filing matches listing links only in the mock.
- TODO(spec): accountant's tax rate (AF 7.5) not set; Mark Paid blocked.
- Weekday count ignores public holidays (R27 only says weekdays).
- Contact Us ticket retention (12 months after close) is shown as text; Rulebook 11.3 gives no named setting.
- Real API paths are placeholders (`/admin/affiliates/...`).
