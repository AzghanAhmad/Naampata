import type { PermissionDefinition, PermissionGroupId, PermissionKey } from "@/types/permission";

/**
 * "Permissions are keys, roles are keyrings" (AP 1.4). Every admin action is one key from AP 6.2.
 * The list is complete: an action not here does not exist (AP 6.1, Rulebook 14.1).
 */
export const PERMISSIONS: readonly PermissionDefinition[] = [
  // Moderation
  { key: "VIEW_REVIEW_QUEUE", group: "moderation", label: "See the review queues (all ten points except CSAM)", specRef: "Rulebook 14.6" },
  { key: "DECIDE_REVIEW", group: "moderation", label: "Clear, remove or restore an item", specRef: "Rulebook 14.6" },
  { key: "RECORD_VIOLATION", group: "moderation", label: "Record a violation (system applies the rung)", specRef: "CH 11.2, Rulebook 3.11.1" },
  { key: "ESCALATE_CSAM", group: "moderation", label: "Escalate an item to the CSAM queue", specRef: "Rulebook 14.6" },
  { key: "DECIDE_HELD", group: "moderation", label: "Release or refuse a held item", specRef: "Rulebook 3.2.5, DL 11.2" },
  { key: "DECIDE_PROFILE_CHANGE", group: "moderation", label: "Approve or refuse a held profile change", specRef: "Rulebook 14.6" },
  { key: "DECIDE_TIER1_BAN", group: "moderation", label: "Confirm or reject a Tier-1 ban", specRef: "Rulebook 3.11.4, 14.7" },
  { key: "DECIDE_APPEAL", group: "moderation", label: "Decide an appeal (never own decision)", specRef: "Rulebook 3.10.2" },
  // Investigation
  { key: "INVESTIGATE", group: "investigation", label: "Open any content to investigate", specRef: "Rulebook 3.2.4", logged: true },
  { key: "OPEN_FOLLOWER_LISTS", group: "investigation", label: "Open a follower list or a Saved by list; open a person from it", specRef: "Rulebook 14.6", logged: true },
  // Accounts
  { key: "SUSPEND_ACCOUNT", group: "accounts", label: "Suspend or unsuspend an account by hand", specRef: "DL 11.1" },
  { key: "MANAGE_REQUEST_RESTRICTION", group: "accounts", label: "Apply or lift a Requests restriction by hand", specRef: "RQ 8.7" },
  { key: "LIFT_PURCHASE_BLOCK", group: "accounts", label: "Lift a purchase block", specRef: "Rulebook 2.6.5" },
  { key: "END_SESSIONS", group: "accounts", label: "End all sessions of an account (reason required)", specRef: "AL 11.1", logged: true },
  { key: "ADJUST_DAYS", group: "accounts", label: "Add or remove days on one item (reason + quantity)", specRef: "Rulebook 2.5.10" },
  // Listings
  { key: "SUSPEND_LISTING", group: "listings", label: "Suspend or restore a listing (hidden, with a reason)", specRef: "Rulebook 6.3, 14.6" },
  { key: "SUSPEND_DUPLICATE_LISTING", group: "listings", label: "Suspend one of two duplicate listings", specRef: "BL 11.3A.3", logged: true },
  { key: "MOVE_PIN", group: "listings", label: "Move a listing's map pin", specRef: "ML 11.2" },
  { key: "CORRECT_CATEGORY", group: "listings", label: "Correct a wrongly set category", specRef: "S 11.3.4" },
  // Configuration
  { key: "MANAGE_SETTINGS", group: "configuration", label: "Change money values, limits, thresholds, retention", specRef: "Rulebook 1.4.2" },
  { key: "MANAGE_CATEGORIES", group: "configuration", label: "Change the business, product and item category lists, and the opportunity type list", specRef: "Rulebook 14.6" },
  { key: "EDIT_TEMPLATES", group: "configuration", label: "Edit notification and email templates", specRef: "Rulebook 8.11.3, 14.6", logged: true },
  { key: "PUBLISH_LEGAL_PAGE", group: "configuration", label: "Publish a legal page version (material or small)", specRef: "PRD-02 5.5, Rulebook 14.6" },
  // Lists
  { key: "MANAGE_LISTS", group: "lists", label: "Edit word lists and blocklists", specRef: "Rulebook 1.4.2" },
  { key: "MANAGE_PRODUCT_SUGGESTIONS", group: "lists", label: "Remove a product name from the suggestion pool", specRef: "BL 4.13.8" },
  { key: "MANAGE_LANGUAGES", group: "lists", label: "Add a language to the business-language list", specRef: "BL 11.8, Rulebook 14.6" },
  { key: "MANAGE_PHOTO_EXCEPTIONS", group: "lists", label: "Edit the photo exceptions list", specRef: "SF 2.3.7, Rulebook 14.6" },
  { key: "VIEW_DIGEST", group: "lists", label: "See and acknowledge the daily category and product digest alert", specRef: "AP 4.10.1, Rulebook 14.6" },
  // Places
  { key: "MANAGE_PLACES", group: "places", label: "Edit a city's name, region, country or radius; edit regions; manage areas", specRef: "Rulebook 4.4.9, 4.4.10.2, 4.4.14.10; AP 4.18", logged: true },
  { key: "HIDE_CITY_AND_MAP_KEYS", group: "places", label: "Hide a city; change map keys and key restrictions", specRef: "ML 11.4, 11.6" },
  { key: "APPLY_GEO_UPDATE", group: "places", label: "Apply a GeoNames or Natural Earth update", specRef: "ML 11, Rulebook 14.6" },
  // Emergency
  { key: "PAUSE_CHAT", group: "emergency", label: "Pause all chat sending", specRef: "CH 11.6" },
  { key: "PAUSE_ADMIN_LOGINS", group: "emergency", label: "Pause new admin logins (emergency)", specRef: "AP 11.4" },
  { key: "MANAGE_MARKETING_EMAIL", group: "emergency", label: "Send a NAAMPATA news email; pause or restart all marketing email", specRef: "Rulebook 8.12, 14.6", logged: true },
  // Search
  { key: "REBUILD_SEARCH_INDEX", group: "search", label: "Start a search index rebuild", specRef: "S 11.4" },
  { key: "CLEAR_SEARCH_CACHE", group: "search", label: "Clear the search cache for one city or one category", specRef: "S 11.1.1", logged: true },
  { key: "OVERRIDE_RATE_LIMIT", group: "search", label: "Override a rate limit for one account", specRef: "S 11.1.1", logged: true },
  // Support
  { key: "MANAGE_SUPPORT", group: "support", label: "Read and answer support tickets", specRef: "Rulebook 14.6" },
  { key: "OPEN_ACCOUNT_FROM_TICKET", group: "support", label: "Open one account read-only, from an open ticket", specRef: "Rulebook 14.6", logged: true },
  // People
  { key: "MANAGE_ADMIN_PEOPLE", group: "people", label: "Manage admin people (add, roles, suspend, remove, reset password or 2FA)", specRef: "Rulebook 14.6" },
  { key: "MANAGE_ROLES", group: "people", label: "Create, edit or retire a custom role", specRef: "Rulebook 14.11" },
  // Insights
  { key: "VIEW_AUDIT_LOG", group: "insights", label: "Read the audit log", specRef: "Rulebook 14.6" },
  { key: "VIEW_REPORTS", group: "insights", label: "Open reports and the dashboard, except money reports", specRef: "Rulebook 14.6" },
  { key: "ACK_ALERTS", group: "insights", label: "Acknowledge alerts", specRef: "Rulebook 14.6", logged: true },
  { key: "VIEW_MONEY_REPORTS", group: "insights", label: "Open money reports", specRef: "AP 12.1.1, Rulebook 14.6" },
  { key: "EXPORT_AUDIT", group: "insights", label: "Export the audit log", specRef: "Rulebook 14.6", logged: true },
  { key: "DOWNLOAD_REPORTS", group: "insights", label: "Download report totals as a spreadsheet", specRef: "AP 12.11, Rulebook 14.6", logged: true },
  // CSAM — held only by the CSAM Reviewer built-in role (Rulebook 14.7).
  { key: "VIEW_CSAM", group: "csam", label: "View, confirm or clear a CSAM flag; file the legal report", specRef: "Rulebook 14.7", logged: true, neverInCustomRole: true },
  // TODO(spec): AP 4.1 shows the CSAM flag COUNT to Super Admin and CSAM Reviewer, but AP 6.2 has no row for it.
  // Modelled as its own key so Home never gates by role name; confirm with the spec owner.
  { key: "VIEW_CSAM_COUNT", group: "csam", label: "See the CSAM flag count on Home (count only)", specRef: "AP 4.1", neverInCustomRole: true },
];

export const PERMISSION_GROUPS: { id: PermissionGroupId; label: string }[] = [
  { id: "moderation", label: "Moderation queues" },
  { id: "investigation", label: "Investigation" },
  { id: "accounts", label: "Accounts and days" },
  { id: "listings", label: "Listings" },
  { id: "configuration", label: "Platform configuration" },
  { id: "lists", label: "Lists" },
  { id: "places", label: "Places and maps" },
  { id: "emergency", label: "Emergency switches and marketing" },
  { id: "search", label: "Search system" },
  { id: "support", label: "Support" },
  { id: "people", label: "Admin people and roles" },
  { id: "insights", label: "Reports, alerts and audit" },
  { id: "affiliates", label: "Affiliates" },
  { id: "csam", label: "CSAM" },
];

export const PERMISSION_BY_KEY: Record<PermissionKey, PermissionDefinition> = Object.fromEntries(
  PERMISSIONS.map((p) => [p.key, p]),
) as Record<PermissionKey, PermissionDefinition>;

/** Keys a custom role may hold (AP 2.3: never the CSAM key). */
export const CUSTOM_ROLE_PERMISSIONS = PERMISSIONS.filter((p) => !p.neverInCustomRole);
