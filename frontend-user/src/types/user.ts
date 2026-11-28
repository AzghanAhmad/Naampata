import type { ID, ISODate } from "./common";

/**
 * AL 5.1 account states a signed-in person can be in. "Deleted" and "Permanently removed" can never
 * sign in, so the web app never holds them.
 */
export type AccountState = "UNVERIFIED" | "ACTIVE" | "RESTRICTED" | "SUSPENDED" | "DELETION_PENDING";

/** Derived experience role used by the web app's navigation and route guards. */
export type AccountRole = "USER" | "BUSINESS_OWNER";

/** AL 3.9A. "EMAIL" means the account has a password (email + password sign-in). */
export type SignInMethod = "EMAIL" | "GOOGLE" | "APPLE";
export type Provider = "GOOGLE" | "APPLE";

export interface User {
  id: ID;
  email: string;
  firstName: string;
  lastName: string;
  /** Shown publicly as first name + last initial (AL 4.1 name rules, RV 4.3). */
  displayName: string;
  countryCode: string;
  /** The capital's time zone of `countryCode` (AL 3.1 step 7, Rulebook 7.6.3). */
  timeZone: string;
  /** Optional, never verified, never a login, never public (AL 3.10). */
  phone?: string;
  state: AccountState;
  /** Internal state only, never shown as a badge (Rulebook 10.3.1). */
  emailVerified: boolean;
  signInMethods: SignInMethod[];
  marketingOptIn: boolean;
  listingId: ID | null;
  createdAt: ISODate;
  /** Apple relay or other address that bounced (AL 13 "Apple relay email bounces"). */
  emailUndeliverable?: boolean;
  /** When the next name change is allowed, set once NAME_CHANGES_PER_30D is used up (AL 4.1). */
  nameChangeAvailableAt?: ISODate | null;
  /** When Country can change again: at most once per rolling 24 hours (AL 4.5). */
  countryChangeAvailableAt?: ISODate | null;
  /** End date of a restriction or suspension, where it has one (AL 5.1 transitions). */
  restrictionEndsAt?: ISODate | null;
  /** S3: who applied the restriction or suspension. */
  decidedBy?: "AUTO" | "PERSON";
}

export function roleOf(user: Pick<User, "listingId">): AccountRole {
  return user.listingId ? "BUSINESS_OWNER" : "USER";
}

export function hasPassword(user: Pick<User, "signInMethods">) {
  return user.signInMethods.includes("EMAIL");
}

/** AL 3.6 / AL 4.6 — one row per active session. App version is stored but not listed (AL 6.3). */
export interface Session {
  id: ID;
  platform: "APP" | "WEB";
  /** Device type as reported by the platform, e.g. "Android phone" or "Chrome on Windows". */
  label: string;
  /** Approximate city from IP only (AL 8.3). */
  city: string;
  lastActiveAt: ISODate;
  current: boolean;
  appVersion?: string;
}

/** Rulebook 9.8.6 groups. */
export type HistoryGroup = "SECURITY" | "ACCOUNT" | "MONEY" | "SAFETY" | "OWN_POSTS";
/** AL 4.8 filter chips. "Changes" holds the Account and Own posts groups. */
export type HistoryFilter = "ALL" | "SECURITY" | "MONEY" | "SAFETY" | "CHANGES";
export type HistoryCategory = Exclude<HistoryFilter, "ALL">;

/** One History row, fields exactly as Rulebook 9.8.3 (the admin ID is never sent to a user). */
export interface HistoryEntry {
  id: ID;
  /** UTC; shown in the viewer's local time. */
  at: ISODate;
  group: HistoryGroup;
  /** One value from the fixed list in Rulebook 9.8.6. */
  event: string;
  /** The account, listing or item, with its name as it was at that moment. */
  target: string;
  doneBy: "You" | "NAAMPATA team" | "Automatic";
  /** Only for a change the person made. */
  platform?: "App" | "Web app" | "Website";
  oldValue?: string;
  newValue?: string;
  reason?: string;
  /** Item, appeal or related notification, where one exists (AL 4.8). */
  link?: string;
}

/** Rulebook 8.3.1 — the notification categories, in page order. */
export type NotificationCategory =
  | "CHAT"
  | "REQUESTS"
  | "REVIEWS"
  | "OFFERS"
  | "EVENTS"
  | "AUCTIONS"
  | "BUSINESS_OPPORTUNITIES"
  // Categories the API sends (NotificationCategory in the backend schema).
  | "ACCOUNT"
  | "SECURITY"
  | "REPORTS"
  | "APPEALS"
  | "SUPPORT"
  | "BUSINESS"
  | "LISTINGS"
  | "MARKETING"
  | "SYSTEM";

export interface NotificationPreference {
  key: NotificationCategory;
  label: string;
  /** What the switch turns off (Rulebook 8.3.1.1). */
  description: string;
  enabled: boolean;
  /** Account and Security notices cannot be switched off (Rulebook 8.3.1.2). */
  locked?: boolean;
}

/** Deletion pending details returned at a fresh sign-in (AL 3.11, DL 3.9.2). */
export interface DeletionStatus {
  /** HELD = Rulebook 10.10.1 hold, window not yet started. */
  kind: "WINDOW" | "HELD";
  recoverUntil: ISODate | null;
}
