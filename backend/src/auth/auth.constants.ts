/** Rules from the Accounts and Login and Admin Panel specifications, in one place. */
export const USER_SESSION_IDLE_DAYS = 90; // TS 6.7: idle expiry 90 days
export const ADMIN_SESSION_HOURS = 12; // AP 6.3: absolute session length
export const ADMIN_IDLE_MINUTES = 30; // AP 6.3: idle expiry
export const VERIFY_TOKEN_TTL_MS = 24 * 3_600_000;
/** Short-lived ticket handed out once the reset code is right; it lets the person choose a password (AL 3.7 step 3). */
export const RESET_TOKEN_TTL_MS = 15 * 60_000;
/** AL 6.1: 6-digit codes, 10 minutes, 5 tries, 60 s resend, 5 per hour and 10 per day per email. */
export const CODE_DIGITS = 6;
export const CODE_TTL_MS = 10 * 60_000;
export const CODE_MAX_ATTEMPTS = 5;
export const CODE_PER_HOUR = 5;
export const CODE_PER_DAY = 10;
export const RESEND_COOLDOWN_MS = 60_000;
export const USER_MAX_FAILED_LOGINS = 5;
export const USER_LOCK_MINUTES = 15;
export const CHALLENGE_TTL_SECONDS = 300; // admin 2FA challenge: 5 minutes
export const SETUP_TTL_SECONDS = 900; // admin 2FA setup token: 15 minutes
export const DELETION_RECOVERY_DAYS = 30;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;
export const ADMIN_PASSWORD_MIN = 12;

/** App-user states that may hold a session. RESTRICTED accounts can still sign in (AL 6). */
export const SESSION_USER_STATUSES = ["ACTIVE", "UNVERIFIED", "RESTRICTED"] as const;

export interface AccessTokenPayload {
  sub: string;
  typ: "user" | "admin";
  sid: string;
}
