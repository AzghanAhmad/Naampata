import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { AdminPerson, AdminSession, InviteInfo, LoginResult } from "@/types/admin";
import type { PermissionKey } from "@/types/permission";
import { delay, fail } from "./mock/delay";
import { MOCK_BREACHED_PASSWORDS, MOCK_INVITES, MOCK_PASSWORD, MOCK_RECOVERY_CODE, MOCK_TOTP, admins, allRoles, loginAttempts } from "./mock/people";
import { emergency } from "./mock/settings";
import { pushAlert } from "./mock/alerts";
import { auditRows, recordAudit } from "./mock/audit";
import { nextId } from "./mock/helpers";

/** AP 8.7: the current recovery code; it works once, then a new one replaces it (reset on page reload in the demo). */
let recoveryCode = MOCK_RECOVERY_CODE;
const INVITE_HOURS = 24;

function newRecoveryCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const block = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `NPTA-${block()}-${block()}-${block()}`;
}

function compact(code: string): string {
  return code.trim().toUpperCase().replace(/-/g, "");
}

/** AP 3.1: ADMIN_LOCK_ATTEMPTS, ADMIN_LOCK_WINDOW_MIN, ADMIN_LOCK_MINUTES. */
const LOCK_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60_000;
const LOCK_MS = 30 * 60_000;

export function buildSession(admin: AdminPerson): AdminSession {
  const roles = allRoles().filter((r) => admin.roleIds.includes(r.id) && r.state === "active");
  const permissions = Array.from(new Set(roles.flatMap((r) => r.permissions))) as PermissionKey[];
  return {
    adminId: admin.id,
    name: admin.name,
    email: admin.email,
    roleIds: roles.map((r) => r.id),
    roleNames: roles.map((r) => r.name),
    permissions,
    signedInAt: new Date().toISOString(),
  };
}

function attemptsFor(email: string) {
  const key = email.toLowerCase();
  const entry = loginAttempts.get(key) ?? { failures: [], lockedUntil: null };
  entry.failures = entry.failures.filter((t) => Date.now() - t < LOCK_WINDOW_MS);
  if (entry.lockedUntil && entry.lockedUntil < Date.now()) entry.lockedUntil = null;
  loginAttempts.set(key, entry);
  return entry;
}

/** A wrong password and a wrong code count the same (AP 3.1). */
function registerFailure(email: string): LoginResult {
  const entry = attemptsFor(email);
  entry.failures.push(Date.now());
  const left = LOCK_ATTEMPTS - entry.failures.length;
  if (left <= 0) {
    entry.lockedUntil = Date.now() + LOCK_MS;
    const admin = admins.find((a) => a.email.toLowerCase() === email.toLowerCase());
    if (admin) admin.state = "locked";
    // AP 3.1 / AP 10.1: a lock-out alerts every Super Admin, by panel alert and email.
    pushAlert({ type: "admin_locked", severity: "info", title: "Admin account locked", description: `${email} locked after 5 wrong tries in 15 minutes.`, href: "/people", kind: "general", emailed: true });
    return { status: "locked", lockedUntil: new Date(entry.lockedUntil).toISOString() };
  }
  return { status: "invalid", attemptsLeft: left };
}

function lockedResult(email: string): LoginResult | null {
  const entry = attemptsFor(email);
  return entry.lockedUntil ? { status: "locked", lockedUntil: new Date(entry.lockedUntil).toISOString() } : null;
}

function findLoginable(email: string, password: string): AdminPerson | null {
  const admin = admins.find((a) => a.email.toLowerCase() === email.trim().toLowerCase());
  if (!admin || password !== MOCK_PASSWORD) return null;
  if (admin.state !== "active" && admin.state !== "locked") return null;
  return admin;
}

function signIn(admin: AdminPerson): LoginResult {
  const session = buildSession(admin);
  // AP 11.4: while new admin logins are paused, everyone but Super Admins is kept out.
  if (emergency.adminLoginsPaused && !session.permissions.includes("PAUSE_ADMIN_LOGINS")) return { status: "paused" };
  admin.state = "active";
  admin.lastLoginAt = new Date().toISOString();
  loginAttempts.delete(admin.email.toLowerCase());
  auditRows.unshift({ id: nextId("au"), at: new Date().toISOString(), adminId: admin.id, adminName: admin.name, roleUsed: session.roleNames[0] ?? "—", action: "Admin login", target: `Admin ${admin.id}` });
  return { status: "signed_in", session };
}

export const authService = {
  async checkPassword(email: string, password: string): Promise<LoginResult> {
    if (useMocks) {
      const locked = lockedResult(email);
      if (locked) return delay(locked);
      const admin = findLoginable(email, password);
      if (!admin) return delay(registerFailure(email), 500);
      // AP 13: after a 2FA reset the person sets 2FA again at this sign-in.
      return delay({ status: admin.twoFactorOn ? "need_code" : "need_setup" }, 500);
    }
    return api.post<LoginResult>("/admin/auth/password", { email, password });
  },

  async verifyCode(email: string, password: string, code: string): Promise<LoginResult> {
    if (useMocks) {
      const locked = lockedResult(email);
      if (locked) return delay(locked);
      const admin = findLoginable(email, password);
      if (!admin || !admin.twoFactorOn || code !== MOCK_TOTP) return delay(registerFailure(email), 500);
      return delay(signIn(admin), 500);
    }
    return api.post<LoginResult>("/admin/auth/totp", { email, password, code });
  },

  /** AP 8.7: only for the first-created Super Admin; the code works once and a new one is shown. */
  async useRecoveryCode(email: string, password: string, code: string): Promise<LoginResult> {
    if (useMocks) {
      const locked = lockedResult(email);
      if (locked) return delay(locked);
      const admin = findLoginable(email, password);
      if (!admin || !admin.firstSuperAdmin || compact(code) !== compact(recoveryCode)) return delay(registerFailure(email), 600);
      // AP 8.7: the code works once; using it forces new 2FA setup, shows a new code once, logs and emails every Super Admin.
      recoveryCode = newRecoveryCode();
      admin.twoFactorOn = false;
      auditRows.unshift({ id: nextId("au"), at: new Date().toISOString(), adminId: admin.id, adminName: admin.name, roleUsed: "Super Admin", action: "Recovery code used", target: `Admin ${admin.id}`, note: "Every Super Admin emailed; new 2FA setup required." });
      pushAlert({ type: "admin_locked", severity: "warning", title: "Admin recovery code used", description: `${admin.email} signed in with the recovery code and must set up 2FA again. Every Super Admin was emailed.`, href: "/people", kind: "general", emailed: true });
      return delay({ status: "need_setup", newRecoveryCode: recoveryCode }, 600);
    }
    return api.post<LoginResult>("/admin/auth/recovery", { email, password, recoveryCode });
  },

  /** First-time or repeat authenticator setup: the 6-digit code proves the app is set up (AP 3.5, AP 13). */
  async setupTwoFactor(email: string, password: string, code: string): Promise<LoginResult> {
    if (useMocks) {
      const locked = lockedResult(email);
      if (locked) return delay(locked);
      const admin = findLoginable(email, password);
      if (!admin || admin.twoFactorOn || code !== MOCK_TOTP) return delay(registerFailure(email), 500);
      admin.twoFactorOn = true;
      auditRows.unshift({ id: nextId("au"), at: new Date().toISOString(), adminId: admin.id, adminName: admin.name, roleUsed: "—", action: "2FA set up", target: `Admin ${admin.id}` });
      return delay(signIn(admin), 500);
    }
    return api.post<LoginResult>("/admin/auth/totp/setup", { email, password, code });
  },

  /** AP 3.5: the emailed invitation link is valid 24 hours. */
  async inviteInfo(token: string): Promise<InviteInfo> {
    if (useMocks) {
      const admin = admins.find((a) => a.id === MOCK_INVITES[token]);
      if (!admin || admin.state === "removed" || admin.state === "active") return delay({ status: "invalid" });
      const expired = admin.state === "expired" || Date.now() - new Date(admin.createdAt).getTime() > INVITE_HOURS * 3_600_000;
      if (expired) {
        admin.state = "expired";
        return delay({ status: "expired" });
      }
      return delay({ status: "valid", name: admin.name, email: admin.email });
    }
    return api.get<InviteInfo>(`/admin/auth/invites/${encodeURIComponent(token)}`);
  },

  /** AP 3.5 / AP 5.1: set a password (min ADMIN_PASSWORD_MIN, breached-list check) and 2FA, then Active. */
  async acceptInvite(token: string, password: string, code: string): Promise<void> {
    if (useMocks) {
      const admin = admins.find((a) => a.id === MOCK_INVITES[token]);
      if (!admin || admin.state !== "invited") return fail(410, "INVITE_GONE", "This link has expired. Ask a Super Admin to re-invite you.");
      if (MOCK_BREACHED_PASSWORDS.includes(password.toLowerCase())) return fail(422, "BREACHED", "This password appears in a list of leaked passwords. Choose another.");
      if (code !== MOCK_TOTP) return fail(422, "BAD_CODE", "That code is wrong or expired.");
      admin.state = "active";
      admin.twoFactorOn = true;
      recordAudit({ action: "Invitation accepted", target: `Admin ${admin.id}`, oldValue: "Invited", newValue: "Active" });
      return delay(undefined, 500);
    }
    return api.post<void>(`/admin/auth/invites/${encodeURIComponent(token)}/accept`, { password, code });
  },

  async signOut(): Promise<void> {
    if (useMocks) return delay(undefined, 150);
    return api.post<void>("/admin/auth/sign-out");
  },

  async refreshSession(adminId: string): Promise<AdminSession> {
    if (useMocks) {
      const admin = admins.find((a) => a.id === adminId);
      if (!admin) return fail(401, "SESSION_ENDED", "Your session has ended. Sign in again.");
      return delay(buildSession(admin), 100);
    }
    return api.get<AdminSession>("/admin/auth/session");
  },
};
