import type { CursorPage } from "./common";
import type { ListingSummary, PriceRange } from "./listing";

export type SearchSort = "relevance" | "recommended" | "nearest" | "rating" | "reviews" | "fastest" | "newest";

export interface SearchPlace {
  /** Empty string means anywhere: no country chosen yet. */
  countryCode: string;
  /** Exactly one place: a region or a city (Search S). */
  placeId?: string;
  placeName?: string;
  placeKind?: "CITY" | "REGION";
  /** For a city: the region it sits in, so "City, Region" can be shown and "Widen to <region>" needs no extra call. */
  regionId?: string;
  regionName?: string;
  /** True when the place comes from the device location, not a hand pick (S 3.2.8). Never persisted. */
  viaGps?: boolean;
}

export interface SearchFilters {
  includeOtherCities: boolean;
  categoryId?: string;
  radiusKm?: number;
  area?: string;
  openNow?: boolean;
  onlineNow?: boolean;
  priceRange?: PriceRange[];
  amenities?: string[];
  experience?: 5 | 10;
  workModes?: string[];
  sellsTo?: string[];
}

/** Result counts per filter value for the current search; a missing or 0 value cannot give results (S 4.5.8). */
export interface SearchFacets {
  priceRange: Record<string, number>;
  amenities: Record<string, number>;
  workModes: Record<string, number>;
  sellsTo: Record<string, number>;
  experience: { "5": number; "10": number };
  openNow: number;
}

export interface SearchQuery {
  q: string;
  place: SearchPlace;
  filters: SearchFilters;
  sort: SearchSort;
  cursor?: string;
}

export interface SearchResultPage extends CursorPage<ListingSummary> {
  /** "Nearby" and "Also available" groups; a heading shows only when its group has results. */
  groups: { nearby: string[]; alsoAvailable: string[] };
  didYouMean?: string;
  facets?: SearchFacets;
}

export type SuggestionKind = "DID_YOU_MEAN" | "BUSINESS" | "CATEGORY" | "PRODUCT" | "POPULAR" | "SEARCH";

export interface Suggestion {
  kind: SuggestionKind;
  label: string;
  sublabel?: string;
  href?: string;
}
