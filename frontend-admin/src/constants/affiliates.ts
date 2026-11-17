import type { NotPaidReason, StopKind } from "@/types/affiliate";

/** AF 8.7: the only reason words the affiliate sees. */
export const NOT_PAID_REASONS: readonly NotPaidReason[] = [
  "Payment refunded",
  "Business not genuine",
  "Same person",
  "Business account deleted",
  "Business removed by NAAMPATA",
  "Left the programme",
  "Programme ended",
  "Affiliate removed",
];

export const STOP_KINDS: { value: StopKind; label: string; help: string }[] = [
  { value: "Policy breach", label: "Policy breach", help: "Broke the policy terms, gave untrue information, or the link is misused. If later Removed, all unpaid money is cancelled." },
  { value: "Joining condition", label: "Joining condition", help: "No longer meets the joining rules (for example under 18, or the country left the list), or a law or an app store requires the stop. If later Removed, money already Ready to pay is still sent." },
];

// TODO(spec): AF 11.1 requires a typed reason on every action but gives no fixed lists; these launch lists are placeholders.
export const AFFILIATE_REASONS = {
  stop: ["Policy breach reported", "Untrue information when joining", "Link is being misused", "Under 18", "A law or app store requires it", "Country no longer allowed"],
  close: ["Closed at NAAMPATA's discretion", "Person asked for it", "Record no longer needed"],
  restart: ["Stop was a mistake", "Issue resolved"],
  markFake: ["Fake or throw-away business", "Refund pattern", "Same person behind several accounts"],
  clearMark: ["Mark was wrong", "Checked and genuine"],
  pay: ["Checked and genuine"],
  hold30: ["Need more time to check", "Waiting for the affiliate's details"],
  holdPayout: ["Checking a referral", "Checking the affiliate's details", "Bank rejected"],
  release: ["Bank's own failure, details confirmed", "Checked and clear"],
  markPaid: ["Bank transfer sent"],
  editReference: ["Typo in the reference"],
  dismissReport: ["Not a breach", "No evidence"],
  reveal: ["Verifying the bank details", "Quarterly tax statement"],
  csv: ["Building the bank bulk-payment file"],
} as const;

export interface AffiliateNotice {
  /** Short paraphrase of what the affiliate is told (AF 10); the real wording lives in the editable templates. */
  summary: string;
  push: boolean;
  inApp: boolean;
  email: boolean;
}

/** Who is told, and how, for each admin action (AF 10). Used on dialogs so the admin knows what will be sent. */
export const AFFILIATE_NOTICES = {
  stop: { summary: "Link has stopped, unpaid money is held, with the reason and an Appeal button.", push: false, inApp: true, email: true },
  close: { summary: "Record closed; ready money is still sent; they may join again.", push: false, inApp: true, email: true },
  restart: { summary: "Back in the programme (a new link if they were Removed).", push: false, inApp: true, email: true },
  markFake: { summary: "A referral will not be paid (business not genuine), with an Appeal button.", push: false, inApp: true, email: true },
  clearMark: { summary: "The referral counts again.", push: false, inApp: true, email: false },
  holdPayout: { summary: "Payout is on hold, with the reason line.", push: true, inApp: true, email: true },
  markPaid: { summary: "Payout sent: amount, tax deducted, last four digits of the account.", push: false, inApp: true, email: true },
  appealDecided: { summary: "Appeal result, in plain words.", push: false, inApp: true, email: true },
} satisfies Record<string, AffiliateNotice>;

export function noticeChannels(n: AffiliateNotice): string {
  return [n.push && "push", n.inApp && "in-app", n.email && "email"].filter(Boolean).join(" + ");
}

export const PAYOUT_NOT_SET_MESSAGE = "Set the tax rate first (AF 7.5)";
/** AF 13: a bank reference can be corrected by a Super Admin for 24 hours only. */
export const BANK_REFERENCE_EDIT_HOURS = 24;
/** AF 8.3: watch-list threshold, a fixed value (AF 6.5). */
export const WATCH_MIN_REVERSALS = 10;
