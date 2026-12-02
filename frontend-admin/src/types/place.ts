export type ValueMode = "auto" | "manual";

export interface Country {
  code: string;
  name: string;
}

export interface City {
  id: string;
  name: string;
  region: string;
  countryCode: string;
  district: string;
  radiusKm: number;
  radiusMode: ValueMode;
  hidden: boolean;
  recordsUsing: number;
}

export interface Region {
  id: string;
  name: string;
  countryCode: string;
  recordsUsing: number;
}

export interface Area {
  id: string;
  name: string;
  cityId: string;
  cityName: string;
  countryCode: string;
  centre: { lat: number; lng: number };
  centreMode: ValueMode;
  source: "GeoNames" | "Typed";
  listingsAndVenues: number;
  checkedCount: number;
  hidden: boolean;
}

export interface UpdateReportRow {
  id: string;
  kind: "moved_or_missing" | "admin_differs" | "changed_in_use" | "same_looking";
  place: string;
  adminValue?: string;
  geonamesValue?: string;
  note: string;
}

export type GeoUpdateSource = "GeoNames" | "Natural Earth";

export interface GeoUpdateStatus {
  source: GeoUpdateSource;
  available: string;
  lastAppliedAt: string | null;
  lastAppliedBy: string | null;
}

export type PlaceCreate =
  | { kind: "country"; code: string; name: string }
  | { kind: "region"; countryCode: string; name: string }
  | { kind: "city"; countryCode: string; name: string; regionId?: string; latitude?: number; longitude?: number; radiusKm?: number }
  | { kind: "area"; cityId: string; name: string };

export type PlaceEdit =
  | { kind: "city"; id: string; changes: Partial<Pick<City, "name" | "region" | "district" | "radiusKm" | "countryCode">> }
  | { kind: "city_auto_radius"; id: string }
  | { kind: "city_hide"; id: string; hidden: boolean }
  | { kind: "region"; id: string; changes: { name: string } }
  | { kind: "area"; id: string; changes: Partial<Pick<Area, "name" | "hidden">> }
  | { kind: "area_auto_centre"; id: string };
