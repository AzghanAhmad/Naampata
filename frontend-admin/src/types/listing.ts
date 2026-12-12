import type { HistoryRow } from "./account";
import type { LabeledValue, ReportEntry } from "./moderation";
import type { SeriesPoint } from "./analytics";

export type ListingState = "Live" | "Suspended" | "Dormant" | "Pending" | "Closed" | "Rejected" | "Draft" | "Deactivated" | "Deleted";

export interface ListingSummary {
  id: string;
  name: string;
  ownerAccountId: string;
  ownerName: string;
  category: string;
  city: string;
  countryCode: string;
  state: ListingState;
  plan: string;
  createdAt: string;
}

export interface ListingDetail extends ListingSummary {
  /** Read-only plan source: Store purchase #id, Test switch or Seed. Nothing in the panel can change a plan. */
  planSource?: string;
  /** True when the plan is Paid but did not come from a store purchase. */
  planWarning?: boolean;
  /** Absent when the owner never set a map pin. */
  pin?: { lat: number; lng: number };
  /** The reason the API holds for a rejection. */
  rejectionReason?: string;
  fields: LabeledValue[];
  history: HistoryRow[];
  reports: ReportEntry[];
  suspensionReason?: string;
}

export interface PersonListRow {
  accountId: string;
  displayName: string;
  at: string;
}

export interface ListingItemNumbers {
  id: string;
  title: string;
  type: string;
  views: number;
  saves: number;
  shares: number;
  contacts: number;
  impressions: number;
  state: string;
  daysBought: number;
  daysUsed: number;
  daysLeft: number;
}

export interface ListingAnalytics {
  ownerNumbers: LabeledValue[];
  adminExtras: LabeledValue[];
  searchWords: { word: string; count: number }[];
  neverMatched: string[];
  matchLevel: string;
  items: ListingItemNumbers[];
  comparison: { similarCount: number; minimum: number; rows: { metric: string; listing: string; median: string }[] };
  safety: { reports: number; violations: number; ladderRung: number };
  followerCount: number;
  savedByCount: number;
  /** Block 1–4 charts (AP 12.6.1): views, searches that found it, and item views per day. */
  series: SeriesPoint[];
  searchSeries: SeriesPoint[];
  itemSeries: SeriesPoint[];
  /** Block 5 is a nightly batch (AP 12.6.1). */
  comparisonGeneratedAt: string;
}

export type ListingActionKind = "suspend" | "restore" | "suspend_duplicate" | "move_pin" | "correct_category" | "approve" | "reject";

export interface ListingActionInput {
  listingId: string;
  kind: ListingActionKind;
  reason: string;
  note?: string;
  pin?: { lat: number; lng: number };
  category?: string;
}

export interface ListingFilters {
  q?: string;
  state?: ListingState;
}
