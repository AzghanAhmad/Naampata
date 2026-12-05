/**
 * Number reports: the ONE place for the auto-hide rule. Phone numbers on a listing are not verified by code; instead
 * anyone may report a number, and enough distinct reporters hide it. The exact rules will come in updated client
 * documents, so every knob lives here. Platform Settings may override the two numbers (keys below).
 */
export const PHONE_REPORT_THRESHOLD_KEY = "PHONE_REPORT_THRESHOLD";
export const PHONE_REPORT_WINDOW_DAYS_KEY = "PHONE_REPORT_WINDOW_DAYS";

export const PHONE_REPORT_DEFAULTS = {
  /** Distinct reporters of one number, inside the window, that hide it. */
  threshold: 5,
  /** Rolling window, in days. */
  windowDays: 30,
  /** Reports one IP / account may send per hour (guests included). */
  perHourLimit: 10,
  noteMax: 300,
} as const;

export const PHONE_REPORT_REASONS = ["WRONG_NUMBER", "NOT_THIS_BUSINESS", "SPAM_OR_SCAM", "OTHER"] as const;
export type PhoneReportReason = (typeof PHONE_REPORT_REASONS)[number];

/** Which number a report is about. EXTRA:<index> points into the Paid plan's extra named numbers. */
export type NumberKey = "PHONE" | "WHATSAPP" | `EXTRA:${number}`;
export const NUMBER_KEY_PATTERN = /^(PHONE|WHATSAPP|EXTRA:\d{1,2})$/;

/** One comparable form of a number: digits with a leading plus. Returns null when it is not a plausible phone number. */
export function normalizeNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw.trim().replace(/[\s().-]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (!s.startsWith("+")) s = `+${s}`;
  return /^\+\d{6,15}$/.test(s) ? s : null;
}

export interface ReportLike {
  reporterKeyHash: string;
  createdAt: Date;
}

export interface Rule {
  threshold: number;
  windowDays: number;
}

/**
 * Counts distinct reporters inside the rolling window (and after `since`, the moment an admin last restored the
 * number). One reporter is one row, so reporting twice never counts twice.
 */
export function evaluateReports(reports: ReportLike[], rule: Rule, now: Date = new Date(), since?: Date | null): { distinct: number; hide: boolean } {
  const from = Math.max(now.getTime() - rule.windowDays * 86_400_000, since ? since.getTime() : 0);
  const seen = new Set<string>();
  for (const r of reports) if (r.createdAt.getTime() >= from && r.createdAt.getTime() <= now.getTime()) seen.add(r.reporterKeyHash);
  return { distinct: seen.size, hide: seen.size >= rule.threshold };
}

/** The numbers a listing currently shows, keyed for reports. Plan limits are applied before this is called. */
export function currentNumbers(b: { contactPhone?: string | null; whatsapp?: string | null; serviceArea?: unknown }): { key: NumberKey; number: string; label?: string }[] {
  const out: { key: NumberKey; number: string; label?: string }[] = [];
  const phone = normalizeNumber(b.contactPhone);
  if (phone) out.push({ key: "PHONE", number: phone });
  const wa = normalizeNumber(b.whatsapp);
  if (wa) out.push({ key: "WHATSAPP", number: wa });
  const extras = (b.serviceArea && typeof b.serviceArea === "object" ? (b.serviceArea as Record<string, any>)["extras"]?.["extraPhones"] : undefined) as { label?: string; e164?: string }[] | undefined;
  (Array.isArray(extras) ? extras : []).forEach((p, i) => {
    const n = normalizeNumber(p?.e164);
    if (n) out.push({ key: `EXTRA:${i}`, number: n, label: p.label });
  });
  return out;
}
