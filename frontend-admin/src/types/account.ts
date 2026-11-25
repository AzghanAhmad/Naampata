import type { Feature } from "./moderation";

/** A confirmed under-18 account is deleted, not kept suspended: Deletion pending, no recovery window (AL 6.4). */
export type AccountState = "active" | "suspended" | "deletion_pending";
export type PlanName = "Free" | "Paid monthly" | "Paid yearly";

export interface AccountSummary {
  id: string;
  displayName: string;
  phone: string;
  email: string;
  city: string;
  countryCode: string;
  state: AccountState;
  plan: PlanName;
  createdAt: string;
  listingId: string | null;
  listingName: string | null;
}

export interface Violation {
  id: string;
  at: string;
  feature: Feature;
  reason: string;
  rung: number;
  targetHref: string;
}

export interface AccountAppeal {
  id: string;
  at: string;
  subject: string;
  state: "Open" | "Upheld" | "Overturned";
}

export interface PurchaseRow {
  id: string;
  date: string;
  product: string;
  store: "Apple App Store" | "Google Play";
}

export interface ChatSummary {
  id: string;
  withName: string;
  lastMessageAt: string;
  messageCount: number;
}

export interface AdminNote {
  id: string;
  at: string;
  adminName: string;
  text: string;
}

export interface HistoryRow {
  id: string;
  at: string;
  text: string;
  /** Admin name shown to admins; account holders and Support Agents see "NAAMPATA team" (Rulebook 9.8.4). */
  adminName?: string;
}

export interface ActiveSession {
  id: string;
  device: string;
  platform: "App" | "Web app" | "Website";
  lastActiveAt: string;
  city: string;
}

export interface AccountTotals {
  views: number;
  saves: number;
  shares: number;
  contacts: number;
  followers: number;
  requestsReceived: number;
}

export interface ItemStateRow {
  id: string;
  title: string;
  type: Feature;
  state: string;
}

export interface AccountDetail extends AccountSummary {
  /** AL 11.1 identity additions. */
  emailVerified: boolean;
  joinPlatform: "App" | "Web app" | "Website";
  adultConfirmedAt: string;
  trustScore: number;
  ladderRung: number;
  requestsRestricted: boolean;
  purchaseBlocked: boolean;
  suspensionReason?: string;
  marketingEmail: { optedIn: boolean; changedAt: string };
  linkedProviders: { google: boolean; apple: boolean };
  listingState: string | null;
  itemStates: ItemStateRow[];
  violations: Violation[];
  appeals: AccountAppeal[];
  purchases: PurchaseRow[];
  chats: ChatSummary[];
  notes: AdminNote[];
  history: HistoryRow[];
  sessions: ActiveSession[];
  totals: AccountTotals;
  /** AP 4.6 identity block: the affiliate record of this account, and the code it was referred by (AL 11.1). */
  affiliate?: { id: string; code: string; state: string } | null;
  referredByCode?: string | null;
}

/** The reduced view a Support Agent gets from a ticket (AP 2.2): never admin names. */
export interface SupportAccountView {
  id: string;
  displayName: string;
  phone: string;
  email: string;
  state: AccountState;
  plan: PlanName;
  listingName: string | null;
  listingState: string | null;
  itemStates: ItemStateRow[];
  history: { id: string; at: string; text: string }[];
}

export type AccountActionKind =
  | "suspend"
  | "unsuspend"
  | "restrict_requests"
  | "lift_requests_restriction"
  | "lift_purchase_block"
  | "end_sessions"
  | "confirm_under_18";

export interface AccountActionInput {
  accountId: string;
  kind: AccountActionKind;
  reason: string;
  note?: string;
}

export interface AccountFilters {
  q?: string;
  state?: AccountState;
}
