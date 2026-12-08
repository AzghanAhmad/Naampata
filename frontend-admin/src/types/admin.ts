import type { PermissionKey } from "./permission";

/** The API's admin states, lower-cased. An invitation that was never accepted stays "invited" (the link lasts 24 hours). */
export type AdminState = "invited" | "active" | "locked" | "suspended" | "removed";

export interface AdminRoleRef {
  id: string;
  /** Stable key, e.g. SUPER_ADMIN. Used to recognise built-in roles; never shown. */
  key: string;
  name: string;
}

export interface AdminPerson {
  id: string;
  name: string;
  email: string;
  roleIds: string[];
  roles: AdminRoleRef[];
  state: AdminState;
  lastLoginAt: string | null;
  twoFactorOn: boolean;
  mustResetPassword: boolean;
  createdAt: string;
}

export interface AdminSession {
  adminId: string;
  name: string;
  email: string;
  roleIds: string[];
  roleNames: string[];
  /** Sum of the keys of every role held (AP 2.4). */
  permissions: PermissionKey[];
  signedInAt: string;
}

export interface AddAdminInput {
  name: string;
  email: string;
  roleIds: string[];
  /** Stored in the audit row (client point 29). */
  reason: string;
}

/** AP 12.4: per admin, per week. Admins are staff, not users, so names are shown. */
export interface PanelUsageRow {
  adminId: string;
  adminName: string;
  roles: string;
  actions: number;
  /** Average minutes from an item entering its queue to this admin's decision. Not available from the API yet. */
  avgDecisionMinutes: number | null;
  /** Not available from the API yet. */
  appealsOverturned: number | null;
}

export interface PanelUsageWeek {
  weekStart: string;
  rows: PanelUsageRow[];
}

export type LoginStep = "password" | "code" | "recovery" | "newPassword" | "setup";

/** Step 1 of sign-in: either the account has 2FA (enter the code) or it still has to set it up. */
export type PasswordStepResult =
  | { next: "code"; challengeToken: string }
  | { next: "setup"; setupToken: string; mustResetPassword: boolean; recoveryCode?: string }
  /** Two-step sign-in is off: the password alone signed the admin in. */
  | { next: "signedIn"; result: SignInResult }
  /** Two-step sign-in is off, but a temporary password must be replaced first. */
  | { next: "newPassword"; setupToken: string };

/** Shown to the person once and never stored: the authenticator enrolment details. */
export interface TwoFactorSetup {
  setupToken: string;
  otpauthUrl: string;
  secret: string;
}

export interface SignInResult {
  session: AdminSession;
  /** Shown once, only to the first Super Admin when it was created. */
  recoveryCode?: string;
}
