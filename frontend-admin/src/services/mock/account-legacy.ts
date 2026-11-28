import type { Feature } from "@/types/moderation";
import type { PlanName } from "@/types/account";

/**
 * The account shape of the original mock catalogue (services/mock/catalog.ts). The accounts screens now use the real API's
 * shape (types/account.ts); other mock data (moderation, search, support, listings) still reads these richer sample
 * accounts, so the type lives here, next to the data, and is deleted with it.
 */
export type MockAccountState = "active" | "suspended" | "deletion_pending";

export interface MockAccountSummary {
  id: string;
  displayName: string;
  phone: string;
  email: string;
  city: string;
  countryCode: string;
  state: MockAccountState;
  plan: PlanName;
  createdAt: string;
  listingId: string | null;
  listingName: string | null;
}

export interface MockViolation {
  id: string;
  at: string;
  feature: Feature;
  reason: string;
  rung: number;
  targetHref: string;
}

export interface MockAccountAppeal {
  id: string;
  at: string;
  subject: string;
  state: "Open" | "Upheld" | "Overturned";
}

export interface MockPurchaseRow {
  id: string;
  date: string;
  product: string;
  store: "Apple App Store" | "Google Play";
}

export interface MockChatSummary {
  id: string;
  withName: string;
  lastMessageAt: string;
  messageCount: number;
}

export interface MockAdminNote {
  id: string;
  at: string;
  adminName: string;
  text: string;
}

export interface MockHistoryRow {
  id: string;
  at: string;
  text: string;
  adminName?: string;
}

export interface MockActiveSession {
  id: string;
  device: string;
  platform: "App" | "Web app" | "Website";
  lastActiveAt: string;
  city: string;
}

export interface MockAccountTotals {
  views: number;
  saves: number;
  shares: number;
  contacts: number;
  followers: number;
  requestsReceived: number;
}

export interface MockItemStateRow {
  id: string;
  title: string;
  type: Feature;
  state: string;
}

export interface MockAccountDetail extends MockAccountSummary {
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
  itemStates: MockItemStateRow[];
  violations: MockViolation[];
  appeals: MockAccountAppeal[];
  purchases: MockPurchaseRow[];
  chats: MockChatSummary[];
  notes: MockAdminNote[];
  history: MockHistoryRow[];
  sessions: MockActiveSession[];
  totals: MockAccountTotals;
  affiliate?: { id: string; code: string; state: string } | null;
  referredByCode?: string | null;
}
