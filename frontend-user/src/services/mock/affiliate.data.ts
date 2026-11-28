import type { AffiliateProfile, Payout, Referral } from "@/types/affiliate";

/** Mock-only triggers for the join and bank-change forms. */
export const affiliateTriggers = {
  wrongCode: "000000",
  usedPhone: "3001234567",
  usedCnic: "4210112345671",
  usedIban: "PK36SCBL0000001123456702",
};

export type AffiliateDemo = "new" | "active" | "stopped" | "removed" | "left";
export const AFFILIATE_DEMOS: AffiliateDemo[] = ["new", "active", "stopped", "removed", "left"];

const DAY = 86_400_000;
const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString();
const ahead = (d: number) => new Date(Date.now() + d * DAY).toISOString();

const base: AffiliateProfile = {
  state: "ACTIVE",
  code: "k7m2q9x4ab",
  link: "https://naampata.com/r/k7m2q9x4ab",
  phone: "+923331234567",
  cnic: "3520212345671",
  iban: "PK93MEZN0000001234567890",
  accountHolder: "Michael Brown",
  joinedAt: ago(200),
  totals: { signedUp: 9, waiting: 1000, ready: 1500, paid: 2500 },
  strikes: 1,
};

export function demoProfile(demo: AffiliateDemo): AffiliateProfile | null {
  switch (demo) {
    case "new":
      return null;
    case "active":
      return { ...base };
    case "stopped":
      return { ...base, state: "STOPPED", strikes: 3, stop: { kind: "POLICY_BREACH", auto: true, at: ago(3), appealUntil: ahead(27), appealed: false } };
    case "removed":
      return { ...base, state: "REMOVED", strikes: 3, totals: { ...base.totals, waiting: 0, ready: 0 }, stop: { kind: "JOINING_CONDITION", auto: false, at: ago(40), appealUntil: ago(10), appealed: false } };
    case "left":
      return { ...base, state: "LEFT", left: { how: "SELF", at: ago(5) } };
  }
}

// The amount beside a tier label comes from settings at render time (AF 2.4), never from here.
export const demoReferrals: Referral[] = [
  { id: "r9", signedUpAt: ago(4), state: "SIGNED_UP", date: ahead(176) },
  { id: "r8", signedUpAt: ago(20), state: "EARNED_WAITING", tier: "OTHER", store: "APPLE", date: ahead(70) },
  { id: "r7", signedUpAt: ago(45), state: "READY", tier: "PK" },
  { id: "r6", signedUpAt: ago(60), state: "READY", tier: "OTHER" },
  { id: "r5", signedUpAt: ago(90), state: "PAID", tier: "PK", date: ago(30) },
  { id: "r4", signedUpAt: ago(120), state: "PAID", tier: "OTHER", date: ago(30) },
  { id: "r3", signedUpAt: ago(150), state: "NOT_PAID", tier: "PK", reason: "Business not genuine", canAppeal: true },
  { id: "r2", signedUpAt: ago(260), state: "EXPIRED" },
  { id: "r1", signedUpAt: ago(300), state: "NOT_PAID", tier: "PK", reason: "Payment refunded" },
];

export const demoPayouts: Payout[] = [
  { id: "p2", date: ago(30), gross: 2500, tax: 250, net: 2250, ibanLast4: "7890", state: "PAID" },
  { id: "p3", date: ago(1), gross: 2500, tax: 0, net: 0, ibanLast4: "7890", state: "HELD", heldReason: "BANK_CHANGE" },
];

/* NAAMPATA_DEMO_TRIM: the affiliate programme has no backend yet; no invented referrals or payouts outside demo mode. */
if (process.env.NEXT_PUBLIC_DATA_SOURCE !== "mock") {
  for (const rows of [demoReferrals, demoPayouts] as unknown[][]) rows.length = 0;
}
