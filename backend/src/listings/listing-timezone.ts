import { ListingKind } from "@prisma/client";

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The city id of a venue picked "somewhere else" on an event or auction; null otherwise. */
export function venueCityId(details: unknown): string | null {
  const venue = obj(obj(details).venue);
  return venue.source === "ELSEWHERE" && typeof venue.cityId === "string" ? venue.cityId : null;
}

/**
 * An offer or opportunity always runs on its listing's (business location's) city time zone (OF 5.6). An event or auction at a venue
 * somewhere else uses that venue's city; every other case uses the listing's. A zone sent by the client is never trusted.
 * Returns the zone the item must carry, or null when no zone is known (the stored value is then left as it is).
 */
export function itemZone(kind: ListingKind, details: unknown, listingZone: string | null, venueZone: string | null): string | null {
  const elsewhere = (kind === ListingKind.EVENT || kind === ListingKind.AUCTION) && venueCityId(details) !== null;
  return (elsewhere ? venueZone ?? listingZone : listingZone) ?? null;
}

/** `details` with its timezone forced to `zone`. */
export function withZone(details: unknown, zone: string | null): Record<string, unknown> {
  const d = { ...obj(details) };
  if (zone) d.timezone = zone;
  return d;
}
