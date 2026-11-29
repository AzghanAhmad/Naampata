import { api, authTokens } from "@/lib/api-client";
import { withLegacyKeys } from "@/lib/permissions-compat";
import { BACKEND_PERMISSION_KEYS, type PermissionKey } from "@/types/permission";
import type { AdminSession, PasswordStepResult, SignInResult, TwoFactorSetup } from "@/types/admin";

/* ------------------------------------------------------------------------------------------------
 * Wire shapes of /auth/admin/* (backend/src/auth/dto/admin-auth.dto.ts)
 * ---------------------------------------------------------------------------------------------- */

interface AdminProfile {
  id: string;
  email: string;
  name: string;
  status: string;
  twoFactorEnabled: boolean;
  lastLoginAt: string | null;
  /** Role keys, e.g. SUPER_ADMIN. */
  roles: string[];
  /** Permission keys, e.g. user.read. */
  permissions: string[];
}

/** The session proxy removes the refresh token (it becomes an HttpOnly cookie), so it never appears here. */
interface AdminSessionResponse {
  accessToken: string;
  expiresIn: number;
  admin: AdminProfile;
  recoveryCode?: string;
}

interface ChallengeResponse extends Partial<AdminSessionResponse> {
  passwordResetRequired?: boolean;
  twoFactorRequired?: boolean;
  challengeToken?: string;
  setupRequired?: boolean;
  setupToken?: string;
  mustResetPassword?: boolean;
  recoveryCode?: string;
}

const KNOWN_KEYS = new Set<string>(BACKEND_PERMISSION_KEYS);

/** When this browser tab signed in. Kept only so a reload does not restart the 12-hour session clock; it is not a credential. */
const SIGNED_IN_KEY = "naampata_admin_signed_in_at";

function rememberSignIn(at: string) {
  try {
    window.sessionStorage.setItem(SIGNED_IN_KEY, at);
  } catch {
    /* private mode: the clock restarts on reload, the server still enforces the real limit */
  }
}

function recalledSignIn(): string {
  try {
    return window.sessionStorage.getItem(SIGNED_IN_KEY) ?? new Date().toISOString();
  } catch {
    return new Date().toISOString();
  }
}

/** SUPER_ADMIN -> "Super Admin", CUSTOM_WEEKEND_MODERATOR -> "Weekend Moderator". */
export function roleDisplayName(key: string): string {
  return key
    .replace(/^CUSTOM_/, "")
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** The API's profile -> the session the UI reads. Unknown permission keys are dropped, not guessed. */
export function toSession(admin: AdminProfile, signedInAt = new Date().toISOString()): AdminSession {
  const permissions = withLegacyKeys(admin.permissions.filter((k): k is PermissionKey => KNOWN_KEYS.has(k)));
  return {
    adminId: admin.id,
    name: admin.name,
    email: admin.email,
    roleIds: admin.roles,
    roleNames: admin.roles.map(roleDisplayName),
    permissions,
    signedInAt,
  };
}

function startSession(res: AdminSessionResponse): SignInResult {
  authTokens.set({ accessToken: res.accessToken });
  const signedInAt = new Date().toISOString();
  rememberSignIn(signedInAt);
  return { session: toSession(res.admin, signedInAt), recoveryCode: res.recoveryCode };
}

function nextStep(res: ChallengeResponse): PasswordStepResult {
  if (res.accessToken && res.admin) return { next: "signedIn", result: startSession(res as AdminSessionResponse) };
  if (res.passwordResetRequired && res.setupToken) return { next: "newPassword", setupToken: res.setupToken };
  if (res.twoFactorRequired && res.challengeToken) return { next: "code", challengeToken: res.challengeToken };
  if (res.setupRequired && res.setupToken) return { next: "setup", setupToken: res.setupToken, mustResetPassword: Boolean(res.mustResetPassword), recoveryCode: res.recoveryCode };
  throw new Error("The sign-in service answered in a way this screen does not understand.");
}

/**
 * Admin sign-in. Every call here is anonymous (no token): it is how a token is obtained. Wrong password or code is a
 * 401 and a locked account a 423 (ApiError): the login screen shows the API's own message for both.
 */
export const authService = {
  /** Step 1: email and password. */
  async checkPassword(email: string, password: string): Promise<PasswordStepResult> {
    return nextStep(await api.post<ChallengeResponse>("/auth/admin/login", { email: email.trim(), password }, { anonymous: true }));
  },

  /** Step 2 (2FA already set up): the 6-digit code. */
  async verifyCode(challengeToken: string, code: string): Promise<SignInResult> {
    return startSession(await api.post<AdminSessionResponse>("/auth/admin/login/2fa", { challengeToken, code }, { anonymous: true }));
  },

  /** AP 8.7: first Super Admin only. Resets 2FA, so the next step is a fresh setup; the new recovery code is shown once. */
  async useRecoveryCode(email: string, password: string, recoveryCode: string): Promise<PasswordStepResult> {
    return nextStep(await api.post<ChallengeResponse>("/auth/admin/recovery-login", { email: email.trim(), password, recoveryCode: recoveryCode.trim() }, { anonymous: true }));
  },

  /**
   * Starts authenticator enrolment. `newPassword` is required only when the account must reset its password first.
   * The secret and URL are returned for display and must not be logged or stored.
   */
  async startSetup(setupToken: string, newPassword?: string): Promise<TwoFactorSetup> {
    return api.post<TwoFactorSetup>("/auth/admin/2fa/setup", { setupToken, ...(newPassword ? { newPassword } : {}) }, { anonymous: true });
  },

  /** Two-step sign-in off: replaces a temporary password and signs the admin in. */
  async resetPassword(setupToken: string, newPassword: string): Promise<SignInResult> {
    return startSession(await api.post<AdminSessionResponse>("/auth/admin/password/reset", { setupToken, newPassword }, { anonymous: true }));
  },

  /** Confirms the first code; signs the admin in. */
  async confirmSetup(setupToken: string, code: string): Promise<SignInResult> {
    return startSession(await api.post<AdminSessionResponse>("/auth/admin/2fa/confirm", { setupToken, code }, { anonymous: true }));
  },

  /** AP 3.5: the emailed link (valid 24 hours) sets the password and returns the authenticator enrolment. */
  async acceptInvite(token: string, password: string): Promise<TwoFactorSetup | SignInResult> {
    const res = await api.post<TwoFactorSetup & Partial<AdminSessionResponse>>("/auth/admin/invite/accept", { token, password }, { anonymous: true });
    if (res.accessToken && res.admin) return startSession(res as AdminSessionResponse);
    return res;
  },

  /** Ends the session on the server (best effort), then forgets the tokens whatever the answer was. */
  async signOut(): Promise<void> {
    try {
      if (authTokens.hasSession()) await api.post<void>("/auth/admin/logout");
    } catch {
      /* the session may already be gone on the server; the local sign-out must still happen */
    } finally {
      authTokens.clear();
      try {
        window.sessionStorage.removeItem(SIGNED_IN_KEY);
      } catch {
        /* nothing to clear */
      }
    }
  },

  /** Restores the session after a reload: the stored tokens, not the persisted UI store, prove who is signed in. */
  async me(): Promise<AdminSession> {
    return toSession(await api.get<AdminProfile>("/auth/admin/me"), recalledSignIn());
  },
};
