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

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export interface CityContext {
  lat: number;
  lng: number;
  timezone: string;
  radiusKm: number;
}

/** Places come from NAAMPATA's own database (`/places/*`); nothing is geocoded through Google (ML 6.6). */
export const geoService = {
  countries(): Promise<Country[]> {
    return cached("countries", async () => (await api.get<ApiCountry[]>("/places/countries", { anonymous: true, next: { revalidate: 300 } })).map(toCountry));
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
    return { lat: c.latitude, lng: c.longitude, timezone: c.timeZone ?? "UTC", radiusKm: c.radiusKm };
  },

  /** Up to 5 stored areas of a city whose name matches `q` (BL 4.4.12). */
  async areas(cityId: string, q: string): Promise<string[]> {
    if (!isUuid(cityId)) return [];
    const res = await api.page<ApiArea>(`/places/cities/${cityId}/areas`, { query: { q: q.trim() || undefined, limit: 5 }, anonymous: true });
    return res.items.map((a) => a.name);
  },

  /**
   * The point is used only for this call and never stored (ML 5.3.1, Rulebook 4.4.10). The API has no
   * "which city is this point in" endpoint, so the nearest city whose own radius holds the point is found here.
   * NO BACKEND YET: server-side point-to-city lookup.
   */
  async cityForPoint(point: { lat: number; lng: number }): Promise<City | null> {
    const countries = await geoService.countries();
    const lists = await Promise.all(countries.map((c) => cached(`cities-raw:${c.code}`, () => allCities(c.code))));
    let best: { city: ApiCity; d: number } | null = null;
    for (const city of lists.flat()) {
      if (city.hidden || city.latitude == null || city.longitude == null) continue;
      const d = km(point, { lat: city.latitude, lng: city.longitude });
      if (d <= city.radiusKm && (!best || d < best.d)) best = { city, d };
    }
    return best ? toCity(best.city) : null;
  },

  async cityBySlug(countrySlug: string, citySlug: string): Promise<City | null> {
    const country = (await geoService.countries()).find((c) => c.slug === countrySlug);
    if (!country) return null;
    return (await geoService.places(country.code)).cities.find((c) => c.slug === citySlug) ?? null;
  },
};
