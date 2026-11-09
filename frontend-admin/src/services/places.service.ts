import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { Area, City, GeoUpdateSource, GeoUpdateStatus, PlaceEdit, Region, UpdateReportRow } from "@/types/place";
import { delay, fail } from "./mock/delay";
import { areas, cities, geoUpdates, regions, updateReport } from "./mock/places";
import { recordAudit } from "./mock/audit";
import { currentActor, matches } from "./mock/helpers";

/** Records each edit would touch; shown before the confirm (Rulebook 4.4.10.2). */
function affectedBy(edit: PlaceEdit): number {
  if (edit.kind === "region") return regions.find((r) => r.id === edit.id)?.recordsUsing ?? 0;
  if (edit.kind === "area" || edit.kind === "area_auto_centre") return areas.find((a) => a.id === edit.id)?.listingsAndVenues ?? 0;
  return cities.find((c) => c.id === edit.id)?.recordsUsing ?? 0;
}

/** Places (AP 4.18). */
export const placesService = {
  async cities(country: string, q?: string): Promise<City[]> {
    if (useMocks) return delay(cities.filter((c) => c.countryCode === country && matches([c.name, c.region, c.district], q)));
    return api.get<City[]>("/admin/places/cities", { query: { country, q } });
  },
  async regions(country: string, q?: string): Promise<Region[]> {
    if (useMocks) return delay(regions.filter((r) => r.countryCode === country && matches([r.name], q)));
    return api.get<Region[]>("/admin/places/regions", { query: { country, q } });
  },
  async areas(country: string, q?: string): Promise<Area[]> {
    if (useMocks) return delay(areas.filter((a) => a.countryCode === country && matches([a.name, a.cityName], q)));
    return api.get<Area[]>("/admin/places/areas", { query: { country, q } });
  },
  async updateReport(country: string, q?: string): Promise<UpdateReportRow[]> {
    if (useMocks) return delay(updateReport.filter((r) => matches([r.place, r.note], q)));
    return api.get<UpdateReportRow[]>("/admin/places/update-report", { query: { country, q } });
  },

  async geoUpdates(): Promise<GeoUpdateStatus[]> {
    if (useMocks) return delay(geoUpdates);
    return api.get<GeoUpdateStatus[]>("/admin/places/geo-updates");
  },

  /** APPLY_GEO_UPDATE (AP 6.2): Super Admin only; values set by hand are kept and listed in the update report. */
  async applyGeoUpdate(source: GeoUpdateSource): Promise<GeoUpdateStatus> {
    if (useMocks) {
      const status = geoUpdates.find((g) => g.source === source);
      if (!status) return fail(404, "NOT_FOUND", "Update not found.");
      status.lastAppliedAt = new Date().toISOString();
      status.lastAppliedBy = currentActor().name;
      recordAudit({ action: `${source} update applied`, target: "Geo database", newValue: status.available });
      return delay(status, 600);
    }
    return api.post<GeoUpdateStatus>("/admin/places/geo-updates/apply", { source });
  },

  async previewImpact(edit: PlaceEdit): Promise<number> {
    if (useMocks) return delay(affectedBy(edit), 200);
    return api.post<number>("/admin/places/impact", edit);
  },

  async apply(edit: PlaceEdit): Promise<void> {
    if (useMocks) {
      const affected = affectedBy(edit);
      if (edit.kind === "city" || edit.kind === "city_auto_radius" || edit.kind === "city_hide") {
        const city = cities.find((c) => c.id === edit.id);
        if (!city) return fail(404, "NOT_FOUND", "City not found.");
        const old = JSON.stringify(city);
        if (edit.kind === "city") {
          Object.assign(city, edit.changes);
          if (edit.changes.radiusKm !== undefined) city.radiusMode = "manual";
        }
        if (edit.kind === "city_auto_radius") city.radiusMode = "auto";
        if (edit.kind === "city_hide") city.hidden = edit.hidden;
        recordAudit({ action: edit.kind === "city_hide" ? (edit.hidden ? "City hidden" : "City shown") : "City edited", target: `City ${city.name}`, oldValue: old, newValue: JSON.stringify(city), note: `${affected} records affected` });
      } else if (edit.kind === "region") {
        const region = regions.find((r) => r.id === edit.id);
        if (!region) return fail(404, "NOT_FOUND", "Region not found.");
        const old = region.name;
        region.name = edit.changes.name;
        recordAudit({ action: "Region renamed", target: `Region ${region.id}`, oldValue: old, newValue: region.name, note: `${affected} records affected` });
      } else {
        const area = areas.find((a) => a.id === edit.id);
        if (!area) return fail(404, "NOT_FOUND", "Area not found.");
        const old = JSON.stringify(area);
        if (edit.kind === "area") Object.assign(area, edit.changes);
        else area.centreMode = "auto";
        recordAudit({ action: "Area edited", target: `Area ${area.name}`, oldValue: old, newValue: JSON.stringify(area), note: `${affected} records affected` });
      }
      return delay(undefined);
    }
    return api.post<void>("/admin/places/edits", edit);
  },
};
