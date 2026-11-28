import type { ID, ISODate } from "./common";

export type ListingState = "DRAFT" | "PENDING" | "LIVE" | "DEACTIVATED" | "SUSPENDED" | "DORMANT" | "DELETED";

/** BL step 2 (multi-select). */
export type OperatingMode = "PHYSICAL" | "HOME_BASED" | "ONLINE" | "AT_CUSTOMER" | "MOBILE_UNIT";

/** The single card value derived from operating modes. */
export type DeliveryLabel = "In person" | "In person and online" | "We come to you" | "Online";

export type ReachBadge = "Local" | "Regional" | "National" | "International";

/**
 * BL 4.6.3: exactly one service area. City/Regional/National name ONE target place, which defaults to
 * the business's own city/region/country when absent. International holds country codes or WORLDWIDE.
 */
export type ServiceArea =
  | { kind: "CITY"; cityId?: ID; cityName?: string }
  | { kind: "REGIONAL"; regionId?: ID; regionName?: string }
  | { kind: "NATIONAL"; countryCode?: string; countryName?: string }
  | { kind: "INTERNATIONAL"; countries: string[] | "WORLDWIDE" };

export type PriceRange = "BUDGET" | "MID_RANGE" | "PREMIUM" | "LUXURY";

export type PlanTier = "FREE" | "PAID";

export interface CategoryRef {
  id: ID;
  name: string;
  /** Full path, e.g. ["Food & Drink", "Bakeries", "Cake shop"]. */
  path: string[];
  slug: string;
}

export interface OpeningHours {
  timezone: string;
  days: { day: number; open24h?: boolean; closed?: boolean; ranges: { open: string; close: string }[] }[];
}

/** BL 4.7.8 / 4.7.9: every shown number and email is verified once by code; unverified values are stored, never shown. */
export interface ListingContact {
  primaryPhone?: { e164: string; verified: boolean };
  email?: { address: string; verified: boolean };
  whatsapp?: string;
  /** Verification of a WhatsApp number that differs from the primary phone. */
  whatsappVerified?: boolean;
  extraPhones?: { label: string; e164: string; verified?: boolean }[];
}

export interface ListingAddress {
  countryCode: string;
  countryName: string;
  cityId: ID;
  cityName: string;
  area?: string;
  street?: string;
  landmark?: string;
  showStreetPublicly?: boolean;
  /** Plus code made by NAAMPATA's own Open Location Code library (ML 3.1.3). */
  plusCode?: string;
  pin?: { lat: number; lng: number };
}

export interface ListingPhoto {
  id: ID;
  url: string;
  alt: string;
  album?: string;
}

export interface Listing {
  id: ID;
  /** Non-sequential 4-character code; the URL never changes (BL 3.15). */
  code: string;
  slug: string;
  name: string;
  tagline?: string;
  state: ListingState;
  plan: PlanTier;
  operatingModes: OperatingMode[];
  deliveryLabel: DeliveryLabel;
  reach: ReachBadge;
  primaryCategory: CategoryRef;
  extraCategories: CategoryRef[];
  address: ListingAddress;
  serviceArea: ServiceArea;
  contact: ListingContact;
  description?: string;
  products: string[];
  languages: string[];
  hours?: OpeningHours;
  priceRange?: PriceRange;
  amenities: string[];
  links: { url: string; label?: string }[];
  faqs: { question: string; answer: string }[];
  yearEstablished?: number;
  employees?: string;
  logoUrl?: string;
  coverUrl?: string;
  photos: ListingPhoto[];
  /** Permanent public path fixed at creation; never rebuilt from the current name or city (BL 3.15.3). */
  urlPath?: string;
  /** Area is CHECKED when the pin is within 3 km of the area's centre (BL 4.4.10, Rulebook 4.4.14.5). Server-computed. */
  areaChecked?: boolean;
  rating: { average: number; count: number; breakdown: Record<1 | 2 | 3 | 4 | 5, number> };
  counts: { contacts: number; saves: number; shares: number; followers: number };
  fastResponse: boolean;
  profileStrength: number;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export type ListingSummary = Pick<
  Listing,
  | "id"
  | "code"
  | "slug"
  | "name"
  | "tagline"
  | "reach"
  | "primaryCategory"
  | "address"
  | "deliveryLabel"
  | "rating"
  | "counts"
  | "fastResponse"
  | "logoUrl"
  | "contact"
  | "hours"
  | "description"
  | "serviceArea"
  | "operatingModes"
  | "areaChecked"
  | "urlPath"
> & { distanceKm?: number };

export interface ListingStats {
  window: "7d" | "30d" | "all";
  views: number;
  saves: number;
  shares: number;
  contacts: number;
}

/** BL 9.26: rolling 30 days; null when fewer than 5 leads (BL 9.26.4). Rate is private to the business. */
export interface ResponseStats {
  medianMinutes: number | null;
  ratePercent: number | null;
  leads: number;
}

/** BL 4A.3.6: what a business sees about a follower — display name and date, nothing else. */
export interface FollowerEntry {
  id: ID;
  displayName: string;
  followedAt: ISODate;
}

/* ---- Business owner additions (BL Steps 1, 3, 6, 15–17). Optional so existing records stay valid. ---- */

export type ContactTitle = "Mr" | "Ms" | "Dr" | "Other";

/** BL 4.6.9: how a business serves places beyond its own city. */
export type ServiceDeclaration = "DELIVERY" | "ONLINE" | "ON_SITE";

export interface ListingOwnerFields {
  /** The signed-in account's role in this business (owner, manager or staff). */
  myRole?: "OWNER" | "MANAGER" | "STAFF";
  contactPerson?: { title?: ContactTitle; name: string };
  /** BL 4.3.13: typed business type under an "Other" pick (3–50 chars). */
  otherBusinessType?: string;
  serviceDeclaration?: ServiceDeclaration[];
  /** BL Steps 15, 16, 17. */
  offeringTypes?: string[];
  workModes?: string[];
  sellsTo?: string[];
  /** BL 4.11.6–4.11.10: ordered album names (Paid). A photo names its album in ListingPhoto.album. */
  albums?: string[];
  /** BL 4.3.13 for extra picks: typed business type per extra "Other" category ID. */
  extraOtherTypes?: Record<ID, string>;
  /** BL Step 16 Legal structure (single-select, profile only). */
  legalStructure?: string;
  /** BL 4.4.15: server-computed area question; absent when not applicable or dismissed until the pin moves. */
  areaQuestion?: { nearest: string; others: string[] };
  /** BL 4.3.12: "Switch?" cards, newest first. */
  switchCards?: SwitchCard[];
  /** BL 5.2: exact failure while Pending (field + reason). */
  pendingReason?: { field: string; message: string };
  /** BL 5.2: Suspended is read-only with the reason and an Appeal button. */
  suspension?: { reason: string; appealed: boolean };
  /** BL 3.8A.5 / Rulebook 10.8.9: edits waiting on a check; the old value stays public. */
  heldChanges?: { field: string; failed?: string }[];
  /** BL 13.91 / 13.126: set when the listing dropped to Free and Paid extras are hidden, not deleted. */
  droppedToFree?: boolean;
  /** BL 10.3: in-app listing notices (e.g. permanently-closed threshold, admin corrections). */
  notices?: OwnerNotice[];
}

export interface SwitchCard {
  id: ID;
  /** The "Other" pick this card would replace. */
  otherCategoryId: ID;
  newCategory: CategoryRef;
  createdAt: ISODate;
}

export interface OwnerNotice {
  id: ID;
  title: string;
  detail?: string;
  at: ISODate;
}

export interface ListingHistoryEntry {
  id: string;
  title: string;
  detail?: string;
  /** Admin changes show as "NAAMPATA team" (Rulebook 9.8.4). */
  actor: string;
  at: ISODate;
}

/** Public profile data: the listing plus the Step 3/6/12/15–17 answers that are shown publicly (BL 4.3.13.2, 4.16.4). */
export type PublicListing = Listing &
  Pick<ListingOwnerFields, "offeringTypes" | "workModes" | "sellsTo" | "legalStructure" | "albums" | "serviceDeclaration" | "otherBusinessType" | "extraOtherTypes">;
