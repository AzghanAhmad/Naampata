import type { PermissionKey } from "./permission";

export type AlertSeverity = "danger" | "warning" | "info" | "success";

/** Every alert kind AP 4.10 and AP 10.1 name. */
export type AlertType =
  | "queue_over_30"
  | "valve_at_50"
  | "image_scan_80"
  | "image_scan_over"
  | "requests_p95"
  | "index_mismatch"
  | "index_rebuild_failed"
  | "legal_published"
  | "provider_down"
  | "marketing_brake"
  | "news_email_sent"
  | "admin_locked"
  | "tier1_approaching"
  | "admin_removals"
  | "ip_over_limit"
  | "listing_matches_other"
  | "threshold_a_reversed"
  | "impersonation"
  | "recreated_fingerprint"
  | "daily_digest"
  | "code_spend"
  | "email_code_failures"
  | "signin_failure_spike"
  | "phone_provider_errors"
  | "apple_relay_bounce"
  | "job_failed"
  | "photo_queue_waiting"
  | "held_waiting_24h"
  | "money_setting_changed"
  | "csam_flag"
  | "nightly_report_failed"
  | "affiliate_payouts_built"
  | "affiliate_watch_row"
  | "affiliate_programme_off";

/** AP 4.10.1: four lists, one alert a day, never one alert per name. */
export interface DigestContent {
  /** BL 4.13.8: names that became suggestions since the last digest; Remove (List Manager, Super Admin). */
  newSuggestions: { name: string; listings: number }[];
  /** BL 4.3.15: business categories the system made; Rename (Super Admin). */
  systemCategories: { name: string; parent: string }[];
  /** BL 4.13.10: the 20 most-used Unsorted product names. */
  unsorted: { name: string; listings: number }[];
  /** SF 2.3.7: category + banned-goods label with 3 upheld appeals; Add (List Manager, Super Admin). */
  photoExceptions: { category: string; label: string }[];
}

export interface AdminAlert {
  id: string;
  /** The API's alert type string; the known ones are listed in AlertType. */
  type: AlertType | (string & {});
  severity: AlertSeverity;
  title: string;
  description: string;
  createdAt: string;
  href: string;
  /** "digest" alerts are the daily category and product digest, visible to List Managers (AP 4.10.1). */
  kind: "general" | "digest";
  /** AP 10.1: whether this alert was also emailed to its audience. */
  emailed: boolean;
  /** Only admins holding this key see the alert (e.g. the CSAM count goes to count holders only). */
  audience?: PermissionKey;
  digest?: DigestContent;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
}

export type DigestAction =
  | { kind: "remove_suggestion"; name: string }
  | { kind: "rename_category"; name: string; newName: string }
  | { kind: "add_photo_exception"; category: string; label: string };

/** An alert rule the API evaluates (GET /alerts/rules). `threshold` holds the rule's numbers, e.g. { items: 30 }. */
export interface AlertRule {
  id: string;
  key: string;
  name: string;
  severity: AlertSeverity;
  threshold: Record<string, number>;
  enabled: boolean;
  updatedAt: string;
}
