import { PHONE_REPORT_DEFAULTS, PHONE_REPORT_THRESHOLD_KEY, PHONE_REPORT_WINDOW_DAYS_KEY } from "../businesses/phone-reports";
/** Named settings from Rulebook 7.8 and the admin panel spec (AP 6.3, AP 4.9). A value that is not named here does not exist (Rulebook 1.4.7). */
export type SettingType = "int" | "stringList" | "bool";

export interface SettingDef {
  key: string;
  group: string;
  type: SettingType;
  default: number | string[] | boolean;
  unit?: string;
  description: string;
  min?: number;
  max?: number;
}

const int = (key: string, group: string, def: number, unit: string | undefined, description: string, min = 1, max = 1_000_000): SettingDef => ({ key, group, type: "int", default: def, unit, description, min, max });

const bool = (key: string, group: string, def: boolean, description: string): SettingDef => ({ key, group, type: "bool", default: def, description });

export const SETTING_DEFINITIONS: SettingDef[] = [
  bool("REQUIRE_POST_APPROVAL", "listings", false, "Hold every new offer, event, auction and opportunity for an admin to approve. Off (the Rulebook default): automatic checks decide, and only a flagged post waits in the Review Queue."),
  int("ADMIN_LOCK_ATTEMPTS", "admin", 5, "attempts", "Wrong sign-in tries that lock an admin account", 1, 50),
  int("ADMIN_LOCK_WINDOW_MIN", "admin", 15, "minutes", "Window in which wrong tries are counted", 1, 1440),
  int("ADMIN_LOCK_MINUTES", "admin", 30, "minutes", "How long a locked admin account stays locked", 1, 10080),
  int("ADMIN_SESSION_HOURS", "admin", 12, "hours", "Longest admin session", 1, 72),
  int("ADMIN_IDLE_MINUTES", "admin", 30, "minutes", "Idle time that ends an admin session", 1, 720),
  int("ADMIN_SUPER_MAX", "admin", 3, "accounts", "Most active Super Admin accounts", 1, 20),
  int("ADMIN_ROLES_MAX", "admin", 20, "roles", "Most custom roles", 1, 200),
  int("ADMIN_PASSWORD_MIN", "admin", 12, "characters", "Shortest admin password", 8, 128),
  int("ALERT_ADMIN_REMOVALS", "alerts", 20, "removals in 24 hours", "Removals by one admin in 24 hours that raise an alert", 1, 1000),
  int("REPORT_THRESHOLD_A", "queues", 3, "reports", "Open reports on one item that reach Threshold A (the item is flagged in the Review Queue)", 1, 1000),
  int("REPORT_THRESHOLD_B", "queues", 6, "reports", "Open reports on one item that reach Threshold B (the higher tier in the Review Queue)", 1, 1000),
  int("QUEUE_ALERT_ITEMS", "queues", 30, "items", "Open queue size that alerts the operator"),
  int("QUEUE_VALVE_ITEMS", "queues", 50, "items", "Open queue size at which Threshold A rises automatically"),
  int("BULK_CHANGE_CONFIRM_ITEMS", "queues", 100, "items", "Live items affected before a settings change needs a second confirmation"),
  int("PIN_MAP_LOADS_PER_DAY", "maps", 20, "opens per account per day", "Web pin-screen opens per account per day; halved for an account younger than 7 days (ML 6.10)", 1, 1000),
  int("APPEAL_TEXT_MAX", "appeals", 1000, "characters", "Longest appeal text", 100, 10000),
  int("APPEAL_TARGET_DAYS", "appeals", 7, "days", "Decision target for an appeal", 1, 90),
  int("SELF_APPEAL_COOLING_HOURS", "appeals", 24, "hours", "Wait before the operator re-decides their own decision", 1, 720),
  int("DEAD_LINK_HUMAN_DAYS", "moderation", 7, "days", "How long a dead link stays auto-hidden before a human looks", 1, 90),
  int("COPYRIGHT_RESTORE_HOLD_DAYS", "moderation", 12, "weekdays", "Hold before a won copyright appeal restores content", 0, 90),
  int("SESSION_IDLE_DAYS", "accounts", 90, "days", "Idle days that end an app session", 1, 365),
  int("NAME_CHANGES_PER_30D", "accounts", 5, "changes", "Display name changes allowed in 30 days", 1, 100),
  int("PHONE_RELEASE_DAYS", "accounts", 90, "days", "How long a released phone number or email waits before reuse", 0, 730),
  int("NOTIFICATION_RETENTION_MONTHS", "accounts", 12, "months", "How long an in-app notification is kept", 1, 60),
  int("REVIEW_EDIT_HOURS", "reviews", 24, "hours", "How long after posting a review may still be edited", 0, 720),
  int("SUPPORT_AUTO_CLOSE_DAYS", "support", 14, "days", "Days after the last reply when an answered ticket closes", 1, 365),
  { key: "SUPPORT_TOPICS", group: "support", type: "stringList", default: ["My account", "My listing", "Payments", "Report a problem", "Feedback", "Something else"], description: "Contact Us topic list", min: 1, max: 30 },
  int("GUEST_CONTACT_TAPS_PER_IP_DAY", "abuse", 50, "taps", "Guest contact taps per IP per day before admins are alerted"),
  int("CONTACT_TAPS_PER_ACCOUNT_DAY", "abuse", 200, "taps", "Contact taps allowed to one signed-in account per day"),
  int(PHONE_REPORT_THRESHOLD_KEY, "abuse", PHONE_REPORT_DEFAULTS.threshold, "reporters", "Distinct reporters of one listing number that hide it automatically", 1, 1000),
  int(PHONE_REPORT_WINDOW_DAYS_KEY, "abuse", PHONE_REPORT_DEFAULTS.windowDays, "days", "Rolling window in which number reports are counted", 1, 365),
  int("METRIC_FRESHNESS_MINUTES", "analytics", 5, "minutes", "The most a near-real-time metric may lag"),
  int("DASHBOARD_REFRESH_MIN", "analytics", 5, "minutes", "Admin dashboard refresh interval"),
  int("BENCHMARK_MIN_LISTINGS", "analytics", 5, "listings", "Smallest group of similar listings a comparison may use"),
  int("NO_CONTACT_VIEW_MIN", "analytics", 100, "views", "Views in 30 days with zero contacts for the seen-but-never-contacted list"),
  int("COMEBACK_DAYS", "marketing", 30, "days", "Days of inactivity before the come-back email"),
  int("AFFILIATE_INACTIVE_DAYS", "affiliates", 365, "days", "Days after which an unused affiliate record is closed"),
];

export const SETTING_REGISTRY: ReadonlyMap<string, SettingDef> = new Map(SETTING_DEFINITIONS.map((d) => [d.key, d]));

/** Returns the cleaned value, or an error message when it does not fit the setting's type and range. */
export function validateSettingValue(def: SettingDef, value: unknown): { ok: true; value: number | string[] | boolean } | { ok: false; message: string } {
  if (def.type === "bool") {
    if (typeof value !== "boolean") return { ok: false, message: `${def.key} must be true or false.` };
    return { ok: true, value };
  }
  if (def.type === "int") {
    if (typeof value !== "number" || !Number.isInteger(value)) return { ok: false, message: `${def.key} must be a whole number.` };
    if (def.min !== undefined && value < def.min) return { ok: false, message: `${def.key} must be at least ${def.min}.` };
    if (def.max !== undefined && value > def.max) return { ok: false, message: `${def.key} must be at most ${def.max}.` };
    return { ok: true, value };
  }
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) return { ok: false, message: `${def.key} must be a list of text values.` };
  const items = [...new Set(value.map((v: string) => v.trim()).filter(Boolean))];
  if (def.min !== undefined && items.length < def.min) return { ok: false, message: `${def.key} needs at least ${def.min} entries.` };
  if (def.max !== undefined && items.length > def.max) return { ok: false, message: `${def.key} can hold at most ${def.max} entries.` };
  if (items.some((v) => v.length > 80)) return { ok: false, message: "Each entry can be at most 80 characters." };
  return { ok: true, value: items };
}
