import { api, type PageMeta } from "@/lib/api-client";
import { categoryService } from "@/services/category.service";
import { geoService } from "@/services/geo.service";
import { isUuid, toSummary } from "@/services/mappers";
import type { ApiSearchItem, ApiSuggestion } from "@/services/api-types";
import type { SearchProvider } from "./search-provider";
import type { SearchQuery, SearchResultPage, SearchSort, Suggestion } from "@/types/search";

const PAGE_SIZE = 20;
const DEFAULT_RADIUS_KM = 10; // S 3.4.4: the screen's default; the API's own default is 25 km

/** The API has five sorts; the screen's other two fall back to relevance (no response-time data yet). */
const SORT: Record<SearchSort, string> = {
  relevance: "relevance",
  recommended: "relevance",
  nearest: "nearest",
  rating: "rating",
  reviews: "reviews",
  fastest: "relevance",
  newest: "newest",
};

/** The cursor is simply the next page number: the API pages by number, the screen asks for "more". */
const pageOf = (cursor?: string) => {
  const n = Number(cursor);
  return Number.isInteger(n) && n >= 1 ? n : 1;
};

/** The specified search path: NestJS API (`GET /search`). */
export const naampataApiSearchProvider: SearchProvider = {
  id: "naampata-api",
  async search(query: SearchQuery, signal?: AbortSignal): Promise<SearchResultPage> {
    const { place, filters } = query;
    const cityId = place.placeKind === "CITY" && isUuid(place.placeId) ? place.placeId : undefined;
    // A city has a stored centre point; that is what "nearby" and "nearest" are measured from.
    const centre = cityId ? await geoService.cityContext(cityId).catch(() => null) : null;
    const page = pageOf(query.cursor);
    // NO BACKEND YET: filters the search index lacks (online now, amenities, area, experience, how they work, who they sell to)
    // and a region as the place (the API filters by country and city only).
    const res = await api.page<ApiSearchItem>("/search", {
      signal,
      anonymous: true,
      query: {
        q: query.q.trim() || undefined,
        categoryId: isUuid(filters.categoryId) ? filters.categoryId : undefined,
        countryCode: place.countryCode || undefined,
        cityId,
        lat: centre?.lat,
        lng: centre?.lng,
        radiusKm: filters.radiusKm ?? (centre ? DEFAULT_RADIUS_KM : undefined),
        priceRange: filters.priceRange?.length ? filters.priceRange : undefined,
        openNow: filters.openNow || undefined,
        includeOtherCities: filters.includeOtherCities,
        sort: SORT[query.sort],
        page,
        limit: PAGE_SIZE,
      },
    });
    // Names for the cards only: a failure here must not hide results that were found.
    const [categories, countries] = await Promise.all([categoryService.all().catch(() => []), geoService.countries().catch(() => [])]);
    const ctx = { categories, countries };
    const hasPlace = Boolean(cityId);
    return {
      items: res.items.map((i) => toSummary(i, ctx)),
      nextCursor: page < (res.meta as PageMeta).totalPages ? String(page + 1) : null,
      total: res.meta.total,
      groups: {
        nearby: res.items.filter((i) => i.group === "NEARBY").map((i) => i.id),
        alsoAvailable: hasPlace ? res.items.filter((i) => i.group === "ALSO_AVAILABLE").map((i) => i.id) : [],
      },
    };
  },

  async suggest(text: string, countryCode: string, signal?: AbortSignal): Promise<Suggestion[]> {
    const q = text.trim();
    // Empty box: popular searches so the panel is never blank (S 4.3.6). The API has no popularity feed.
    // NO BACKEND YET: popular searches.
    if (q.length === 0) return ["bakery", "plumber", "dentist"].map((label) => ({ kind: "POPULAR" as const, label }));
    if (q.length < 2) return [];
    const rows = await api.get<ApiSuggestion[]>("/search/suggest", { query: { q, countryCode: countryCode || undefined }, signal, anonymous: true });
    // The API returns a slug without country and city, so a business suggestion runs a search for its name.
    return rows.map((s): Suggestion => ({ kind: s.type === "business" ? "BUSINESS" : "CATEGORY", label: s.text }));
  },
};
