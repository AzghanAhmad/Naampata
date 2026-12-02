import type { Feature } from "./moderation";

/**
 * App-user accounts as the admin API reports them (GET /admin/users). The API has no plan, listing, trust score,
 * violation ladder, purchase log, chat or admin-note data for an account, so none of that is modelled here.
 */
export type AccountState = "active" | "unverified" | "restricted" | "suspended" | "deletion_pending" | "deleted";
export type PlanName = "Free" | "Paid monthly" | "Paid yearly";

export interface AccountSummary {
  id: string;
  displayName: string;
  email: string;
  phone: string | null;
  /** ISO country code, e.g. US; null when the person never chose one. */
  countryCode: string | null;
  state: AccountState;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  /** Only the Support Agent's reduced ticket view carries these (still empty: the API has no plan or listing data). */
  plan?: PlanName | null;
  listingName?: string | null;
}

export interface HistoryRow {
  id: string;
  at: string;
  text: string;
  /** Admin name shown to admins; account holders and Support Agents see "NAAMPATA team" (Rulebook 9.8.4). */
  adminName?: string;
}

export interface ItemStateRow {
  id: string;
  title: string;
  type: Feature;
  state: string;
}

export interface AccountSession {
  id: string;
  device: string;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  /** Null while the session is still valid. */
  revokedAt: string | null;
}

export interface AccountCounts {
  reviews: number;
  reportsFiled: number;
  reportsAgainst: number;
  appeals: number;
  activeSessions: number;
}

export interface AccountBusiness {
  id: string;
  name: string;
  slug: string;
  code: string;
  status: string;
  plan: string;
  createdAt: string;
}

export interface AccountDetail extends AccountSummary {
  firstName: string | null;
  lastName: string | null;
  marketingOptIn: boolean;
  deletionRequestedAt: string | null;
  /** True while posting Requests is restricted for this account. */
  requestsRestricted?: boolean;
  updatedAt: string;
  /** Roles held in the app (not admin roles), e.g. USER, BUSINESS_OWNER. */
  roles: { key: string; name: string }[];
  profile: { avatarUrl: string | null; bio: string | null; timeZone: string | null } | null;
  business: AccountBusiness | null;
  counts: AccountCounts;
}

/** One page of an account's activity: its sessions and the audit rows that mention it. */
export interface AccountActivity {
  sessions: AccountSession[];
  history: HistoryRow[];
  total: number;
  nextCursor: string | null;
}

/** The reduced view a Support Agent gets from a ticket (AP 2.2): never admin names. */
export interface SupportAccountView {
  id: string;
  displayName: string;
  phone: string | null;
  email: string;
  state: AccountState;
  plan: PlanName | null;
  listingName: string | null;
  listingState: string | null;
  itemStates: ItemStateRow[];
  history: { id: string; at: string; text: string }[];
}

/** Every kind the reason lists know; the API supports `suspend` and `unsuspend` (activate) only. */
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

/** A correction an admin may make: display name and country only (PATCH /admin/users/:id). */
export interface AccountEditInput {
  accountId: string;
  displayName?: string;
  countryCode?: string;
  reason: string;
}

export interface AccountFilters {
  q?: string;
  state?: AccountState;
}
