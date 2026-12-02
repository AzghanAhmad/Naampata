import { api, ApiError } from "@/lib/api-client";
import { pageOfCursor, toCursorPage } from "@/lib/paging";
import type {
  AccountActionInput,
  AccountActivity,
  AccountBusiness,
  AccountCounts,
  AccountDetail,
  AccountEditInput,
  AccountFilters,
  AccountSession,
  AccountState,
  AccountSummary,
  HistoryRow,
  SupportAccountView,
} from "@/types/account";
import type { CursorPage } from "@/types/common";

/** Wire shapes of /admin/users (backend/src/admin/admin-users.service.ts). */
type UserStatus = "UNVERIFIED" | "ACTIVE" | "RESTRICTED" | "SUSPENDED" | "DELETION_PENDING" | "DELETED";

interface UserDto {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  displayName: string | null;
  countryCode: string | null;
  phone: string | null;
  status: UserStatus;
  emailVerifiedAt: string | null;
  marketingOptIn: boolean;
  lastLoginAt: string | null;
  deletionRequestedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface UserDetailDto extends UserDto {
  requestsRestrictedAt?: string | null;
  profile: { avatarUrl: string | null; bio: string | null; timeZone: string | null } | null;
  roles: { key: string; name: string }[];
  business: AccountBusiness | null;
  counts: AccountCounts;
}

interface SessionDto {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  revokedAt: string | null;
}

interface AuditDto {
  id: string;
  action: string;
  actorType: string;
  createdAt: string;
  reason: string | null;
}

interface ActivityDto {
  sessions: SessionDto[];
  audit: { items: AuditDto[]; meta: { page: number; totalPages: number; total: number } };
}

interface TicketDto {
  id: string;
  userId: string | null;
}

const STATE: Record<UserStatus, AccountState> = {
  UNVERIFIED: "unverified",
  ACTIVE: "active",
  RESTRICTED: "restricted",
  SUSPENDED: "suspended",
  DELETION_PENDING: "deletion_pending",
  DELETED: "deleted",
};

/** The API's STATUS query value for each state the filter offers. */
const STATUS_QUERY: Record<AccountState, UserStatus> = {
  unverified: "UNVERIFIED",
  active: "ACTIVE",
  restricted: "RESTRICTED",
  suspended: "SUSPENDED",
  deletion_pending: "DELETION_PENDING",
  deleted: "DELETED",
};

function nameOf(u: UserDto): string {
  return u.displayName?.trim() || [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email;
}

function toSummary(u: UserDto): AccountSummary {
  return {
    id: u.id,
    displayName: nameOf(u),
    email: u.email,
    phone: u.phone,
    countryCode: u.countryCode,
    state: STATE[u.status],
    emailVerified: u.emailVerifiedAt !== null,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

/** USER_SUSPENDED -> "User suspended". The same words the person's own History would use, without the admin's name. */
function humanize(action: string): string {
  const t = action.toLowerCase().replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function toHistory(r: AuditDto): HistoryRow {
  return { id: r.id, at: r.createdAt, text: humanize(r.action) };
}

function toSession(s: SessionDto): AccountSession {
  return { id: s.id, device: s.userAgent?.trim() || "Unknown device", ipAddress: s.ipAddress, createdAt: s.createdAt, lastUsedAt: s.lastUsedAt, expiresAt: s.expiresAt, revokedAt: s.revokedAt };
}

/** Reason text the API stores: the chosen reason, then the optional note. */
function reasonText(input: { reason: string; note?: string }): string {
  return input.note?.trim() ? `${input.reason}: ${input.note.trim()}` : input.reason;
}

export const accountsService = {
  /** One page of accounts. The API searches, filters and pages; the cursor is the page number as text. */
  async list(filters: AccountFilters, cursor?: string): Promise<CursorPage<AccountSummary>> {
    const page = await api.page<UserDto>("/admin/users", {
      query: { search: filters.q?.trim() || undefined, status: filters.state ? STATUS_QUERY[filters.state] : undefined, page: pageOfCursor(cursor), limit: 10, sortBy: "createdAt", sortOrder: "desc" },
    });
    return toCursorPage(page, toSummary);
  },

  /** Opening the page is logged as investigation access (AP 3.6, Rulebook 3.2.4). */
  async get(id: string): Promise<AccountDetail> {
    const u = await api.get<UserDetailDto>(`/admin/users/${id}`);
    return {
      ...toSummary(u),
      firstName: u.firstName,
      lastName: u.lastName,
      marketingOptIn: u.marketingOptIn,
      deletionRequestedAt: u.deletionRequestedAt,
      requestsRestricted: Boolean(u.requestsRestrictedAt),
      updatedAt: u.updatedAt,
      roles: u.roles,
      profile: u.profile,
      business: u.business,
      counts: u.counts,
    };
  },

  /** Sessions and a page of the audit rows that mention the account. */
  async activity(id: string, cursor?: string): Promise<AccountActivity> {
    const a = await api.get<ActivityDto>(`/admin/users/${id}/activity`, { query: { page: pageOfCursor(cursor), limit: 15 } });
    const { page, totalPages, total } = a.audit.meta;
    return { sessions: a.sessions.map(toSession), history: a.audit.items.map(toHistory), total, nextCursor: page < totalPages ? String(page + 1) : null };
  },

  /**
   * Support Agent's reduced view, only through an open ticket that carries an account ID (AP 2.2, 4.14): the ticket gives
   * the account ID, the account gives identity and state. The API has no plan, listing or item data, so those are empty.
   */
  async getFromTicket(ticketId: string): Promise<SupportAccountView> {
    const ticket = await api.get<TicketDto>(`/support/tickets/${ticketId}`);
    if (!ticket.userId) throw new ApiError(404, "NO_ACCOUNT", "This ticket has no account ID.");
    const [user, activity] = await Promise.all([api.get<UserDetailDto>(`/admin/users/${ticket.userId}`), this.activity(ticket.userId)]);
    return {
      id: user.id,
      displayName: nameOf(user),
      phone: user.phone,
      email: user.email,
      state: STATE[user.status],
      plan: null,
      listingName: user.business?.name ?? null,
      listingState: user.business?.status ?? null,
      itemStates: [],
      // Rulebook 9.8.6: only what the account holder sees, never an admin's name.
      history: activity.history.map(({ id, at, text }) => ({ id, at, text })),
    };
  },

  /** Suspend, lift a suspension, end sessions, restrict or free Requests. */
  async act(input: AccountActionInput): Promise<void> {
    if (input.kind === "suspend") {
      await api.post<unknown>(`/admin/users/${input.accountId}/suspend`, { reason: reasonText(input) });
      return;
    }
    if (input.kind === "unsuspend") {
      await api.post<unknown>(`/admin/users/${input.accountId}/activate`, { reason: reasonText(input) });
      return;
    }
    if (input.kind === "end_sessions") {
      await api.post<unknown>(`/admin/users/${input.accountId}/end-sessions`, { reason: reasonText(input) });
      return;
    }
    if (input.kind === "restrict_requests") {
      await api.post<unknown>(`/admin/users/${input.accountId}/restrict-requests`, { reason: reasonText(input) });
      return;
    }
    if (input.kind === "lift_requests_restriction") {
      await api.post<unknown>(`/admin/users/${input.accountId}/lift-requests-restriction`, { reason: reasonText(input) });
      return;
    }
    // NO BACKEND YET: store purchases and an under-18 flag are not modelled, so lifting a purchase block and confirming under 18 stay off.
    throw new ApiError(501, "NOT_AVAILABLE", "This action is not available yet.");
  },

  /** Corrections only: display name and country (PATCH /admin/users/:id). Needs user.update and a reason. */
  async edit(input: AccountEditInput): Promise<void> {
    await api.patch<unknown>(`/admin/users/${input.accountId}`, { displayName: input.displayName, countryCode: input.countryCode?.toUpperCase(), reason: input.reason });
  },
};
