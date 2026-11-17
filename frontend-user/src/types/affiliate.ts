import type { AffiliateSettings } from "@/constants/affiliate";

export type { AffiliateSettings };

/** AF 5.1 */
export type AffiliateState = "ACTIVE" | "STOPPED" | "REMOVED" | "LEFT";
/** AF 5.1.2 */
export type StopKind = "POLICY_BREACH" | "JOINING_CONDITION";
/** How a Left record ended; only changes the message shown (AF 10). */
export type LeftHow = "SELF" | "ADMIN" | "INACTIVE";
/** AF 5.2 */
export type ReferralState = "SIGNED_UP" | "EXPIRED" | "EARNED_WAITING" | "READY" | "PAID" | "NOT_PAID";
export type PriceTier = "PK" | "OTHER";
/** AF 5.4 */
export type PayoutState = "LISTED" | "HELD" | "PAID" | "CANCELLED";

export interface AffiliateProfile {
  state: AffiliateState;
  code: string;
  /** Full link, e.g. https://naampata.com/r/abcde12345 */
  link: string;
  /** Shown in full to the affiliate (AF 4.3); the UI masks where the screen is shared. */
  phone: string;
  cnic: string;
  iban: string;
  accountHolder: string;
  joinedAt: string;
  totals: { signedUp: number; waiting: number; ready: number; paid: number };
  strikes: number;
  stop?: { kind: StopKind; auto: boolean; at: string; appealUntil: string; appealed: boolean };
  left?: { how: LeftHow; at: string };
  /** Set while a bank change hold is running (AF 6.6.1). */
  bankHoldUntil?: string;
}

export interface Referral {
  id: string;
  signedUpAt: string;
  state: ReferralState;
  /** Known only once the business has paid (AF10). */
  tier?: PriceTier;
  amount?: number;
  store?: "GOOGLE" | "APPLE";
  /** Signed up: earn-until date. Earned waiting: payable-after date. Paid: paid date. */
  date?: string;
  reason?: string;
  canAppeal?: boolean;
  appealed?: boolean;
}

export interface Payout {
  id: string;
  date: string;
  gross: number;
  tax: number;
  net: number;
  ibanLast4: string;
  state: "PAID" | "HELD";
  heldReason?: "ADMIN" | "BOUNCED" | "BANK_CHANGE" | "STOPPED";
}

export interface JoinDetails {
  cnic: string;
  iban: string;
  accountHolder: string;
  over18: boolean;
  agreedPolicy: boolean;
}

export interface CodeChallenge { challengeId: string; resendAfterSeconds: number }
export interface WhatsappStatus { verified: boolean; phone?: string }
