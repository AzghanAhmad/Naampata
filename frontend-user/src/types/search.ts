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
}

export type SuggestionKind = "DID_YOU_MEAN" | "BUSINESS" | "CATEGORY" | "PRODUCT" | "POPULAR" | "SEARCH";

export interface Suggestion {
  kind: SuggestionKind;
  label: string;
  sublabel?: string;
  href?: string;
}
