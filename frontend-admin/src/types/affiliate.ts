export type AffiliateState = "Pending" | "Active" | "Stopped" | "Removed" | "Left";

/** AF 5.1.2: the kind changes only what happens to Ready money if the affiliate is later Removed. */
export type StopKind = "Policy breach" | "Joining condition";

export type ReferralState = "Signed up" | "Expired" | "Earned · waiting" | "Ready to pay" | "Paid" | "Not paid";

/** AF 8.7: the only reason words an affiliate ever sees. */
export type NotPaidReason =
  | "Payment refunded"
  | "Business not genuine"
  | "Same person"
  | "Business account deleted"
  | "Business removed by NAAMPATA"
  | "Left the programme"
  | "Programme ended"
  | "Affiliate removed";

/** AF 8.5 suspicion marks plus the cap (AF 6.3.2) and big-first-payout (AF 8.9) marks. A mark is a signal, never proof. */
export type ReferralMark = "Same phone as another referral" | "Cluster of 3 or more" | "Paid within 10 minutes of sign-up" | "Capped at store amount" | "Big first payout";

export interface Referral {
  id: string;
  /** Admins see the referred account; the affiliate never sees the business (AF 2.4). */
  referredAccountId: string;
  referredAccountName: string;
  signedUpAt: string;
  state: ReferralState;
  notPaidReason?: NotPaidReason;
  /** AF 5.2.1: where a cleared mark or a won appeal puts the referral back. */
  stateBeforeMark?: ReferralState;
  /** AF 10.2 / AF10: filled only once the business has paid. */
  priceTier?: "Pakistan price" | "Other price";
  store?: "Apple" | "Google";
  amount?: number;
  payableAfter?: string;
  marks: ReferralMark[];
  payoutId?: string;
}

export interface Strike {
  id: string;
  at: string;
  kind: "Store reversal after Paid" | "Business removed after Paid";
}

export interface AffiliateHistoryRow {
  id: string;
  at: string;
  text: string;
  adminName?: string;
}

export interface Affiliate {
  id: string;
  code: string;
  accountId: string;
  accountName: string;
  state: AffiliateState;
  stopKind?: StopKind;
  stoppedAt?: string;
  joinedAt: string;
  lastLinkActivityAt: string;
  phoneMasked: string;
  cnicMasked: string;
  ibanMasked: string;
  holderName: string;
  bankChangedAt?: string;
  strikes: Strike[];
  /** AF 8.3 watch-list numbers, last 12 months. */
  reversals12m: number;
  removedBusinesses12m: number;
  earnedSales12m: number;
  referrals: Referral[];
  history: AffiliateHistoryRow[];
}

export interface AffiliateRow {
  id: string;
  code: string;
  accountName: string;
  state: AffiliateState;
  stopKind?: StopKind;
  joinedAt: string;
  referrals: number;
  earned: number;
  paid: number;
  strikes12m: number;
}

export type PayoutState = "Listed" | "Held" | "Paid" | "Cancelled";
export type PayoutHoldReason = "Admin hold" | "Bank rejected" | "Bank details changed" | "Affiliate stopped";

export interface Payout {
  id: string;
  affiliateId: string;
  code: string;
  /** YYYY-MM */
  month: string;
  gross: number;
  /** Null until the tax rate is set and the row is marked Paid (AF 7.5: tax is taken at payment time). */
  tax: number | null;
  net: number | null;
  state: PayoutState;
  holdReason?: PayoutHoldReason;
  heldUntil?: string;
  firstPayout: boolean;
  referralIds: string[];
  bankReference?: string;
  paidAt?: string;
  /** Rows of Ready money after Left, Close or a Joining-condition Removal go out whatever the amount (AF 5.4.1). */
  belowMinimumAllowed?: boolean;
  /** Referrals in this row carrying a suspicion mark (AF 8.5); filled when the list is read. */
  marked?: number;
}

export interface PayoutDetail extends Payout {
  holderName: string;
  ibanMasked: string;
  referrals: Referral[];
}

export type ReportCategory =
  | "Paid advert using the NAAMPATA name or logo"
  | "Promised a ranking, badge or result"
  | "Quoted the commission as a reason to buy"
  | "Dishonest, misleading or unlawful way to get sign-ups"
  | "Untrue information given when joining"
  | "NAAMPATA name used in a domain, account name or product"
  | "Broke the law of a place where the link is shared"
  | "Took money from a business, bought for it, or asked for a password or code";

/** AF 6.8: judged by an admin only on a report or a pattern, never automatically. */
export interface AffiliateReport {
  id: string;
  affiliateId: string;
  code: string;
  category: ReportCategory;
  details: string;
  reportedAt: string;
  state: "Open" | "Dismissed" | "Led to Stop";
}

export interface AffiliateSummary {
  activeAffiliates: number;
  newAffiliates: number;
  referredSignups: number;
  referredFirstPayments: number;
  strikes: number;
  fakeMarks: number;
  removals: number;
  appealsWon: number;
  appealsLost: number;
  /** AP 12.1.1: Super Admin only. Null when the viewer lacks the money-report key. */
  money: { commissionEarned: number; paidGross: number; paidTax: number; paidNet: number; reversalsBeforePayout: number } | null;
}

export interface AffiliateAppealContext {
  affiliateId: string;
  code: string;
  kind: "Stop" | "Fake mark";
  /** For a fake mark, the referral it is about. */
  referralId?: string;
  referralLines: string[];
  strikeLines: string[];
}

export interface WatchRow {
  affiliateId: string;
  code: string;
  reversals12m: number;
  removedBusinesses12m: number;
  earnedSales12m: number;
  why: string;
}

export interface AffiliateFilters {
  q?: string;
  state?: AffiliateState;
}

export type AffiliateAction =
  | { kind: "stop"; stopKind: StopKind }
  | { kind: "close" }
  | { kind: "restart" }
  | { kind: "approve" };
