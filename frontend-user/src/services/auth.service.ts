import { api, ApiError, authTokens } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { env, useMocks } from "@/config/env";
import { delay, fail } from "./mock/delay";
import { capitalTimeZones, demoUsers, mockAuthTriggers, type DemoKey } from "./mock/account.data";
import type { DeletionStatus, Provider, User } from "@/types/user";
import { AL, AL_TEXT, SESSION_COOKIE } from "@/constants/auth";
import { maskEmail } from "@/features/auth/mask";
import { regionHint } from "@/lib/region";

/* ------------------------------------------------------------------------------------------------
 * Contract
 * ---------------------------------------------------------------------------------------------- */

/** Which flow a code belongs to. RESET_PASSWORD uses its own counter; every other purpose shares the Sign-in counter (AL 6.1). */
export type CodePurpose = "JOIN" | "SIGN_IN" | "VERIFY_EMAIL" | "LINK_PROVIDER" | "CHANGE_EMAIL" | "REMOVE_METHOD" | "RESET_PASSWORD" | "UNDO_EMAIL" | "PUBLIC_DELETE";

export interface CodeChallenge {
  challengeId: string;
  maskedEmail: string;
  /** AL 13 "Email provider down": codes queue and retry; the screen says so. */
  delivery: "SENT" | "DELAYED";
  /** How many codes this screen has sent, so the spam hint appears after 3 (AL 13). */
  sends: number;
}

export type AuthStep =
  | { kind: "SIGNED_IN"; user: User }
  | { kind: "CODE_REQUIRED"; challenge: CodeChallenge }
  /** AL 3.8.1: the leaked-password check failed at sign-in. */
  | { kind: "PASSWORD_CHANGE_REQUIRED"; token: string }
  /** AL 3.11: a fresh sign-in on a deletion-pending account. */
  | { kind: "DELETION_PENDING"; recoveryToken: string; deletion: DeletionStatus }
  /** AL 3.2 step 3: provider email matches an existing account. */
  | { kind: "LINK_REQUIRED"; linkToken: string; provider: Provider; maskedEmail: string; hasPassword: boolean }
  /** AL 3.2 step 4/5: a new account from Google/Apple still needs the age-and-terms screen. */
  | { kind: "CONSENT_REQUIRED"; pendingToken: string; provider: Provider; needsName: boolean };

/** Consent records keep the wording the person saw (Rulebook 8.12.2, 11.3). */
export interface ConsentWording {
  terms: string;
  marketing: string;
}

export interface JoinInput {
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  marketingOptIn: boolean;
  consent: ConsentWording;
  /** AL 3.1 step 7: the device's region setting; the API falls back to the IP when it is absent. */
  regionHint?: string;
  botToken?: string;
}

/** Mock provider answers so every AL 3.2 branch can be demoed. */
export type MockProviderScenario = "LINKED" | "EMAIL_MATCH" | "NEW" | "NEW_NO_NAME";

/* ------------------------------------------------------------------------------------------------
 * Mock API (development only). The real API enforces every rule; this mirrors its answers.
 * ---------------------------------------------------------------------------------------------- */

type MockKey = DemoKey | "joined";

interface MockChallenge {
  id: string;
  email: string;
  purpose: CodePurpose;
  /** Demo key the code signs into, where the purpose signs in. */
  key?: MockKey;
  tries: number;
  dead: boolean;
  sends: number;
  delivery: "SENT" | "DELAYED";
  /** AL 13: a join with an email already on an account shows the code screen, but no code works. */
  neverMatches?: boolean;
  /** What a correct code unlocks; set by the flow that issued it. */
  onSuccess?: () => AuthStep | void;
}

const HOUR = 3_600_000;
const mock = {
  challenges: new Map<string, MockChallenge>(),
  failedSignIns: new Map<string, number[]>(),
  lockedUntil: new Map<string, number>(),
  sendLog: new Map<string, number[]>(),
  attempts: new Map<string, number[]>(),
  tokens: new Map<string, MockKey>(),
  providerDown: { GOOGLE: false, APPLE: false } as Record<Provider, boolean>,
  seq: 0,
};

function nextId(prefix: string) {
  mock.seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${mock.seq}`;
}

const STORAGE_PREFIX = "naampata.mock.user.";

/** Mock-only persistence so profile edits survive a page reload during a demo. */
export function readMockUser(key: MockKey): User | null {
  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(STORAGE_PREFIX + key);
      if (raw) return JSON.parse(raw) as User;
    } catch {
      /* storage unavailable */
    }
  }
  return key === "joined" ? null : demoUsers[key];
}

export function writeMockUser(key: MockKey, user: User) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(user));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Mock-only: the real API sets an HttpOnly session cookie (AL 6.3, TS 6.10). The mock writes a
 * readable cookie holding the demo key so middleware route guards behave the same.
 */
function setMockSession(key: MockKey | null) {
  if (typeof document === "undefined") return;
  document.cookie = key
    ? `${SESSION_COOKIE}=${key}; path=/; max-age=${60 * 60 * 24 * AL.SESSION_IDLE_DAYS}; samesite=lax`
    : `${SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

export function mockSessionKey(): MockKey | null {
  if (typeof document === "undefined") return null;
  const raw = document.cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`))?.[1];
  if (!raw) return null;
  return raw === "joined" || raw in demoUsers ? (raw as MockKey) : null;
}

function keyForEmail(email: string): DemoKey | null {
  const e = email.trim().toLowerCase();
  return (Object.keys(demoUsers) as DemoKey[]).find((k) => demoUsers[k].email === e) ?? null;
}

function within(list: number[] | undefined, ms: number) {
  const now = Date.now();
  return (list ?? []).filter((t) => now - t < ms);
}

/** AL 6.5 / Rulebook 7.6.5: a bot challenge after rapid-fire attempts, never on the first one. */
function needsBotCheck(action: string, botToken?: string) {
  const recent = [...within(mock.attempts.get(action), 20_000), Date.now()];
  mock.attempts.set(action, recent);
  return recent.length > 3 && !botToken;
}

/** AL 6.1: two counters only — Forgot password, and Sign-in for every other email code. */
function countSend(email: string, purpose: CodePurpose) {
  const key = `${purpose === "RESET_PASSWORD" ? "reset" : "signin"}:${email.toLowerCase()}`;
  const day = within(mock.sendLog.get(key), 24 * HOUR);
  const hour = within(day, HOUR);
  if (hour.length >= AL.OTP_PER_HOUR || day.length >= AL.OTP_PER_DAY) return false;
  mock.sendLog.set(key, [...day, Date.now()]);
  return true;
}

function toChallenge(c: MockChallenge): CodeChallenge {
  return { challengeId: c.id, maskedEmail: maskEmail(c.email), delivery: c.delivery, sends: c.sends };
}

export const mockCodes = {
  /** Issues a code challenge; rejects with RATE_LIMITED past the AL 6.1 limits. */
  issue(email: string, purpose: CodePurpose, extra: Partial<MockChallenge> = {}): Promise<CodeChallenge> {
    if (!countSend(email, purpose)) return fail(429, "RATE_LIMITED", "Too many attempts. Try again later.");
    const c: MockChallenge = {
      id: nextId("ch"),
      email,
      purpose,
      tries: 0,
      dead: false,
      sends: 1,
      delivery: email.toLowerCase() === mockAuthTriggers.delayedEmail ? "DELAYED" : "SENT",
      ...extra,
    };
    mock.challenges.set(c.id, c);
    return delay(toChallenge(c));
  },
  resend(challengeId: string): Promise<CodeChallenge> {
    const c = mock.challenges.get(challengeId);
    // Challenges issued by other features' mocks (e.g. the copyright form) are not tracked here.
    if (!c) return delay({ challengeId, maskedEmail: "", delivery: "SENT" as const, sends: 2 });
    if (!countSend(c.email, c.purpose)) return fail(429, "RATE_LIMITED", "Too many attempts. Try again later.");
    c.tries = 0;
    c.dead = false;
    c.sends += 1;
    return delay(toChallenge(c));
  },
  /** Expiry and tries are judged on the server only (AL 6.1); the mock mirrors the three answers. */
  check(challengeId: string, code: string): Promise<MockChallenge> {
    const c = mock.challenges.get(challengeId);
    if (!c || code === mockAuthTriggers.expiredCode) return fail(410, "CODE_EXPIRED", "This code has expired. Tap Resend code.");
    if (c.dead) return fail(429, "CODE_TOO_MANY_TRIES", "Too many wrong tries. Tap Resend code for a new one.");
    if (c.neverMatches || code === mockAuthTriggers.wrongCode) {
      c.tries += 1;
      if (c.tries >= AL.OTP_MAX_TRIES) {
        c.dead = true;
        return fail(429, "CODE_TOO_MANY_TRIES", "Too many wrong tries. Tap Resend code for a new one.");
      }
      return fail(400, "CODE_INVALID", "That code isn't right. Check it and try again.");
    }
    mock.challenges.delete(challengeId);
    // Not `delay()`: it structuredClones, and the challenge carries its onSuccess function.
    return new Promise((resolve) => setTimeout(() => resolve(c), 300));
  },
};

function signInStep(key: MockKey): AuthStep {
  const user = readMockUser(key);
  if (!user) return { kind: "SIGNED_IN", user: demoUsers.consumer };
  if (key === "leaked") {
    const token = nextId("pw");
    mock.tokens.set(token, key);
    return { kind: "PASSWORD_CHANGE_REQUIRED", token };
  }
  if (user.state === "DELETION_PENDING") {
    const recoveryToken = nextId("rc");
    mock.tokens.set(recoveryToken, key);
    return { kind: "DELETION_PENDING", recoveryToken, deletion: { kind: "WINDOW", recoverUntil: new Date(Date.now() + 23 * 86_400_000).toISOString() } };
  }
  setMockSession(key);
  return { kind: "SIGNED_IN", user };
}

function recordFailedSignIn(email: string) {
  const list = [...within(mock.failedSignIns.get(email), AL.ACCOUNT_LOCK_WINDOW_MIN * 60_000), Date.now()];
  mock.failedSignIns.set(email, list);
  if (list.length >= AL.ACCOUNT_LOCK_ATTEMPTS) {
    mock.lockedUntil.set(email, Date.now() + AL.ACCOUNT_LOCK_MINUTES * 60_000);
    return true;
  }
  return false;
}

function isLocked(email: string) {
  return email === mockAuthTriggers.lockedEmail || (mock.lockedUntil.get(email) ?? 0) > Date.now();
}

const LOCKED = () => fail(423, "ACCOUNT_LOCKED", "Too many attempts. Try again in 30 minutes, or reset your password.");
const WRONG = () => fail(401, "INVALID_CREDENTIALS", "Wrong email or password");

/** The mock's compromised-password and disposable-domain lists stand in for the Technical Stack lists. */
function mockPasswordProblem(password: string) {
  return password.toLowerCase() === mockAuthTriggers.commonPassword ? fail(422, "PASSWORD_TOO_COMMON", "This password is too common") : null;
}

/** Mock-only toggle so AL 13 "Google/Apple service down" can be demoed. */
export function setMockProviderDown(provider: Provider, down: boolean) {
  mock.providerDown[provider] = down;
}

/* ------------------------------------------------------------------------------------------------
 * Real API: shapes, mapping, session flags
 * ---------------------------------------------------------------------------------------------- */

/** `GET /users/me` (backend `UsersService.view`). */
export interface ApiMe {
  id: string;
  email: string;
  emailVerified: boolean;
  /** Ways to sign in: EMAIL (has a password), GOOGLE, APPLE. */
  signInMethods?: Array<"EMAIL" | "GOOGLE" | "APPLE">;
  firstName: string;
  lastName: string;
  displayName: string;
  countryCode: string | null;
  /** When the country may be changed again (24 hours after the last change), if it was changed recently. */
  countryChangeAvailableAt?: string | null;
  phone: string | null;
  status: "UNVERIFIED" | "ACTIVE" | "RESTRICTED" | "SUSPENDED" | "DELETION_PENDING" | "DELETED";
  marketingOptIn: boolean;
  createdAt: string;
  profile: { avatarUrl: string | null; bio: string | null; timeZone: string | null; preferences: Record<string, unknown> } | null;
  roles: string[];
  permissions: string[];
  business: { id: string; name: string; slug: string; status: string } | null;
}

/** The session proxy removes the refresh token (it becomes an HttpOnly cookie), so it never appears here. */
interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  accountRestored?: boolean;
}

const STATES: readonly User["state"][] = ["UNVERIFIED", "ACTIVE", "RESTRICTED", "SUSPENDED", "DELETION_PENDING"];

/** The browser's own time zone stands in until the account has one (the API leaves it empty at registration). */
function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Maps the API account to the `User` the screens already use. `listingId` carries the business id (business owners). */
export function mapUser(me: ApiMe): User {
  return {
    id: me.id,
    email: me.email,
    firstName: me.firstName,
    lastName: me.lastName,
    displayName: me.displayName,
    countryCode: me.countryCode ?? "",
    countryChangeAvailableAt: me.countryChangeAvailableAt ?? undefined,
    timeZone: me.profile?.timeZone ?? browserTimeZone(),
    phone: me.phone ?? undefined,
    state: STATES.includes(me.status as User["state"]) ? (me.status as User["state"]) : "SUSPENDED",
    emailVerified: me.emailVerified,
    signInMethods: me.signInMethods?.length ? me.signInMethods : ["EMAIL"],
    marketingOptIn: me.marketingOptIn,
    listingId: me.business?.id ?? null,
    createdAt: me.createdAt,
  };
}

/**
 * Set while this browser ends its own session on purpose (sign out, delete account, password reset), so the
 * "session lost" redirect does not fire on top of the page that is already leaving.
 */
let sessionEnding = false;
export const isSessionEnding = () => sessionEnding;
export const markSessionEnding = () => {
  sessionEnding = true;
};

/** For flows the API does not implement: never calls a missing endpoint, answers with a clear message. */
export function notAvailable(): Promise<never> {
  return Promise.reject(new ApiError(400, "NOT_AVAILABLE", "This isn't available yet."));
}

/* ------------------------------------------------------------------------------------------------
 * Service
 * ---------------------------------------------------------------------------------------------- */

/**
 * Reads the account right after sign-in. The tokens already exist, so a failure here is not a bad sign-in: the real status goes to the
 * console (so a 500 or a blocked request can be told apart), and the call is tried once more before giving up.
 */
async function loadAccountAfterSignIn(): Promise<User> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return mapUser(await api.get<ApiMe>("/users/me"));
    } catch (err) {
      lastErr = err;
      if (err instanceof ApiError) {
        console.error(`[auth] GET /users/me failed after sign-in (attempt ${attempt + 1}): ${err.status === 0 ? "no response (network or CORS)" : `HTTP ${err.status} ${err.code}`}`);
        if (err.status > 0 && err.status < 500) break; // 4xx will not change on a retry
      } else {
        console.error("[auth] GET /users/me failed after sign-in", err);
      }
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
    }
  }
  authTokens.clear();
  if (lastErr instanceof ApiError && lastErr.status === 0) throw new ApiError(0, "SESSION_LOAD_FAILED", "You're signed in, but we couldn't load your account. Refresh the page.");
  if (lastErr instanceof ApiError && lastErr.status >= 500) throw new ApiError(lastErr.status, "SESSION_SERVER_ERROR", "NAAMPATA had a problem on our side while loading your account. Please try again in a moment.");
  throw lastErr;
}

export const authService = {
  /** The signed-in account, or null for a guest. The api client refreshes the access token itself. */
  async me(): Promise<User | null> {
    if (!authTokens.hasSession()) return null;
    try {
      return mapUser(await api.get<ApiMe>("/users/me"));
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return null;
      throw err;
    }
  },

  /** Settings > Add Google: the API checks the token and links it to this account when the email is the same. Returns the refreshed account. */
  async linkGoogle(credential: string): Promise<User> {
    await api.post("/auth/google/link", { credential });
    return mapUser(await api.get<ApiMe>("/users/me"));
  },

  /** Google sign-in: the ID token from Google Identity Services is checked by the API, which signs in or creates the account. */
  async googleSignIn(credential: string): Promise<AuthStep> {
    const tokens = await api.post<LoginResponse>("/auth/google", { credential, regionHint: regionHint() }, { anonymous: true });
    authTokens.set({ accessToken: tokens.accessToken });
    sessionEnding = false;
    return { kind: "SIGNED_IN", user: await loadAccountAfterSignIn() };
  },

  /** Apple sign-in: the identity token from Sign in with Apple is checked by the API. Apple sends the name only the first time. */
  async appleSignIn(identityToken: string, name?: { firstName?: string; lastName?: string }): Promise<AuthStep> {
    const tokens = await api.post<LoginResponse>("/auth/apple", { identityToken, ...name, regionHint: regionHint() }, { anonymous: true });
    authTokens.set({ accessToken: tokens.accessToken });
    sessionEnding = false;
    return { kind: "SIGNED_IN", user: await loadAccountAfterSignIn() };
  },

  /** Email + password sign in. The account may be unverified; the verify-email banner drives the rest. */
  async signIn(email: string, password: string, _botToken?: string): Promise<AuthStep> {
    void _botToken;
    let tokens: LoginResponse;
    try {
      tokens = await api.post<LoginResponse>("/auth/login", { email: email.trim().toLowerCase(), password }, { anonymous: true });
    } catch (err) {
      // The API answers a bad email or password with a generic 401; the screen keys its wording on this code.
      if (err instanceof ApiError && err.status === 401) throw new ApiError(401, "INVALID_CREDENTIALS", err.message);
      throw err;
    }
    authTokens.set({ accessToken: tokens.accessToken });
    sessionEnding = false;
    return { kind: "SIGNED_IN", user: await loadAccountAfterSignIn() };
  },

  /**
   * AL 3.1: creates the account and emails a 6-digit code; the answer is always the code screen. A registered email gets the
   * same answer (the owner is told by email), so the screen never shows who has an account. The session starts when the code is right.
   */
  async join(input: JoinInput): Promise<AuthStep> {
    const email = input.email.trim().toLowerCase();
    if (useMocks) return mockCodes.issue(email, "JOIN", { neverMatches: Boolean(keyForEmail(email)), key: "joined" }).then((challenge) => ({ kind: "CODE_REQUIRED" as const, challenge }));
    const challenge = await api.post<CodeChallenge>(
      "/auth/register",
      { email, password: input.password, firstName: input.firstName, lastName: input.lastName, marketingOptIn: input.marketingOptIn, regionHint: input.regionHint ?? regionHint() },
      { anonymous: true },
    );
    return { kind: "CODE_REQUIRED", challenge };
  },

  /** Asks the API to email a new verification link to the signed-in account. */
  async resendVerification(email?: string): Promise<void> {
    const target = email ?? useAuthStore.getState().user?.email;
    if (!target) throw new ApiError(401, "SESSION_EXPIRED", AL_TEXT.pleaseSignIn);
    await api.post("/auth/resend-verification", { email: target }, { anonymous: true });
  },

  /** Consumes the token from the emailed link. Public: it works from any browser. */
  async verifyEmailToken(token: string): Promise<void> {
    await api.post("/auth/verify-email", { token }, { anonymous: true });
  },

  /** Join code: the right code verifies the email and the API signs the person in. */
  async verifyCode(challengeId: string, code: string): Promise<AuthStep> {
    if (useMocks) {
      return mockCodes.check(challengeId, code).then((c) => {
        const step = c.onSuccess?.();
        if (step) return step;
        return signInStep(c.key ?? mockSessionKey() ?? "consumer");
      });
    }
    const tokens = await api.post<LoginResponse>("/auth/verify-code", { challengeId, code }, { anonymous: true });
    authTokens.set({ accessToken: tokens.accessToken });
    sessionEnding = false;
    return { kind: "SIGNED_IN", user: await loadAccountAfterSignIn() };
  },

  /** A new code for a code screen (60 s apart, 5 per hour). */
  async resendCode(challengeId: string): Promise<CodeChallenge> {
    if (useMocks) return mockCodes.resend(challengeId);
    return api.post<CodeChallenge>("/auth/resend-code", { challengeId }, { anonymous: true });
  },

  /** AL 13: OAuth is not implemented by the API, so both providers read as unavailable and their buttons stay disabled. */
  providerStatus(): Promise<Record<Provider, boolean>> {
    // NO BACKEND YET: Google / Apple sign-in.
    if (!useMocks) return Promise.resolve({ GOOGLE: Boolean(env.googleClientId), APPLE: Boolean(env.appleClientId) });
    return delay({ GOOGLE: !mock.providerDown.GOOGLE, APPLE: !mock.providerDown.APPLE }, 50);
  },

  /** NO BACKEND YET: OpenID Connect. Never followed while providerStatus reports the providers as unavailable. */
  providerSignInUrl(provider: Provider, returnTo: string, intent: "sign-in" | "link" | "reauth" = "sign-in") {
    return `/auth/oauth/${provider.toLowerCase()}?intent=${intent}&returnTo=${encodeURIComponent(returnTo)}`;
  },

  /** NO BACKEND YET: provider round trip result. */
  providerResult(_ticket: string): Promise<AuthStep> {
    void _ticket;
    return useMocks ? fail(410, "LINK_EXPIRED", "Please sign in") : notAvailable();
  },

  /** Development stand-in for the provider round trip (AL 3.2 steps 2–5). NO BACKEND YET. */
  mockProvider(provider: Provider, scenario: MockProviderScenario): Promise<AuthStep> {
    if (!useMocks) return notAvailable();
    if (mock.providerDown[provider]) return fail(503, "PROVIDER_DOWN", "Temporarily unavailable");
    if (scenario === "LINKED") return delay(signInStep(provider === "GOOGLE" ? "googleOnly" : "appleRelay"));
    if (scenario === "EMAIL_MATCH") {
      const linkToken = nextId("lk");
      mock.tokens.set(linkToken, "owner");
      return delay({ kind: "LINK_REQUIRED", linkToken, provider, maskedEmail: maskEmail(demoUsers.owner.email), hasPassword: true });
    }
    const pendingToken = nextId("pd");
    mock.tokens.set(pendingToken, "joined");
    return delay({ kind: "CONSENT_REQUIRED", pendingToken, provider, needsName: scenario === "NEW_NO_NAME" });
  },

  /** NO BACKEND YET: link a provider to an existing account. */
  linkProvider(linkToken: string, password?: string): Promise<CodeChallenge> {
    if (!useMocks) return notAvailable();
    const key = mock.tokens.get(linkToken);
    const user = key ? readMockUser(key) : null;
    if (!key || !user) return fail(410, "LINK_EXPIRED", "Please sign in");
    if (isLocked(user.email)) return LOCKED();
    if (user.signInMethods.includes("EMAIL") && (!password || password === mockAuthTriggers.wrongPassword)) {
      return recordFailedSignIn(user.email) ? LOCKED() : WRONG();
    }
    return mockCodes.issue(user.email, "LINK_PROVIDER", {
      key,
      onSuccess: () => {
        const linked = { ...user, signInMethods: Array.from(new Set([...user.signInMethods, "GOOGLE" as const])) };
        writeMockUser(key, linked);
        setMockSession(key);
        return { kind: "SIGNED_IN", user: linked };
      },
    });
  },

  /** NO BACKEND YET: age-and-terms screen of a provider join. */
  completeProviderJoin(pendingToken: string, input: { firstName?: string; lastName?: string; marketingOptIn: boolean; consent: ConsentWording; regionHint?: string }): Promise<AuthStep> {
    if (!useMocks) return notAvailable();
    if (!mock.tokens.has(pendingToken)) return fail(410, "LINK_EXPIRED", "Please sign in");
    const first = input.firstName || "Taylor";
    const last = input.lastName || "Morgan";
    const user: User = {
      id: nextId("u"),
      email: "taylor.morgan@gmail.com",
      firstName: first,
      lastName: last,
      displayName: `${first} ${last.charAt(0)}.`,
      countryCode: "US",
      timeZone: capitalTimeZones.US,
      state: "ACTIVE",
      emailVerified: true,
      signInMethods: ["GOOGLE"],
      marketingOptIn: input.marketingOptIn,
      listingId: null,
      createdAt: new Date().toISOString(),
    };
    writeMockUser("joined", user);
    setMockSession("joined");
    return delay({ kind: "SIGNED_IN", user });
  },

  /** AL 3.7: the same code screen whether or not the account exists. The API emails a 6-digit code to a real account. */
  async requestPasswordReset(email: string, _botToken?: string): Promise<CodeChallenge> {
    void _botToken;
    const e = email.trim().toLowerCase();
    if (useMocks) return mockCodes.issue(e, "RESET_PASSWORD", { neverMatches: !keyForEmail(e) });
    return api.post<CodeChallenge>("/auth/forgot-password", { email: e }, { anonymous: true });
  },

  /** Checks the reset code; the right one returns a short-lived ticket for the new-password step. */
  async verifyResetCode(challengeId: string, code: string): Promise<string> {
    if (useMocks) return mockCodes.check(challengeId, code).then(() => "mock-reset-ticket");
    return (await api.post<{ resetToken: string }>("/auth/verify-reset-code", { challengeId, code }, { anonymous: true })).resetToken;
  },

  /** Sets the new password with the ticket. The API ends every session and emails a confirmation, so the person signs in again. */
  async resetPassword(token: string, password: string): Promise<void> {
    if (useMocks) return;
    await api.post("/auth/reset-password", { token, newPassword: password }, { anonymous: true });
    sessionEnding = true;
    authTokens.clear();
    useAuthStore.getState().setUser(null);
  },

  /** NO BACKEND YET: forced change after a leaked-password check at sign-in. */
  completeForcedPasswordChange(token: string, password: string): Promise<AuthStep> {
    if (!useMocks) return notAvailable();
    const pw = mockPasswordProblem(password);
    if (pw) return pw;
    const key = mock.tokens.get(token);
    const user = key ? readMockUser(key) : null;
    if (!key || !user) return fail(401, "SESSION_EXPIRED", "Please sign in");
    setMockSession(key);
    return delay({ kind: "SIGNED_IN", user });
  },

  /** The API cancels a pending deletion when the person signs in again, so this screen is never reached; kept for the mock. */
  recoverAccount(recoveryToken: string): Promise<AuthStep> {
    if (!useMocks) return notAvailable();
    const key = mock.tokens.get(recoveryToken);
    const user = key ? readMockUser(key) : null;
    if (!key || !user) return fail(401, "SESSION_EXPIRED", "Please sign in");
    const restored = { ...user, state: "ACTIVE" as const };
    writeMockUser(key, restored);
    setMockSession(key);
    return delay({ kind: "SIGNED_IN", user: restored });
  },

  /** NO BACKEND YET: Undo for an email change (the API has no change-email). */
  undoEmailStatus(token: string): Promise<{ maskedOldEmail: string }> {
    if (!useMocks) return notAvailable();
    if (token === mockAuthTriggers.undoExpiredToken) return fail(410, "LINK_EXPIRED", "This link has expired. Contact us.");
    return delay({ maskedOldEmail: maskEmail(demoUsers.consumer.email) });
  },

  undoEmailSendCode(token: string): Promise<CodeChallenge> {
    if (!useMocks) return notAvailable();
    if (token === mockAuthTriggers.undoExpiredToken) return fail(410, "LINK_EXPIRED", "This link has expired. Contact us.");
    return mockCodes.issue(demoUsers.consumer.email, "UNDO_EMAIL");
  },

  undoEmailComplete(token: string, challengeId: string, code: string, password: string): Promise<void> {
    if (!useMocks) return notAvailable();
    void token;
    const pw = mockPasswordProblem(password);
    if (pw) return pw;
    return mockCodes.check(challengeId, code).then(() => {
      setMockSession(null);
    });
  },

  /** NO BACKEND YET: public deletion by email code (signed-in deletion uses DELETE /users/me). */
  publicDeletionStart(email: string, botToken?: string): Promise<CodeChallenge> {
    if (!useMocks) return notAvailable();
    if (needsBotCheck("public-delete", botToken)) return fail(429, "BOT_CHALLENGE_REQUIRED", "Confirm you're not a robot.");
    const e = email.trim().toLowerCase();
    return mockCodes.issue(e, "PUBLIC_DELETE", { neverMatches: !keyForEmail(e) });
  },

  publicDeletionConfirm(challengeId: string, code: string): Promise<{ deletion: DeletionStatus }> {
    if (!useMocks) return notAvailable();
    return mockCodes.check(challengeId, code).then(() => ({ deletion: { kind: "WINDOW" as const, recoverUntil: new Date(Date.now() + AL.DELETION_RECOVERY_DAYS * 86_400_000).toISOString() } }));
  },

  /** AL 3.5: ends this session on the server, then forgets the tokens whatever the server said. */
  async signOut(): Promise<void> {
    sessionEnding = true;
    try {
      if (authTokens.hasSession()) await api.post("/auth/logout", {});
    } catch {
      /* the session is gone locally either way */
    } finally {
      authTokens.clear();
      if (useMocks) setMockSession(null);
    }
  },

  /** Development helper so every account state can be previewed with the mock data source. */
  mockSignInAs(key: DemoKey): Promise<AuthStep> {
    return delay(signInStep(key), 100);
  },
};
