/** BL 4.4.6 / 4.4.7: a listing that works from a home shows its area and city only. One rule for every public screen. */
export const isHomeBasedListing = (modes: readonly string[] | null | undefined): boolean => (modes ?? []).includes("HOME_BASED");

/** "Area, City" for a home-based listing, never the street. */
export function areaCityLine(a: { area?: string; cityName: string }): string {
  return [a.area, a.cityName].filter(Boolean).join(", ");
}
