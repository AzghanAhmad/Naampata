import { LIMITS } from "@/constants/limits";
import { api, ApiError } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { delay, fail } from "./mock/delay";
import { requestsService } from "./requests.service";
import { demoUsers, following, mockAuthTriggers, requests, saved } from "./mock/account.data";
import { mapUser, markSessionEnding, mockCodes, mockSessionKey, notAvailable, readMockUser, writeMockUser, type ApiMe, type CodeChallenge } from "./auth.service";
import { AL } from "@/constants/auth";
import type { CursorPage } from "@/types/common";
import { SAFETY } from "@/constants/policy";
import { useAuthStore } from "@/stores/auth.store";
import type { DeletionStatus, HistoryEntry, HistoryFilter, HistoryGroup, NotificationCategory, NotificationPreference, Provider, Session, User } from "@/types/user";
import type { MyReview, ReviewTarget, ConsumerRequest, FollowedListing, SavedEntry } from "@/types/engagement";

/** RQ 6.2 (Rule 7.6); the account-age and Paid-listing variants are server-side. */
const REQUESTS_PER_DAY = 3;

/** A password, or — for an account with no password — a fresh Google/Apple sign-in (AL 3.9 step 1). */
export type Reauth = { password: string } | { provider: Provider };

const DAY = 86_400_000;

/* ------------------------------------------ real API ------------------------------------------ */

interface ApiSession {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  current: boolean;
}

interface ApiActivityRow {
  id: string;
  action: string;
  by: string;
  reason: string | null;
  note: string | null;
  at: string;
}

interface ApiActivity {
  history: { items: ApiActivityRow[]; page: number; limit: number; total: number; totalPages: number };
  sessions: ApiSession[];
}

interface ApiPreference {
  category: string;
  inApp: boolean;
  email: boolean;
  locked: boolean;
}

/** "Chrome on Windows" from the user agent the API stored. */
function describeAgent(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : /curl/i.test(ua)
              ? "curl"
              : "Browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad|iOS/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

function mapSession(s: ApiSession): Session {
  return {
    id: s.id,
    platform: "WEB",
    label: describeAgent(s.userAgent),
    // The API stores the IP only; AL 8.3 wants an approximate city, which it does not provide.
    city: "Location unavailable",
    lastActiveAt: s.lastUsedAt ?? s.createdAt,
    current: s.current,
  };
}

const ACTION_LABEL: Record<string, string> = {
  ACCOUNT_CREATED: "Account created",
  ACCOUNT_NAME_CHANGED: "Name changed",
  ACCOUNT_COUNTRY_CHANGED: "Country changed",
  ACCOUNT_PHONE_CHANGED: "Phone changed",
  ACCOUNT_DELETION_REQUESTED: "Account deletion requested",
  MARKETING_CONSENT_CHANGED: "Marketing email choice changed",
  PASSWORD_CHANGED: "Password changed",
  PASSWORD_RESET: "Password reset",
  SESSION_ENDED: "Signed out of a device",
  SESSIONS_ENDED_ALL: "Signed out everywhere",
};

function humanizeAction(action: string) {
  const words = action.toLowerCase().split("_").join(" ");
  return ACTION_LABEL[action] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

function groupOf(action: string): HistoryGroup {
  if (/PASSWORD|SESSION|LOGIN|TWO_FACTOR|2FA/.test(action)) return "SECURITY";
  if (/^(ACCOUNT|MARKETING)_/.test(action)) return "ACCOUNT";
  return "OWN_POSTS";
}

function mapHistory(r: ApiActivityRow): HistoryEntry {
  return {
    id: r.id,
    at: r.at,
    group: groupOf(r.action),
    event: humanizeAction(r.action),
    target: "Your account",
    doneBy: r.by === "NAAMPATA team" ? "NAAMPATA team" : "You",
    reason: r.reason ?? r.note ?? undefined,
  };
}

/** Wording and order of the notification switches; the API supplies the categories and which are locked. */
const PREF_COPY: Record<string, { label: string; description: string }> = {
  ACCOUNT: { label: "Account", description: "Sign-in, profile and account changes." },
  SECURITY: { label: "Security", description: "Password changes and new devices." },
  REVIEWS: { label: "Reviews", description: "New reviews and replies on your business." },
  REPORTS: { label: "Reports", description: "Updates on reports you filed." },
  APPEALS: { label: "Appeals", description: "Decisions on your appeals." },
  SUPPORT: { label: "Support", description: "Replies to your Contact Us tickets." },
  BUSINESS: { label: "Business", description: "Approval and changes to your business." },
  LISTINGS: { label: "Listings", description: "Offers, events and other listings you manage." },
  SYSTEM: { label: "Announcements", description: "Service updates from NAAMPATA." },
};

/** Fetches the account's own audit trail rows (newest first) for limit computations. */
async function auditRows(action: string): Promise<string[]> {
  const res = await api.get<ApiActivity>("/users/me/activity", { query: { page: 1, limit: 100 } });
  return res.history.items.filter((r) => r.action === action).map((r) => r.at);
}

/** The API refuses a name or country change over its limit with 429; the screens want the date it opens again. */
async function limitDate(err: unknown, code: string, action: string, windowMs: number, allowed: number): Promise<never> {
  if (err instanceof ApiError && err.status === 429 && err.code === code) {
    let at = new Date(Date.now() + windowMs);
    try {
      const inWindow = (await auditRows(action)).map((t) => new Date(t).getTime()).filter((t) => t > Date.now() - windowMs);
      // Oldest change among the last `allowed` ones frees the slot.
      if (inWindow.length) at = new Date(inWindow.slice(0, allowed).pop()! + windowMs);
    } catch {
      /* the estimate above stands */
    }
    throw new ApiError(429, code === "NAME_CHANGE_LIMIT" ? "NAME_CHANGE_LIMIT" : "COUNTRY_CHANGE_TOO_SOON", at.toISOString());
  }
  throw err;
}

/** The API answers a wrong password with 400 or 401 and a plain message; the screens key on a code. */
function wrongPassword(err: unknown): never {
  if (err instanceof ApiError && (err.status === 401 || /wrong password/i.test(err.message))) throw new ApiError(400, "WRONG_PASSWORD", err.message);
  throw err;
}

/* ---------------------------------- mock helpers (no backend yet) ---------------------------------- */

function current(): { key: NonNullable<ReturnType<typeof mockSessionKey>>; user: User } | null {
  const key = mockSessionKey();
  const user = key ? readMockUser(key) : null;
  return key && user ? { key, user } : null;
}

function patch(p: Partial<User>): Promise<Partial<User>> {
  const c = current();
  if (!c) return fail(401, "SESSION_EXPIRED", "Please sign in");
  writeMockUser(c.key, { ...c.user, ...p });
  return delay(p);
}

function checkPassword(reauth: Reauth) {
  if ("provider" in reauth) return null;
  return reauth.password === mockAuthTriggers.wrongPassword || reauth.password.length < AL.PASSWORD_MIN ? fail(400, "WRONG_PASSWORD", "Wrong password.") : null;
}

let mockAgreedVersion: string | null = null;
let lastExportAt = 0;

/* ------------------------------------------- service ------------------------------------------- */

const savedTypes = new Map<string, "BUSINESS" | "LISTING">();

export const userService = {
  /** AL 4.1: at most 5 name changes per 30 days (the API counts them and answers 429 NAME_CHANGE_LIMIT). */
  async updateName(input: { firstName: string; lastName: string }): Promise<Partial<User>> {
    try {
      const me = mapUser(await api.patch<ApiMe>("/users/me", input));
      return { firstName: me.firstName, lastName: me.lastName, displayName: me.displayName, nameChangeAvailableAt: null };
    } catch (err) {
      return limitDate(err, "NAME_CHANGE_LIMIT", "ACCOUNT_NAME_CHANGED", 30 * DAY, AL.NAME_CHANGES_PER_30D);
    }
  },

  /** AL 4.5: Country at most once per rolling 24 hours (the API answers 429 COUNTRY_CHANGE_LIMIT). */
  async updateCountry(countryCode: string): Promise<Partial<User>> {
    try {
      const me = mapUser(await api.patch<ApiMe>("/users/me", { countryCode }));
      return { countryCode: me.countryCode, timeZone: me.timeZone, countryChangeAvailableAt: new Date(Date.now() + AL.COUNTRY_CHANGE_HOURS * 3_600_000).toISOString() };
    } catch (err) {
      return limitDate(err, "COUNTRY_CHANGE_LIMIT", "ACCOUNT_COUNTRY_CHANGED", AL.COUNTRY_CHANGE_HOURS * 3_600_000, 1);
    }
  },

  /** AL 3.10: stored, not verified, not a login, never public. `null` removes it. */
  async setPhone(phone: string | null): Promise<Partial<User>> {
    const me = mapUser(await api.patch<ApiMe>("/users/me", { phone }));
    return { phone: me.phone };
  },

  /** AL 3.8: wrong current password answers "Wrong password."; the API ends the other sessions. */
  async changePassword(currentPassword: string, next: string): Promise<void> {
    try {
      await api.post("/auth/change-password", { currentPassword, newPassword: next });
    } catch (err) {
      wrongPassword(err);
    }
  },

  /** NO BACKEND YET: change email (needs a code to the new address). */
  requestEmailChange(newEmail: string, reauth: Reauth): Promise<CodeChallenge> {
    if (!useMocks) return notAvailable();
    const wrong = checkPassword(reauth);
    if (wrong) return wrong;
    const c = current();
    const e = newEmail.trim().toLowerCase();
    const domain = e.split("@")[1] ?? "";
    const inUse =
      [mockAuthTriggers.takenEmail, mockAuthTriggers.lockedEmail, mockAuthTriggers.blockedEmail, ...Object.values(demoUsers).map((u) => u.email)].includes(e) ||
      e === c?.user.email ||
      mockAuthTriggers.disposableDomains.includes(domain);
    if (inUse) return fail(422, "EMAIL_CANT_BE_USED", "This email can't be used.");
    return mockCodes.issue(e, "CHANGE_EMAIL");
  },

  /** NO BACKEND YET: confirm the new email. */
  confirmEmailChange(challengeId: string, code: string): Promise<Partial<User>> {
    if (!useMocks) return notAvailable();
    return mockCodes.check(challengeId, code).then((ch) => patch({ email: ch.email, emailVerified: true, emailUndeliverable: false }));
  },

  /** NO BACKEND YET: removing Google/Apple (the API has no linked providers). */
  startRemoveMethod(provider: Provider, password?: string): Promise<CodeChallenge> {
    void provider;
    if (!useMocks) return notAvailable();
    const c = current();
    if (!c) return fail(401, "SESSION_EXPIRED", "Please sign in");
    if (c.user.signInMethods.length <= 1) return fail(409, "LAST_METHOD", "Add another way to sign in first.");
    if (c.user.signInMethods.includes("EMAIL")) {
      const wrong = checkPassword({ password: password ?? "" });
      if (wrong) return wrong;
    }
    return mockCodes.issue(c.user.email, "REMOVE_METHOD");
  },

  /** NO BACKEND YET. */
  confirmRemoveMethod(provider: Provider, challengeId: string, code: string): Promise<Partial<User>> {
    if (!useMocks) return notAvailable();
    return mockCodes.check(challengeId, code).then(() => {
      const c = current();
      return patch({ signInMethods: (c?.user.signInMethods ?? []).filter((m) => m !== provider) });
    });
  },

  /** Development stand-in for adding Google/Apple from Settings. NO BACKEND YET. */
  mockLinkMethod(provider: Provider): Promise<Partial<User>> {
    if (!useMocks) return notAvailable();
    const c = current();
    return patch({ signInMethods: Array.from(new Set([...(c?.user.signInMethods ?? []), provider])) });
  },

  /** Each yes and no is a consent record on the API (Rulebook 8.12.2, 11.3); it stores the choice, not the wording. */
  async setMarketing(optIn: boolean, wording: string): Promise<void> {
    void wording;
    await api.put("/users/me/marketing", { optIn });
  },

  /** Rulebook 8.12.5: one click, no sign-in, no "are you sure?" step. */
  async unsubscribeMarketing(token: string): Promise<void> {
    try {
      await api.post("/marketing/unsubscribe", { token }, { anonymous: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) throw new ApiError(410, "LINK_EXPIRED", "This link has expired. Contact us.");
      throw err;
    }
  },

  async sessions(): Promise<Session[]> {
    return (await api.get<ApiSession[]>("/users/me/sessions")).map(mapSession);
  },
  async endSession(id: string): Promise<void> {
    await api.delete(`/users/me/sessions/${id}`);
  },
  /** The API has no "end the others" call, so each other session is ended one by one. */
  async endOtherSessions(): Promise<void> {
    const others = (await api.get<ApiSession[]>("/users/me/sessions")).filter((s) => !s.current);
    const results = await Promise.allSettled(others.map((s) => api.delete(`/users/me/sessions/${s.id}`)));
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed) throw failed.reason;
  },

  /**
   * AL 4.8: newest first, 50 per page. The API pages by number (the cursor carries it) and has no group
   * filter, so the chips narrow the rows of each loaded page.
   */
  async history(filter: HistoryFilter, cursor?: string): Promise<CursorPage<HistoryEntry>> {
    const page = cursor ? Number(cursor) || 1 : 1;
    const res = await api.get<ApiActivity>("/users/me/activity", { query: { page, limit: 50 } });
    const all = res.history.items.map(mapHistory);
    const items = filter === "ALL" ? all : filter === "CHANGES" ? all.filter((h) => h.group === "ACCOUNT" || h.group === "OWN_POSTS") : all.filter((h) => h.group === filter);
    return { items, nextCursor: page < res.history.totalPages ? String(page + 1) : null, total: res.history.total };
  },

  /** One switch per category; Account and Security are locked on. Marketing has its own switch (setMarketing). */
  async notificationPrefs(): Promise<NotificationPreference[]> {
    const rows = await api.get<ApiPreference[]>("/users/me/notifications/preferences");
    return rows
      .filter((r) => r.category in PREF_COPY)
      .map((r) => ({ key: r.category as NotificationCategory, ...PREF_COPY[r.category], enabled: r.inApp, locked: r.locked }));
  },
  async updateNotificationPref(key: NotificationCategory, enabled: boolean): Promise<void> {
    await api.patch("/users/me/notifications/preferences", { preferences: [{ category: key, inApp: enabled, email: enabled }] });
  },

  /** NO BACKEND YET: AL 3.13 safety agreement (no endpoint). The wording version is the web app's. */
  safetyAgreement(): Promise<{ agreedVersion: string | null; currentVersion: string }> {
    return delay({ agreedVersion: mockAgreedVersion, currentVersion: SAFETY.version }, 100);
  },
  /** NO BACKEND YET: records the agreement locally for this page view only. */
  agreeSafety(): Promise<{ nameOk: boolean }> {
    if (typeof navigator !== "undefined" && !navigator.onLine) return fail(0, "OFFLINE", SAFETY.noConnection);
    mockAgreedVersion = SAFETY.version;
    const name = useAuthStore.getState().user?.displayName ?? "";
    return delay({ nameOk: !/blockedname/i.test(name) }, 400);
  },

  /** Saved businesses and posts. */
  async saved(): Promise<SavedEntry[]> {
    if (useMocks) return delay(saved);
    const rows = await api.get<(SavedEntry & { type: "BUSINESS" | "LISTING" })[]>("/engagement/saved");
    savedTypes.clear();
    rows.forEach((r) => savedTypes.set(r.id, r.type));
    return rows.map(({ type: _type, ...r }) => r);
  },
  /** BL 4A.4.9: clear the whole saved list. */
  clearSaved(): Promise<void> {
    if (!useMocks) return api.delete<void>("/engagement/saved");
    saved.splice(0, saved.length);
    return delay(undefined);
  },
  async unsave(id: string): Promise<void> {
    if (!useMocks) {
      await api.delete(`/engagement/${savedTypes.get(id) === "LISTING" ? "listings" : "businesses"}/${id}/save`);
      return;
    }
    const i = saved.findIndex((s) => s.id === id);
    if (i >= 0) saved.splice(i, 1);
    return delay(undefined);
  },
  /** Businesses the user follows. */
  following(): Promise<FollowedListing[]> {
    if (!useMocks) return api.get<FollowedListing[]>("/engagement/following");
    return delay(following);
  },
  async unfollow(id: string): Promise<void> {
    if (!useMocks) {
      await api.delete(`/engagement/businesses/${id}/follow`);
      return;
    }
    const i = following.findIndex((s) => s.id === id);
    if (i >= 0) following.splice(i, 1);
    return delay(undefined);
  },
  /** NO BACKEND YET: consumer requests. */
  requests(): Promise<ConsumerRequest[]> {
    if (!useMocks) return requestsService.mine();
    return delay(requests);
  },
  /** Requests are private and free; they go to Pending while checked, then Live for 7 days (RQ). NO BACKEND YET. */
  /** Edit my open request (the API re-runs matching; an edit is not a new daily post). */
  updateRequest(id: string, input: Pick<ConsumerRequest, "title" | "description" | "categories" | "budget" | "where">, ids?: { categoryIds?: string[]; cityIds?: string[]; countryCode?: string; scope?: "LOCAL" | "NATIONAL" | "INTERNATIONAL"; radiusKm?: number; photos?: string[] }): Promise<ConsumerRequest> {
    if (!useMocks) return requestsService.update(id, { title: input.title, description: input.description, budget: input.budget, ...ids });
    const i = requests.findIndex((x) => x.id === id);
    if (i < 0) return fail(404, "NOT_FOUND", "Request not found.");
    requests[i] = { ...requests[i], ...input, photos: ids?.photos ?? requests[i].photos, edited: true };
    return delay(requests[i], 400);
  },
  createRequest(input: Pick<ConsumerRequest, "title" | "description" | "categories" | "budget" | "where">, ids?: { categoryIds?: string[]; cityIds?: string[]; countryCode?: string; scope?: "LOCAL" | "NATIONAL" | "INTERNATIONAL"; radiusKm?: number; photos?: string[] }): Promise<ConsumerRequest> {
    if (!useMocks) return requestsService.create({ title: input.title, description: input.description, budget: input.budget, ...ids });
    const now = Date.now();
    const norm = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
    if (requests.some((r) => (r.state === "LIVE" || r.state === "PENDING") && norm(r.title + r.description) === norm(input.title + input.description)))
      return fail(409, "DUPLICATE", "You already have a request with the same text. Change the text, or manage the existing request in My Requests.");
    if (/(https?:\/\/|www\.)\S+/i.test(input.title + input.description)) return fail(422, "LINKS", "Requests can't contain links.");
    if (requests.filter((r) => Date.now() - new Date(r.createdAt).getTime() < 86400000).length >= REQUESTS_PER_DAY)
      return fail(429, "DAILY_LIMIT", `You've reached today's limit of ${REQUESTS_PER_DAY} requests. Try again tomorrow. Deleted requests still count for the day you posted them.`);
    const created: ConsumerRequest = { ...input, id: `rq-${now}`, photos: [], state: "PENDING", responses: 0, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 7 * 86400000).toISOString() };
    requests.unshift(created);
    return delay(created, 600);
  },
  /** NO BACKEND YET. */
  request(id: string): Promise<ConsumerRequest | undefined> {
    if (!useMocks) return requestsService.mine().then((rows) => rows.find((x) => x.id === id));
    return delay(requests.find((x) => x.id === id));
  },
  /** RQ 4.4: Closed and Expired rows only. NO BACKEND YET. */
  clearClosedRequests(): Promise<void> {
    if (!useMocks) return Promise.resolve(); // NO BACKEND YET: closed requests stay in the list
    for (let i = requests.length - 1; i >= 0; i--) if (requests[i].state === "CLOSED" || requests[i].state === "EXPIRED") requests.splice(i, 1);
    return delay(undefined);
  },
  /** NO BACKEND YET. */
  deleteRequest(id: string): Promise<void> {
    if (!useMocks) return requestsService.close(id); // NO BACKEND YET: delete; closing takes it off every business feed
    const i = requests.findIndex((x) => x.id === id);
    if (i >= 0) requests.splice(i, 1);
    return delay(undefined);
  },
  /** NO BACKEND YET. */
  closeRequest(id: string): Promise<void> {
    if (!useMocks) return requestsService.close(id);
    const r = requests.find((x) => x.id === id);
    if (r) r.state = "CLOSED";
    return delay(undefined);
  },

  /** Rulebook 11.8: one export per 7 days. NO BACKEND YET (no export endpoint). */
  requestDataExport(): Promise<{ nextAvailableAt: string }> {
    if (!useMocks) return api.post<{ nextAvailableAt: string }>("/users/me/export/email");
    const next = lastExportAt + AL.DATA_EXPORT_COOLDOWN_DAYS * DAY;
    if (next > Date.now()) return fail(429, "EXPORT_COOLDOWN", new Date(next).toISOString());
    lastExportAt = Date.now();
    return delay({ nextAvailableAt: new Date(lastExportAt + AL.DATA_EXPORT_COOLDOWN_DAYS * DAY).toISOString() });
  },

  /** Saves everything about the account as a JSON file on this device. */
  async downloadDataExport(): Promise<void> {
    const blob = useMocks ? new Blob([JSON.stringify({ demo: true }, null, 2)], { type: "application/json" }) : await api.download("/users/me/export");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "naampata-my-data.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },

  /** AL 3.11: `DELETE /users/me` with the password. The account is hidden and every session ends at once; signing in again within 30 days restores it. */
  async requestAccountDeletion(reauth: Reauth): Promise<{ deletion: DeletionStatus }> {
    if (!("password" in reauth)) return notAvailable(); // provider re-auth: NO BACKEND YET
    try {
      const res = await api.delete<{ message: string; recoverUntil: string }>("/users/me", { body: { password: reauth.password } });
      markSessionEnding(); // the API revoked this session; no "session lost" redirect on top of the sign-out
      return { deletion: { kind: "WINDOW", recoverUntil: res.recoverUntil } };
    } catch (err) {
      return wrongPassword(err);
    }
  },
  /** NO BACKEND YET: save a listing. */
  saveListing(listingId: string): Promise<void> {
    void listingId;
    return delay(undefined, 150);
  },
  /** NO BACKEND YET: follow a listing. */
  followListing(listingId: string): Promise<void> {
    void listingId;
    return delay(undefined, 150);
  },
};
