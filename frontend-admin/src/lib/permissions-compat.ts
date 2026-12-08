import type { BackendPermissionKey, LegacyPermissionKey, PermissionKey } from "@/types/permission";

/**
 * TRANSITION ONLY. The API issues the real keys (user.read, report.resolve ...). Screens written for the mock-first design
 * still ask for the old keys (VIEW_REVIEW_QUEUE ...). A legacy key counts as held when the admin holds ANY of the real keys
 * listed for it, so those screens keep working until they are gated with the real keys. Delete this file, and
 * LEGACY_PERMISSION_KEYS, when no screen uses a legacy key any more.
 */
const LEGACY_FROM_REAL: Partial<Record<LegacyPermissionKey, readonly BackendPermissionKey[]>> = {
  VIEW_REVIEW_QUEUE: ["review.read", "report.read", "appeal.read"],
  DECIDE_REVIEW: ["review.moderate", "report.resolve"],
  DECIDE_HELD: ["review.moderate", "report.resolve"],
  DECIDE_PROFILE_CHANGE: ["business.approve", "business.reject"],
  DECIDE_TIER1_BAN: ["user.suspend"],
  DECIDE_APPEAL: ["appeal.review"],
  INVESTIGATE: ["user.read", "business.read", "listing.read"],
  SUSPEND_ACCOUNT: ["user.suspend", "user.activate"],
  SUSPEND_LISTING: ["listing.moderate"],
  MANAGE_SUPPORT: ["support.read", "support.reply", "support.manage"],
  OPEN_ACCOUNT_FROM_TICKET: ["user.read"],
  MANAGE_PLACES: ["places.manage"],
  MANAGE_MARKETING_EMAIL: ["marketing.manage"],
  VIEW_REPORTS: ["analytics.read"],
  VIEW_MONEY_REPORTS: ["settings.manage"],
  DOWNLOAD_REPORTS: ["analytics.read"],
  EXPORT_AUDIT: ["audit.export"],
  VIEW_AUDIT_LOG: ["audit.read"],
  ACK_ALERTS: ["alerts.acknowledge"],
  OPEN_FOLLOWER_LISTS: ["business.read"],
  MANAGE_LANGUAGES: ["settings.manage"],
  MANAGE_PRODUCT_SUGGESTIONS: ["settings.manage"],
  VIEW_CSAM: ["csam.review"],
  VIEW_CSAM_COUNT: ["csam.review"],
  VIEW_AFFILIATES: ["affiliate.read"],
  MANAGE_AFFILIATE_STATE: ["affiliate.manage"],
  MARK_PAYOUT_PAID: ["affiliate.payout"],
  HOLD_AFFILIATE_PAYOUT: ["affiliate.payout"],
};

export function withLegacyKeys(real: readonly PermissionKey[]): PermissionKey[] {
  const held = new Set<PermissionKey>(real);
  for (const [legacy, from] of Object.entries(LEGACY_FROM_REAL) as [LegacyPermissionKey, readonly BackendPermissionKey[]][]) {
    if (from.some((k) => held.has(k))) held.add(legacy);
  }
  return [...held];
}
