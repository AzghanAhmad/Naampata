import type { SearchProvider } from "./search-provider";
import type { SearchQuery, SearchResultPage, Suggestion } from "@/types/search";
import type { ListingSummary } from "@/types/listing";
import { listings } from "@/services/mock/listings.data";
import { categories } from "@/services/mock/categories.data";
import { cities, cityCentres, regions } from "@/services/mock/geo.data";
import { delay, fail } from "@/services/mock/delay";
import { toSummary } from "@/services/mappers";
import { listingPath } from "@/services/listing.service";
import { isOpenNow } from "@/lib/hours";

const POPULAR = ["bakery", "plumber", "dentist", "mobile repair", "web design"];
const PAGE_SIZE = 20; // RESULTS_PER_PAGE
const DEFAULT_RADIUS_KM = 10;
const REACH_ORDER: Record<string, number> = { Local: 0, Regional: 1, National: 2, International: 3 };

const matches = (text: string, q: string) => text.toLowerCase().includes(q);

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

type Row = { l: (typeof listings)[number]; nearby: boolean; distance?: number };

export const mockSearchProvider: SearchProvider = {
  id: "mock",
  async search(query: SearchQuery): Promise<SearchResultPage> {
    const q = query.q.trim().slice(0, 100).toLowerCase(); // S 6.2.1: the cap is enforced here too
    // Lets the failure states be demonstrated without a backend.
    if (q === "error") return fail(503, "SEARCH_UNAVAILABLE", "Search isn't working right now. Try again in a moment.");
    if (q === "ratelimit") return fail(429, "RATE_LIMITED", "Too many searches");
    if (query.cursor === "stale") return fail(410, "STALE_CURSOR", "Your results have moved on. Refresh to see the latest.");

    const f = query.filters;
    const { placeId, placeKind, countryCode } = query.place;
    const viewerCity = placeKind === "CITY" ? cities.find((c) => c.id === placeId) : undefined;
    const viewerRegion = placeKind === "REGION" ? regions.find((r) => r.id === placeId) : undefined;
    const regionName = viewerRegion?.name ?? viewerCity?.region;
    const hasPlace = Boolean(placeId);
    const inPlace = (cityId: string) =>
      viewerCity ? cityId === viewerCity.id : viewerRegion ? cities.find((c) => c.id === cityId)?.region === viewerRegion.name : true;

    // Step 3 is a list check against the service area, never map geometry (S 3.1.5). Scope is one country (S 3.5.1).
    let rows = listings.filter((l) => {
      if (l.state !== "LIVE") return false;
      const sa = l.serviceArea;
      if (countryCode && l.address.countryCode !== countryCode) {
        const covers =
          (sa.kind === "INTERNATIONAL" && (sa.countries === "WORLDWIDE" || sa.countries.includes(countryCode))) ||
          (sa.kind === "NATIONAL" && sa.countryCode === countryCode);
        if (!covers) return false;
      }
      if (!hasPlace || inPlace(l.address.cityId)) return true;
      if (sa.kind === "CITY") return sa.cityId === placeId;
      if (sa.kind === "REGIONAL") return sa.regionName === regionName;
      return true;
    });
    if (q) {
      rows = rows.filter(
        (l) =>
          matches(l.name, q) ||
          l.primaryCategory.path.some((p) => matches(p, q)) ||
          l.products.some((p) => matches(p, q)) ||
          (l.tagline && matches(l.tagline, q)) ||
          (l.description && matches(l.description, q)),
      );
    }
    if (f.categoryId) {
      const cat = categories.find((c) => c.id === f.categoryId);
      rows = rows.filter((l) => l.primaryCategory.id === f.categoryId || (cat && l.primaryCategory.path.includes(cat.name)));
    }
    // "Open now" means "can help you now": hours, or online right now for an online-only listing (S 4.5.11).
    if (f.openNow) rows = rows.filter((l) => (l.hours ? isOpenNow(l.hours) : l.deliveryLabel === "Online"));
    // TODO(spec): the demo has no online-status flag; online listings count as online.
    if (f.onlineNow) rows = rows.filter((l) => l.deliveryLabel === "Online" || l.deliveryLabel === "In person and online");
    if (f.priceRange?.length) rows = rows.filter((l) => l.priceRange && f.priceRange!.includes(l.priceRange));
    if (f.amenities?.length) rows = rows.filter((l) => f.amenities!.every((a) => l.amenities.includes(a)));
    if (f.area) rows = rows.filter((l) => l.address.area && matches(l.address.area, f.area!.toLowerCase()));
    if (f.experience) rows = rows.filter((l) => l.yearEstablished && new Date().getFullYear() - l.yearEstablished >= f.experience!);

    // The radius shrinks the Nearby group only, and only for a city (S 3.4.4).
    const radius = f.radiusKm ?? DEFAULT_RADIUS_KM;
    const anchor = viewerCity ? cityCentres[viewerCity.id] : viewerRegion ? cityCentres[cities.find((c) => c.region === viewerRegion.name)?.id ?? ""] : undefined;
    let kept: Row[] = rows.map((l) => {
      const nearby = hasPlace && !!l.address.pin && l.deliveryLabel !== "Online" && inPlace(l.address.cityId);
      return { l, nearby, distance: nearby && l.address.pin && anchor ? Math.round(km(anchor, l.address.pin) * 10) / 10 : undefined };
    });
    kept = kept.filter((x) => !(x.nearby && viewerCity && x.distance !== undefined && x.distance > radius));
    // Switch OFF shows the Nearby group only (S 4.5.4).
    if (!f.includeOtherCities && hasPlace) kept = kept.filter((x) => x.nearby);

    const score = (x: Row) => x.l.rating.average * 10 + Math.log(x.l.rating.count + 1) + x.l.counts.contacts / 1000;
    const byId = (a: Row, b: Row) => a.l.id.localeCompare(b.l.id); // every sort ends on the ID (S 6.5.1)
    const primary = (a: Row, b: Row) => {
      switch (query.sort) {
        case "nearest":
          return (a.distance ?? 1e9) - (b.distance ?? 1e9);
        case "rating":
          return b.l.rating.average - a.l.rating.average;
        case "reviews":
          return b.l.rating.count - a.l.rating.count;
        case "newest":
          return b.l.createdAt.localeCompare(a.l.createdAt);
        case "fastest":
          return Number(b.l.fastResponse) - Number(a.l.fastResponse);
        default:
          // TODO(spec): the real score (Ranking S 9) is backend-only; the demo orders by rating and activity.
          return score(b) - score(a);
      }
    };
    const reach = (x: Row) => REACH_ORDER[x.l.reach] ?? 3;
    // Reach level leads the Also-available group only under Recommended and Nearest; otherwise it is a tie-break (S 3.2.0.1).
    const sortGroup = (g: Row[], leadWithReach: boolean) =>
      [...g].sort((a, b) =>
        leadWithReach ? reach(a) - reach(b) || primary(a, b) || byId(a, b) : primary(a, b) || reach(a) - reach(b) || byId(a, b),
      );
    const leadReach = query.sort === "recommended" || query.sort === "nearest";
    const ordered = hasPlace
      ? [...sortGroup(kept.filter((x) => x.nearby), false), ...sortGroup(kept.filter((x) => !x.nearby), leadReach)]
      : sortGroup(kept, false);

    const start = query.cursor ? ordered.findIndex((x) => x.l.id === query.cursor) + 1 : 0;
    const slice = ordered.slice(start, start + PAGE_SIZE);
    const last = slice[slice.length - 1];
    const summaries: ListingSummary[] = slice.map((x) => ({ ...toSummary(x.l), distanceKm: x.nearby ? x.distance : undefined }));
    return delay(
      {
        items: summaries,
        nextCursor: start + PAGE_SIZE < ordered.length && last ? last.l.id : null,
        total: ordered.length,
        groups: {
          nearby: slice.filter((x) => x.nearby).map((x) => x.l.id),
          alsoAvailable: hasPlace ? slice.filter((x) => !x.nearby).map((x) => x.l.id) : [],
        },
        didYouMean: q === "bakry" ? "bakery" : undefined,
      },
      450,
    );
  },

  async suggest(text: string): Promise<Suggestion[]> {
    const q = text.trim().toLowerCase();
    // Empty box: popular searches, so the panel is never blank (S 4.3.6, Rulebook 5.4.4).
    if (q.length === 0) return delay(POPULAR.slice(0, 3).map((label) => ({ kind: "POPULAR" as const, label })), 80);
    if (q.length < 2) return [];
    const out: Suggestion[] = [];
    if (q === "bakry") out.push({ kind: "DID_YOU_MEAN", label: "bakery" });
    listings
      .filter((l) => l.state === "LIVE" && matches(l.name, q))
      .slice(0, 4)
      .forEach((l) =>
        out.push({
          kind: "BUSINESS",
          label: l.name,
          sublabel: `${l.rating.count ? `${l.rating.average.toFixed(1)} ★ · ` : ""}${l.address.cityName}`,
          href: listingPath(l),
        }),
      );
    categories
      .filter((c) => matches(c.name, q))
      .slice(0, 3)
      .forEach((c) => out.push({ kind: "CATEGORY", label: c.name, sublabel: c.path.join(" › ") }));
    const seen = new Set<string>();
    listings.forEach((l) =>
      l.products.forEach((p) => {
        if (matches(p, q) && !seen.has(p) && seen.size < 3) {
          seen.add(p);
          out.push({ kind: "PRODUCT", label: p, sublabel: l.primaryCategory.name });
        }
      }),
    );
    POPULAR.filter((p) => matches(p, q))
      .slice(0, 3)
      .forEach((p) => out.push({ kind: "POPULAR", label: p }));
    out.push({ kind: "SEARCH", label: `Search "${text.trim()}"` });
    return delay(out, 120);
  },
};
