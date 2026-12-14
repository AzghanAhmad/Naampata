import type { SearchPlace } from "@/types/search";

/** The name shown for a place; "Worldwide" when no country is chosen. */
export function placeTitle(p: SearchPlace, countryName?: string): string {
  if (p.placeName) return p.placeName;
  return p.countryCode ? countryName || p.countryCode : "Worldwide";
}

/** "Gujranwala, Punjab" for a city that knows its region, otherwise the plain name (R 4.11.4.6). */
export function placeDisplay(p: SearchPlace, countryName?: string): string {
  return p.placeKind === "CITY" && p.regionName ? `${p.placeName}, ${p.regionName}` : placeTitle(p, countryName);
}

export const WORLDWIDE: SearchPlace = { countryCode: "", placeName: "Worldwide" };

/** A remembered place from an older build may lack placeKind; an id that is not marked REGION is a city. */
export const isCityPlace = (p: SearchPlace) => !!p.placeId && p.placeKind !== "REGION";

export interface WidenTarget {
  /** Name on the button: "Widen to Sindh". */
  label: string;
  place: SearchPlace;
}

/**
 * The next wider place (R 4.11.4.2): city -> its region -> its country -> worldwide; null at worldwide.
 * A city without a known region goes straight to its country.
 */
export function widenPlace(p: SearchPlace, countryName?: string): WidenTarget | null {
  if (isCityPlace(p) && p.regionId && p.regionName) {
    return { label: p.regionName, place: { countryCode: p.countryCode, placeId: p.regionId, placeName: p.regionName, placeKind: "REGION" } };
  }
  if (p.countryCode && (p.placeId || p.placeName)) return { label: countryName || p.countryCode, place: { countryCode: p.countryCode } };
  if (p.countryCode) return { label: "Worldwide", place: WORLDWIDE };
  return null;
}

/** The API's filter for a chosen place: a city or region id, a country code, or nothing for worldwide. */
export function placeFilter(p: SearchPlace): { placeId?: string; placeKind?: "CITY" | "REGION" } {
  if (p.placeId) return { placeId: p.placeId, placeKind: p.placeKind === "REGION" ? "REGION" : "CITY" };
  return p.countryCode ? { placeId: p.countryCode } : {};
}
