import { api } from "@/lib/api-client";
import { isUuid, toCity, toCountry } from "./mappers";
import type { ApiArea, ApiCity, ApiCountry, ApiRegion } from "./api-types";
import type { City, Country, Region } from "@/types/geo";

const TTL_MS = 60_000;
const PAGE = 100;
const MAX_PAGES = 20;

const memo = new Map<string, { at: number; value: Promise<unknown> }>();
/** Small read-through cache so one screen asking three times costs one request; failures are never kept. */
function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at <= TTL_MS) return hit.value as Promise<T>;
  const value = load();
  memo.set(key, { at: Date.now(), value });
  value.catch(() => { if (memo.get(key)?.value === value) memo.delete(key); });
  return value;
}

async function allCities(countryCode: string): Promise<ApiCity[]> {
  const out: ApiCity[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await api.page<ApiCity>(`/places/countries/${countryCode}/cities`, { query: { page, limit: PAGE }, anonymous: true });
    out.push(...res.items);
    if (page >= res.meta.totalPages) break;
  }
  return out;
}

export interface CityContext {
  lat: number;
  lng: number;
  timezone: string;
  radiusKm: number;
  regionId?: string;
  regionName?: string;
}

/** Places come from NAAMPATA's own database (`/places/*`); nothing is geocoded through Google (ML 6.6). */
export const geoService = {
  countries(): Promise<Country[]> {
    return cached("countries", async () => (await api.get<ApiCountry[]>("/places/countries", { anonymous: true, next: { revalidate: 300 } })).map(toCountry));
  },

  /** Regions of a country for the place dialog, optionally filtered by a search text (server side). */
  async regions(countryCode: string, q?: string): Promise<Region[]> {
    const rows = await api.get<ApiRegion[]>(`/places/countries/${countryCode}/regions`, { query: { q: q?.trim() || undefined }, anonymous: true });
    return rows.map((r): Region => ({ id: r.id, name: r.name, countryCode }));
  },

  /**
   * One page of a country's cities for the place dialog: most populous first, names that start with `q` before names that
   * contain it; each city carries its region (R 4.11.4). Never loads the whole country (it can hold 150,000 rows).
   */
  async citiesPage(countryCode: string, opts: { q?: string; regionId?: string; page: number; limit?: number }): Promise<{ cities: City[]; page: number; totalPages: number; total: number }> {
    const res = await api.page<ApiCity>(`/places/countries/${countryCode}/cities`, {
      query: { q: opts.q?.trim() || undefined, regionId: opts.regionId, page: opts.page, limit: opts.limit ?? 40 },
      anonymous: true,
    });
    return { cities: res.items.filter((c) => !c.hidden).map(toCity), page: opts.page, totalPages: res.meta.totalPages, total: res.meta.total };
  },

  places(countryCode: string): Promise<{ regions: Region[]; cities: City[] }> {
    return cached(`places:${countryCode}`, async () => {
      const [regions, cities] = await Promise.all([
        api.get<ApiRegion[]>(`/places/countries/${countryCode}/regions`, { anonymous: true }),
        allCities(countryCode),
      ]);
      return {
        regions: regions.map((r): Region => ({ id: r.id, name: r.name, countryCode })),
        cities: cities.filter((c) => !c.hidden).map(toCity),
      };
    });
  },

  /** One city with its centre point, time zone and radius (city table; never geocoded, BL 4.0.1). */
  async cityContext(cityId: string): Promise<CityContext | null> {
    if (!isUuid(cityId)) return null;
    const c = await cached(`city:${cityId}`, () => api.get<ApiCity>(`/places/cities/${cityId}`, { anonymous: true }));
    if (c.latitude == null || c.longitude == null) return null;
    return { lat: c.latitude, lng: c.longitude, timezone: c.timeZone ?? "", radiusKm: c.radiusKm ?? 25, regionId: c.region?.id, regionName: c.region?.name };
  },

  /** The region of one city as the API stores it, even when the city has no centre point; null region = the DB has none (R 4.11.4.2). */
  async cityRegion(cityId: string): Promise<{ regionId?: string; regionName?: string } | null> {
    if (!isUuid(cityId)) return null;
    const c = await cached(`city:${cityId}`, () => api.get<ApiCity>(`/places/cities/${cityId}`, { anonymous: true }));
    return { regionId: c.region?.id, regionName: c.region?.name };
  },

  /** Up to 5 stored areas of a city whose name matches `q` (BL 4.4.12). */
  async areas(cityId: string, q: string): Promise<string[]> {
    if (!isUuid(cityId)) return [];
    const res = await api.page<ApiArea>(`/places/cities/${cityId}/areas`, { query: { q: q.trim() || undefined, limit: 5 }, anonymous: true });
    return res.items.map((a) => a.name);
  },

  /**
   * "Use my current location": our own API picks the stored city nearest to the point (no Google Geocoding or Places).
   * The point is used only for this call and never stored (ML 5.3.1, Rulebook 4.4.10). Null when no city is close.
   */
  async cityForPoint(point: { lat: number; lng: number }): Promise<City | null> {
    const city = await api.get<ApiCity | null>("/places/nearest", { query: { lat: point.lat, lng: point.lng }, anonymous: true });
    return city && !city.hidden ? toCity(city) : null;
  },

  async cityBySlug(countrySlug: string, citySlug: string): Promise<City | null> {
    const country = (await geoService.countries()).find((c) => c.slug === countrySlug);
    if (!country) return null;
    // Asked for by slug: a big country has far more cities than one list holds.
    const res = await api.page<ApiCity>(`/places/countries/${country.code}/cities`, { query: { slug: citySlug, limit: 1 }, anonymous: true });
    const row = res.items.find((c) => !c.hidden);
    return row ? toCity(row) : null;
  },
};
