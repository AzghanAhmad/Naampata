# Admin side of feature specs: coverage note (gaps and fixes only)

Paths under `frontend-admin/src`. Everything else in these sections was already covered by the AP audit (settings, lists, places, map keys, pin move, listing/account actions, days adjust, held queue, alerts, reason picker, open-chat dialog).

## Added now
| Rule | Fix | File |
|---|---|---|
| OF/EV/BO 11.4, RQ 11.1 | Queue card shows business (Open business link), thumbnail, reach, days left, Safety Gate result, legal confirmation time (BO); reporter trust shown as a band | features/moderation/components/review-card.tsx, components/admin/reports-table.tsx, types/moderation.ts (`QueueCardMeta`) |
| RV 11.1-11.2 | Review card lists every version (reported one marked), photos, reporter history, fired fraud signals; actions Dismiss / Remove review / Remove reply; no Restore button on reviews | review-card.tsx, `remove_reply` action in constants/reasons.ts, moderation.service.ts |
| RQ 11.2 | Low-priority card (poster already closed it): Clear or Record violation only | review-card.tsx (`lowPriority`) |
| CH 11.1 | Reported-chat card: last CHAT_REPORT_CONTEXT messages, both parties' age/trust/plan/prior reports, reporter history | review-card.tsx (`ChatContext`) |
| CH 11.4 | Open-chat reasons are exactly the three allowed ones | constants/reasons.ts |
| S 11.2 | Search health screen: index vs database count, p50/p95, failures, index lag, cache health, rate-limit hits, flagged-account searches (flagged only), category gaps; states no ranking override exists | app/(panel)/system/page.tsx, services/system.service.ts |
| OF/EV/BO 12.3, RV 12, RQ 12.3, CH 12.3, DL 12.2, SP 12.2, ML 12.3 | New analytics sections with privacy floor ("Fewer than 5" via privateColumns): offers, events, opportunities, reviews, requests, chat, plan-money (Super Admin only), deletions, maps (Super Admin only) | constants/analytics.ts, services/mock/analytics.ts, types/analytics.ts |

## Already present (checked)
Pause chat (PAUSE_CHAT, home emergency panel), purchase-block lift and appeals, days add/remove (Super Admin, reason), held-deletion queue with forced release reason, DL windows as an ADMIN setting, pin move, city hide, map keys, GeoNames update, synonyms and lists, index rebuild, one-city/one-category cache clear, per-account rate override, category correction, all settings named in the specs (REQUEST_*, CHAT_NEW_PER_DAY, CHAT_REPORT_CONTEXT, REVIEWS_PER_DAY, REVIEW_EDIT_HOURS, fraud signal constants, *_RECOMMENDED_WEIGHTS, cache lifetimes), no admin edit of live items, no plan grant/extend control, no ranking control.

## TODO(spec)
- Rule 3.8.8 reporter trust-band cut-offs (placeholder 70 / 40).
- Per-queue reason lists for Remove reply, Escalate to CSAM still reuse the Remove list.
- Alert for a failed index rebuild (S 11.4.3) is not yet a distinct alert type; the existing index-mismatch alert is used.
- Analytics figures are mock; definitions per Rulebook 9.2 and 9.7.5 (nightly batch) apply when wired to the API.
