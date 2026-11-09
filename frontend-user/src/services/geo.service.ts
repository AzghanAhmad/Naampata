import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { delay } from "./mock/delay";
import { cities, cityCentres, countries, regions } from "./mock/geo.data";
import type { City, Country, Region } from "@/types/geo";

/** Places come from NAAMPATA's own GeoNames copy; nothing is geocoded through Google (ML 6.6). */
export const geoService = {
  countries(): Promise<Country[]> {
    if (useMocks) return delay(countries, 50);
    return api.get<Country[]>("/geo/countries", { next: { revalidate: 86400 } });
  },
  places(countryCode: string): Promise<{ regions: Region[]; cities: City[] }> {
    if (useMocks) {
      return delay({ regions: regions.filter((r) => r.countryCode === countryCode), cities: cities.filter((c) => c.countryCode === countryCode) }, 80);
    }
    return api.get(`/geo/countries/${countryCode}/places`);
  },
  /** Server-side in production: the point is sent for this request only and never stored (ML 5.3.1, Rulebook 4.4.10). */
  async cityForPoint(point: { lat: number; lng: number }): Promise<City | null> {
    if (useMocks) {
      const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
        const r = (d: number) => (d * Math.PI) / 180;
        const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
        return 12742 * Math.asin(Math.sqrt(h));
      };
      // TODO(spec): the real city radius is per city (Rulebook 4.4.9); the demo uses a flat 40 km.
      const best = cities.map((c) => ({ c, d: km(point, cityCentres[c.id]) })).sort((x, y) => x.d - y.d)[0];
      return best && best.d <= 40 ? best.c : null;
    }
    return api.post<City | null>("/geo/resolve", point);
  },
  cityBySlug(countrySlug: string, citySlug: string): Promise<City | null> {
    if (useMocks) {
      const country = countries.find((c) => c.slug === countrySlug);
      return delay(cities.find((c) => c.slug === citySlug && c.countryCode === country?.code) ?? null, 0);
    }
    return api.get(`/geo/cities/${countrySlug}/${citySlug}`);
  },
};
