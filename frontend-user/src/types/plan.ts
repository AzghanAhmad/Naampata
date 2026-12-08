import type { ISODate } from "./common";

export type SubscriptionState = "NONE" | "ACTIVE" | "GRACE" | "LAPSED";
export type BillingPeriod = "MONTHLY" | "YEARLY";
export type Store = "APPLE" | "GOOGLE";

export interface PlanPrice {
  period: BillingPeriod;
  amount: number;
  currency: string;
  store?: Store;
}

/** Server's daily saved copy of store prices for a country (SP). Null when missing or older than 30 days. */
export interface PlanPricing {
  countryCode: string;
  prices: PlanPrice[] | null;
  checkedAt: ISODate | null;
  /** Whole percent the yearly price saves against 12 months, computed on the server from the saved prices; null when not a positive whole percent. */
  savePercent?: number | null;
}

export interface Subscription {
  state: SubscriptionState;
  period?: BillingPeriod;
  store?: Store;
  renewsAt?: ISODate;
  graceEndsAt?: ISODate;
  listingName?: string;
  price?: { amount: number; currency: string };
  /** Cancelled in the store: stays Active, renewal off (SP 5.2). */
  renewalOff?: boolean;
  graceReason?: string;
  /** Store-reported price change not yet started (SP 4.4 row 7). */
  priceChange?: { newPrice: string; from: ISODate; needsConsent: boolean };
  /** Active plan on the other store too (SP 4.2 row 9, 13.3). */
  duplicateStore?: Store;
  purchases: { id: string; date: ISODate; product: string; store: Store }[];
}

export interface PlanFeatureRow {
  feature: string;
  free: string;
  paid: string;
}
