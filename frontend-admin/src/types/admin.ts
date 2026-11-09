import type { PermissionKey } from "./permission";

export type AdminState = "invited" | "active" | "locked" | "suspended" | "removed" | "expired";

export interface AdminPerson {
  id: string;
  name: string;
  email: string;
  roleIds: string[];
  state: AdminState;
  lastLoginAt: string | null;
  twoFactorOn: boolean;
  createdAt: string;
  /** Only the first-created Super Admin may use the recovery code (AP 8.7). */
  firstSuperAdmin?: boolean;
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

/** Dev-only "preview as role" override; never exists against the real API. */
export interface RolePreview {
  roleId: string;
  roleName: string;
  permissions: PermissionKey[];
}

export type InviteInfo = { status: "valid"; name: string; email: string } | { status: "expired" } | { status: "invalid" };

export interface AddAdminInput {
  name: string;
  email: string;
  roleIds: string[];
}

/** AP 12.4: per admin, per week. Admins are staff, not users, so names are shown. */
export interface PanelUsageRow {
  adminId: string;
  adminName: string;
  roles: string;
  actions: number;
  /** Average minutes from an item entering its queue to this admin's decision. */
  avgDecisionMinutes: number | null;
  appealsOverturned: number;
}

export interface PanelUsageWeek {
  weekStart: string;
  rows: PanelUsageRow[];
}

export type LoginStep = "password" | "code" | "recovery" | "setup";

export interface LoginResult {
  /** need_setup: 2FA was reset (or a recovery code was used), so the authenticator must be set up again. */
  status: "need_code" | "need_setup" | "signed_in" | "locked" | "invalid" | "paused";
  attemptsLeft?: number;
  lockedUntil?: string;
  session?: AdminSession;
  /** Shown once after a recovery-code sign in (AP 8.7). */
  newRecoveryCode?: string;
}
