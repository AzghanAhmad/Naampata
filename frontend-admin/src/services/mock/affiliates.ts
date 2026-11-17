import type { Affiliate, AffiliateReport, Payout, Referral, ReferralMark, ReferralState } from "@/types/affiliate";
import { accounts } from "./catalog";
import { settings } from "./settings";
import { daysAgo, hoursAgo } from "./helpers";

/** The current mock value of an AFFILIATE_ setting; empty string when it is not set (AFFILIATE_TAX_PERCENT at launch). */
export function affiliateSetting(key: string): string {
  return settings.find((s) => s.key === key)?.value ?? "";
}
export const affiliateNumber = (key: string): number => Number(affiliateSetting(key));

export function monthKey(offset = 0): string {
  const d = new Date();
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

let refSeq = 0;
function ref(accountIdx: number, state: ReferralState, o: Partial<Referral> = {}): Referral {
  refSeq += 1;
  const a = accounts[accountIdx % accounts.length];
  const paid = state === "Earned · waiting" || state === "Ready to pay" || state === "Paid";
  return {
    id: `rf-${refSeq}`,
    referredAccountId: a.id,
    referredAccountName: a.displayName,
    signedUpAt: daysAgo(60 + refSeq),
    state,
    marks: [],
    ...(paid ? { priceTier: "Pakistan price" as const, store: "Google" as const, amount: 500 } : {}),
    ...o,
  };
}
const mark = (...m: ReferralMark[]) => ({ marks: m });

function affiliate(n: number, code: string, accountIdx: number, o: Partial<Affiliate>): Affiliate {
  const a = accounts[accountIdx];
  return {
    id: `aff-${n}`,
    code,
    accountId: a.id,
    accountName: a.displayName,
    state: "Active",
    joinedAt: daysAgo(200),
    lastLinkActivityAt: daysAgo(5),
    phoneMasked: "+92 3•• ••• ••" + String(10 + n),
    cnicMasked: "•••••-•••••" + String(10 + n) + "-" + (n % 9),
    ibanMasked: "PK•• •••• •••• •••• •••• " + String(1000 + n * 37),
    holderName: a.displayName,
    strikes: [],
    reversals12m: 0,
    removedBusinesses12m: 0,
    earnedSales12m: 6,
    referrals: [],
    history: [{ id: `ah-${n}-0`, at: daysAgo(200), text: "Joined the programme" }],
    ...o,
  };
}

const month = monthKey();
const lastMonth = monthKey(-1);

export const affiliates: Affiliate[] = [
  affiliate(1, "k3m9x2q7ab", 3, {
    earnedSales12m: 12,
    referrals: [
      ref(11, "Signed up"),
      ref(12, "Expired", { signedUpAt: daysAgo(200) }),
      ref(13, "Earned · waiting", { payableAfter: daysAgo(-20), store: "Apple" }),
      ref(14, "Ready to pay", { payoutId: "po-1" }),
      ref(15, "Ready to pay", { payoutId: "po-1", priceTier: "Other price", amount: 1000 }),
      ref(16, "Ready to pay", { payoutId: "po-1", priceTier: "Other price", amount: 1000, ...mark("Paid within 10 minutes of sign-up") }),
      ref(17, "Ready to pay", { payoutId: "po-1", priceTier: "Other price", amount: 1000 }),
      ref(18, "Paid"),
      ref(19, "Not paid", { notPaidReason: "Payment refunded" }),
    ],
    history: [
      { id: "ah-1-1", at: daysAgo(40), text: "Payout sent" },
      { id: "ah-1-0", at: daysAgo(200), text: "Joined the programme" },
    ],
  }),
  affiliate(2, "p7d2w5n8ce", 4, {
    strikes: [
      { id: "st-1", at: daysAgo(120), kind: "Store reversal after Paid" },
      { id: "st-2", at: daysAgo(30), kind: "Business removed after Paid" },
    ],
    bankChangedAt: hoursAgo(50),
    reversals12m: 3,
    earnedSales12m: 14,
    referrals: [
      ref(20, "Ready to pay", { payoutId: "po-2" }),
      ref(21, "Ready to pay", { payoutId: "po-2", ...mark("Same phone as another referral") }),
      ref(22, "Ready to pay", { payoutId: "po-2", ...mark("Cluster of 3 or more") }),
      ref(23, "Ready to pay", { payoutId: "po-2", ...mark("Cluster of 3 or more") }),
      ref(24, "Not paid", { notPaidReason: "Business not genuine", stateBeforeMark: "Ready to pay", id: "rf-fake-1", amount: 500, priceTier: "Pakistan price", store: "Google" }),
      ref(25, "Paid"),
    ],
    history: [
      { id: "ah-2-3", at: hoursAgo(50), text: "Bank details changed" },
      { id: "ah-2-2", at: daysAgo(30), text: "Strike (second): a referred business was removed after payment" },
      { id: "ah-2-1", at: daysAgo(120), text: "Strike (first): store reversal after payment" },
      { id: "ah-2-0", at: daysAgo(200), text: "Joined the programme" },
    ],
  }),
  affiliate(3, "t4h8y1r6df", 5, {
    state: "Stopped",
    stopKind: "Policy breach",
    stoppedAt: daysAgo(10),
    strikes: [
      { id: "st-3", at: daysAgo(200), kind: "Store reversal after Paid" },
      { id: "st-4", at: daysAgo(150), kind: "Store reversal after Paid" },
      { id: "st-5", at: daysAgo(11), kind: "Business removed after Paid" },
    ],
    reversals12m: 4,
    removedBusinesses12m: 2,
    earnedSales12m: 8,
    referrals: [ref(26, "Earned · waiting", { payableAfter: daysAgo(-6) }), ref(27, "Ready to pay", { payoutId: "po-3" }), ref(28, "Ready to pay", { payoutId: "po-3" }), ref(29, "Ready to pay", { payoutId: "po-3" }), ref(30, "Ready to pay", { payoutId: "po-3" })],
    history: [
      { id: "ah-3-1", at: daysAgo(10), text: "Stopped: three strikes within 12 months" },
      { id: "ah-3-0", at: daysAgo(280), text: "Joined the programme" },
    ],
    joinedAt: daysAgo(280),
  }),
  affiliate(4, "j6v3b9m2gh", 6, {
    state: "Stopped",
    stopKind: "Joining condition",
    stoppedAt: daysAgo(5),
    referrals: [ref(31, "Ready to pay", { payoutId: "po-4" }), ref(32, "Signed up")],
    history: [
      { id: "ah-4-1", at: daysAgo(5), text: "Stopped (Joining condition): Under 18", adminName: "Jordan Reed" },
      { id: "ah-4-0", at: daysAgo(90), text: "Joined the programme" },
    ],
    joinedAt: daysAgo(90),
  }),
  affiliate(5, "c2n7z4k9jk", 7, {
    state: "Removed",
    stopKind: "Policy breach",
    stoppedAt: daysAgo(70),
    removedBusinesses12m: 1,
    referrals: [ref(33, "Not paid", { notPaidReason: "Affiliate removed" })],
    history: [
      { id: "ah-5-2", at: daysAgo(40), text: "Removed: no appeal within 30 days" },
      { id: "ah-5-1", at: daysAgo(70), text: "Stopped (Policy breach): paid advert used the NAAMPATA logo", adminName: "Emily Carter" },
      { id: "ah-5-0", at: daysAgo(300), text: "Joined the programme" },
    ],
    joinedAt: daysAgo(300),
  }),
  affiliate(6, "w9q1s5x3lm", 8, {
    state: "Left",
    referrals: [ref(34, "Paid"), ref(35, "Not paid", { notPaidReason: "Left the programme" })],
    history: [
      { id: "ah-6-1", at: daysAgo(100), text: "Left the programme" },
      { id: "ah-6-0", at: daysAgo(260), text: "Joined the programme" },
    ],
    joinedAt: daysAgo(260),
  }),
  // AF 5.1.1: unused for almost AFFILIATE_INACTIVE_DAYS; the daily job will close it as Left with nothing owed.
  affiliate(7, "r8f4g2t6no", 9, { lastLinkActivityAt: daysAgo(352), joinedAt: daysAgo(380), referrals: [ref(36, "Expired", { signedUpAt: daysAgo(360) })] }),
  // AF 8.3: many reversals before payout, so a Watch list row.
  affiliate(8, "y5b1c8v3pq", 10, {
    reversals12m: 11,
    removedBusinesses12m: 3,
    earnedSales12m: 18,
    referrals: [ref(37, "Ready to pay", { payoutId: "po-5" }), ref(38, "Not paid", { notPaidReason: "Payment refunded" })],
    history: [{ id: "ah-8-0", at: daysAgo(200), text: "Joined the programme" }],
  }),
  // AF 8.9: very first payout at or above AFFILIATE_BIG_PAYOUT_PKR.
  affiliate(9, "e3a6u9i2rs", 12, {
    earnedSales12m: 26,
    joinedAt: daysAgo(130),
    referrals: Array.from({ length: 26 }, (_, i) => ref(40 + i, "Ready to pay", { payoutId: "po-6", priceTier: "Other price", amount: 1000, ...(i === 0 ? mark("Big first payout") : {}) })),
    history: [{ id: "ah-9-0", at: daysAgo(130), text: "Joined the programme" }],
  }),
];

function payout(id: string, aff: string, state: Payout["state"], o: Partial<Payout> = {}): Payout {
  const a = affiliates.find((x) => x.id === aff)!;
  const refs = a.referrals.filter((r) => r.payoutId === id);
  return { id, affiliateId: aff, code: a.code, month, gross: refs.reduce((s, r) => s + (r.amount ?? 0), 0), tax: null, net: null, state, firstPayout: false, referralIds: refs.map((r) => r.id), ...o };
}

export const payouts: Payout[] = [
  payout("po-1", "aff-1", "Listed"),
  payout("po-2", "aff-2", "Held", { holdReason: "Bank details changed", heldUntil: daysAgo(-5) }),
  payout("po-3", "aff-3", "Held", { holdReason: "Affiliate stopped" }),
  payout("po-4", "aff-4", "Held", { holdReason: "Affiliate stopped", belowMinimumAllowed: false }),
  payout("po-5", "aff-8", "Held", { holdReason: "Bank rejected" }),
  payout("po-6", "aff-9", "Listed", { firstPayout: true }),
  // Last month's run: one Paid row, one Cancelled row.
  { id: "po-0a", affiliateId: "aff-1", code: "k3m9x2q7ab", month: lastMonth, gross: 2500, tax: 125, net: 2375, state: "Paid", firstPayout: false, referralIds: [], bankReference: "FT-48213307", paidAt: daysAgo(25) },
  { id: "po-0b", affiliateId: "aff-5", code: "c2n7z4k9jk", month: lastMonth, gross: 2000, tax: null, net: null, state: "Cancelled", firstPayout: false, referralIds: [] },
];

export const affiliateReports: AffiliateReport[] = [
  { id: "ar-1", affiliateId: "aff-2", code: "p7d2w5n8ce", category: "Quoted the commission as a reason to buy", details: "A business owner says this person told them they would get paid when the business subscribed, so it should subscribe today.", reportedAt: hoursAgo(30), state: "Open" },
  { id: "ar-2", affiliateId: "aff-8", code: "y5b1c8v3pq", category: "NAAMPATA name used in a domain, account name or product", details: "A social account called 'NAAMPATA Deals Official' shares this affiliate's link.", reportedAt: hoursAgo(80), state: "Open" },
  { id: "ar-3", affiliateId: "aff-1", code: "k3m9x2q7ab", category: "Dishonest, misleading or unlawful way to get sign-ups", details: "Reported for promising a guaranteed top spot in search to local bakeries.", reportedAt: daysAgo(6), state: "Dismissed" },
];

/** Event counters with no table of their own in the mock (AF 12.2 strip). */
export const summaryCounters = { appealsWon: 2, appealsLost: 1, fakeMarks: 3, removals: 1 };

export const daysUnused = (a: Affiliate) => Math.floor((Date.now() - new Date(a.lastLinkActivityAt).getTime()) / 86_400_000);
