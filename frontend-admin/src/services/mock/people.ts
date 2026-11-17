import type { AdminPerson } from "@/types/admin";
import type { Role } from "@/types/role";
import { BUILT_IN_ROLES } from "@/constants/roles";
import { daysAgo, hoursAgo } from "./helpers";

/** Mock credentials for every demo admin. Documented in README; never used against the real API. */
export const MOCK_PASSWORD = "Naampata-Admin-2026";
export const MOCK_TOTP = "246810";
export const MOCK_RECOVERY_CODE = "NPTA-7Q4K-M2XD-9WRC";
/** Demo authenticator secret shown on the 2FA setup step; the real one comes from the API. */
export const MOCK_TOTP_SECRET = "JBSW Y3DP EHPK 3PXP";
/** Demo invitation links (AP 3.5); the real link arrives by email and is valid 24 hours. */
export const MOCK_INVITES: Record<string, string> = { "invite-ashley": "adm-7", "invite-jason": "adm-10" };
/** Breached-password list stand-in (AP 8.1); the real check calls the breached-password service. */
export const MOCK_BREACHED_PASSWORDS = ["password1234", "123456789012", "qwerty123456", "naampata1234"];

export const admins: AdminPerson[] = [
  { id: "adm-1", name: "Emily Carter", email: "super@naampata.com", roleIds: ["super_admin"], state: "active", lastLoginAt: hoursAgo(1), twoFactorOn: true, createdAt: daysAgo(400), firstSuperAdmin: true },
  { id: "adm-2", name: "Michael Brooks", email: "moderator@naampata.com", roleIds: ["content_moderator"], state: "active", lastLoginAt: hoursAgo(3), twoFactorOn: true, createdAt: daysAgo(210) },
  { id: "adm-3", name: "Sarah Johnson", email: "operator@naampata.com", roleIds: ["super_admin", "content_moderator", "list_manager", "csam_reviewer", "support_agent", "affiliate_manager"], state: "active", lastLoginAt: hoursAgo(26), twoFactorOn: true, createdAt: daysAgo(380) },
  { id: "adm-4", name: "David Miller", email: "lists@naampata.com", roleIds: ["list_manager"], state: "active", lastLoginAt: hoursAgo(9), twoFactorOn: true, createdAt: daysAgo(120) },
  { id: "adm-5", name: "Jessica Taylor", email: "csam@naampata.com", roleIds: ["csam_reviewer"], state: "active", lastLoginAt: hoursAgo(50), twoFactorOn: true, createdAt: daysAgo(150) },
  { id: "adm-6", name: "Chris Walker", email: "support@naampata.com", roleIds: ["support_agent"], state: "active", lastLoginAt: hoursAgo(4), twoFactorOn: true, createdAt: daysAgo(90) },
  { id: "adm-7", name: "Ashley Davis", email: "ashley.davis@naampata.com", roleIds: ["content_moderator"], state: "invited", lastLoginAt: null, twoFactorOn: false, createdAt: hoursAgo(5) },
  { id: "adm-8", name: "Ryan Thompson", email: "ryan.thompson@naampata.com", roleIds: ["support_agent", "role-weekend"], state: "suspended", lastLoginAt: daysAgo(40), twoFactorOn: true, createdAt: daysAgo(300) },
  { id: "adm-9", name: "Megan Lee", email: "megan.lee@naampata.com", roleIds: ["list_manager"], state: "locked", lastLoginAt: daysAgo(2), twoFactorOn: true, createdAt: daysAgo(60) },
  { id: "adm-10", name: "Jason Wright", email: "jason.wright@naampata.com", roleIds: ["support_agent"], state: "expired", lastLoginAt: null, twoFactorOn: false, createdAt: daysAgo(10) },
  { id: "adm-11", name: "Lauren Harris", email: "lauren.harris@naampata.com", roleIds: ["content_moderator"], state: "removed", lastLoginAt: daysAgo(200), twoFactorOn: true, createdAt: daysAgo(500) },
  { id: "adm-12", name: "Jordan Reed", email: "affiliates@naampata.com", roleIds: ["affiliate_manager"], state: "active", lastLoginAt: hoursAgo(30), twoFactorOn: true, createdAt: daysAgo(70) },
];

export const customRoles: Role[] = [
  {
    id: "role-weekend",
    name: "Weekend Moderator",
    description: "Review queue and appeals cover at weekends.",
    builtIn: false,
    state: "active",
    permissions: ["VIEW_REVIEW_QUEUE", "DECIDE_REVIEW", "DECIDE_APPEAL", "VIEW_AUDIT_LOG"],
    holderIds: [],
    createdAt: daysAgo(80),
    updatedAt: daysAgo(20),
  },
  {
    id: "role-geo",
    name: "Places Reviewer",
    description: "Retired after the GeoNames clean-up.",
    builtIn: false,
    state: "retired",
    permissions: ["MANAGE_PLACES"],
    holderIds: [],
    createdAt: daysAgo(200),
    updatedAt: daysAgo(100),
  },
];

export function builtInRoles(): Role[] {
  return BUILT_IN_ROLES.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    builtIn: true,
    state: "active",
    permissions: [...r.permissions],
    holderIds: [],
    createdAt: daysAgo(400),
    updatedAt: daysAgo(400),
  }));
}

export function allRoles(): Role[] {
  const roles = [...builtInRoles(), ...customRoles];
  return roles.map((r) => ({
    ...r,
    holderIds: admins.filter((a) => a.roleIds.includes(r.id) && a.state !== "removed").map((a) => a.id),
  }));
}

/** Login attempts per email, for the 5-in-15-minutes lock (AP 3.1). */
export const loginAttempts = new Map<string, { failures: number[]; lockedUntil: number | null }>();
