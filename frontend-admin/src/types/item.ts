import type { HistoryRow } from "./account";
import type { LabeledValue, ReportEntry } from "./moderation";

export type ItemType = "offer" | "event" | "auction" | "request" | "opportunity" | "review";

export type ItemVisibility = "visible" | "emergency_hidden" | "rule_hidden" | "removed" | "hidden";

export interface ItemSummary {
  id: string;
  type: ItemType;
  title: string;
  listingId: string | null;
  listingName: string | null;
  accountId: string;
  state: string;
  visibility: ItemVisibility;
  daysLeft: number;
  createdAt: string;
  /** The status the API holds (LIVE, PENDING, REMOVED, CHECKING ...), used to offer only the moves it allows. */
  backendStatus?: string;
}

export type DaysLedgerKind = "bought" | "used" | "paused" | "admin_added" | "admin_removed" | "added_back";

export interface DaysLedgerRow {
  id: string;
  at: string;
  kind: DaysLedgerKind;
  days: number;
  note: string;
  /** The admin who made an admin add or remove. */
  by?: string;
}

export interface ItemVersion {
  version: number;
  at: string;
  fields: LabeledValue[];
  /** Who made the change (display name). */
  by?: string;
}

export interface ItemReview {
  id: string;
  author: string;
  rating: number;
  text: string;
  at: string;
}

export interface ItemDetail extends ItemSummary {
  fields: LabeledValue[];
  versions: ItemVersion[];
  history: HistoryRow[];
  ledger: DaysLedgerRow[];
  reports: ReportEntry[];
  actionsTaken: { at: string; action: string; adminName: string; reason: string }[];
  /** Contacts, shares and chats are null where the app does not record them per item yet. */
  numbers: { views: number; saves: number; shares: number | null; contacts: number | null; impressions: number; chats?: number | null; views30d?: number };
  savedByCount: number;
  /** Who saved it: display name and date, never an email. Items from the API only. */
  savedBy?: { accountId: string; displayName: string; at: string }[];
  /** Paid days now: bought, used, left. Items from the API only. */
  daysBalance?: { bought: number; used: number; remaining: number };
  reviews?: ItemReview[];
}

export interface DaysAdjustInput {
  itemId: string;
  direction: "add" | "remove";
  quantity: number;
  reason: string;
  note?: string;
}

export interface ItemFilters {
  q?: string;
  type?: ItemType;
}
