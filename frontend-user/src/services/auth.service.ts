import { readReferralCode } from "@/features/affiliate/referral-cookie";
import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { delay, fail } from "./mock/delay";
import { capitalTimeZones, demoUsers, mockAuthTriggers, type DemoKey } from "./mock/account.data";
import type { DeletionStatus, Provider, User } from "@/types/user";
import { AL, SESSION_COOKIE } from "@/constants/auth";
import { maskEmail } from "@/features/auth/mask";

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
 * Service
 * ---------------------------------------------------------------------------------------------- */

export const authService = {
  me(): Promise<User | null> {
    if (useMocks) {
      const key = mockSessionKey();
      return delay(key ? readMockUser(key) : null, 150);
    }
    return api.get<User | null>("/auth/me");
  },

  /** AL 3.3: a new session from password sign-in always needs an email code. */
  signIn(email: string, password: string, botToken?: string): Promise<AuthStep> {
    if (useMocks) {
      const e = email.trim().toLowerCase();
      if (needsBotCheck("sign-in", botToken)) return fail(429, "BOT_CHALLENGE_REQUIRED", "Confirm you're not a robot.");
      if (isLocked(e)) return LOCKED();
      // TODO(spec): AL 6.4 says an "Under 18" suspension blocks sign-in but gives no wording.
      if (e === mockAuthTriggers.blockedEmail) return fail(403, "SIGN_IN_BLOCKED", "This account can't sign in. Contact us.");
      const key = keyForEmail(e);
      const user = key ? readMockUser(key) : null;
      if (!key || !user || password === mockAuthTriggers.wrongPassword || password.length < AL.PASSWORD_MIN || !user.signInMethods.includes("EMAIL")) {
        // AL 6.2: the same lock message shows after 5 failures on an email that is not on NAAMPATA.
        return recordFailedSignIn(e) ? LOCKED() : WRONG();
      }
      mock.failedSignIns.delete(e);
      return mockCodes.issue(e, "SIGN_IN", { key, onSuccess: () => signInStep(key) }).then((challenge) => ({ kind: "CODE_REQUIRED", challenge }) as AuthStep);
    }
    return api.post<AuthStep>("/auth/sign-in", { email, password, botToken });
  },

  /** AL 3.1: join, then the 6-digit code. An email already in use still shows the code screen (AL 13). */
  join(input: JoinInput): Promise<AuthStep> {
    if (useMocks) {
      const e = input.email.trim().toLowerCase();
      if (needsBotCheck("join", input.botToken)) return fail(429, "BOT_CHALLENGE_REQUIRED", "Confirm you're not a robot.");
      const domain = e.split("@")[1] ?? "";
      if (mockAuthTriggers.disposableDomains.includes(domain)) return fail(422, "EMAIL_NOT_ALLOWED", "This email service is not allowed");
      const pw = mockPasswordProblem(input.password);
      if (pw) return pw;
      const taken = !!keyForEmail(e) || e === mockAuthTriggers.takenEmail || e === mockAuthTriggers.lockedEmail || e === mockAuthTriggers.blockedEmail;
      const joined: User = {
        id: nextId("u"),
        email: e,
        firstName: input.firstName,
        lastName: input.lastName,
        displayName: `${input.firstName} ${input.lastName.charAt(0)}.`,
        countryCode: input.regionHint && capitalTimeZones[input.regionHint] ? input.regionHint : "US",
        timeZone: (input.regionHint && capitalTimeZones[input.regionHint]) || capitalTimeZones.US,
        state: "UNVERIFIED",
        emailVerified: false,
        signInMethods: ["EMAIL"],
        marketingOptIn: input.marketingOptIn,
        listingId: null,
        createdAt: new Date().toISOString(),
      };
      if (!taken) {
        writeMockUser("joined", joined);
        // AL 3.1 step 6: the sign-up is saved as Unverified even if the code never arrives.
        setMockSession("joined");
      }
      return mockCodes
        .issue(e, "JOIN", {
          neverMatches: taken,
          key: "joined",
          onSuccess: () => {
            const verified = { ...joined, state: "ACTIVE" as const, emailVerified: true };
            writeMockUser("joined", verified);
            setMockSession("joined");
            return { kind: "SIGNED_IN", user: verified };
          },
        })
        .then((challenge) => ({ kind: "CODE_REQUIRED", challenge }) as AuthStep);
    }
    // AF 6.2: the referral cookie rides along with account creation so the affiliate can be credited.
    return api.post<AuthStep>("/auth/join", { ...input, referralCode: readReferralCode() });
  },

  /** Verifies a JOIN, SIGN_IN, VERIFY_EMAIL or LINK_PROVIDER code and returns the next step. */
  verifyCode(challengeId: string, code: string): Promise<AuthStep> {
    if (useMocks) {
      return mockCodes.check(challengeId, code).then((c) => {
        const step = c.onSuccess?.();
        if (step) return step;
        const key = c.key ?? mockSessionKey() ?? "consumer";
        return signInStep(key);
      });
    }
    return api.post<AuthStep>("/auth/codes/verify", { challengeId, code });
  },

  /** AL 4.2 "Resend code": greyed for 60 seconds on screen; the API enforces AL 6.1 limits. */
  resendCode(challengeId: string): Promise<CodeChallenge> {
    if (useMocks) return mockCodes.resend(challengeId);
    return api.post<CodeChallenge>("/auth/codes/resend", { challengeId });
  },

  /** AL 3.1 step 6: an Unverified account can finish verification at any time. */
  startEmailVerification(): Promise<CodeChallenge> {
    if (useMocks) {
      const key = mockSessionKey();
      const user = key ? readMockUser(key) : null;
      if (!key || !user) return fail(401, "SESSION_EXPIRED", "Please sign in");
      return mockCodes.issue(user.email, "VERIFY_EMAIL", {
        key,
        onSuccess: () => {
          const verified = { ...user, state: "ACTIVE" as const, emailVerified: true };
          writeMockUser(key, verified);
          return { kind: "SIGNED_IN", user: verified };
        },
      });
    }
    return api.post<CodeChallenge>("/auth/verify-email/start");
  },

  /** AL 13: when Google or Apple is down, its button says "Temporarily unavailable". */
  providerStatus(): Promise<Record<Provider, boolean>> {
    if (useMocks) return delay({ GOOGLE: !mock.providerDown.GOOGLE, APPLE: !mock.providerDown.APPLE }, 50);
    return api.get<Record<Provider, boolean>>("/auth/providers/status");
  },

  /** OpenID Connect runs on the API; the browser only follows the redirect and returns to /provider-callback. */
  providerSignInUrl(provider: Provider, returnTo: string, intent: "sign-in" | "link" | "reauth" = "sign-in") {
    return `/auth/oauth/${provider.toLowerCase()}?intent=${intent}&returnTo=${encodeURIComponent(returnTo)}`;
  },

  /** Reads the outcome of the provider round trip by the one-time ticket the API put on the callback URL. */
  providerResult(ticket: string): Promise<AuthStep> {
    if (useMocks) return fail(410, "LINK_EXPIRED", "Please sign in");
    return api.post<AuthStep>("/auth/oauth/result", { ticket });
  },

  /** Development stand-in for the provider round trip (AL 3.2 steps 2–5). */
  mockProvider(provider: Provider, scenario: MockProviderScenario): Promise<AuthStep> {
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

  /** AL 3.2 step 3: the existing account's password (if it has one) and then a code to its email. */
  linkProvider(linkToken: string, password?: string): Promise<CodeChallenge> {
    if (useMocks) {
      const key = mock.tokens.get(linkToken);
      const user = key ? readMockUser(key) : null;
      if (!key || !user) return fail(410, "LINK_EXPIRED", "Please sign in");
      if (isLocked(user.email)) return LOCKED();
      if (user.signInMethods.includes("EMAIL") && (!password || password === mockAuthTriggers.wrongPassword)) {
        // AL 13: wrong password 5 times is the normal account lock; the provider is not linked.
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
    }
    return api.post<CodeChallenge>("/auth/oauth/link", { linkToken, password });
  },

  /** AL 3.2 step 4: the age-and-terms button, optional marketing box, and names when Apple sent none. */
  completeProviderJoin(pendingToken: string, input: { firstName?: string; lastName?: string; marketingOptIn: boolean; consent: ConsentWording; regionHint?: string }): Promise<AuthStep> {
    if (useMocks) {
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
        // Rulebook 10.3.3: Google/Apple emails are verified automatically.
        emailVerified: true,
        signInMethods: ["GOOGLE"],
        marketingOptIn: input.marketingOptIn,
        listingId: null,
        createdAt: new Date().toISOString(),
      };
      writeMockUser("joined", user);
      setMockSession("joined");
      return delay({ kind: "SIGNED_IN", user });
    }
    return api.post<AuthStep>("/auth/oauth/complete", { pendingToken, ...input });
  },

  /** AL 3.7 step 2: the same neutral answer whether or not the account exists. */
  requestPasswordReset(email: string, botToken?: string): Promise<CodeChallenge> {
    if (useMocks) {
      if (needsBotCheck("forgot", botToken)) return fail(429, "BOT_CHALLENGE_REQUIRED", "Confirm you're not a robot.");
      const e = email.trim().toLowerCase();
      const key = keyForEmail(e);
      return mockCodes.issue(e, "RESET_PASSWORD", { key: key ?? undefined, neverMatches: !key });
    }
    return api.post<CodeChallenge>("/auth/password/forgot", { email, botToken });
  },

  /** AL 4.4: the code screen comes before the new password. */
  verifyResetCode(challengeId: string, code: string): Promise<{ resetToken: string }> {
    if (useMocks) {
      return mockCodes.check(challengeId, code).then((c) => {
        const resetToken = nextId("rs");
        mock.tokens.set(resetToken, (c.key as MockKey) ?? "consumer");
        return { resetToken };
      });
    }
    return api.post<{ resetToken: string }>("/auth/password/verify", { challengeId, code });
  },

  /** AL 3.7 step 4: a fresh session; every other session ends; one security notification. */
  resetPassword(resetToken: string, password: string): Promise<AuthStep> {
    if (useMocks) {
      const pw = mockPasswordProblem(password);
      if (pw) return pw;
      const key = mock.tokens.get(resetToken);
      const user = key ? readMockUser(key) : null;
      if (!key || !user) return fail(410, "CODE_EXPIRED", "This code has expired. Tap Resend code.");
      // AL 13: a Google/Apple account that resets its password now has both methods.
      const updated = { ...user, signInMethods: Array.from(new Set([...user.signInMethods, "EMAIL" as const])) };
      writeMockUser(key, updated);
      mock.lockedUntil.delete(user.email);
      return delay(signInStep(key));
    }
    return api.post<AuthStep>("/auth/password/reset", { resetToken, password });
  },

  /** AL 3.8.1: the one screen that cannot be skipped. */
  completeForcedPasswordChange(token: string, password: string): Promise<AuthStep> {
    if (useMocks) {
      const pw = mockPasswordProblem(password);
      if (pw) return pw;
      const key = mock.tokens.get(token);
      const user = key ? readMockUser(key) : null;
      if (!key || !user) return fail(401, "SESSION_EXPIRED", "Please sign in");
      setMockSession(key);
      return delay({ kind: "SIGNED_IN", user });
    }
    return api.post<AuthStep>("/auth/password/forced", { token, password });
  },

  /** AL 3.11 / Rulebook 11.2.3.1: recovery only from a fresh sign-in, confirmed by the person. */
  recoverAccount(recoveryToken: string): Promise<AuthStep> {
    if (useMocks) {
      const key = mock.tokens.get(recoveryToken);
      const user = key ? readMockUser(key) : null;
      if (!key || !user) return fail(401, "SESSION_EXPIRED", "Please sign in");
      const restored = { ...user, state: "ACTIVE" as const };
      writeMockUser(key, restored);
      setMockSession(key);
      return delay({ kind: "SIGNED_IN", user: restored });
    }
    return api.post<AuthStep>("/auth/deletion/recover", { recoveryToken });
  },

  /** AL 3.9 step 4: the Undo page opened from the warning sent to the old email. */
  undoEmailStatus(token: string): Promise<{ maskedOldEmail: string }> {
    if (useMocks) {
      if (token === mockAuthTriggers.undoExpiredToken) return fail(410, "LINK_EXPIRED", "This link has expired. Contact us.");
      return delay({ maskedOldEmail: maskEmail(demoUsers.consumer.email) });
    }
    return api.get<{ maskedOldEmail: string }>(`/auth/email-undo/${encodeURIComponent(token)}`);
  },

  undoEmailSendCode(token: string): Promise<CodeChallenge> {
    if (useMocks) {
      if (token === mockAuthTriggers.undoExpiredToken) return fail(410, "LINK_EXPIRED", "This link has expired. Contact us.");
      return mockCodes.issue(demoUsers.consumer.email, "UNDO_EMAIL");
    }
    return api.post<CodeChallenge>(`/auth/email-undo/${encodeURIComponent(token)}/code`);
  },

  /** Puts the old email back, ends every session, drops every known-device key, sets the new password. */
  undoEmailComplete(token: string, challengeId: string, code: string, password: string): Promise<void> {
    if (useMocks) {
      const pw = mockPasswordProblem(password);
      if (pw) return pw;
      return mockCodes.check(challengeId, code).then(() => {
        setMockSession(null);
      });
    }
    return api.post(`/auth/email-undo/${encodeURIComponent(token)}/complete`, { challengeId, code, password });
  },

  /** Rulebook 11.10.3: the public deletion page proves the person with an email code first. */
  publicDeletionStart(email: string, botToken?: string): Promise<CodeChallenge> {
    if (useMocks) {
      if (needsBotCheck("public-delete", botToken)) return fail(429, "BOT_CHALLENGE_REQUIRED", "Confirm you're not a robot.");
      const e = email.trim().toLowerCase();
      return mockCodes.issue(e, "PUBLIC_DELETE", { neverMatches: !keyForEmail(e) });
    }
    return api.post<CodeChallenge>("/auth/public-deletion/start", { email, botToken });
  },

  publicDeletionConfirm(challengeId: string, code: string): Promise<{ deletion: DeletionStatus }> {
    if (useMocks) {
      return mockCodes.check(challengeId, code).then(() => ({ deletion: { kind: "WINDOW" as const, recoverUntil: new Date(Date.now() + AL.DELETION_RECOVERY_DAYS * 86_400_000).toISOString() } }));
    }
    return api.post<{ deletion: DeletionStatus }>("/auth/public-deletion/confirm", { challengeId, code });
  },

  /** AL 3.5: this session only; the known-device key stays. */
  signOut(): Promise<void> {
    if (useMocks) {
      setMockSession(null);
      return delay(undefined, 100);
    }
    return api.post("/auth/sign-out");
  },

  /** Development helper so every account state can be previewed without a backend. */
  mockSignInAs(key: DemoKey): Promise<AuthStep> {
    return delay(signInStep(key), 100);
  },
};
