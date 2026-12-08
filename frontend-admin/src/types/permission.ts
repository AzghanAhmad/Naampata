/**
 * The keys the NestJS API issues (backend/src/common/constants/permissions.ts is the source of truth).
 * Screens are gated with these. GET /permissions serves the same catalogue, with descriptions, for the roles screen.
 */
export const BACKEND_PERMISSION_KEYS = [
  "user.read",
  "user.update",
  "user.suspend",
  "user.activate",
  "business.read",
  "business.update",
  "business.approve",
  "business.reject",
  "business.suspend",
  "business.restore",
  "listing.read",
  "listing.moderate",
  "review.read",
  "review.moderate",
  "report.read",
  "report.resolve",
  "appeal.read",
  "appeal.review",
  "support.read",
  "support.reply",
  "support.manage",
  "analytics.read",
  "audit.read",
  "audit.export",
  "alerts.read",
  "alerts.acknowledge",
  "marketing.manage",
  "places.manage",
  "settings.read",
  "settings.manage",
  "admin.manage",
  "roles.read",
  "roles.manage",
  "permissions.manage",
  "affiliate.read",
  "affiliate.manage",
  "affiliate.payout",
  "csam.review",
] as const;

export type BackendPermissionKey = (typeof BACKEND_PERMISSION_KEYS)[number];

/**
 * Keys of the original mock-first design. No API issues them; lib/permissions-compat.ts derives them from the
 * real keys so screens that were not moved to the real keys yet keep working. Do not add new uses.
 */
export const LEGACY_PERMISSION_KEYS = [
  "VIEW_REVIEW_QUEUE",
  "DECIDE_REVIEW",
  "RECORD_VIOLATION",
  "ESCALATE_CSAM",
  "DECIDE_HELD",
  "DECIDE_PROFILE_CHANGE",
  "DECIDE_TIER1_BAN",
  "DECIDE_APPEAL",
  "INVESTIGATE",
  "SUSPEND_ACCOUNT",
  "MANAGE_REQUEST_RESTRICTION",
  "LIFT_PURCHASE_BLOCK",
  "MOVE_PIN",
  "CORRECT_CATEGORY",
  "ADJUST_DAYS",
  "MANAGE_SETTINGS",
  "MANAGE_LISTS",
  "MANAGE_CATEGORIES",
  "MANAGE_PLACES",
  "HIDE_CITY_AND_MAP_KEYS",
  "APPLY_GEO_UPDATE",
  "PAUSE_CHAT",
  "MANAGE_MARKETING_EMAIL",
  "REBUILD_SEARCH_INDEX",
  "CLEAR_SEARCH_CACHE",
  "OVERRIDE_RATE_LIMIT",
  "VIEW_CSAM",
  "VIEW_CSAM_COUNT",
  "MANAGE_SUPPORT",
  "OPEN_ACCOUNT_FROM_TICKET",
  "MANAGE_ADMIN_PEOPLE",
  "MANAGE_ROLES",
  "VIEW_AUDIT_LOG",
  "VIEW_REPORTS",
  "ACK_ALERTS",
  "VIEW_MONEY_REPORTS",
  "OPEN_FOLLOWER_LISTS",
  "EXPORT_AUDIT",
  "DOWNLOAD_REPORTS",
  "PAUSE_ADMIN_LOGINS",
  "END_SESSIONS",
  "MANAGE_PRODUCT_SUGGESTIONS",
  "MANAGE_LANGUAGES",
  "MANAGE_PHOTO_EXCEPTIONS",
  "VIEW_DIGEST",
  "SUSPEND_DUPLICATE_LISTING",
  "SUSPEND_LISTING",
  "PUBLISH_LEGAL_PAGE",
  "EDIT_TEMPLATES",
  // Affiliates (Rulebook 14.6.1, AP 6.2)
  "VIEW_AFFILIATES",
  "MARK_REFERRAL_FAKE",
  "HOLD_AFFILIATE_PAYOUT",
  "MANAGE_AFFILIATE_STATE",
  "DECIDE_AFFILIATE_APPEAL",
  "VIEW_AFFILIATE_FULL_BANK",
  "DOWNLOAD_AFFILIATE_CSV",
  "MARK_PAYOUT_PAID",
  "MANAGE_AFFILIATE_SETTINGS",
  // Copyright (Rulebook 3.10.9, 14.6) and under-18 deletion (AL 6.4)
  "MARK_COMPLAINANT_COURT",
  "FILE_COPYRIGHT_NOTICE",
  "CONFIRM_UNDER_18",
] as const;

export type LegacyPermissionKey = (typeof LEGACY_PERMISSION_KEYS)[number];

export const PERMISSION_KEYS = [...BACKEND_PERMISSION_KEYS, ...LEGACY_PERMISSION_KEYS] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export type PermissionGroupId =
  | "moderation"
  | "investigation"
  | "accounts"
  | "listings"
  | "configuration"
  | "lists"
  | "places"
  | "emergency"
  | "search"
  | "support"
  | "people"
  | "insights"
  | "csam"
  | "affiliates";

export interface PermissionDefinition {
  key: PermissionKey;
  label: string;
  group: PermissionGroupId;
  /** Spec rule the permission comes from (AP 6.2 "Source" column). */
  specRef: string;
  /** Opening or using this permission writes an audit row. */
  logged?: boolean;
  /** Never offered in the custom role editor (AP 2.3, AP 13 "Custom role would include the CSAM key"). */
  neverInCustomRole?: boolean;
}
