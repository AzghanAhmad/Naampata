import { PERMISSION_KEYS, type PermissionKey } from "@/types/permission";
import type { BuiltInRoleId } from "@/types/role";

interface BuiltInRoleDefinition {
  id: BuiltInRoleId;
  name: string;
  description: string;
  permissions: readonly PermissionKey[];
}

/** AP 2.2 / Rulebook 14.6 / Safety Plan Section 4. Built-in keyrings; not editable (AP 4.12). */
export const BUILT_IN_ROLES: readonly BuiltInRoleDefinition[] = [
  {
    id: "super_admin",
    name: "Super Admin",
    description: "Every permission except viewing CSAM content (Rulebook 14.7).",
    permissions: PERMISSION_KEYS.filter((k) => k !== "VIEW_CSAM"),
  },
  {
    id: "content_moderator",
    name: "Content Moderator",
    description: "All human-review points except CSAM: queues, appeals, restore/remove, Tier-1 confirmation, held items, investigation.",
    permissions: [
      "VIEW_REVIEW_QUEUE",
      "DECIDE_REVIEW",
      "RECORD_VIOLATION",
      "ESCALATE_CSAM",
      "DECIDE_HELD",
      "DECIDE_PROFILE_CHANGE",
      "DECIDE_TIER1_BAN",
      "DECIDE_APPEAL",
      "INVESTIGATE",
      "MARK_COMPLAINANT_COURT",
      "OPEN_FOLLOWER_LISTS",
      "SUSPEND_LISTING",
      "SUSPEND_DUPLICATE_LISTING",
      "VIEW_AUDIT_LOG",
      "VIEW_REPORTS",
      "ACK_ALERTS",
    ],
  },
  {
    id: "list_manager",
    name: "List Manager",
    description: "Word lists, blocklists, synonyms, product suggestions, business languages, photo exceptions and place data.",
    permissions: ["MANAGE_LISTS", "MANAGE_PRODUCT_SUGGESTIONS", "MANAGE_LANGUAGES", "MANAGE_PHOTO_EXCEPTIONS", "VIEW_DIGEST", "MANAGE_PLACES"],
  },
  {
    id: "csam_reviewer",
    name: "CSAM Reviewer",
    description: "The CSAM queue only: view flag, confirm, file the legal report. Sees no other screen.",
    permissions: ["VIEW_CSAM", "VIEW_CSAM_COUNT"],
  },
  {
    id: "support_agent",
    name: "Support Agent",
    description: "Support inbox, and a read-only account view opened from a ticket.",
    permissions: ["MANAGE_SUPPORT", "OPEN_ACCOUNT_FROM_TICKET"],
  },
  {
    id: "affiliate_manager",
    name: "Affiliate Manager",
    description: "Affiliate screens with CNIC and IBAN masked; mark fake, hold or release, stop, close or restart; decide affiliate appeals. Never the full CNIC/IBAN, CSV, Mark Paid or settings.",
    permissions: ["VIEW_AFFILIATES", "MARK_REFERRAL_FAKE", "HOLD_AFFILIATE_PAYOUT", "MANAGE_AFFILIATE_STATE", "DECIDE_AFFILIATE_APPEAL"],
  },
];

export const BUILT_IN_ROLE_IDS = BUILT_IN_ROLES.map((r) => r.id);

/** AP 6.3 limits. */
export const ADMIN_SUPER_MAX = 3;
export const ADMIN_ROLES_MAX = 20;
export const ROLE_NAME_MAX = 40;
