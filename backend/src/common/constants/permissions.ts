/**
 * Permission keys are the unit of authorisation (AP 1.4: permissions are keys, roles are keyrings).
 * Controllers ask for keys; roles are data in the database and are seeded from ROLE_DEFINITIONS.
 */
export const PERMISSIONS = {
  USER_READ: "user.read",
  USER_UPDATE: "user.update",
  USER_SUSPEND: "user.suspend",
  USER_ACTIVATE: "user.activate",

  BUSINESS_READ: "business.read",
  BUSINESS_UPDATE: "business.update",
  BUSINESS_APPROVE: "business.approve",
  BUSINESS_REJECT: "business.reject",
  BUSINESS_SUSPEND: "business.suspend",
  BUSINESS_RESTORE: "business.restore",

  LISTING_READ: "listing.read",
  LISTING_MODERATE: "listing.moderate",

  REVIEW_READ: "review.read",
  REVIEW_MODERATE: "review.moderate",

  REPORT_READ: "report.read",
  REPORT_RESOLVE: "report.resolve",

  APPEAL_READ: "appeal.read",
  APPEAL_REVIEW: "appeal.review",

  SUPPORT_READ: "support.read",
  SUPPORT_REPLY: "support.reply",
  SUPPORT_MANAGE: "support.manage",

  ANALYTICS_READ: "analytics.read",

  AUDIT_READ: "audit.read",
  AUDIT_EXPORT: "audit.export",

  ALERTS_READ: "alerts.read",
  ALERTS_ACKNOWLEDGE: "alerts.acknowledge",

  MARKETING_MANAGE: "marketing.manage",
  PLACES_MANAGE: "places.manage",

  SETTINGS_READ: "settings.read",
  SETTINGS_MANAGE: "settings.manage",

  ADMIN_MANAGE: "admin.manage",
  ROLES_READ: "roles.read",
  ROLES_MANAGE: "roles.manage",
  PERMISSIONS_MANAGE: "permissions.manage",

  AFFILIATE_READ: "affiliate.read",
  AFFILIATE_MANAGE: "affiliate.manage",
  AFFILIATE_PAYOUT: "affiliate.payout",

  /** Only the built-in CSAM Reviewer role holds this. Custom roles can never hold it (AP 2.3). */
  CSAM_REVIEW: "csam.review",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_CATALOG: { key: PermissionKey; group: string; description: string }[] = [
  { key: PERMISSIONS.USER_READ, group: "users", description: "View accounts" },
  { key: PERMISSIONS.USER_UPDATE, group: "users", description: "Update account details" },
  { key: PERMISSIONS.USER_SUSPEND, group: "users", description: "Suspend an account" },
  { key: PERMISSIONS.USER_ACTIVATE, group: "users", description: "Lift an account suspension" },
  { key: PERMISSIONS.BUSINESS_READ, group: "businesses", description: "View businesses" },
  { key: PERMISSIONS.BUSINESS_UPDATE, group: "businesses", description: "Make the corrections admins are allowed to make" },
  { key: PERMISSIONS.BUSINESS_APPROVE, group: "businesses", description: "Approve a business" },
  { key: PERMISSIONS.BUSINESS_REJECT, group: "businesses", description: "Reject a business" },
  { key: PERMISSIONS.BUSINESS_SUSPEND, group: "businesses", description: "Suspend a business" },
  { key: PERMISSIONS.BUSINESS_RESTORE, group: "businesses", description: "Restore a suspended business" },
  { key: PERMISSIONS.LISTING_READ, group: "listings", description: "View listings" },
  { key: PERMISSIONS.LISTING_MODERATE, group: "listings", description: "Remove or restore a listing" },
  { key: PERMISSIONS.REVIEW_READ, group: "reviews", description: "View reviews" },
  { key: PERMISSIONS.REVIEW_MODERATE, group: "reviews", description: "Remove or restore a review" },
  { key: PERMISSIONS.REPORT_READ, group: "reports", description: "View reports" },
  { key: PERMISSIONS.REPORT_RESOLVE, group: "reports", description: "Decide a report" },
  { key: PERMISSIONS.APPEAL_READ, group: "appeals", description: "View appeals" },
  { key: PERMISSIONS.APPEAL_REVIEW, group: "appeals", description: "Decide an appeal" },
  { key: PERMISSIONS.SUPPORT_READ, group: "support", description: "Read support tickets" },
  { key: PERMISSIONS.SUPPORT_REPLY, group: "support", description: "Answer support tickets" },
  { key: PERMISSIONS.SUPPORT_MANAGE, group: "support", description: "Assign and close any ticket" },
  { key: PERMISSIONS.ANALYTICS_READ, group: "analytics", description: "Open analytics" },
  { key: PERMISSIONS.AUDIT_READ, group: "audit", description: "Read the audit log" },
  { key: PERMISSIONS.AUDIT_EXPORT, group: "audit", description: "Export the audit log" },
  { key: PERMISSIONS.ALERTS_READ, group: "alerts", description: "View alerts" },
  { key: PERMISSIONS.ALERTS_ACKNOWLEDGE, group: "alerts", description: "Acknowledge alerts" },
  { key: PERMISSIONS.MARKETING_MANAGE, group: "marketing", description: "Write and send marketing email" },
  { key: PERMISSIONS.PLACES_MANAGE, group: "places", description: "Edit countries, regions, cities and areas" },
  { key: PERMISSIONS.SETTINGS_READ, group: "settings", description: "View platform settings" },
  { key: PERMISSIONS.SETTINGS_MANAGE, group: "settings", description: "Change platform settings" },
  { key: PERMISSIONS.ADMIN_MANAGE, group: "admin", description: "Manage admin people" },
  { key: PERMISSIONS.ROLES_READ, group: "admin", description: "View roles and permissions" },
  { key: PERMISSIONS.ROLES_MANAGE, group: "admin", description: "Create, edit and retire custom roles" },
  { key: PERMISSIONS.PERMISSIONS_MANAGE, group: "admin", description: "Change which permissions a role holds" },
  { key: PERMISSIONS.AFFILIATE_READ, group: "affiliates", description: "View affiliates and payouts" },
  { key: PERMISSIONS.AFFILIATE_MANAGE, group: "affiliates", description: "Approve or suspend an affiliate" },
  { key: PERMISSIONS.AFFILIATE_PAYOUT, group: "affiliates", description: "Hold a payout or mark it paid" },
  { key: PERMISSIONS.CSAM_REVIEW, group: "csam", description: "Review the CSAM queue (built-in CSAM Reviewer only)" },
];

const all = Object.values(PERMISSIONS).filter((k) => k !== PERMISSIONS.CSAM_REVIEW);
const P = PERMISSIONS;

/** Built-in roles (AP 2.2). System roles cannot be edited or deleted through the API. */
export const ROLE_DEFINITIONS: { key: string; name: string; description: string; scope: "ADMIN" | "APP"; permissions: PermissionKey[] }[] = [
  { key: "SUPER_ADMIN", name: "Super Admin", description: "Every permission. Only role that manages admins, roles and settings.", scope: "ADMIN", permissions: [...all] },
  {
    key: "CONTENT_MODERATOR",
    name: "Content Moderator",
    description: "Review queues, appeals, restore and remove.",
    scope: "ADMIN",
    permissions: [P.USER_READ, P.BUSINESS_READ, P.BUSINESS_SUSPEND, P.BUSINESS_RESTORE, P.LISTING_READ, P.LISTING_MODERATE, P.REVIEW_READ, P.REVIEW_MODERATE, P.REPORT_READ, P.REPORT_RESOLVE, P.APPEAL_READ, P.APPEAL_REVIEW, P.ANALYTICS_READ, P.AUDIT_READ, P.ALERTS_READ, P.ALERTS_ACKNOWLEDGE],
  },
  { key: "LIST_MANAGER", name: "List Manager", description: "Places and category data.", scope: "ADMIN", permissions: [P.PLACES_MANAGE, P.SETTINGS_READ, P.BUSINESS_READ] },
  { key: "SUPPORT_AGENT", name: "Support Agent", description: "Support inbox, read-only account view from a ticket.", scope: "ADMIN", permissions: [P.SUPPORT_READ, P.SUPPORT_REPLY, P.USER_READ] },
  { key: "CSAM_REVIEWER", name: "CSAM Reviewer", description: "Only the CSAM Queue (AP 4.16). Nothing else.", scope: "ADMIN", permissions: [P.CSAM_REVIEW] },
  {
    key: "AFFILIATE_MANAGER",
    name: "Affiliate Manager",
    description: "Affiliates, their approval or suspension, and payouts (AP 4.19).",
    scope: "ADMIN",
    permissions: [P.AFFILIATE_READ, P.AFFILIATE_MANAGE, P.AFFILIATE_PAYOUT],
  },
  { key: "USER", name: "User", description: "A signed-in consumer account.", scope: "APP", permissions: [] },
  { key: "BUSINESS_OWNER", name: "Business owner", description: "An account that owns a business.", scope: "APP", permissions: [] },
  { key: "BUSINESS_MEMBER", name: "Business member", description: "An account that helps run a business.", scope: "APP", permissions: [] },
];
