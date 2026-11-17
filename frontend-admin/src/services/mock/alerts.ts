import type { AdminAlert, AlertSeverity, AlertType, DigestContent } from "@/types/alert";
import type { PermissionKey } from "@/types/permission";
import { hoursAgo, nextId } from "./helpers";

interface AlertSeed {
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  hours: number;
  href: string;
  emailed: boolean;
  kind?: "general" | "digest";
  audience?: PermissionKey;
  ackBy?: string;
  digest?: DigestContent;
}

const UNSORTED = [
  "cold brew", "phone case", "yoga mat", "brisket plate", "dog shampoo", "kids sneakers", "oil change", "gel manicure",
  "sourdough loaf", "laptop charger", "car wax", "beard trim", "protein bar", "tire rotation", "iced latte", "bike tube",
  "flannel shirt", "candle set", "screen protector", "bagel dozen",
];

/** AP 4.10.1 digest made by the nightly batch: four lists, each line linking to its report. */
export const digestContent: DigestContent = {
  newSuggestions: [
    { name: "cold brew", listings: 14 },
    { name: "brisket plate", listings: 11 },
    { name: "yoga mat", listings: 10 },
  ],
  systemCategories: [{ name: "Food trucks", parent: "Restaurants" }],
  unsorted: UNSORTED.map((name, i) => ({ name, listings: 60 - i * 2 })),
  photoExceptions: [{ category: "Hunting supplies", label: "weapons" }],
};

function make(seed: AlertSeed, i: number): AdminAlert {
  return {
    id: `al-${i + 1}`,
    type: seed.type,
    severity: seed.severity,
    title: seed.title,
    description: seed.description,
    createdAt: hoursAgo(seed.hours),
    href: seed.href,
    kind: seed.kind ?? "general",
    emailed: seed.emailed,
    audience: seed.audience,
    digest: seed.digest,
    acknowledgedBy: seed.ackBy ?? null,
    acknowledgedAt: seed.ackBy ? hoursAgo(seed.hours - 1) : null,
  };
}

/** One of every AP 4.10 alert kind, plus the AP 10.1 triggers. Red is kept for the few that need action now. */
const SEEDS: AlertSeed[] = [
  { type: "tier1_approaching", severity: "danger", title: "Tier-1 ban approaching 72 hours", description: "A Tier-1 ban has been unconfirmed for 60 hours. The suspension lifts by itself at 72; the content stays blocked.", hours: 1, href: "/queues/bans", emailed: true },
  { type: "queue_over_30", severity: "warning", title: "Review queue passed 30", description: "Queue size 34. The valve raises Threshold A at 50 (Rulebook 3.9.4).", hours: 3, href: "/queues/review", emailed: true },
  { type: "daily_digest", severity: "info", title: "Daily category and product digest", description: "3 new product suggestions, 1 system-made category, the 20 most-used Unsorted names, 1 suggested photo exception.", hours: 6, href: "/alerts", emailed: true, kind: "digest", digest: digestContent },
  { type: "image_scan_80", severity: "warning", title: "Image-scan spend at 80%", description: "This month's image-scan spend reached 80% of IMAGE_SCAN_ALERT_USD. Scanning continues.", hours: 9, href: "/analytics?section=image-scan-cost", emailed: true },
  { type: "nightly_report_failed", severity: "warning", title: "Nightly report failed", description: "The business reports batch failed all retries. The screen shows the last good version with its date.", hours: 7, href: "/analytics?section=business-reports", emailed: true },
  { type: "held_waiting_24h", severity: "info", title: "Held item waiting 24 hours", description: "“Listing deletion request” has been held for 48 hours.", hours: 10, href: "/queues/held", emailed: false },
  { type: "impersonation", severity: "warning", title: "Possible impersonation", description: "A new listing has the same pin and a similar name to an existing listing (Rulebook 10.8.4).", hours: 12, href: "/queues/held", emailed: false },
  { type: "admin_removals", severity: "warning", title: "One admin made 20 or more removals in 24 hours", description: "Michael Brooks made 23 removals in the last 24 hours (ALERT_ADMIN_REMOVALS).", hours: 13, href: "/audit", emailed: false },
  { type: "provider_down", severity: "danger", title: "Provider down: image scan", description: "The image-scan provider failed 5 times in a row. Queues stay open; content that needs it is held under its outage rule.", hours: 15, href: "/analytics?section=provider-health", emailed: false },
  { type: "phone_provider_errors", severity: "warning", title: "WhatsApp provider errors above 10%", description: "Errors above 10% in 15 minutes. Codes switched to the SMS fallback automatically.", hours: 16, href: "/analytics?section=provider-health", emailed: true },
  { type: "code_spend", severity: "warning", title: "Phone-code spend above the hourly alert", description: "Code spend passed CODE_SPEND_HOURLY_ALERT this hour. Codes keep going.", hours: 18, href: "/analytics?section=image-scan-cost", emailed: true },
  { type: "email_code_failures", severity: "warning", title: "Email code delivery failures above 5%", description: "More than 5% of email codes failed in 15 minutes.", hours: 19, href: "/analytics?section=provider-health", emailed: true },
  { type: "signin_failure_spike", severity: "warning", title: "Sign-in failure spike", description: "Sign-in failures are above 3× the 7-day average.", hours: 20, href: "/analytics?section=user-growth", emailed: true },
  { type: "apple_relay_bounce", severity: "info", title: "Apple relay bounce detected", description: "Mail to an Apple private relay address bounced. Check the sending domain registration.", hours: 21, href: "/analytics?section=provider-health", emailed: true },
  { type: "requests_p95", severity: "info", title: "Requests delivery p95 near the cap", description: "The 95th-percentile delivery count reached 80% of REQUEST_DELIVERY_CAP (RQ 11.5).", hours: 22, href: "/settings", emailed: false },
  { type: "index_mismatch", severity: "warning", title: "Search index and database mismatch", description: "312 listings differ between the search index and the database (S 11.2.1). Start a rebuild from Search & maps.", hours: 23, href: "/system", emailed: false },
  { type: "index_rebuild_failed", severity: "danger", title: "Search index rebuild failed", description: "The rebuild did not finish or the counts did not match. The old index keeps serving (S 11.4.3). Super Admins were emailed.", hours: 8, href: "/system", emailed: true },
  { type: "admin_locked", severity: "info", title: "Admin account locked", description: "megan.lee@naampata.com locked after 5 wrong tries in 15 minutes.", hours: 26, href: "/people", emailed: true },
  { type: "ip_over_limit", severity: "info", title: "IPs over a per-IP count today", description: "3 IP addresses went over a per-IP count today. Nothing was stopped (Rulebook 7.6.4).", hours: 28, href: "/reports/over-limit-ips", emailed: false },
  { type: "listing_matches_other", severity: "info", title: "New listing matches another account's listing", description: "A new listing matches an existing listing on another account (Rulebook 10.8.3).", hours: 30, href: "/reports/duplicate-signals", emailed: false },
  { type: "threshold_a_reversed", severity: "info", title: "Threshold A rise reversed automatically", description: "The rise was caused mostly by one cluster, now zero-weighted (Rulebook 3.9.6).", hours: 32, href: "/analytics?section=queue-health", emailed: false },
  { type: "recreated_fingerprint", severity: "warning", title: "Recreated listing matches a deleted fingerprint", description: "A new listing matches the fingerprint of a deleted listing (Rulebook 10.8.6).", hours: 34, href: "/reports/duplicate-signals", emailed: false },
  { type: "valve_at_50", severity: "warning", title: "Queue valve raised Threshold A", description: "The open queue passed 50 and Threshold A rose automatically. It falls back below 30.", hours: 40, href: "/queues/review", emailed: true, ackBy: "Sarah Johnson" },
  { type: "image_scan_over", severity: "warning", title: "Image-scan spend passed IMAGE_SCAN_ALERT_USD", description: "Last month's image-scan spend passed the alert amount. Scanning never stops for spend.", hours: 44, href: "/analytics?section=image-scan-cost", emailed: true, ackBy: "Emily Carter" },
  { type: "news_email_sent", severity: "success", title: "A news email was sent", description: "“Holiday deals on NAAMPATA” reached 18,240 accounts. Every other Super Admin got a copy.", hours: 50, href: "/marketing", emailed: true, ackBy: "Emily Carter" },
  { type: "money_setting_changed", severity: "warning", title: "Money setting changed", description: "IMAGE_SCAN_ALERT_USD changed from 80 to 100 by Emily Carter. Every Super Admin was emailed.", hours: 55, href: "/settings", emailed: true, ackBy: "Sarah Johnson" },
  { type: "marketing_brake", severity: "danger", title: "Marketing email paused by spam complaints", description: "Spam reports reached MARKETING_COMPLAINT_PAUSE_PERCENT of the last 7 days' deliveries. Restarted by hand afterwards.", hours: 60, href: "/marketing", emailed: true, ackBy: "Emily Carter" },
  { type: "job_failed", severity: "warning", title: "Background job failed all retries", description: "The nightly search-counter job failed after every retry (TS 4.4).", hours: 66, href: "/analytics?section=provider-health", emailed: false, ackBy: "Sarah Johnson" },
  { type: "photo_queue_waiting", severity: "info", title: "Photo-clearing queue waiting over 15 minutes", description: "The TS 4.5.2 photo-clearing queue is behind.", hours: 70, href: "/analytics?section=provider-health", emailed: false, ackBy: "Sarah Johnson" },
  // AF 10: the two admin messages the programme sends. Payout list goes to Super Admins, the watch-list row to Affiliate Managers.
  { type: "affiliate_payouts_built", severity: "info", title: "Affiliate payout list built", description: "Affiliate payouts for this month are ready: 6 payouts, PKR 17,500 gross, 2 rows need review (AF 10).", hours: 5, href: "/affiliates/payouts", emailed: true, audience: "MARK_PAYOUT_PAID" },
  { type: "affiliate_watch_row", severity: "warning", title: "Affiliate watch-list row added", description: "Affiliate y5b1c8v3pq has 11 refunded or removed referrals. Please review (AF 8.3).", hours: 8, href: "/affiliates/watch", emailed: true, audience: "VIEW_AFFILIATES" },
  // AP 4.1: the CSAM count only, never content; shown to count holders.
  { type: "csam_flag", severity: "danger", title: "New CSAM flag", description: "1 new CSAM flag. Count only; only the CSAM Reviewer can open it.", hours: 3, href: "/", emailed: true, audience: "VIEW_CSAM_COUNT" },
];

export const alerts: AdminAlert[] = SEEDS.map(make);

/** Raise a new alert from a mock action (lock-out, money setting, report failure…). */
export function pushAlert(input: Omit<AdminAlert, "id" | "createdAt" | "acknowledgedBy" | "acknowledgedAt">): void {
  alerts.unshift({ ...input, id: nextId("al"), createdAt: new Date().toISOString(), acknowledgedBy: null, acknowledgedAt: null });
}
