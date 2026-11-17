/**
 * Affiliate Programme constants. Rule numbers (AF x.y) refer to the Affiliate Programme specification.
 * The AFFILIATE_* values are ADMIN settings (AF 6.5): the web reads them through affiliateService.settings();
 * DEFAULT_AFFILIATE_SETTINGS is only the mock/offline fallback.
 */

/**
 * The ONE place the referral cookie is defined (AF 6.2, AF5). The Cookie Policy page must describe exactly this.
 * Domain is the registrable domain so every sub-domain can read it; unset on localhost.
 */
export const REFERRAL_COOKIE = {
  name: "np_ref",
  path: "/",
  sameSite: "lax" as const,
  httpOnly: false, // the sign-up screen reads it in the browser
  /** Not essential (BL 3.19.3): set only after consent where a banner is required. */
  essential: false,
  domain: process.env.NEXT_PUBLIC_COOKIE_DOMAIN ?? "",
};

/** AF 3.2: 10 characters, a–z and 0–9. */
export const AFFILIATE_CODE_PATTERN = /^[a-z0-9]{10}$/;

/**
 * Countries where a consent banner is legally required before a non-essential cookie (AF 6.2). Pakistan is not one.
 * TODO(spec): the exact country list is not defined; EU/EEA/UK is a placeholder.
 */
export const CONSENT_REQUIRED_COUNTRIES = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  "IS", "LI", "NO", "GB", "CH",
];

export interface AffiliateSettings {
  enabled: boolean;
  amountPk: number;
  amountWorld: number;
  linkDays: number;
  earnDays: number;
  holdAppleDays: number;
  holdGoogleDays: number;
  payoutMin: number;
  payoutHoldDays: number;
  bankChangeHoldDays: number;
  appealDays: number;
  strikeStopCount: number;
  countries: string[];
}

export const DEFAULT_AFFILIATE_SETTINGS: AffiliateSettings = {
  enabled: true,
  amountPk: 500, // AFFILIATE_AMOUNT_PK
  amountWorld: 1000, // AFFILIATE_AMOUNT_WORLD
  linkDays: 90, // AFFILIATE_LINK_DAYS
  earnDays: 180, // AFFILIATE_EARN_DAYS
  holdAppleDays: 90, // AFFILIATE_HOLD_APPLE_DAYS
  holdGoogleDays: 30, // AFFILIATE_HOLD_GOOGLE_DAYS
  payoutMin: 2000, // AFFILIATE_PAYOUT_MIN, before tax
  payoutHoldDays: 30, // AFFILIATE_PAYOUT_HOLD_DAYS
  bankChangeHoldDays: 7, // AFFILIATE_BANK_CHANGE_HOLD_DAYS
  appealDays: 30, // AFFILIATE_APPEAL_DAYS
  strikeStopCount: 3, // AFFILIATE_STRIKE_STOP_COUNT
  countries: ["PK"], // AFFILIATE_COUNTRIES
};

/** Fixed rules (AF 6.5). */
export const AF = {
  PAGE_SIZE: 50,
  STRIKE_WINDOW_MONTHS: 12,
  NAME_MIN: 2,
  NAME_MAX: 100,
  IBAN_LENGTH: 24,
  CNIC_DIGITS: 13,
  PHONE_DIGITS: 10,
  RESEND_SECONDS: 60,
} as const;

/** AF 3.5: exact payout wording. Never "on the 20th". */
export const PAYOUT_WORDING = "Payments are sent from the 20th of each month. It can take up to 15 days.";

/** AF 8.7: the only reason words. */
export const NOT_PAID_REASONS = [
  "Payment refunded",
  "Business not genuine",
  "Same person",
  "Business account deleted",
  "Business removed by NAAMPATA",
  "Left the programme",
  "Programme ended",
  "Affiliate removed",
] as const;

/** AF 2.4 / AF10: labels follow the price paid, never the location. */
export const PRICE_TIER_LABEL = { PK: "Pakistan price", OTHER: "Other price" } as const;
export const PRICE_TIER_PHRASE = { PK: "paid the Pakistan price", OTHER: "paid any other price" } as const;

export const AF_MESSAGES = {
  LEAVE_WARNING: "Your link stops working. Money ready to pay is still sent. Money still waiting is lost. You can join again later with a new link.",
  STOPPED_STRIKES: (n: number, days: number) =>
    `Your affiliate link has stopped: ${n} strikes within 12 months. Your unpaid money is held. You can appeal within ${days} days.`,
  STOPPED_BREACH: (days: number) => `Your affiliate link has stopped: you broke the programme rules. Your unpaid money is held. You can appeal within ${days} days.`,
  REMOVED_NO_APPEAL: (days: number) => `You did not appeal within ${days} days and have been removed from the programme.`,
  REMOVED_LOST: "Your appeal was not accepted. You have been removed from the programme.",
  JOINING_CONDITION_SUFFIX: "Money that was ready to pay will still be sent.",
  LEFT: "You have left the programme. Money that was ready will still be sent.",
  CLOSED_ADMIN: "Your affiliate record was closed. Money that was ready will still be sent. You can join again any time.",
  CLOSED_INACTIVE: "Your affiliate record was closed because your link was not used. You can join again any time.",
  PROGRAMME_ENDED: "The affiliate programme has ended. Money already earned will still be paid after its waiting period.",
  STRIKE_LIMIT: (n: number) => `Your link stops at ${n} strikes within 12 months.`,
  BANK_HOLD: (days: number) => `You changed your bank details, so payouts pause for ${days} days.`,
  ALREADY_USED: (what: "phone number" | "CNIC" | "bank account") => `This ${what} is already used by another affiliate.`,
} as const;
