import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { Area, City, Country, GeoUpdateSource, GeoUpdateStatus, PlaceCreate, PlaceEdit, Region, UpdateReportRow } from "@/types/place";
import { delay, fail } from "./mock/delay";
import { geoUpdates, updateReport } from "./mock/places";
import { matches } from "./mock/helpers";

/* ------------------------------------------------------------------------------------------------
 * The API's places (backend/src/places). Reads are public; writes need places.manage and answer with
 * `affectedListings`, the number of business locations the change touches.
 * ---------------------------------------------------------------------------------------------- */

interface ApiCity {
  id: string;
  countryCode: string;
  regionId: string | null;
  name: string;
  radiusKm: number | null;
  radiusIsManual: boolean;
  hidden: boolean;
  region: { id: string; name: string } | null;
}

interface ApiRegion {
  id: string;
  name: string;
}

interface ApiArea {
  id: string;
  cityId: string;
  name: string;
}

interface Edited {
  affectedListings: number;
}

const LIST_LIMIT = 100;

function toCity(c: ApiCity): City {
  return {
    id: c.id,
    name: c.name,
    region: c.region?.name ?? "—",
    countryCode: c.countryCode,
    // NO BACKEND YET: the API has no district and no record count per city (the count comes back after an edit).
    district: "",
    radiusKm: c.radiusKm ?? 0,
    radiusMode: c.radiusIsManual ? "manual" : "auto",
    hidden: c.hidden,
    recordsUsing: 0,
  };
}

async function loadCities(country: string, q?: string): Promise<ApiCity[]> {
  const page = await api.page<ApiCity>(`/places/countries/${country}/cities`, { query: { q: q?.trim() || undefined, limit: LIST_LIMIT, sortBy: "name", sortOrder: "asc" } });
  return page.items;
}

/** Places (AP 4.18). */
export const placesService = {
  async countries(): Promise<Country[]> {
    const list = await api.get<{ code: string; name: string }[]>("/places/countries");
    return list.map((c) => ({ code: c.code, name: c.name }));
  },

  async cities(country: string, q?: string): Promise<City[]> {
    return (await loadCities(country, q)).map(toCity);
  },

  async regions(country: string, q?: string): Promise<Region[]> {
    const list = await api.get<ApiRegion[]>(`/places/countries/${country}/regions`);
    return list.filter((r) => matches([r.name], q)).map((r) => ({ id: r.id, name: r.name, countryCode: country, recordsUsing: 0 }));
  },

  /** Areas belong to a city, so this reads the country's cities and then each city's areas. */
  async areas(country: string, q?: string): Promise<Area[]> {
    const cities = await loadCities(country);
    const lists = await Promise.all(cities.map(async (c) => ({ city: c, page: await api.page<ApiArea>(`/places/cities/${c.id}/areas`, { query: { limit: LIST_LIMIT } }) })));
    return lists
      .flatMap(({ city, page }) => page.items.map((a) => ({ a, city })))
      .filter(({ a, city }) => matches([a.name, city.name], q))
      .map(({ a, city }) => ({
        id: a.id,
        name: a.name,
        cityId: city.id,
        cityName: city.name,
        countryCode: country,
        // NO BACKEND YET: area centre points, source, usage counts and checks are not in the API.
        centre: { lat: 0, lng: 0 },
        centreMode: "auto" as const,
        source: "Typed" as const,
        listingsAndVenues: 0,
        checkedCount: 0,
        hidden: false,
      }));
  },

  // NO BACKEND YET: the GeoNames update report; the screen hides this tab outside mock mode.
  async updateReport(country: string, q?: string): Promise<UpdateReportRow[]> {
    if (!useMocks) return fail(501, "NOT_AVAILABLE", "The update report is not available yet.");
    return delay(updateReport.filter((r) => matches([r.place, r.note], q)));
  },

  // NO BACKEND YET: GeoNames and Natural Earth updates.
  async geoUpdates(): Promise<GeoUpdateStatus[]> {
    if (!useMocks) return fail(501, "NOT_AVAILABLE", "Geo updates are not available yet.");
    return delay(geoUpdates);
  },

  // NO BACKEND YET: see geoUpdates().
  async applyGeoUpdate(source: GeoUpdateSource): Promise<GeoUpdateStatus> {
    if (!useMocks) return fail(501, "NOT_AVAILABLE", "Geo updates are not available yet.");
    const status = geoUpdates.find((g) => g.source === source);
    if (!status) return fail(404, "NOT_FOUND", "Update not found.");
    status.lastAppliedAt = new Date().toISOString();
    return delay(status, 600);
  },

  /** Adds a country, region, city or area (POST /places/...). */
  async create(input: PlaceCreate): Promise<void> {
    if (useMocks) return fail(501, "NOT_AVAILABLE", "Adding places is not available in demo mode.");
    switch (input.kind) {
      case "country":
        await api.post("/places/countries", { code: input.code, name: input.name });
        return;
      case "region":
        await api.post("/places/regions", { countryCode: input.countryCode, name: input.name });
        return;
      case "city":
        await api.post("/places/cities", { countryCode: input.countryCode, name: input.name, regionId: input.regionId, latitude: input.latitude, longitude: input.longitude, radiusKm: input.radiusKm });
        return;
      case "area":
        await api.post("/places/areas", { cityId: input.cityId, name: input.name });
        return;
    }
  },

  /** The API reports how many records an edit touched only after saving it, so there is no count before the confirm. */
  async previewImpact(): Promise<number | null> {
    return null;
  },

  /** Returns the number of records the change touched (`affectedListings`). */
  async apply(edit: PlaceEdit): Promise<number> {
    switch (edit.kind) {
      case "city": {
        const body: Record<string, unknown> = {};
        if (edit.changes.name !== undefined) body.name = edit.changes.name;
        if (edit.changes.radiusKm !== undefined) {
          body.radiusKm = edit.changes.radiusKm;
          body.radiusIsManual = true;
        }
        if (edit.changes.region !== undefined) {
          const city = await api.get<ApiCity>(`/places/cities/${edit.id}`);
          const region = (await api.get<ApiRegion[]>(`/places/countries/${city.countryCode}/regions`)).find((r) => r.name === edit.changes.region);
          if (!region) return fail(422, "REGION_NOT_FOUND", "Choose one of the regions listed for this country.");
          body.regionId = region.id;
        }
        return (await api.patch<Edited>(`/places/cities/${edit.id}`, body)).affectedListings;
      }
      case "city_auto_radius":
        return (await api.patch<Edited>(`/places/cities/${edit.id}`, { radiusIsManual: false })).affectedListings;
      case "city_hide":
        return (await api.patch<Edited>(`/places/cities/${edit.id}`, { hidden: edit.hidden })).affectedListings;
      case "region":
        return (await api.patch<Edited>(`/places/regions/${edit.id}`, { name: edit.changes.name })).affectedListings;
      case "area":
        return (await api.patch<Edited>(`/places/areas/${edit.id}`, edit.changes)).affectedListings;
      case "area_auto_centre":
        // NO BACKEND YET: areas have no centre point in the API.
        return fail(422, "NOT_AVAILABLE", "Area centre points are not available yet.");
    }
  },
};
