import type { AlertSeverity } from "@prisma/client";

export const ALERT_TYPES = {
  QUEUE_OVER_LIMIT: "QUEUE_OVER_LIMIT",
  ADMIN_LOCKOUT: "ADMIN_LOCKOUT",
  ADMIN_REMOVALS: "ADMIN_REMOVALS",
} as const;

/** Alert rules the seed creates (AP 4.10). Thresholds are editable through PATCH /alerts/rules/:id. */
export const DEFAULT_ALERT_RULES: { key: string; name: string; severity: AlertSeverity; threshold: Record<string, number>; enabled: boolean }[] = [
  { key: "QUEUE_OVER_LIMIT", name: "Review queue is over 30 items", severity: "WARNING", threshold: { items: 30 }, enabled: true },
  { key: "ADMIN_LOCKOUT", name: "An admin account is locked out", severity: "DANGER", threshold: { count: 1 }, enabled: true },
  { key: "ADMIN_REMOVALS", name: "One admin made 20 or more removals in 24 hours", severity: "DANGER", threshold: { removals: 20, hours: 24 }, enabled: true },
];

export const ALERT_DEDUPE_WINDOW_MS = 60 * 60 * 1000;
export const ALERT_EVALUATE_INTERVAL_MS = 5 * 60 * 1000;
