import { listings as mockListings } from "./mock/listings.data";
import { items as mockItems } from "./mock/content.data";
import { LIMITS } from "@/constants/limits";
import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { delay, fail, paginate } from "./mock/delay";
import { capitalTimeZones, demoUsers, following, history, mockAuthTriggers, notificationPrefs, myReviews, appNotifications, requests, saved, sessions } from "./mock/account.data";
import { mockCodes, mockSessionKey, readMockUser, writeMockUser, type CodeChallenge } from "./auth.service";
import { AL } from "@/constants/auth";
import type { CursorPage } from "@/types/common";
import { SAFETY } from "@/constants/policy";
import { useAuthStore } from "@/stores/auth.store";
import type { DeletionStatus, HistoryEntry, HistoryFilter, NotificationCategory, NotificationPreference, Provider, Session, User } from "@/types/user";
import type { AppNotification, MyReview, ReviewTarget, ConsumerRequest, FollowedListing, SavedEntry } from "@/types/engagement";

/** A password, or — for an account with no password — a fresh Google/Apple sign-in (AL 3.9 step 1). */
/** RQ 6.2 (Rule 7.6); the account-age and Paid-listing variants are server-side. */
const REQUESTS_PER_DAY = 3;

export type Reauth = { password: string } | { provider: Provider };

/* ---------------------------------- mock helpers (development only) ---------------------------------- */

const DAY = 86_400_000;
/** Mock-only: name changes in the last 30 days, per demo account. */
const nameChanges = new Map<string, number[]>();
let lastExportAt = 0;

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

/* ------------------------------------------- service ------------------------------------------- */

let mockAgreedVersion: string | null = null;

export const userService = {
  /** AL 4.1: at most 5 name changes per 30 days; the name passes the text check on save (AL 8.2). */
  updateName(input: { firstName: string; lastName: string }): Promise<Partial<User>> {
    if (useMocks) {
      if ([input.firstName, input.lastName].some((n) => n.toLowerCase() === mockAuthTriggers.blockedName.toLowerCase())) {
        return fail(422, "NAME_NOT_ALLOWED", "This name isn't allowed.");
      }
      const c = current();
      const id = c?.user.id ?? "anon";
      const recent = (nameChanges.get(id) ?? []).filter((t) => Date.now() - t < 30 * DAY);
      if (recent.length >= AL.NAME_CHANGES_PER_30D) {
        const availableAt = new Date(recent[0] + 30 * DAY).toISOString();
        return patch({ nameChangeAvailableAt: availableAt }).then(() => fail(429, "NAME_CHANGE_LIMIT", availableAt));
      }
      nameChanges.set(id, [...recent, Date.now()]);
      const used = recent.length + 1;
      return patch({
        ...input,
        displayName: `${input.firstName} ${input.lastName.charAt(0)}.`,
        nameChangeAvailableAt: used >= AL.NAME_CHANGES_PER_30D ? new Date(recent.concat(Date.now())[0] + 30 * DAY).toISOString() : null,
      });
    }
    return api.patch("/me/name", input);
  },

  /** AL 4.5: Country at most once per rolling 24 hours; the time zone becomes the capital's. */
  updateCountry(countryCode: string): Promise<Partial<User>> {
    if (useMocks) {
      const c = current();
      if (c?.user.countryChangeAvailableAt && new Date(c.user.countryChangeAvailableAt).getTime() > Date.now()) {
        return fail(429, "COUNTRY_CHANGE_TOO_SOON", c.user.countryChangeAvailableAt);
      }
      return patch({ countryCode, timeZone: capitalTimeZones[countryCode] ?? "UTC", countryChangeAvailableAt: new Date(Date.now() + AL.COUNTRY_CHANGE_HOURS * 3_600_000).toISOString() });
    }
    return api.patch("/me/country", { countryCode });
  },

  /** AL 3.10: stored, not verified, not a login, never public. `null` removes it. */
  setPhone(phone: string | null): Promise<Partial<User>> {
    if (useMocks) return patch({ phone: phone ?? undefined });
    return api.put("/me/phone", { phone });
  },

  /** AL 3.8: wrong current password answers "Wrong password."; other sessions end. */
  changePassword(currentPassword: string, next: string): Promise<void> {
    if (useMocks) {
      const wrong = checkPassword({ password: currentPassword });
      if (wrong) return wrong;
      if (next.toLowerCase() === mockAuthTriggers.commonPassword) return fail(422, "PASSWORD_TOO_COMMON", "This password is too common");
      for (let i = sessions.length - 1; i >= 0; i--) if (!sessions[i].current) sessions.splice(i, 1);
      return delay(undefined);
    }
    return api.post("/me/password", { current: currentPassword, next });
  },

  /** AL 3.9 steps 1–2: password (or provider re-auth), then a code to the NEW email. */
  requestEmailChange(newEmail: string, reauth: Reauth): Promise<CodeChallenge> {
    if (useMocks) {
      const wrong = checkPassword(reauth);
      if (wrong) return wrong;
      const c = current();
      const e = newEmail.trim().toLowerCase();
      const domain = e.split("@")[1] ?? "";
      const inUse =
        [mockAuthTriggers.takenEmail, mockAuthTriggers.lockedEmail, mockAuthTriggers.blockedEmail, ...Object.values(demoUsers).map((u) => u.email)].includes(e) ||
        e === c?.user.email ||
        mockAuthTriggers.disposableDomains.includes(domain);
      // AL 3.9 step 2: one neutral message for every refusal reason.
      if (inUse) return fail(422, "EMAIL_CANT_BE_USED", "This email can't be used.");
      return mockCodes.issue(e, "CHANGE_EMAIL");
    }
    return api.post<CodeChallenge>("/me/email", { newEmail, ...reauth });
  },

  /** The new email becomes the login and every other session ends (AL 3.9 step 2). */
  confirmEmailChange(challengeId: string, code: string): Promise<Partial<User>> {
    if (useMocks) {
      return mockCodes.check(challengeId, code).then((ch) => {
        for (let i = sessions.length - 1; i >= 0; i--) if (!sessions[i].current) sessions.splice(i, 1);
        return patch({ email: ch.email, emailVerified: true, emailUndeliverable: false });
      });
    }
    return api.post("/me/email/confirm", { challengeId, code });
  },

  /** AL 3.9A: removing Google/Apple needs the password and an email code (code only without a password). */
  startRemoveMethod(provider: Provider, password?: string): Promise<CodeChallenge> {
    if (useMocks) {
      const c = current();
      if (!c) return fail(401, "SESSION_EXPIRED", "Please sign in");
      if (c.user.signInMethods.length <= 1) return fail(409, "LAST_METHOD", "Add another way to sign in first.");
      if (c.user.signInMethods.includes("EMAIL")) {
        const wrong = checkPassword({ password: password ?? "" });
        if (wrong) return wrong;
      }
      return mockCodes.issue(c.user.email, "REMOVE_METHOD");
    }
    return api.post<CodeChallenge>(`/me/sign-in-methods/${provider.toLowerCase()}/remove`, { password });
  },

  confirmRemoveMethod(provider: Provider, challengeId: string, code: string): Promise<Partial<User>> {
    if (useMocks) {
      return mockCodes.check(challengeId, code).then(() => {
        const c = current();
        return patch({ signInMethods: (c?.user.signInMethods ?? []).filter((m) => m !== provider) });
      });
    }
    return api.post(`/me/sign-in-methods/${provider.toLowerCase()}/remove/confirm`, { challengeId, code });
  },

  /** Development stand-in for adding Google/Apple from Settings; production follows the provider redirect. */
  mockLinkMethod(provider: Provider): Promise<Partial<User>> {
    const c = current();
    return patch({ signInMethods: Array.from(new Set([...(c?.user.signInMethods ?? []), provider])) });
  },

  /** Each yes and no is a consent record with the wording shown (Rulebook 8.12.2, 11.3). */
  setMarketing(optIn: boolean, wording: string): Promise<void> {
    if (useMocks) return patch({ marketingOptIn: optIn }).then(() => undefined);
    return api.put("/me/marketing", { optIn, wording });
  },

  /** Rulebook 8.12.5: one click, no sign-in, no "are you sure?" step. */
  unsubscribeMarketing(token: string): Promise<void> {
    if (useMocks) return token ? delay(undefined) : fail(410, "LINK_EXPIRED", "This link has expired. Contact us.");
    return api.post("/marketing/unsubscribe", { token });
  },

  sessions(): Promise<Session[]> {
    if (useMocks) return delay(sessions);
    return api.get("/me/sessions");
  },
  endSession(id: string): Promise<void> {
    if (useMocks) {
      const i = sessions.findIndex((s) => s.id === id);
      if (i >= 0) sessions.splice(i, 1);
      return delay(undefined);
    }
    return api.delete(`/me/sessions/${id}`);
  },
  endOtherSessions(): Promise<void> {
    if (useMocks) {
      for (let i = sessions.length - 1; i >= 0; i--) if (!sessions[i].current) sessions.splice(i, 1);
      return delay(undefined);
    }
    return api.post("/me/sessions/end-others");
  },

  /** AL 4.8 / Rulebook 9.8.11: newest first, 50 per page; "Changes" = Account + Own posts. */
  history(filter: HistoryFilter, cursor?: string): Promise<CursorPage<HistoryEntry>> {
    if (useMocks) {
      const rows =
        filter === "ALL"
          ? history
          : filter === "CHANGES"
            ? history.filter((h) => h.group === "ACCOUNT" || h.group === "OWN_POSTS")
            : history.filter((h) => h.group === filter);
      return delay(paginate(rows, cursor, 50));
    }
    return api.get("/me/history", { query: { filter, cursor, limit: 50 } });
  },

  notificationPrefs(): Promise<NotificationPreference[]> {
    if (useMocks) return delay(notificationPrefs);
    return api.get("/me/notifications/preferences");
  },
  updateNotificationPref(key: NotificationCategory, enabled: boolean): Promise<void> {
    if (useMocks) {
      const p = notificationPrefs.find((x) => x.key === key);
      if (p) p.enabled = enabled;
      return delay(undefined, 150);
    }
    return api.patch(`/me/notifications/preferences/${key}`, { enabled });
  },

  /** RV 3.3: own reviews with state Checking / Published / Removed. */
  listMyReviews(): Promise<MyReview[]> {
    if (useMocks) return delay(myReviews.filter((r) => r.state !== "DELETED").map((r) => ({ ...r })));
    return api.get("/me/reviews");
  },
  /** Choices for the "what are you reviewing" picker: businesses, or one kind of item (RV 1.3). */
  reviewTargets(target: ReviewTarget): Promise<{ id: string; name: string; subtitle: string }[]> {
    if (useMocks) {
      if (target === "BUSINESS") {
        return delay(mockListings.filter((l) => l.state === "LIVE").map((l) => ({ id: l.id, name: l.name, subtitle: `${l.primaryCategory.name} · ${l.address.cityName}` })), 150);
      }
      // TODO(spec): events and auctions open for reviews only from their start time (RV 3.7).
      return delay(mockItems.filter((i) => i.kind === target && ["LIVE", "ENDED", "ARCHIVED"].includes(i.state)).map((i) => ({ id: i.id, name: i.title, subtitle: i.listingName })), 150);
    }
    return api.get("/me/review-targets", { query: { target } });
  },
  /** RV: stars required, up to 2,000 characters, up to 5 photos; one review per account per business or item; it starts as Checking. */
  async createReview(input: { target: ReviewTarget; targetId: string; stars: number; text: string; files: File[] }): Promise<MyReview> {
    if (useMocks) {
      if (typeof navigator !== "undefined" && !navigator.onLine) return fail(0, "OFFLINE", "You need internet to post a review.");
      if (input.stars < 1) return fail(422, "STARS", "Choose a star rating.");
      if (input.files.length > LIMITS.review.photos) return fail(422, "PHOTOS", `You can add up to ${LIMITS.review.photos} photos.`);
      if (myReviews.some((r) => r.target === input.target && r.targetId === input.targetId && r.state !== "DELETED")) return fail(409, "DUPLICATE", "You have already reviewed this.");
      const item = mockItems.find((i) => i.id === input.targetId);
      const listing = mockListings.find((l) => l.id === (item?.listingId ?? input.targetId));
      const now = Date.now();
      const created: MyReview = {
        id: `mr-${now}`,
        target: input.target,
        targetId: input.targetId,
        targetName: item?.title ?? listing?.name,
        listingId: listing?.id ?? input.targetId,
        businessName: listing?.name ?? "",
        stars: input.stars as MyReview["stars"],
        text: input.text,
        images: input.files.map((f) => URL.createObjectURL(f)),
        state: "CHECKING",
        createdAt: new Date(now).toISOString(),
        editableUntil: new Date(now + 24 * 3600_000).toISOString(),
      };
      myReviews.unshift(created);
      return delay(created, 500);
    }
    // Review photos are saved private until the review passes its checks (TS 4.5.1).
    const uploaded = await Promise.all(input.files.map((f) => api.uploadFile<{ id: string }>("/me/reviews/images", f)));
    return api.post("/me/reviews", { target: input.target, targetId: input.targetId, stars: input.stars, text: input.text, imageIds: uploaded.map((u) => u.id) });
  },
  /** RV 3.3: edit only within 24 hours; the API enforces it too. */
  editReview(id: string, input: { stars: number; text: string }): Promise<void> {
    if (useMocks) {
      const r = myReviews.find((x) => x.id === id);
      if (!r) return fail(404, "NOT_FOUND", "That review was not found.");
      if (Date.now() > Date.parse(r.editableUntil)) return fail(409, "EDIT_WINDOW_CLOSED", "Reviews can be edited for 24 hours after posting.");
      r.stars = input.stars as MyReview["stars"];
      r.text = input.text;
      return delay(undefined, 300);
    }
    return api.patch(`/me/reviews/${id}`, input);
  },
  deleteReview(id: string): Promise<void> {
    if (useMocks) {
      const r = myReviews.find((x) => x.id === id);
      if (r) r.state = "DELETED";
      return delay(undefined, 250);
    }
    return api.delete(`/me/reviews/${id}`);
  },

  /** AL 3.13: the account's agreement to the outside safety checks, and the current wording version. */
  safetyAgreement(): Promise<{ agreedVersion: string | null; currentVersion: string }> {
    if (useMocks) return delay({ agreedVersion: mockAgreedVersion, currentVersion: SAFETY.version }, 100);
    return api.get("/me/safety-agreement");
  },
  /**
   * AL 3.13.3: saved on the server first (consent record: date, time, wording version); only then is the
   * name sent to the AI text check (AL 8.2). `nameOk: false` holds the started action (A21).
   */
  agreeSafety(): Promise<{ nameOk: boolean }> {
    if (useMocks) {
      if (typeof navigator !== "undefined" && !navigator.onLine) return fail(0, "OFFLINE", SAFETY.noConnection);
      mockAgreedVersion = SAFETY.version;
      const name = useAuthStore.getState().user?.displayName ?? "";
      // Mock stand-in for the AI name check.
      return delay({ nameOk: !/blockedname/i.test(name) }, 400);
    }
    return api.post("/me/safety-agreement", { version: SAFETY.version });
  },

  /** In-app notification list for the header bell (Rulebook 8.3). */
  listNotifications(): Promise<AppNotification[]> {
    if (useMocks) return delay(appNotifications.map((n) => ({ ...n })), 150);
    return api.get("/me/notifications");
  },
  markNotificationsRead(): Promise<void> {
    if (useMocks) {
      appNotifications.forEach((n) => { n.read = true; });
      return delay(undefined, 100);
    }
    return api.post("/me/notifications/read");
  },

  saved(): Promise<SavedEntry[]> {
    if (useMocks) return delay(saved);
    return api.get("/me/saved");
  },
  /** BL 4A.4.9: clear the whole saved list. */
  clearSaved(): Promise<void> {
    if (useMocks) {
      saved.splice(0, saved.length);
      return delay(undefined);
    }
    return api.delete("/me/saved");
  },
  unsave(id: string): Promise<void> {
    if (useMocks) {
      const i = saved.findIndex((s) => s.id === id);
      if (i >= 0) saved.splice(i, 1);
      return delay(undefined);
    }
    return api.delete(`/me/saved/${id}`);
  },
  following(): Promise<FollowedListing[]> {
    if (useMocks) return delay(following);
    return api.get("/me/following");
  },
  unfollow(id: string): Promise<void> {
    if (useMocks) {
      const i = following.findIndex((s) => s.id === id);
      if (i >= 0) following.splice(i, 1);
      return delay(undefined);
    }
    return api.delete(`/me/following/${id}`);
  },
  requests(): Promise<ConsumerRequest[]> {
    if (useMocks) return delay(requests);
    return api.get("/me/requests");
  },
  /** Requests are private and free; they go to Pending while checked, then Live for 7 days (RQ). */
  createRequest(input: Pick<ConsumerRequest, "title" | "description" | "categories" | "budget" | "where">): Promise<ConsumerRequest> {
    if (useMocks) {
      const now = Date.now();
      const norm = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
      // RQ 6.3: one live copy per text fingerprint (normalised title + description).
      if (requests.some((r) => (r.state === "LIVE" || r.state === "PENDING") && norm(r.title + r.description) === norm(input.title + input.description)))
        return fail(409, "DUPLICATE", "You already have a request with the same text. Change the text, or manage the existing request in My Requests.");
      if (/(https?:\/\/|www\.)\S+/i.test(input.title + input.description)) return fail(422, "LINKS", "Requests can't contain links.");
      // RQ 6.2: deleted and closed requests still count, so this counts everything posted today.
      if (requests.filter((r) => Date.now() - new Date(r.createdAt).getTime() < 86400000).length >= REQUESTS_PER_DAY)
        return fail(429, "DAILY_LIMIT", `You've reached today's limit of ${REQUESTS_PER_DAY} requests. Try again tomorrow. Deleted requests still count for the day you posted them.`);
      const created: ConsumerRequest = { ...input, id: `rq-${now}`, photos: [], state: "PENDING", responses: 0, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 7 * 86400000).toISOString() };
      requests.unshift(created);
      return delay(created, 600);
    }
    return api.post("/me/requests", input);
  },
  request(id: string): Promise<ConsumerRequest | undefined> {
    if (useMocks) return delay(requests.find((x) => x.id === id));
    return api.get(`/me/requests/${id}`);
  },
  /** RQ 4.4: Closed and Expired rows only; Active, held, flagged and Removed rows can never be cleared. */
  clearClosedRequests(): Promise<void> {
    if (useMocks) {
      for (let i = requests.length - 1; i >= 0; i--) if (requests[i].state === "CLOSED" || requests[i].state === "EXPIRED") requests.splice(i, 1);
      return delay(undefined);
    }
    return api.delete("/me/requests/closed");
  },
  deleteRequest(id: string): Promise<void> {
    if (useMocks) {
      const i = requests.findIndex((x) => x.id === id);
      if (i >= 0) requests.splice(i, 1);
      return delay(undefined);
    }
    return api.delete(`/me/requests/${id}`);
  },
  closeRequest(id: string): Promise<void> {
    if (useMocks) {
      const r = requests.find((x) => x.id === id);
      if (r) r.state = "CLOSED";
      return delay(undefined);
    }
    return api.post(`/me/requests/${id}/solved`);
  },

  /** Rulebook 11.8: one export per 7 days; the link arrives by email and opens a signed-in page. */
  requestDataExport(): Promise<{ nextAvailableAt: string }> {
    if (useMocks) {
      const next = lastExportAt + AL.DATA_EXPORT_COOLDOWN_DAYS * DAY;
      if (next > Date.now()) return fail(429, "EXPORT_COOLDOWN", new Date(next).toISOString());
      lastExportAt = Date.now();
      return delay({ nextAvailableAt: new Date(lastExportAt + AL.DATA_EXPORT_COOLDOWN_DAYS * DAY).toISOString() });
    }
    return api.post("/me/export");
  },

  /** AL 3.11: follows Deletion Logic and Rulebook 11.2; the account is hidden and signed out at once. */
  requestAccountDeletion(reauth: Reauth): Promise<{ deletion: DeletionStatus }> {
    if (useMocks) {
      const wrong = checkPassword(reauth);
      if (wrong) return wrong;
      return delay({ deletion: { kind: "WINDOW" as const, recoverUntil: new Date(Date.now() + AL.DELETION_RECOVERY_DAYS * DAY).toISOString() } });
    }
    return api.post("/me/delete", reauth);
  },
  saveListing(listingId: string): Promise<void> {
    if (useMocks) return delay(undefined, 150);
    return api.post(`/listings/${listingId}/save`);
  },
  followListing(listingId: string): Promise<void> {
    if (useMocks) return delay(undefined, 150);
    return api.post(`/listings/${listingId}/follow`);
  },
};
