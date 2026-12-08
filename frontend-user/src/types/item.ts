import type { ID, ISODate } from "./common";

export type ItemKind = "OFFER" | "EVENT" | "AUCTION" | "OPPORTUNITY";

/** Shared item lifecycle (Rulebook 6.2.1). Opportunities have no CANCELLED state; nobody uses Closed here. */
export type ItemState = "DRAFT" | "PENDING" | "SCHEDULED" | "LIVE" | "CANCELLED" | "ENDED" | "ARCHIVED" | "DELETED" | "REMOVED";

/** Stored delivery values (Rulebook 4.3.1). HYBRID is always shown as "In person and online" (Rule 4.3.1.2). */
export type ItemDeliveryType = "IN_PERSON" | "WE_COME_TO_YOU" | "ONLINE" | "HYBRID";

export const DELIVERY_LABEL: Record<ItemDeliveryType, string> = {
  IN_PERSON: "In person",
  WE_COME_TO_YOU: "We come to you",
  ONLINE: "Online",
  HYBRID: "In person and online",
};

/** Item reach levels (Rulebook 4.2). The badge words differ from the level names. */
export type ReachLevel = "CITY" | "REGIONAL" | "NATIONAL" | "WORLDWIDE";

export const REACH_LEVEL_LABEL: Record<ReachLevel, string> = { CITY: "Local (a city)", REGIONAL: "Regional", NATIONAL: "National (a whole country)", WORLDWIDE: "International" };
export const REACH_BADGE: Record<ReachLevel, string> = { CITY: "Local", REGIONAL: "Regional", NATIONAL: "National", WORLDWIDE: "International" };

/** Exactly one place, chosen from the geo database by ID — never typed (Rules 4.1.4, 4.5.1). */
export interface ItemReach {
  level: ReachLevel;
  /** City, region or country ID; null only for Worldwide. */
  placeId: ID | null;
  /** Display name of the chosen place, e.g. "Austin, Texas". */
  place: string;
  /** NATIONAL: the one country code. WORLDWIDE: the countries chosen; empty means anywhere in the world. */
  countries?: string[];
  /** CITY: the city typed by the owner when it was not in the list. */
  cityOther?: string;
}

/** Visibility flags (Rulebook 6.4.1). Days exhausted is kept as its own boolean on the item. */
export type ItemFlag = "CHECKING" | "UNDER_REVIEW" | "EMERGENCY_HIDDEN" | "RULE_HIDDEN" | "LINK_HIDDEN";

export interface LatLng {
  lat: number;
  lng: number;
}

/** A venue snapshot. "At our address" copies the listing's name, address, area and pin at submit (AU 4.1 field 7). */
export interface ItemVenue {
  source: "LISTING_ADDRESS" | "ELSEWHERE";
  name: string;
  countryCode: string;
  countryName: string;
  cityId: ID;
  cityName: string;
  region?: string;
  street?: string;
  landmark?: string;
  area?: string;
  /** Rule 4.4.14.5: area near the VENUE pin, never the listing pin (AU 4.1.7). */
  areaChecked?: boolean;
  /** Missing only on a Draft saved before the pin was placed; every submitted venue has one. */
  pin?: LatLng;
}

export type BiddingMethod = "LIVE" | "TIMED" | "SEALED";
export type ReserveType = "RESERVE" | "NO_RESERVE";

/** AU 4.1.6: the three methods with the one-line hint shown under each. */
export const BIDDING_METHODS: { value: BiddingMethod; label: string; hint: string }[] = [
  { value: "LIVE", label: "Live", hint: "People bid openly against each other; the highest bid when the hammer falls wins." },
  { value: "TIMED", label: "Timed", hint: "People bid until a fixed closing time; the highest bid at that time wins." },
  { value: "SEALED", label: "Sealed bid", hint: "Each person hands in one secret bid; the highest wins." },
];
export const BIDDING_METHOD_LABEL: Record<BiddingMethod, string> = { LIVE: "Live", TIMED: "Timed", SEALED: "Sealed bid" };
export const RESERVE_LABEL: Record<ReserveType, string> = { RESERVE: "Reserve price", NO_RESERVE: "No reserve" };

/** AU 4.1 fields 8–14. The reserve amount is never asked and never stored. */
export interface AuctionFields {
  biddingLink?: string;
  biddingMethod?: BiddingMethod;
  /** Missing only on a Draft; required to submit (AU 4.1 field 10). */
  reserve?: ReserveType;
  startingPrice?: string;
  viewingTimes?: string;
  howToTakePart?: string;
  terms?: string;
}

/** Rule 4.7.1 far-city declaration. */
export type FarCityDeclaration = "DELIVERY" | "ONLINE" | "ON_SITE";
export const FAR_CITY_LABEL: Record<FarCityDeclaration, string> = { DELIVERY: "Delivery", ONLINE: "Online", ON_SITE: "On-site at the customer" };

export interface ItemRating {
  average: number;
  count: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface ItemBase {
  id: ID;
  kind: ItemKind;
  listingId: ID;
  listingName: string;
  title: string;
  description: string;
  images: string[];
  category?: string;
  searchTerms: string[];
  state: ItemState;
  flags?: ItemFlag[];
  /** No unconsumed days: newly approved, or its pack ran out (Rulebook 2.5.1, 6.2.2.2). */
  daysExhausted: boolean;
  daysLeft: number;
  /** Rulebook 2.5.11 / AU 12.2: per-item day totals. */
  daysBought?: number;
  daysUsed?: number;
  reach: ItemReach;
  delivery?: ItemDeliveryType;
  venue?: ItemVenue;
  farCityDeclaration?: FarCityDeclaration;
  /** IANA zone of the venue city, or the business city for online items (Rule 6.7.2, AU 5.6). */
  timezone?: string;
  visibleFrom: ISODate;
  /** Computed, never typed (AU 4.1.2). */
  visibleUntil?: ISODate;
  startsAt?: ISODate;
  endsAt?: ISODate;
  /** AU 5.6: the end was computed as 23:59 venue time on the start date (exception 11). */
  endsComputed?: boolean;
  auction?: AuctionFields;
  /** Rule 3.4: a failed check sends the item back to Pending with the exact reason. */
  checkFailure?: { reason: string };
  removal?: { reason: string };
  appealSubmittedAt?: ISODate;
  /** Rule 6.6.6: a cancelled original that was re-published within 24 hours. */
  republishedAsId?: ID;
  /** The item this Draft was duplicated or copied from (Rules 6.6.1, 6.6.8). */
  duplicatedFromId?: ID;
  /** Rule 3.7.4.1: a corrected copy of a Rule-hidden item; the original's unused days move to it. */
  correctionOfId?: ID;
  cancelledAt?: ISODate;
  /** Item reviews (RV 1.3); separate from the business rating. */
  rating?: ItemRating;
  submittedAt?: ISODate;
  updatedAt?: ISODate;
  createdAt: ISODate;
}

export const ITEM_LABELS: Record<ItemKind, { singular: string; plural: string; segment: string; noun: string }> = {
  OFFER: { singular: "Offer", plural: "Offers", segment: "offers", noun: "offer" },
  EVENT: { singular: "Event", plural: "Events", segment: "events", noun: "event" },
  AUCTION: { singular: "Auction", plural: "Auctions", segment: "auctions", noun: "auction" },
  OPPORTUNITY: { singular: "Business opportunity", plural: "Business opportunities", segment: "opportunities", noun: "opportunity" },
};

export const OFFER_CATEGORIES = [
  "Money Off",
  "Spend & Save",
  "Buy & Get Free",
  "Bundle / Combo",
  "Free Gift",
  "Special Price",
  "Free Add-On",
  "Free Trial / First Free",
  "Cashback / Points",
  "Other Offer",
] as const;

export const OPPORTUNITY_TYPES = [
  "Franchise",
  "Distribution & Dealership",
  "Reseller & Agency",
  "Licensing",
  "Partnership / Joint Venture",
  "Business for Sale",
] as const;

/** Kind-specific answers from the OF/EV/BO create forms, keyed by field name. */
export type ItemDetailValue = string | number | boolean | string[];
export type ItemDetails = Record<string, ItemDetailValue | undefined>;

export interface ItemStats {
  itemId: ID;
  views: number;
  saves: number;
  shares: number;
  contacts: number;
}

export const EVENT_CATEGORIES = [
  "Exhibitions, Trade Shows & Fairs",
  "Conferences & Summits",
  "Workshops & Training",
  "Networking & Business Meetups",
  "Launches & Openings",
  "Food & Drink",
  "Sports & Fitness",
  "Kids & Family",
  "Open Houses & Site Visits",
  "Other Event",
] as const;

/**
 * AU 6.1 defaults. TODO(spec): AU 6.1.1 makes this list admin-editable (rename, hide, reorder, add);
 * the live list should come from the API, keeping hidden categories on auctions that carry them.
 */
export const AUCTION_CATEGORIES = [
  "Vehicles",
  "Property & Land",
  "Machinery & Industrial Equipment",
  "Farm & Livestock",
  "Shop, Office & Restaurant Equipment",
  "Gold, Jewellery & Watches",
  "Antiques, Art & Collectibles",
  "Electronics & Computers",
  "Furniture & Home Goods",
  "Clothing, Fabric & Fashion",
  "Mixed Lots & Surplus Stock",
  "Other",
] as const;

/* ---------- Public auction browse (AU 9) ---------- */

export type AuctionSort = "SOONEST" | "NEAREST" | "NEWEST" | "POPULAR" | "RECOMMENDED" | "RELEVANCE";
export type ReachFilter = "CITY" | "REGIONAL" | "NATIONAL" | "ALL";
export type WhenFilter = "TODAY" | "TOMORROW" | "WEEK" | "DATE";

export interface AuctionBrowseParams {
  q?: string;
  /** Viewer's chosen place (Rule 4.11.2): a city ID, region ID, country code, or "WORLDWIDE". */
  placeId?: string;
  /** What `placeId` is when it is an id: a city or a region (a 2-letter country code needs no kind). */
  placeKind?: "CITY" | "REGION";
  /** Centre of the chosen city: the origin for "Nearest" and the distance filter (R 4.11.3). */
  origin?: LatLng;
  /** Viewer's GPS point when allowed (Rule 4.11.1). */
  gps?: LatLng;
  radiusKm?: number;
  categories?: string[];
  businessCategory?: string;
  reach?: ReachFilter;
  /** Delivery filter values (Rule 4.3.2). HYBRID matches both In person and Online. */
  delivery?: ("IN_PERSON" | "WE_COME_TO_YOU" | "ONLINE")[];
  areas?: string[];
  when?: WhenFilter;
  /** yyyy-mm-dd in the viewer's zone, used with when = DATE. */
  date?: string;
  startingSoon?: boolean;
  methods?: BiddingMethod[];
  noReserveOnly?: boolean;
  sort?: AuctionSort;
  /** Viewer's IANA zone so "Today" means the viewer's day (AU 9.3, edge 13.24). */
  viewerZone?: string;
  cursor?: string;
}

export interface AuctionCardData {
  id: ID;
  title: string;
  thumbnail?: string;
  businessName: string;
  listingId: ID;
  category: string;
  reach: ItemReach;
  delivery: ItemDeliveryType;
  venue?: Pick<ItemVenue, "name" | "cityName" | "area" | "areaChecked">;
  startsAt: ISODate;
  endsAt: ISODate;
  biddingMethod?: BiddingMethod;
  reserve: ReserveType;
  startingPrice?: string;
  /** Rule 4.8.1 value; undefined when the item earns none. */
  distanceKm?: number;
  distanceFromPin?: boolean;
  state: ItemState;
}

export interface AuctionBrowseResult {
  items: AuctionCardData[];
  nextCursor: string | null;
  total: number;
  /** AU 9.3: counts per auction category; zero is never returned. */
  categoryCounts: Record<string, number>;
  /** Rule 4.4.14.9: checked areas in the viewer's one city; empty when there is no single city. */
  areaCounts: Record<string, number>;
  /** Rule 4.11.3: no anchor means Nearest is greyed. */
  hasAnchor: boolean;
  /** Rule 4.11.9 banner text when a place was chosen. */
  viewingPlace?: string;
}

/* ---------- Public browse for Offers, Events and Business Opportunities (OF 9, EV 9, BO 9) ---------- */

export type SharedItemKind = "OFFER" | "EVENT" | "OPPORTUNITY";
export type ItemSort = "SOONEST" | "NEAREST" | "NEWEST" | "ENDING_SOON" | "POPULAR" | "RECOMMENDED" | "RELEVANCE";

/** OF 9.4 / EV 9.4 / BO 9.4: the sorts each feature offers and its default (Rule 5.8). Bare Recommended is never default. */
export const ITEM_SORTS: Record<SharedItemKind, { default: ItemSort; options: ItemSort[] }> = {
  OFFER: { default: "NEAREST", options: ["NEAREST", "NEWEST", "ENDING_SOON", "POPULAR", "RECOMMENDED"] },
  EVENT: { default: "SOONEST", options: ["SOONEST", "NEAREST", "NEWEST", "POPULAR", "RECOMMENDED"] },
  OPPORTUNITY: { default: "NEWEST", options: ["NEWEST", "NEAREST", "POPULAR"] },
};

export const ITEM_SORT_LABEL: Record<ItemSort, string> = {
  SOONEST: "Soonest first", NEAREST: "Nearest", NEWEST: "Newest", ENDING_SOON: "Ending soon", POPULAR: "Most popular", RECOMMENDED: "Recommended", RELEVANCE: "Relevance",
};

export interface ItemBrowseParams {
  q?: string;
  placeId?: string;
  placeKind?: "CITY" | "REGION";
  origin?: LatLng;
  gps?: LatLng;
  radiusKm?: number;
  /** Offer or event categories; for opportunities, use `oppType`. */
  categories?: string[];
  businessCategory?: string;
  reach?: ReachFilter;
  /** Not offered for opportunities (BO 9.1, exception 9). */
  delivery?: ("IN_PERSON" | "WE_COME_TO_YOU" | "ONLINE")[];
  areas?: string[];
  /** Events: overlap with a calendar day in the viewer's zone (EV 9.3). */
  when?: WhenFilter;
  date?: string;
  /** Offers and events: starts within ENDING_SOON_HOURS. */
  startingSoon?: boolean;
  /** Offers: now is between Deal starts and Deal ends. */
  activeNow?: boolean;
  /** Offers: Deal ends within ENDING_SOON_HOURS. */
  endingSoon?: boolean;
  entry?: ("Free" | "Paid")[];
  /** BO 9.3: one type at a time; only then do the type's filters apply. */
  oppType?: string;
  oppFilters?: Record<string, string[]>;
  noInvestment?: boolean;
  negotiableOnly?: boolean;
  sort?: ItemSort;
  viewerZone?: string;
  cursor?: string;
}

/** OF 4.2 / EV 4.2 / BO 4.3 card. Opportunities carry no timing and no delivery type. */
export interface ItemCardData {
  id: ID;
  kind: SharedItemKind;
  title: string;
  /** BO 4.1.1: an opportunity with no photo uses the listing's logo; none at all shows a grey box. */
  thumbnail?: string;
  businessName: string;
  listingId: ID;
  category: string;
  reach: ItemReach;
  delivery?: ItemDeliveryType;
  venue?: Pick<ItemVenue, "name" | "cityName" | "area" | "areaChecked">;
  startsAt?: ISODate;
  endsAt?: ISODate;
  entry?: "Free" | "Paid";
  /** BO 4.3: the one money line, when the type's main money field was filled. */
  moneyLine?: string;
  distanceKm?: number;
  distanceFromPin?: boolean;
  state: ItemState;
}

export interface ItemBrowseResult {
  items: ItemCardData[];
  nextCursor: string | null;
  total: number;
  /** Zero is never returned (Rule 5.7.5). */
  categoryCounts: Record<string, number>;
  areaCounts: Record<string, number>;
  /** BO 9.3: per filter key, option -> count of live posts of the chosen type. */
  optionCounts: Record<string, Record<string, number>>;
  hasAnchor: boolean;
  viewingPlace?: string;
}

export const OPPORTUNITY_TYPE_HELP: Record<(typeof OPPORTUNITY_TYPES)[number], string> = {
  Franchise: "Let others open a branch of your brand",
  "Distribution & Dealership": "Partners who buy your products in bulk to sell on",
  "Reseller & Agency": "People who sell for you on commission or margin",
  Licensing: "Rent out your brand, recipe or technology under a licence",
  "Partnership / Joint Venture": "Find a partner to grow or start a project together",
  "Business for Sale": "Sell your business, a share of it, or its assets",
};
