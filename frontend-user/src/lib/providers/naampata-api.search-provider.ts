import { api, type PageMeta } from "@/lib/api-client";
import { categoryService } from "@/services/category.service";
import { geoService } from "@/services/geo.service";
import { isUuid, toSummary } from "@/services/mappers";
import type { ApiSearchFacets, ApiSearchItem, ApiSuggestion } from "@/services/api-types";
import type { SearchProvider } from "./search-provider";
import type { SearchQuery, SearchResultPage, SearchSort, Suggestion } from "@/types/search";

const PAGE_SIZE = 20;
const DEFAULT_RADIUS_KM = 10; // S 3.4.4: the screen's default; the API's own default is 25 km

/** The API has six sorts; "recommended" falls back to relevance. */
const SORT: Record<SearchSort, string> = {
  relevance: "relevance",
  recommended: "relevance",
  nearest: "nearest",
  rating: "rating",
  reviews: "reviews",
  fastest: "fastest",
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
    const regionId = place.placeKind === "REGION" && isUuid(place.placeId) ? place.placeId : undefined;
    const res = await api.page<ApiSearchItem>("/search", {
      signal,
      anonymous: true,
      query: {
        q: query.q.trim() || undefined,
        categoryId: isUuid(filters.categoryId) ? filters.categoryId : undefined,
        countryCode: place.countryCode || undefined,
        cityId,
        regionId,
        lat: centre?.lat,
        lng: centre?.lng,
        radiusKm: filters.radiusKm ?? (centre ? DEFAULT_RADIUS_KM : undefined),
        priceRange: filters.priceRange?.length ? filters.priceRange : undefined,
        openNow: filters.openNow || undefined,
        onlineNow: filters.onlineNow || undefined,
        area: filters.area?.trim() || undefined,
        amenities: filters.amenities?.length ? filters.amenities : undefined,
        workModes: filters.workModes?.length ? filters.workModes : undefined,
        sellsTo: filters.sellsTo?.length ? filters.sellsTo : undefined,
        experience: filters.experience,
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
    const meta = res.meta as PageMeta & { facets?: ApiSearchFacets; didYouMean?: string };
    return {
      items: res.items.map((i) => toSummary(i, ctx)),
      nextCursor: page < (res.meta as PageMeta).totalPages ? String(page + 1) : null,
      total: res.meta.total,
      facets: meta.facets,
      didYouMean: meta.didYouMean || undefined,
      groups: {
        nearby: res.items.filter((i) => i.group === "NEARBY").map((i) => i.id),
        alsoAvailable: hasPlace ? res.items.filter((i) => i.group === "ALSO_AVAILABLE").map((i) => i.id) : [],
      },
    };
  },

  async suggest(text: string, countryCode: string, signal?: AbortSignal): Promise<Suggestion[]> {
    const q = text.trim();
    // Empty box: popular searches so the panel is never blank (S 4.3.6).
    // NO BACKEND YET: a popularity feed for the empty box (typed text gets real popular searches from the API).
    if (q.length === 0) return ["bakery", "plumber", "dentist"].map((label) => ({ kind: "POPULAR" as const, label }));
    if (q.length < 2) return [];
    const rows = await api.get<ApiSuggestion[]>("/search/suggest", { query: { q, countryCode: countryCode || undefined }, signal, anonymous: true });
    // The API returns a slug without country and city, so a business suggestion runs a search for its name.
    // A category shows its full path and opens that category.
    return rows.map((s): Suggestion => {
      switch (s.type) {
        case "didYouMean": return { kind: "DID_YOU_MEAN", label: s.text };
        case "category": return { kind: "CATEGORY", label: s.text, href: s.categoryId ? `/search?cat=${encodeURIComponent(s.categoryId)}` : undefined };
        case "product": return { kind: "PRODUCT", label: s.text };
        case "popular": return { kind: "POPULAR", label: s.text };
        default: return { kind: "BUSINESS", label: s.text };
      }
    });
  },
};
