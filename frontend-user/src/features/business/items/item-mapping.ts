import { browserZone, utcToZonedInput, zonedToUtc } from "@/features/items/lib/time";
import type { OwnerItem, OwnerItemInput, OwnerListing } from "@/services/business.service";
import type { AuctionFields, ItemDetails, ItemVenue } from "@/types/item";
import { computedAuctionEnd, emptyVenue, itemDefaults, type ItemValues } from "../schemas/item.schema";

const opt = (s: string) => (s.trim() ? s.trim() : undefined);

/** Form values → the item the API stores. Times typed in the item's zone are stored in UTC (Rule 6.7.1). */
export function valuesToInput(v: ItemValues, listing: OwnerListing): OwnerItemInput {
  const tz = v.timezone || browserZone();
  const iso = (s: string) => (s ? zonedToUtc(s, tz).toISOString() : undefined);
  const hasVenue = (v.kind === "EVENT" || v.kind === "AUCTION") && v.delivery !== "ONLINE";
  let venue: ItemVenue | undefined;
  if (hasVenue && v.venueMode === "LISTING_ADDRESS" && listing.address.pin) {
    // The server copies the listing's name, address, area and pin at submit (AU 4.1 field 7); this is the preview copy.
    const a = listing.address;
    venue = { source: "LISTING_ADDRESS", name: listing.name, countryCode: a.countryCode, countryName: a.countryName, cityId: a.cityId, cityName: a.cityName, street: a.street, landmark: a.landmark, area: a.area, pin: a.pin! };
  } else if (hasVenue && v.venueMode === "ELSEWHERE") {
    // A Draft keeps a half-filled venue; submit is blocked by the schema until the pin passes (AU 8.2).
    const w = v.venue;
    venue = { source: "ELSEWHERE", name: w.name.trim(), countryCode: w.countryCode, countryName: w.countryName, cityId: w.cityId, cityName: w.cityName, region: opt(w.region), street: opt(w.street), landmark: opt(w.landmark), area: opt(w.area), areaChecked: w.areaChecked, pin: w.pin ?? undefined };
  }
  const computedEnd = v.kind === "AUCTION" ? computedAuctionEnd(v) : null;
  const auction: AuctionFields | undefined =
    v.kind === "AUCTION"
      ? {
          reserve: v.auction.reserve || undefined,
          biddingLink: opt(v.auction.biddingLink),
          biddingMethod: v.auction.biddingMethod || undefined,
          startingPrice: opt(v.auction.startingPrice),
          viewingTimes: opt(v.auction.viewingTimes),
          howToTakePart: opt(v.auction.howToTakePart),
          terms: opt(v.auction.terms),
        }
      : undefined;
  return {
    kind: v.kind,
    listingId: listing.id,
    title: v.title.trim(),
    description: v.description.trim(),
    images: v.images,
    category: v.category || undefined,
    searchTerms: v.searchTerms,
    delivery: v.delivery || undefined,
    venue,
    reach: {
      level: v.reachLevel,
      placeId: v.reachLevel === "WORLDWIDE" ? null : v.reachPlaceId || null,
      place: v.reachLevel === "WORLDWIDE" ? v.reachPlaceName.slice(0, 100) : v.reachLevel === "CITY" && v.reachPlaceId === "OTHER" ? v.reachCityOther.trim() : v.reachPlaceName,
      countries: v.reachLevel === "NATIONAL" || v.reachLevel === "WORLDWIDE" ? v.reachCountries : [],
      cityOther: v.reachLevel === "CITY" && v.reachPlaceId === "OTHER" ? v.reachCityOther.trim() : "",
    },
    farCityDeclaration: v.farRequired && v.farDeclaration ? v.farDeclaration : undefined,
    timezone: tz,
    visibleFrom: iso(v.visibleFrom) ?? new Date().toISOString(),
    startsAt: iso(v.startsAt),
    // AU 5.6: the computed end is stored at submit and treated as if the owner had typed it.
    endsAt: computedEnd ? computedEnd.toISOString() : iso(v.endsAt),
    endsComputed: computedEnd ? true : undefined,
    auction,
    details: { ...(v.details as ItemDetails), ...(v.kind === "OPPORTUNITY" && v.confirm ? { confirmedAt: new Date().toISOString() } : {}) },
  };
}

/** A stored Draft (or sent-back item) → form values for editing. */
export function itemToValues(item: OwnerItem, listing: OwnerListing): ItemValues {
  const tz = item.timezone || listing.hours?.timezone || browserZone();
  const base = itemDefaults(item.kind, { cityId: listing.address.cityId, cityName: listing.address.cityName, timezone: tz });
  const local = (s?: string) => (s ? utcToZonedInput(s, tz) : "");
  const v = item.venue;
  return {
    ...base,
    title: item.title,
    description: item.description,
    images: item.images,
    category: item.category ?? "",
    searchTerms: item.searchTerms,
    delivery: item.delivery ?? "",
    venueMode: v ? v.source : "",
    venue: v && v.source === "ELSEWHERE"
      ? { name: v.name, countryCode: v.countryCode, countryName: v.countryName, cityId: v.cityId, cityName: v.cityName, region: v.region ?? "", street: v.street ?? "", landmark: v.landmark ?? "", area: v.area ?? "", areaChecked: !!v.areaChecked, pin: v.pin ?? null, pinOk: !!v.pin }
      : emptyVenue(),
    reachLevel: item.reach.level,
    reachPlaceId: item.reach.placeId ?? "",
    reachPlaceName: item.reach.cityOther ? "Other" : item.reach.place,
    reachCountries: item.reach.countries ?? [],
    reachCityOther: item.reach.cityOther ?? "",
    farDeclaration: item.farCityDeclaration ?? "",
    timezone: tz,
    approved: item.state === "LIVE" || item.state === "SCHEDULED",
    // An opportunity was confirmed when it was first sent; editing it does not ask again.
    confirm: item.kind === "OPPORTUNITY" ? true : base.confirm,
    visibleFrom: local(item.visibleFrom),
    startsAt: local(item.startsAt),
    endsAt: item.endsComputed ? "" : local(item.endsAt),
    auction: {
      biddingLink: item.auction?.biddingLink ?? "",
      biddingMethod: item.auction?.biddingMethod ?? "",
      reserve: item.auction?.reserve ?? "",
      startingPrice: item.auction?.startingPrice ?? "",
      viewingTimes: item.auction?.viewingTimes ?? "",
      howToTakePart: item.auction?.howToTakePart ?? "",
      terms: item.auction?.terms ?? "",
    },
    details: Object.fromEntries(Object.entries(item.details ?? {}).filter(([, x]) => typeof x !== "number")) as ItemValues["details"],
  };
}

/** Rule 6.5.4: only fields this device actually changed are written. */
export function changedFields(before: OwnerItemInput, after: OwnerItemInput): Partial<OwnerItemInput> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(after) as (keyof OwnerItemInput)[]) {
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) out[k] = after[k];
  }
  return out as Partial<OwnerItemInput>;
}
