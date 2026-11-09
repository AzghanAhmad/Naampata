import type { Listing, ListingSummary, ReachBadge, ServiceArea } from "@/types/listing";

type Loc = Pick<ListingSummary, "deliveryLabel" | "address" | "serviceArea" | "areaChecked" | "distanceKm">;

/** Words for the place a service area covers (Rulebook 4.9.1 "Serves …" rows). */
export function servesWords(sa: ServiceArea | undefined, own: Listing["address"], viewerCountryName?: string) {
  if (!sa || sa.kind === "CITY") return `Serves ${sa?.cityName ?? own.cityName}`;
  if (sa.kind === "REGIONAL") return `Serves ${sa.regionName ?? own.cityName}`;
  if (sa.kind === "NATIONAL") return `Serves ${sa.countryName ?? own.countryName}`;
  if (sa.countries === "WORLDWIDE") return "Serves everywhere";
  // TODO(spec): Rulebook 4.9.1 says "Serves [the viewer's country]"; the card does not yet know the viewer's country.
  return `Serves ${viewerCountryName ?? own.countryName}`;
}

/**
 * BL 9.10 / Rulebook 4.9.1: exactly one location line. A distance number shows only when it was earned by a
 * real pin; a CHECKED area joins it right after the distance (Rulebook 4.9.1.1); otherwise words, never a number.
 */
export function locationLine(l: Loc) {
  const hasDistance = l.distanceKm !== undefined;
  const area = hasDistance && l.areaChecked && l.address.area ? ` · ${l.address.area}` : "";
  if (l.deliveryLabel === "Online") return "Online";
  if (l.deliveryLabel === "In person and online") {
    return hasDistance ? `${l.distanceKm} km away${area} · Also online` : `Online · ${servesWords(l.serviceArea, l.address)}`;
  }
  if (hasDistance) return `${l.distanceKm} km away${area}`;
  return servesWords(l.serviceArea, l.address);
}

/** BL 9.11: a business card's reach badge is its service area. */
export function reachBadge(sa: ServiceArea | undefined, fallback: ReachBadge): ReachBadge {
  if (!sa) return fallback;
  return sa.kind === "CITY" ? "Local" : sa.kind === "REGIONAL" ? "Regional" : sa.kind === "NATIONAL" ? "National" : "International";
}
