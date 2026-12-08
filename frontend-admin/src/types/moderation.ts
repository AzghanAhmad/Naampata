import type { AffiliateAppealContext } from "./affiliate";

export type Feature = "offer" | "event" | "auction" | "request" | "opportunity" | "review" | "chat" | "listing";

export type Threshold = "A" | "B";

/** Every action an admin may take on a queue card (AP 4.4). */
export type ModerationAction =
  | "clear"
  | "remove"
  | "restore"
  | "record_violation"
  | "remove_reply"
  | "escalate_csam"
  | "uphold"
  | "overturn"
  | "confirm_ban"
  | "reject_ban"
  | "release"
  | "refuse"
  | "dead_link_remove"
  | "leave_hidden"
  | "csam_confirm"
  | "csam_clear"
  | "complainant_court"
  | "approve_post"
  | "decline_post";

export type QueueName = "review" | "appeals" | "held" | "bans" | "csam" | "dead_links" | "rule_hidden";

export interface LabeledValue {
  label: string;
  value: string;
}

export interface ReportEntry {
  id: string;
  reason: string;
  weight: number;
  reporterTrust: number;
  reportedAt: string;
  fromPhoto?: boolean;
}

export interface CopyrightComplaint {
  name: string;
  email: string;
  link: string;
  whatCopiedAndWhy: string;
  /** PRD-02 4.8.1: the required good-faith tick-box, with the date it was ticked. */
  goodFaithTickedAt: string;
  /** AP 4.14: filed by a Super Admin for a notice that arrived by email or post (no email code was sent). */
  filedFromNotice?: boolean;
}

export type ContentVisibility = "visible" | "emergency_hidden" | "rule_hidden" | "removed" | "pending";

/** OF/EV/BO 11.4 card extras: one block shared by Offers, Events, Opportunities and Requests. */
export interface QueueCardMeta {
  business?: { name: string; href: string };
  thumbnailAlt?: string;
  reach?: string;
  daysLeft?: number;
  /** Safety Gate result (OF 11.4). */
  safetyGate?: string;
  /** BO 11.4: when the poster ticked the legal confirmation. */
  legalConfirmedAt?: string;
}

/** CH 11.1: the reported chat as the card shows it. */
export interface ChatCardContext {
  /** Last CHAT_REPORT_CONTEXT messages, oldest first. */
  messages: { from: string; text: string; at: string }[];
  parties: { name: string; accountAgeDays: number; trustScore: number; plan: string; priorReports: number }[];
  reporterReportCount: number;
}

/** RV 11.1: every version, photos, reporter history and fired fraud signals. */
export interface ReviewCardContext {
  versions: { version: number; rating: number; text: string; at: string; reported?: boolean }[];
  photos: string[];
  listingOrItem: string;
  reporterReportCount: number;
  fraudSignals: string[];
}

/** What the API says about the report behind a queue card. */
export interface ReportMeta {
  status: string;
  assignedTo: string | null;
  reporter: string | null;
  note: string | null;
  targetStatus: string | null;
}

/** A business post that its owner sent in and that waits for an admin decision. */
export interface PostMeta {
  kindLabel: string;
  businessName: string;
  ownerName: string;
  status: string;
  /** Set when an automatic check held the post (shown as "Held by automatic check"). Empty: it waits for approval. */
  heldReason?: string | null;
}

export interface ReviewQueueItem {
  id: string;
  feature: Feature;
  title: string;
  /** The threshold the item's open reports reached (A or B); null when below A. */
  threshold: Threshold | null;
  countryCode: string;
  city: string;
  accountId: string;
  accountName: string;
  accountAgeDays: number;
  trustScore: number;
  priorViolations: number;
  reports: ReportEntry[];
  enteredAt: string;
  visibility: ContentVisibility;
  paidDaysPausedSince?: string;
  /** Reporter trust score (API cards). */
  reporterTrust?: number | null;
  /** Open reports on the item (API cards). */
  openReports?: number;
  /** True when the API worked out the owner account facts (age, trust, violations) for this card. */
  hasAccountFacts?: boolean;
  /** Present when a report came from a photo; shown first on the card. */
  reportedPhoto?: { alt: string; tone: string };
  fields: LabeledValue[];
  card?: QueueCardMeta;
  chatContext?: ChatCardContext;
  reviewContext?: ReviewCardContext;
  /** RQ 11.2: reported Request the poster already closed or deleted (Rule 3.9.2). */
  lowPriority?: boolean;
  copyright?: CopyrightComplaint;
  /** Set for cards that come from the API: the report itself (the owner block is hidden when accountId is empty). */
  report?: ReportMeta;
  /** Set for a post (offer, event, auction, opportunity) waiting for approval: its decisions are Approve and Decline. */
  post?: PostMeta;
  targetHref: string;
}

/** One page of the review queue. */
export interface ReviewQueuePage {
  items: ReviewQueueItem[];
  total: number;
  page: number;
  totalPages: number;
}

/** Rulebook 3.10.9: what a copyright appeal adds. The system emails the appeal to the complainant the moment it is sent. */
export interface CopyrightAppeal {
  postalAddress: string;
  phone: string;
  /** The required good-faith tick-box was ticked. */
  tickBoxAccepted: boolean;
  /** The hold counts weekdays from the day the appeal was received, not from any admin action (R27). */
  receivedAt: string;
  emailedToComplainantAt: string;
  complainantEmail: string;
  /** From COPYRIGHT_RESTORE_HOLD_DAYS when the card is read. */
  holdWeekdays: number;
  wentToCourt?: { at: string; reason: string; by: string };
}

export interface AppealItem {
  id: string;
  feature: Feature;
  title: string;
  snapshot: LabeledValue[];
  appealText: string;
  filedAt: string;
  accountId: string;
  accountName: string;
  originalAction: ModerationAction;
  originalReason: string;
  originalAdminId: string;
  originalAdminName: string;
  decidedAt: string;
  /** Rulebook 3.10.3: one moderator only, and they made the original decision. */
  soloOperatorCase: boolean;
  purchaseBlock?: { reversals: { date: string; store: "Apple" | "Google"; product: string }[] };
  copyright?: CopyrightAppeal;
  /** AF 11.4: an affiliate appeal, decided only by an Affiliate Manager or Super Admin (Rulebook 14.6.1). */
  affiliate?: AffiliateAppealContext;
  /** Evidence links the appellant added (API appeals). */
  evidence?: { id: string; url: string; note?: string | null }[];
  /** Where the appeal stands: Submitted, Under review. */
  status?: string;
  targetHref: string;
}

export type HeldKind = "outage" | "held" | "profile_change" | "held_deletion";

export interface HeldItem {
  id: string;
  kind: HeldKind;
  feature: Feature;
  title: string;
  holdReason: string;
  heldSince: string;
  accountId: string;
  accountName: string;
  daysOnItem: number;
  targetHref: string;
}

export interface BanConfirmation {
  id: string;
  accountId: string;
  accountName: string;
  itemTitle: string;
  matchReason: string;
  suspendedAt: string;
  deadlineAt: string;
  /** Rulebook 3.11.5: unconfirmed at 72 hours, the suspension lifted by itself; the content stays blocked. */
  autoLiftedAt?: string;
  targetHref: string;
}

export interface CsamFlag {
  id: string;
  flaggedAt: string;
  provider: string;
  matchScore: number;
  accountId: string;
}

export interface DeadLinkItem {
  id: string;
  feature: Feature;
  itemTitle: string;
  url: string;
  brokenSince: string;
  unsafe: boolean;
  accountId: string;
  targetHref: string;
}

export interface RuleHiddenItem {
  id: string;
  feature: Feature;
  itemTitle: string;
  matchedEntry: string;
  listName: string;
  hiddenAt: string;
  accountId: string;
  targetHref: string;
}

export interface WatchEntry {
  id: string;
  pattern: string;
  source: string;
  detectedAt: string;
  targetLabel: string;
  targetHref: string;
}

export interface ReviewFilters {
  feature?: Feature;
  threshold?: Threshold;
  country?: string;
  /** API queue: which report status to list (default OPEN) and which page. */
  status?: "OPEN" | "UNDER_REVIEW" | "ESCALATED";
  page?: number;
}

export interface DecisionInput {
  queue: QueueName;
  itemId: string;
  action: ModerationAction;
  reason: string;
  note?: string;
}

export interface QueueCounts {
  review: number;
  appeals: number;
  held: number;
  bans: number;
  csam: number;
  deadLinks: number;
  ruleHidden: number;
  watch: number;
}
