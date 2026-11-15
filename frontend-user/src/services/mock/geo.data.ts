import type { City, Country, Region } from "@/types/geo";
import { applyMoreGeo } from "./geo.more";

export const countries: Country[] = [
  { code: "US", name: "United States", slug: "us" },
  { code: "CA", name: "Canada", slug: "ca" },
  { code: "GB", name: "United Kingdom", slug: "gb" },
];

export const regions: Region[] = [
  { id: "us-tx", name: "Texas", countryCode: "US" },
  { id: "us-il", name: "Illinois", countryCode: "US" },
  { id: "us-co", name: "Colorado", countryCode: "US" },
  { id: "us-ma", name: "Massachusetts", countryCode: "US" },
  { id: "ca-on", name: "Ontario", countryCode: "CA" },
  { id: "gb-en", name: "England", countryCode: "GB" },
  { id: "us-ny", name: "New York", countryCode: "US" },
];

export const cities: City[] = [
  { id: "4671654", name: "Austin", slug: "austin", region: "Texas", countryCode: "US" },
  { id: "4887398", name: "Chicago", slug: "chicago", region: "Illinois", countryCode: "US" },
  { id: "5419384", name: "Denver", slug: "denver", region: "Colorado", countryCode: "US" },
  { id: "4699066", name: "Houston", slug: "houston", region: "Texas", countryCode: "US" },
  { id: "4684888", name: "Dallas", slug: "dallas", region: "Texas", countryCode: "US" },
  { id: "4930956", name: "Boston", slug: "boston", region: "Massachusetts", countryCode: "US" },
  { id: "6167865", name: "Toronto", slug: "toronto", region: "Ontario", countryCode: "CA" },
  { id: "2643743", name: "London", slug: "london", region: "England", countryCode: "GB" },
  { id: "2643123", name: "Manchester", slug: "manchester", region: "England", countryCode: "GB" },
  { id: "5128581", name: "New York", slug: "new-york", region: "New York", countryCode: "US" },
];

/** Stored centre points (GeoNames-style), used for the demo's distances and GPS-to-city step. */
export const cityCentres: Record<string, { lat: number; lng: number }> = {
  "4671654": { lat: 30.2672, lng: -97.7431 },
  "4887398": { lat: 41.8781, lng: -87.6298 },
  "5419384": { lat: 39.7392, lng: -104.9903 },
  "4699066": { lat: 29.7604, lng: -95.3698 },
  "4684888": { lat: 32.7767, lng: -96.797 },
  "4930956": { lat: 42.3601, lng: -71.0589 },
  "6167865": { lat: 43.6532, lng: -79.3832 },
  "2643743": { lat: 51.5074, lng: -0.1278 },
  "2643123": { lat: 53.4808, lng: -2.2426 },
  "5128581": { lat: 40.7128, lng: -74.006 },
};

/** Admin-editable place aliases (S 4.3.10, Rulebook 4.4.7.1): the selector offers the official name. */
export const placeAliases: Record<string, string> = {
  nyc: "5128581",
  "big apple": "5128581",
  atx: "4671654",
  chi: "4887398",
  "chi-town": "4887398",
  "mile high": "5419384",
};

/** Time zone and centre of the extra major cities (the pin screen opens on the centre; the hours step follows the zone). */
export const extraCityMeta = applyMoreGeo(countries, regions, cities, cityCentres);
