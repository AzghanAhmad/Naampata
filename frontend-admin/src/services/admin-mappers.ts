import type { Page } from "@/lib/api-client";
import type { CursorPage } from "@/types/common";
import type { Feature, LabeledValue } from "@/types/moderation";
import type { ListingState } from "@/types/listing";
import type { ItemType } from "@/types/item";

/* ------------------------------------------------------------------------------------------------
 * Paging: the API pages by page number; the admin tables page by an opaque cursor. The cursor is the page number.
 * ---------------------------------------------------------------------------------------------- */

export const PAGE_SIZE = 20;

export function pageFromCursor(cursor?: string): number {
  const n = Number(cursor);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function toCursorPage<S, T>(page: Page<S>, map: (row: S) => T): CursorPage<T> {
  return {
    items: page.items.map(map),
    nextCursor: page.meta.page < page.meta.totalPages ? String(page.meta.page + 1) : null,
    total: page.meta.total,
  };
}

/* ------------------------------------------------------------------------------------------------
 * Backend enums and the words the panel shows for them
 * ---------------------------------------------------------------------------------------------- */

export type BusinessStatus = "DRAFT" | "PENDING" | "LIVE" | "DEACTIVATED" | "SUSPENDED" | "DORMANT" | "REJECTED" | "DELETED";
export type ListingKind = "OFFER" | "EVENT" | "AUCTION" | "OPPORTUNITY";
export type ListingStatus = "DRAFT" | "PENDING" | "SCHEDULED" | "LIVE" | "CANCELLED" | "ENDED" | "ARCHIVED" | "REMOVED" | "DELETED";
export type ReviewStatus = "CHECKING" | "PUBLISHED" | "REMOVED" | "DELETED";
export type ReportTargetType = "BUSINESS" | "LISTING" | "REVIEW" | "USER";
export type ReportStatus = "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "DISMISSED" | "ESCALATED";
export type AppealStatus = "SUBMITTED" | "UNDER_REVIEW" | "UPHELD" | "OVERTURNED";
export type ReportReason = "FAKE_OR_MISLEADING" | "SPAM" | "SCAM" | "INAPPROPRIATE" | "COPYRIGHT" | "BANNED_OR_REGULATED" | "DEAD_OR_UNSAFE_LINK" | "OTHER";

/** The words match `backend/src/reports/report-reasons.ts` (REMOVE_REASONS). */
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  FAKE_OR_MISLEADING: "Fake or misleading",
  SPAM: "Spam",
  SCAM: "Scam",
  INAPPROPRIATE: "Inappropriate",
  COPYRIGHT: "Stolen photo or text (copyright)",
  BANNED_OR_REGULATED: "Banned or regulated content",
  DEAD_OR_UNSAFE_LINK: "Dead or unsafe link",
  OTHER: "Other rule broken",
};

export function reasonLabel(reason: string): string {
  return REPORT_REASON_LABEL[reason as ReportReason] ?? reason;
}

const BUSINESS_STATE: Record<BusinessStatus, ListingState> = {
  DRAFT: "Draft",
  PENDING: "Pending",
  LIVE: "Live",
  DEACTIVATED: "Deactivated",
  SUSPENDED: "Suspended",
  DORMANT: "Dormant",
  REJECTED: "Rejected",
  DELETED: "Deleted",
};
const STATE_TO_BUSINESS = Object.fromEntries(Object.entries(BUSINESS_STATE).map(([k, v]) => [v, k])) as Record<string, BusinessStatus>;

export const businessState = (s: BusinessStatus): ListingState => BUSINESS_STATE[s] ?? "Pending";
export const businessStatusOf = (state?: string): BusinessStatus | undefined => (state ? STATE_TO_BUSINESS[state] : undefined);

export const KIND_TO_TYPE: Record<ListingKind, ItemType> = { OFFER: "offer", EVENT: "event", AUCTION: "auction", OPPORTUNITY: "opportunity" };
export const TYPE_TO_KIND: Partial<Record<ItemType, ListingKind>> = { offer: "OFFER", event: "EVENT", auction: "AUCTION", opportunity: "OPPORTUNITY" };

/** A review is an "item" in the panel; its id is prefixed so one route can open both listings and reviews. */
export const REVIEW_ITEM_PREFIX = "review-";
export const reviewItemId = (id: string) => `${REVIEW_ITEM_PREFIX}${id}`;
export const isReviewItemId = (id: string) => id.startsWith(REVIEW_ITEM_PREFIX);
export const rawReviewId = (id: string) => id.slice(REVIEW_ITEM_PREFIX.length);

export function featureOfTarget(type: ReportTargetType, kind?: ListingKind): Feature {
  if (type === "BUSINESS") return "listing";
  if (type === "REVIEW") return "review";
  if (type === "LISTING") return KIND_TO_TYPE[kind ?? "OFFER"];
  return "listing";
}

/** The panel link of a reported or appealed target. */
export function targetHref(type: ReportTargetType, id: string): string {
  if (type === "BUSINESS") return `/listings/${id}`;
  if (type === "LISTING") return `/items/${id}`;
  if (type === "REVIEW") return `/items/${reviewItemId(id)}`;
  return `/accounts/${id}`;
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

/** "Nov 30, 2026, 01:21 AM GMT+5" in the record's time zone when it names one, else the viewer's. */
export function showDateTime(iso: string, zone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" };
  try { return d.toLocaleString("en-US", zone ? { ...opts, timeZone: zone } : opts); } catch { return d.toLocaleString("en-US", opts); }
}

/** "reachPlaceId" -> "Reach place id", "timezone" -> "Time zone". */
export function humanizeKey(key: string): string {
  if (key.toLowerCase() === "timezone") return "Time zone";
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const isEmpty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && !Array.isArray(v) && Object.keys(v as object).length === 0);

/** Plain display of a JSON value inside a label/value row: readable dates, objects as "Label: value" lines, empty as a dash. */
export function show(value: unknown, zone?: string): string {
  if (isEmpty(value)) return "—";
  if (value instanceof Date) return showDateTime(value.toISOString(), zone);
  if (typeof value === "string") return ISO.test(value) ? showDateTime(value, zone) : value;
  if (Array.isArray(value)) return value.map((v) => show(v, zone)).join(", ");
  if (typeof value === "object") {
    const lines = Object.entries(value as Record<string, unknown>).filter(([, v]) => !isEmpty(v)).map(([k, v]) => `${humanizeKey(k)}: ${show(v, zone)}`);
    return lines.length ? lines.join("\n") : "—";
  }
  return String(value);
}

export function row(label: string, value: unknown, zone?: string): LabeledValue {
  return { label, value: show(value, zone) };
}

export interface BackendActor {
  id: string;
  name: string;
}

export interface BackendUserRef {
  id: string;
  displayName: string;
  email?: string;
}
