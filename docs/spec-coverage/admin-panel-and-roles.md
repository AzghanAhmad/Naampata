# Admin Panel & Roles (AP) coverage

Paths are under `frontend-admin/src`. Status: Covered / Added now / Fixed now / Backend-only / Out of scope (other app) / TODO(spec).

## 1-2 Purpose, roles
| Rule | Summary | Status | File |
|---|---|---|---|
| AP 1.1, 9.1 | Web only, never indexed or ranked | Covered | middleware.ts, app/layout.tsx |
| AP 1.2-1.3 | One admin surface; queues vs reports | Covered | constants/nav.ts |
| AP 1.4, 2.3, 6.1 | Permissions are keys; custom roles bundle existing keys; no CSAM key | Covered | constants/permissions.ts, roles.ts, services/roles.service.ts |
| AP 2.1 | Admin people only | Covered | middleware.ts |
| AP 2.2 | Five built-in keyrings and their limits | Covered | constants/roles.ts |
| AP 2.4-2.5 | Roles sum; audit records role used; solo operator holds all five | Covered | stores/session.store.ts, mock/people.ts |

## 3 Flows
| Rule | Summary | Status | File |
|---|---|---|---|
| AP 3.1 | Login, 2FA, 5 tries/15 min lock 30 min, alert | Covered (alert emailed flag added) | services/auth.service.ts |
| AP 3.2 | Daily session order | Covered | queue pages |
| AP 3.3 | Appeal rules, solo cooling, reason hidden | Covered | features/moderation/components/appeal-card.tsx |
| AP 3.4 | Setting change flow, old/new/affected, >100 second confirm, versions | Covered | features/settings/components/edit-setting-dialog.tsx |
| AP 3.5 | Add admin, 24 h invite, set password + 2FA | Added now (invite page, breached-password check, expiry) | app/invite/[token]/page.tsx, auth.service.ts |
| AP 3.6 | Investigate logs access | Covered | accounts/listings/items services |
| AP 3.7 | Support: Open account logged, read-only | Covered | app/(panel)/support |
| AP 3.8 | CSAM Confirm / Clear returns item to queue | Covered | moderation.service.ts |
| AP 3.9 | News email flow | Covered; Fixed now (heading/links HTML + plain preview) | features/marketing |

## 4 Screens
| Rule | Summary | Status | File |
|---|---|---|---|
| AP 4.1 | Home counters, valve with time it rose, red bar | Fixed now (valve time) | app/(panel)/page.tsx |
| AP 4.2 | Ten review points as screens; card fields; copyright first | Covered | queues/*, review-card.tsx |
| AP 4.2 pt 10 | Watch List read-only incl. fraud flags, store/plan items | Covered | queues/watch |
| AP 4.3 | Appeals card, purchase-block reversals | Covered | appeal-card.tsx |
| AP 4.4 | Actions, reasons, 500-char note, no bulk | Covered; Fixed now (reasons read from editable ADMIN_REASON_LISTS; Escalate on item detail) | decision-actions.tsx, hooks/use-reason-lists.ts |
| AP 4.4 | Reason list edit (ADMIN_REASON_LISTS) | Added now | features/settings/components/reason-lists-panel.tsx |
| AP 4.5 | Search; not for Support/List Manager | Covered | app/(panel)/search |
| AP 4.6 | Account Detail blocks and four Super Admin actions; AL 11.1 identity | Covered; Added now (email verified, join platform, 18+ date) | features/accounts |
| AP 4.7 | Listing Detail, History, actions, Analytics | Covered | app/(panel)/listings/[id] |
| AP 4.8 | Item Detail, ledger, Saved by, days add/remove | Added now (Saved by tab with audit rows) | app/(panel)/items/[id] |
| AP 4.9 | Settings: one row per Rulebook 7.8 name | Added now (all 7.8.1/7.8.3/7.8.4 names, fixed rows locked, group filter, money flag, invariants) | services/mock/settings.ts, settings-table.tsx |
| AP 4.9 | Five lists + two domain editors | Covered | app/(panel)/lists |
| AP 4.9 | Templates incl. come-back; legal material/small | Covered | templates-panel.tsx, legal-panel.tsx |
| AP 4.10 | Every alert type, newest first, Acknowledge | Added now (all 29 types seeded) | services/mock/alerts.ts |
| AP 4.10.1 | Digest four lists with Remove/Rename/Add | Added now | features/alerts/components/digest-panel.tsx |
| AP 4.11 | Admin People actions and refusals | Covered | services/admin.service.ts |
| AP 4.12 | Roles, name max 40, edit ends sessions | Covered | features/roles |
| AP 4.13 | Audit log columns, filters, CSV hourly | Covered | app/(panel)/audit |
| AP 4.14 | Support Inbox, states, joined message, auto-close | Fixed now (joined demo, closes-by date) | support pages |
| AP 4.15 | Passive reports | Added now (rows for other-category, same-name, typed-language, closed, unsorted, new names, over-limit IPs) | app/(panel)/reports/[slug] |
| AP 4.16 | CSAM Queue, no copy/download | Covered | queues/csam |
| AP 4.17 | Marketing email tabs, form rules, errors | Covered | features/marketing |
| AP 4.18 | Places tabs, confirm counts, hide city | Covered; Added now (move city to another country, Apply GeoNames/Natural Earth update) | features/places |

## 5 States
| Rule | Status | File |
|---|---|---|
| AP 5.1 admin states | Covered | admin.service.ts, auth.service.ts |
| AP 5.2 queue states | Covered | moderation.service.ts |
| AP 5.3 ticket states | Covered | support.service.ts |
| AP 5.4 role states, retire blocked | Covered | roles.service.ts |
| AP 5.5 setting versions | Covered | settings.service.ts |
| AP 5.6 news email states incl. Stopped on pause | Fixed now | settings.service.ts, mock/marketing.ts |

## 6 Rules and limits
| Rule | Summary | Status | File |
|---|---|---|---|
| AP 6.2 | Every permission row | Covered; Added now (UI for MANAGE_CATEGORIES lists, APPLY_GEO_UPDATE, REBUILD_SEARCH_INDEX, CLEAR_SEARCH_CACHE, OVERRIDE_RATE_LIMIT, map keys) | app/(panel)/system, lists |
| AP 6.2 | Admin notes permission | TODO(spec): no row; gated on INVESTIGATE | account-notes.tsx |
| AP 6.3 | 3 Super Admins, 20 roles, 500/5000 limits | Covered | constants/roles.ts |
| AP 6.3, 8.2 | 12 h / 30 min idle with warning | Added now (client warning and sign-out; API enforces) | components/layout/session-timeout.tsx |
| AP 6.3, 12.11.4 | CSV once per hour | Covered | mock/audit.ts |
| AP 6.4 | Never-allowed list | Covered (no such action exists) | whole app |

## 7 Money, 8 Security, 9-11
| Rule | Status | File |
|---|---|---|
| AP 7.1-7.2 no money moves; days correction | Covered | items.service.ts |
| AP 7.3 no prices | Covered | - |
| AP 8.1 HTTPS, noindex, password 12+, breached list | Covered; Added now (breach check on invite) | middleware.ts |
| AP 8.3 search 60/min, rate limits | Backend-only (login limit Covered) | - |
| AP 8.4 abuse defences | Covered / Backend-only | - |
| AP 8.5 immutable logging | Covered | mock/audit.ts |
| AP 8.7 recovery code once, new 2FA, new code, email Super Admins | Fixed now (one-time code, forced setup step, logged, alert) | auth.service.ts, login-panel.tsx |
| AP 10.1 admin notifications | Covered (alert plus emailed flag); email sending Backend-only | alerts |
| AP 10.2 user messages | Backend-only | - |
| AP 11.1-11.3 controls, reversal | Covered | - |
| AP 11.4 three switches, red bar | Covered | features/home |

## 12 Analytics
| Rule | Status | File |
|---|---|---|
| AP 12.1 dashboard blocks | Covered | constants/analytics.ts |
| AP 12.1.1 locked money tiles "Super Admin only." | Covered | locked-tile.tsx |
| AP 12.2 windows, 5 min refresh | Covered | window-picker.tsx, providers.tsx |
| AP 12.2.1 charts | Covered (Recharts, DECISION: Chart.js named) | components/analytics/charts |
| AP 12.3 privacy floor | Covered | lib/format.ts |
| AP 12.4 panel usage, Super Admin only | Added now (TODO(spec): no AP 6.2 key) | features/people/components/panel-usage.tsx |
| AP 12.5 read-only | Covered | - |
| AP 12.6 blocks 1-8 with charts, nightly note | Fixed now (charts for 1-4, CSV for blocks 1 and 4) | features/listings/components/listing-analytics.tsx |
| AP 12.6.2 "Not enough similar listings" | Covered; Fixed now (demo shows both cases) | listings.service.ts |
| AP 12.6.3 50/page lists, audit on list and on person | Fixed now (person-open row) | people-list.tsx |
| AP 12.7 account totals | Covered | account-overview.tsx |
| AP 12.8 demand vs supply | Covered; Fixed now (narrow-filter "fewer than 5" demo) | demand-supply-table.tsx |
| AP 12.9 four business reports | Covered (nightly failure Fixed now) | mock/analytics.ts |
| AP 12.10 one filter bar | Covered | filter-bar.tsx |
| AP 12.11 CSV rules | Covered | analytics-section-view.tsx |
| AP 12.12 no outside analytics | Covered | - |
| AP 12.13 marketing report | Covered | mock/analytics.ts |

## 13 Edge cases
| Situation | Status | File |
|---|---|---|
| Solo moderator appeal | Covered | appeal-card.tsx |
| Two admins same item | Covered | moderation.service.ts |
| Session expires mid-action | Added now (drafts dropped on sign-out) | session-timeout.tsx |
| Suspend/remove self, last Super Admin | Covered | admin.service.ts |
| CSAM key in custom role | Covered | role.schema.ts |
| Retire held role | Covered | roles.service.ts |
| >100 items second confirm | Covered | settings.service.ts |
| Restore setting version | Covered | settings.service.ts |
| Tier-1 at 72 h | Added now (auto-lifted demo case) | queues/bans |
| CSAM false match | Covered | moderation.service.ts |
| Held item zero days | Covered | queues/held |
| Duplicate listing suspend | Covered | listing-actions.tsx |
| Days below zero "Refused: days stop at zero" | Fixed now | items.service.ts |
| Ticket from suspended account | Covered | support pages |
| Same email joins ticket | Covered | mock/support.ts |
| Authenticator lost / 2FA reset | Fixed now (setup step) | login-panel.tsx |
| All Super Admins lost authenticator | Covered (AP 8.7) | - |
| Valve raises Threshold A shown | Fixed now | app/(panel)/page.tsx |
| Audit export / report download twice an hour | Covered | mock/audit.ts |
| Benchmark group small | Covered | listing-analytics.tsx |
| Follower/saver deletes account | Backend-only | - |
| Money tile locked | Covered | locked-tile.tsx |
| Nightly report fails | Fixed now (last good version, date, alert) | analytics-section-view.tsx |
| Filter makes cells <5 | Fixed now | demand-supply-table.tsx |
| News email foreign link / edit after test / 0 people / paused / mid-send / unsubscribe | Covered (mid-send Fixed now) | marketing.service.ts |
| Panel database unreachable | Added now (banner, 503 DB_UNREACHABLE) | database-down-banner.tsx |
| Provider down | Covered (alert) | mock/alerts.ts |

## Extra requirements from other audits
| Rule | Status | File |
|---|---|---|
| AU 11.2/11.4 auction review card fields | Added now (demo card rv-1004 carries all listed fields; other engineer owns card rendering) | mock/moderation.ts |
| AU 11.2 auction category list, hidden stay on existing | Added now | lists |
| AU settings AUCTION_RECOMMENDED_WEIGHTS, EVENT_REMINDER_HOURS | Added now | mock/settings.ts |
| AU 12.3 admin auction analytics | Covered (listing block 4 and item numbers) | listing-analytics.tsx |
| BL 11.x passive reports, settings, owner notice | Covered / Added now | reports, settings |
| BL 12.8-12.14 analytics | Covered via AP 12.6 | - |
| AL 11.1-11.5 blocks, End sessions, constants, five alerts, reduced view | Covered / Added now | accounts, settings, alerts |

## TODO(spec)
- AP 4.4 reason lists missing for Escalate to CSAM, Dead Links, CSAM, account/listing actions, chat open, days.
- AP 6.2 has no row for admin notes, CSAM count (VIEW_CSAM_COUNT), panel usage.
- Rule-Hidden actions unnamed. Phone-code provider order unnamed in Rulebook 7.8. Rate-limit override expiry. Legal footer text.
