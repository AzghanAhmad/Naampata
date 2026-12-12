export enum SearchSort {
  RELEVANCE = "relevance",
  NEAREST = "nearest",
  RATING = "rating",
  REVIEWS = "reviews",
  NEWEST = "newest",
  /** Orders by the measured median reply time (BL 9.26.6), never by the badge. */
  FASTEST = "fastest",
}

/** Nearby = a real pin inside the viewer's place; Also available = serves it but is not pinned there (S 3.2). */
export type SearchGroup = "NEARBY" | "ALSO_AVAILABLE";

/** Provider-neutral request. There is deliberately no field for paid placement (S 1.5, no paid ranking). */
export interface SearchQuery {
  text?: string;
  categoryId?: string;
  countryCode?: string;
  cityId?: string;
  regionId?: string;
  lat?: number;
  lng?: number;
  radiusKm: number;
  priceRange?: string[];
  openNow?: boolean;
  /** "Online now" quick chip (S 4.5.2): open right now by the listing's own hours and time zone. */
  onlineNow?: boolean;
  /** Free text matched inside the business's area (only meaningful with one city). */
  area?: string;
  /** Profile filters (S 4.5.3). Amenities must all match; work modes and audiences match any; experience is a minimum in years. */
  amenities?: string[];
  workModes?: string[];
  sellsTo?: string[];
  experience?: number;
  /** When false only the Nearby group is returned. */
  includeOtherCities: boolean;
  sort: SearchSort;
  page: number;
  limit: number;
}

export interface SearchResultItem {
  id: string;
  slug: string | null;
  publicPath: string | null;
  name: string;
  tagline: string | null;
  categoryName: string | null;
  /** The business's own category row, so clients never have to match by name. */
  categoryId?: string | null;
  area: string | null;
  cityName: string | null;
  countryCode: string | null;
  thumbnailUrl: string | null;
  ratingAverage: number;
  ratingCount: number;
  priceRange: string | null;
  /** `null` when the business has not set opening hours (never guessed). */
  openNow: boolean | null;
  /** Public median minutes to first reply (BL 9.26.1); `null` below 5 leads. */
  responseMinutes?: number | null;
  /** Card badge only (BL 9.26.6): median inside 60 minutes. */
  fastResponse?: boolean;
  /** What the public page exposes (S 4.4.3). A number hidden after reports is already left out. */
  contact?: { phone: string | null; whatsapp: string | null; email: string | null };
  /** Only the Nearby group carries a distance (S 3.2.3). */
  distanceKm: number | null;
  /** `null` when the viewer gave no place, so there is nothing to group by. */
  group: SearchGroup | null;
  /** Set only by web-search providers whose results live outside NAAMPATA. */
  externalUrl?: string;
}

/** Counts per filter value for the current query and filters; a value with 0 is not selectable (S 4.5.8). */
export interface SearchFacets {
  priceRange: Record<string, number>;
  amenities: Record<string, number>;
  workModes: Record<string, number>;
  sellsTo: Record<string, number>;
  experience: { "5": number; "10": number };
  openNow: number;
}

export interface SearchResultPage {
  items: SearchResultItem[];
  total: number;
  page: number;
  limit: number;
  facets?: SearchFacets;
  /** Best correction from the dictionary of category, business and product names (S 4.3.9). */
  didYouMean?: string;
  /** True when the results shown are for the corrected text because the typed text found nothing. */
  corrected?: boolean;
}

export interface SearchSuggestion {
  type: "didYouMean" | "business" | "category" | "product" | "popular";
  /** Shown text; a category carries its full path, for example "Food & Dining › Bakeries". */
  text: string;
  /** The word to search for when the row is chosen (a category's own name, not its path). */
  query?: string;
  categoryId?: string;
  slug?: string;
}
