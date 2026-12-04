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
  lat?: number;
  lng?: number;
  radiusKm: number;
  priceRange?: string[];
  openNow?: boolean;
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
  /** Only the Nearby group carries a distance (S 3.2.3). */
  distanceKm: number | null;
  /** `null` when the viewer gave no place, so there is nothing to group by. */
  group: SearchGroup | null;
  /** Set only by web-search providers whose results live outside NAAMPATA. */
  externalUrl?: string;
}

export interface SearchResultPage {
  items: SearchResultItem[];
  total: number;
  page: number;
  limit: number;
}

export interface SearchSuggestion {
  type: "business" | "category";
  text: string;
  slug?: string;
}
