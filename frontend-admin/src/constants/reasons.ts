import type { ModerationAction } from "@/types/moderation";
import type { AccountActionKind } from "@/types/account";
import type { ListingActionKind } from "@/types/listing";

const REMOVE_REASONS = [
  "Fake or misleading",
  "Spam",
  "Scam",
  "Inappropriate",
  "Stolen photo or text (copyright)",
  "Banned or regulated content",
  "Dead or unsafe link",
  "Other rule broken",
] as const;

const HELD_REASONS = ["Check passed", "Check failed", "Outage over"] as const;
const APPEAL_REASONS = ["Original decision correct", "Original decision wrong", "New facts"] as const;
const BAN_REASONS = ["Confirmed criminal content", "False match"] as const;

/**
 * Launch reason lists from the AP 4.4 table. Super Admin may edit them later (ADMIN_REASON_LISTS).
 */
export const ACTION_REASONS: Record<ModerationAction, readonly string[]> = {
  clear: ["Report was false", "Content is allowed", "Duplicate report"],
  remove: REMOVE_REASONS,
  restore: ["Hidden by mistake", "Provider error", "Appeal won"],
  record_violation: REMOVE_REASONS,
  remove_reply: REMOVE_REASONS,
  // TODO(spec): AP 4.4 gives no reason list for "Escalate to CSAM"; the Remove list is used as a placeholder.
  escalate_csam: REMOVE_REASONS,
  uphold: APPEAL_REASONS,
  overturn: APPEAL_REASONS,
  confirm_ban: BAN_REASONS,
  reject_ban: BAN_REASONS,
  release: HELD_REASONS,
  refuse: HELD_REASONS,
  // TODO(spec): Dead Links "Remove" / "Leave hidden" have no listed reasons; reuse Remove reasons / Clear reasons.
  dead_link_remove: REMOVE_REASONS,
  leave_hidden: ["Report was false", "Content is allowed", "Duplicate report"],
  // TODO(spec): CSAM Confirm/Clear reasons are not listed in AP 4.4; Tier-1 reasons used.
  csam_confirm: BAN_REASONS,
  csam_clear: BAN_REASONS,
  // Launch reasons from the AP 4.4 row for this mark.
  complainant_court: ["Court action filed", "Court order received"],
  approve_post: ["Passed the check"],
  decline_post: ["Misleading or unclear", "Photo or wording not allowed", "Wrong place or scope", "Missing information", "Other"],
};

export const ACTION_LABELS: Record<ModerationAction, string> = {
  clear: "Clear",
  remove: "Remove",
  restore: "Restore",
  record_violation: "Record violation",
  remove_reply: "Remove reply",
  escalate_csam: "Escalate to CSAM",
  uphold: "Uphold",
  overturn: "Overturn",
  confirm_ban: "Confirm ban",
  reject_ban: "Reject ban",
  release: "Release",
  refuse: "Refuse",
  dead_link_remove: "Remove",
  leave_hidden: "Leave hidden",
  csam_confirm: "Confirm",
  csam_clear: "Clear",
  complainant_court: "Complainant went to court",
  approve_post: "Approve",
  decline_post: "Decline",
};

export const ACTION_EFFECTS: Record<ModerationAction, string> = {
  clear: "Item stays or returns visible. Report closed. Nothing on the owner's record. A false report lowers the reporter's weight.",
  remove: "Item removed. The system counts the violation and applies the correct rung. Owner notified; appealable.",
  restore: "Emergency-hidden item returns; paid days resume.",
  record_violation: "Records that a violation happened without removing content. The system applies the rung.",
  remove_reply: "Removes the reply only; the review stays. The system applies the rung to the listing (RV 11.2).",
  escalate_csam: "Marks the report Escalated and opens a case in the CSAM queue. The item itself is not changed.",
  uphold: "The original decision stands. This second decision is final.",
  overturn: "Restores content if still in life and clears the block from the record. Days consumed while hidden are added back.",
  confirm_ban: "Makes the permanent ban final.",
  reject_ban: "Lifts the suspension; content stays blocked. Days consumed while suspended are added back.",
  release: "Releases the held item.",
  refuse: "Sends the item back to Pending with the exact reason and an Appeal button. Owner notified.",
  dead_link_remove: "Ends the item. Records a violation only when the link is unsafe.",
  leave_hidden: "Changes nothing. The item stays hidden.",
  csam_confirm: "Files the legal report, permanent-bans the account and keeps evidence under legal hold.",
  csam_clear: "False match: content returns to the normal review queue; the account suspension lifts at once.",
  complainant_court: "Marks that the complainant told us they went to court. A won appeal then does not restore the content; it stays removed. The appeal stays open for its own decision.",
  approve_post: "Approves the post. It becomes public once it also has paid days. The owner is notified.",
  decline_post: "Sends the post back to the owner as a draft with your reason. The owner is notified.",
};

/** AP 4.6: hand suspension asks only for a reason from the fixed list, including "Under 18". */
export const ACCOUNT_ACTION_REASONS: Record<AccountActionKind, readonly string[]> = {
  // TODO(spec): only "Under 18" is named in AP 4.6; the other suspension reasons reuse the Remove list.
  suspend: ["Under 18", ...REMOVE_REASONS],
  unsuspend: ["Suspended by mistake", "Issue resolved", "Appeal won"],
  restrict_requests: ["Spam", "Scam", "Inappropriate", "Other rule broken"],
  lift_requests_restriction: ["Restricted by mistake", "Issue resolved"],
  lift_purchase_block: ["Store reversal was an error", "Issue resolved"],
  end_sessions: ["Lost or stolen device", "Account security concern", "Owner asked"],
  // TODO(spec): AL 6.4 names the action but no reason list; one launch reason.
  confirm_under_18: ["Under 18 confirmed"],
};

export const ACCOUNT_ACTION_LABELS: Record<AccountActionKind, string> = {
  suspend: "Suspend account",
  unsuspend: "Unsuspend account",
  restrict_requests: "Apply Requests restriction",
  lift_requests_restriction: "Lift Requests restriction",
  lift_purchase_block: "Lift purchase block",
  end_sessions: "End all sessions",
  confirm_under_18: "Confirm under 18",
};

export const LISTING_ACTION_REASONS: Record<ListingActionKind, readonly string[]> = {
  suspend: REMOVE_REASONS,
  restore: ["Hidden by mistake", "Issue resolved", "Appeal won"],
  suspend_duplicate: ["Duplicate"],
  // TODO(spec): ML 11.2 / S 11.3.4 reasons for pin move and category correction are not listed in AP.
  move_pin: ["Pin in the wrong place", "Owner asked"],
  correct_category: ["Wrong category", "Owner asked"],
  // The API takes free text for these; the pickers keep the answers consistent.
  approve: ["Business details checked"],
  reject: ["Not a real business", "Missing or unclear details", "Duplicate business", "Inappropriate content", "Other rule broken"],
};

export const LISTING_ACTION_LABELS: Record<ListingActionKind, string> = {
  suspend: "Suspend listing",
  restore: "Restore listing",
  suspend_duplicate: "Suspend as duplicate",
  move_pin: "Move map pin",
  correct_category: "Correct category",
  approve: "Approve business",
  reject: "Reject business",
};

// TODO(spec): AP 4.8 / Rulebook 2.5.10 require a reason for a days correction but give no list; placeholders.
export const DAYS_REASONS = ["Correcting an error", "Store purchase not applied", "Days counted twice"] as const;

// CH 11.4: exactly three reasons, picked before the chat opens.
export const CHAT_OPEN_REASONS = ["A report on that chat", "A legal request", "A safety check on a named account or listing"] as const;

/** The text the API stores (3 to 500 characters): the chosen reason, then the optional note. */
export const joinReason = (reason: string, note?: string): string => [reason, note?.trim()].filter(Boolean).join(": ").slice(0, 500);

// Client point 29: every admin change below carries a reason that the API stores in the audit row.
// TODO(spec): no list is given in AP 4.4 for these; placeholders that a Super Admin can edit later.
export const ADMIN_PEOPLE_REASONS = {
  add: ["New team member", "Replacing a leaver", "Extra cover needed"],
  reinvite: ["Invite expired", "Email not received", "Sent to a new address"],
  change_roles: ["Job change", "Access no longer needed", "Extra access needed", "Role set up wrongly"],
  suspend: ["Security concern", "On leave", "Under review", "Left the team"],
  unsuspend: ["Back from leave", "Review finished", "Suspended by mistake"],
  remove: ["Left the team", "Access no longer needed", "Created by mistake"],
  force_password_reset: ["Password may be exposed", "Routine security check", "Device lost or stolen"],
  reset_2fa: ["Lost phone, identity checked by voice", "New phone, identity checked by voice"],
} as const;

export const ROLE_REASONS = {
  create: ["New duty to cover", "Split from a wider role"],
  update: ["Renamed for clarity", "Description corrected"],
  permissions: ["New duty", "Duty ended", "Too much access", "Too little access"],
  retire: ["No longer needed", "Replaced by another role", "Created by mistake"],
} as const;

/** One stable list for saving an existing role (the dialog resets when the array identity changes). */
export const ROLE_EDIT_REASONS = [...ROLE_REASONS.update, ...ROLE_REASONS.permissions] as const;

export const CATALOGUE_REASONS = {
  add: ["New entry needed", "Requested by support", "Gap found in the list"],
  rename: ["Spelling corrected", "Clearer name", "Requested by support"],
  remove: ["No longer valid", "Added by mistake", "Replaced by another entry"],
} as const;

export const STORE_PRICE_REASONS = {
  save: ["Copied from the store", "Store price changed", "New country launched"],
  remove: ["Country no longer sold", "Entered by mistake"],
} as const;

export const LEGAL_PUBLISH_REASONS = ["Material change to the terms", "Wording corrected", "Required by law", "Regular review"] as const;
export const EMERGENCY_REASONS = {
  pause: ["Abuse in progress", "Provider outage", "Legal request", "Investigating an incident"],
  restart: ["Issue resolved", "Paused by mistake", "Provider back up"],
} as const;
export const RATE_OVERRIDE_REASONS = { end: ["Override no longer needed", "Set by mistake", "Issue resolved"] } as const;
export const MAP_KEY_REASONS = ["Restriction set in the provider console", "Restriction tightened", "Key rotated"] as const;

export const NOTE_MAX = 500;
export const APPEAL_TEXT_MAX = 1000;
export const APPEAL_TARGET_DAYS = 7;
export const TIER1_CONFIRM_HOURS = 72;
export const RULE_HIDDEN_TARGET_HOURS = 48;
export const TICKET_REPLY_MAX = 5000;
/** AP 4.14: Answered tickets close by themselves after this much silence (SUPPORT_AUTO_CLOSE_DAYS). */
export const SUPPORT_AUTO_CLOSE_DAYS = 14;
