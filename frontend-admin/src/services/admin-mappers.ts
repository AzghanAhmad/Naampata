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

/** Plain display of a JSON value inside a label/value row. */
export function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.length ? value.map(show).join(", ") : "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function row(label: string, value: unknown): LabeledValue {
  return { label, value: show(value) };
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
