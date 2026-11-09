import type { PriceRange } from "@/types/listing";
import type { SearchFilters, SearchSort } from "@/types/search";

export const SORTS: { value: SearchSort; label: string; needsPlace?: boolean }[] = [
  { value: "relevance", label: "Relevance" },
  { value: "recommended", label: "Recommended" },
  { value: "nearest", label: "Nearest", needsPlace: true },
  { value: "rating", label: "Highest rated" },
  { value: "reviews", label: "Most reviewed" },
  { value: "fastest", label: "Replies fastest" },
  { value: "newest", label: "Newest" },
];

export const RADII = [1, 5, 10, 25, 50] as const;
export const PRICE_RANGES: { value: PriceRange; label: string }[] = [
  { value: "BUDGET", label: "Budget" },
  { value: "MID_RANGE", label: "Mid-range" },
  { value: "PREMIUM", label: "Premium" },
  { value: "LUXURY", label: "Luxury" },
];

/** BL 9.17: "How they work" (Step 16 minus Legal structure) and "Who they sell to" (Step 17) filters. */
export type BusinessSearchFilters = SearchFilters & { workModes?: string[]; sellsTo?: string[] };

export interface SearchUrlState {
  q: string;
  sort: SearchSort;
  filters: BusinessSearchFilters;
}

/** Filters live in the URL so browser back restores the same results and filters (Rulebook 12.2, web difference 6). */
export function parseSearchParams(sp: URLSearchParams): SearchUrlState {
  const list = (k: string) => sp.getAll(k).filter(Boolean);
  const num = (k: string) => (sp.get(k) ? Number(sp.get(k)) : undefined);
  return {
    q: sp.get("q") ?? "",
    sort: (sp.get("sort") as SearchSort) || defaultSort(sp.get("q") ?? ""),
    filters: {
      includeOtherCities: sp.get("others") !== "0",
      categoryId: sp.get("cat") ?? undefined,
      radiusKm: num("radius"),
      area: sp.get("area") ?? undefined,
      openNow: sp.get("open") === "1" || undefined,
      onlineNow: sp.get("online") === "1" || undefined,
      priceRange: list("price") as PriceRange[],
      amenities: list("amenity"),
      experience: (num("exp") as 5 | 10 | undefined) ?? undefined,
      workModes: list("work"),
      sellsTo: list("sells"),
    },
  };
}

export function toSearchParams(s: SearchUrlState): URLSearchParams {
  const p = new URLSearchParams();
  if (s.q) p.set("q", s.q);
  if (s.sort !== defaultSort(s.q)) p.set("sort", s.sort);
  const f = s.filters;
  if (!f.includeOtherCities) p.set("others", "0");
  if (f.categoryId) p.set("cat", f.categoryId);
  if (f.radiusKm) p.set("radius", String(f.radiusKm));
  if (f.area) p.set("area", f.area);
  if (f.openNow) p.set("open", "1");
  if (f.onlineNow) p.set("online", "1");
  f.priceRange?.forEach((v) => p.append("price", v));
  f.amenities?.forEach((v) => p.append("amenity", v));
  if (f.experience) p.set("exp", String(f.experience));
  f.workModes?.forEach((v) => p.append("work", v));
  f.sellsTo?.forEach((v) => p.append("sells", v));
  return p;
}

export function activeFilterCount(f: BusinessSearchFilters) {
  return [
    !f.includeOtherCities,
    f.categoryId,
    f.radiusKm,
    f.area,
    f.priceRange?.length,
    f.amenities?.length,
    f.experience,
    f.workModes?.length,
    f.sellsTo?.length,
  ].filter(Boolean).length;
}

/** S 4.6.2: Relevance while there are words in the box (hidden when empty); Recommended when empty. */
export const defaultSort = (q: string): SearchSort => (q.trim() ? "relevance" : "recommended");
export const DEFAULT_RADIUS_KM = 10;
export const RADIUS_MIN_KM = 1;
export const RADIUS_MAX_KM = 50;
