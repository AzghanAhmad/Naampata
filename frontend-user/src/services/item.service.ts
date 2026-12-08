import { ApiError, api } from "@/lib/api-client";
import { env } from "@/config/env";
import { delay } from "./mock/delay";
import { geoService } from "./geo.service";
import { reviewService } from "./review.service";
import { categoryService } from "./category.service";
import { isUuid, storedDetails, toItem, toOwnerListing, toReportReason } from "./mappers";
import type { ApiBusiness, ApiListing } from "./api-types";
import { zonedToUtc } from "@/features/items/lib/time";
import { haversineKm } from "@/features/items/lib/location";
import type { Review } from "@/types/engagement";
import type { ListingContact } from "@/types/listing";
import { ITEM_LABELS, type AuctionBrowseParams, type AuctionBrowseResult, type AuctionCardData, type ItemBase, type ItemBrowseParams, type ItemBrowseResult, type ItemCardData, type ItemSort, type LatLng, type SharedItemKind } from "@/types/item";

/** One auction as the public detail page needs it (AU 4.3). */
export interface PublicAuction {
  item: ItemBase;
  business: { id: string; name: string; rating: { average: number; count: number }; contact: ListingContact; publicPath?: string; /** BL 4.18.1 "X years in business". */ yearEstablished?: number };
  reviews: Review[];
}

export interface CityGeoInfo {
  timezone: string;
  center: LatLng;
  radiusKm: number;
}

export type VenuePinCheck =
  | { ok: true }
  | { ok: false; test: "LAND" | "COUNTRY" | "CITY"; message: string; cities: { id: string; name: string }[] };

export type ContactChannel = "CALL" | "EMAIL" | "WHATSAPP" | "SMS" | "CHAT";

const PAGE_SIZE = 12;

/** The API pages by number; the screens page by "cursor", which here is just the next page number. */
const pageOf = (cursor?: string) => (Number(cursor) >= 1 ? Number(cursor) : 1);

const unavailable = (what: string) => Promise.reject(new ApiError(422, "NOT_AVAILABLE_YET", `${what} isn't available yet.`));

const SORT: Record<ItemSort, string> = {
  SOONEST: "startsSoon",
  ENDING_SOON: "endingSoon",
  NEWEST: "newest",
  NEAREST: "newest",
  POPULAR: "newest",
  RECOMMENDED: "newest",
  RELEVANCE: "newest",
};

/** "Today", "Tomorrow", "This week" or one date, in the viewer's own zone -> a UTC range for the API. */
function whenRange(p: { when?: string; date?: string; viewerZone?: string }): { startsFrom?: string; startsTo?: string } {
  if (!p.when) return {};
  const zone = p.viewerZone || "UTC";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
  const addDays = (ymd: string, n: number) => {
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const [from, days] = p.when === "TOMORROW" ? [addDays(today, 1), 1] : p.when === "WEEK" ? [today, 7] : p.when === "DATE" && p.date ? [p.date, 1] : [today, 1];
  const start = zonedToUtc(`${from}T00:00`, zone);
  const end = new Date(zonedToUtc(`${addDays(from, days)}T00:00`, zone).getTime() - 1);
  return { startsFrom: start.toISOString(), startsTo: end.toISOString() };
}

/** A viewer's chosen place -> the API's filters: a city id, a region id or a country code. "Worldwide" is no filter. */
function placeQuery(placeId?: string, kind?: "CITY" | "REGION"): { cityId?: string; regionId?: string; countryCode?: string } {
  if (!placeId) return {};
  if (isUuid(placeId)) return kind === "REGION" ? { regionId: placeId } : { cityId: placeId };
  if (/^[A-Za-z]{2}$/.test(placeId)) return { countryCode: placeId.toUpperCase() };
  return {};
}

function cardBase(l: ApiListing) {
  const item = toItem(l);
  return {
    item,
    card: {
      id: item.id,
      title: item.title,
      thumbnail: item.images[0],
      businessName: item.listingName,
      listingId: item.listingId,
      category: item.category ?? "",
      reach: item.reach,
      delivery: item.delivery,
      venue: item.venue ? { name: item.venue.name, cityName: item.venue.cityName, area: item.venue.area, areaChecked: item.venue.areaChecked } : undefined,
      state: item.state,
    },
  };
}

async function browse(kind: "AUCTION" | SharedItemKind, params: ItemBrowseParams | AuctionBrowseParams) {
  const page = pageOf(params.cursor);
  const res = await api.page<ApiListing>("/listings", {
    anonymous: true,
    query: {
      kind,
      q: params.q?.trim() || undefined,
      ...placeQuery(params.placeId, params.placeKind),
      ...whenRange(params as { when?: string; date?: string; viewerZone?: string }),
      sort: SORT[(params.sort as ItemSort | undefined) ?? "NEWEST"] ?? "newest",
      page,
      limit: PAGE_SIZE,
    },
  });
  const { rows, distances } = applyOrigin(res.items, params);
  return { rows, distances, nextCursor: page < res.meta.totalPages ? String(page + 1) : null, total: res.meta.total };
}

/**
 * R 4.11.3: with a chosen city, its centre is the origin. Distance is measured to the venue pin (when the post has one);
 * "Nearest" orders the loaded page by it, and a distance filter drops posts whose pin is farther away. The API has no
 * distance sort yet, so ordering is per loaded page. Posts without a pin come last and are never dropped by the radius.
 */
function applyOrigin(rows: ApiListing[], params: ItemBrowseParams | AuctionBrowseParams) {
  const distances = new Map<string, number>();
  const origin = params.origin ?? params.gps;
  if (!origin) return { rows, distances };
  for (const l of rows) {
    const pin = toItem(l).venue?.pin;
    if (pin) distances.set(l.id, haversineKm(origin, pin));
  }
  let out = rows;
  if (params.radiusKm) out = out.filter((l) => (distances.get(l.id) ?? 0) <= (params.radiusKm as number));
  if (params.sort === "NEAREST") out = [...out].sort((a, b) => (distances.get(a.id) ?? Infinity) - (distances.get(b.id) ?? Infinity));
  return { rows: out, distances };
}

export const itemService = {
  /** Zone, centre and radius of one city from the places database (Rules 4.4.1, 6.7.2). */
  async cityInfo(cityId: string): Promise<CityGeoInfo | null> {
    const c = await geoService.cityContext(cityId);
    return c ? { timezone: c.timezone, center: { lat: c.lat, lng: c.lng }, radiusKm: c.radiusKm } : null;
  },

  /** NO BACKEND YET: venue pin plausibility (Rule 4.7.4). The API stores the pin as given. */
  async checkVenuePin(_input: { pin: LatLng; countryCode: string; cityId: string }): Promise<VenuePinCheck> {
    return { ok: true };
  },

  /** Rule 4.4.14.3 (b): after 2 characters, up to 5 stored areas of that city. */
  async areaSuggestions(cityId: string, q: string): Promise<string[]> {
    if (q.trim().length < 2) return [];
    return geoService.areas(cityId, q);
  },

  /** NO BACKEND YET: stored areas near a pin (Rule 4.4.14.4). */
  async nearbyAreas(_cityId: string, _pin: LatLng): Promise<string[]> {
    return [];
  },

  /** NO BACKEND YET: the day price comes from the payments step, which the API does not have. A sample value is shown. */
  dayPrice(): Promise<{ amount: number; currency: string }> {
    return delay({ amount: 1.5, currency: "USD" }, 0);
  },

  /** One public post with its business and reviews (AU 4.3, OF 4.3, EV 4.3, BO 4.4). */
  async publicItem(kind: SharedItemKind | "AUCTION", id: string): Promise<PublicAuction> {
    const noun = kind === "AUCTION" ? "auction" : ITEM_LABELS[kind].noun;
    if (!isUuid(id)) throw new ApiError(404, "NOT_FOUND", `This ${noun} isn't available.`);
    const l = await api.get<ApiListing>(`/listings/${id}`, { anonymous: true, next: { revalidate: 60 } });
    if (l.kind !== kind) throw new ApiError(404, "NOT_FOUND", `This ${noun} isn't available.`);
    const [b, categories, countries, reviews] = await Promise.all([
      api.get<ApiBusiness>(`/businesses/by-slug/${encodeURIComponent(l.business.slug)}`, { anonymous: true, next: { revalidate: 60 } }),
      categoryService.all(),
      geoService.countries(),
      reviewService.list({ listingId: id }, "newest", undefined, l.business.name).then((r) => r.items).catch(() => [] as Review[]),
    ]);
    const biz = toOwnerListing(b, { categories, countries });
    return {
      item: toItem(l),
      business: { id: b.id, name: b.name, rating: { average: biz.rating.average, count: biz.rating.count }, contact: biz.contact, publicPath: b.publicPath, yearEstablished: biz.yearEstablished },
      reviews,
    };
  },
  auction(id: string): Promise<PublicAuction> {
    return itemService.publicItem("AUCTION", id);
  },

  /**
   * Public auctions. The API filters by text, place (city or country), start window and sort; the screens' other
   * filters (categories, reach, delivery, method, reserve, area) and the counts per filter are NO BACKEND YET.
   */
  async browseAuctions(params: AuctionBrowseParams): Promise<AuctionBrowseResult> {
    const { rows, distances, nextCursor, total } = await browse("AUCTION", params);
    const items: AuctionCardData[] = rows.map((l) => {
      const { item, card } = cardBase(l);
      return {
        ...card,
        delivery: item.delivery ?? "IN_PERSON",
        startsAt: item.startsAt ?? item.visibleFrom,
        endsAt: item.endsAt ?? item.visibleUntil ?? item.visibleFrom,
        distanceKm: distances.get(l.id),
        biddingMethod: item.auction?.biddingMethod,
        reserve: item.auction?.reserve ?? "NO_RESERVE",
        startingPrice: item.auction?.startingPrice,
      };
    });
    return { items, nextCursor, total, categoryCounts: {}, areaCounts: {}, hasAnchor: !!(params.origin ?? params.gps), viewingPlace: undefined };
  },

  /** Public offers, events and opportunities. Same filter coverage as auctions (see above). */
  async browseItems(kind: SharedItemKind, params: ItemBrowseParams): Promise<ItemBrowseResult> {
    const { rows, distances, nextCursor, total } = await browse(kind, params);
    const items: ItemCardData[] = rows.map((l) => {
      const { item, card } = cardBase(l);
      const d = storedDetails(l);
      return {
        ...card,
        kind,
        distanceKm: distances.get(l.id),
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        entry: d.values && typeof d.values.entry === "string" ? (d.values.entry as "Free" | "Paid") : undefined,
      };
    });
    return { items, nextCursor, total, categoryCounts: {}, areaCounts: {}, optionCounts: {}, hasAnchor: !!(params.origin ?? params.gps), viewingPlace: undefined };
  },

  /** Whether the signed-in user saved this post. */
  async isSaved(id: string): Promise<boolean> {
    return (await api.get<{ saved: boolean }>(`/engagement/listings/${id}`)).saved;
  },
  async toggleSave(id: string): Promise<{ saved: boolean }> {
    const now = await itemService.isSaved(id);
    const path = `/engagement/listings/${id}/save`;
    return now ? api.delete<{ saved: boolean }>(path) : api.put<{ saved: boolean }>(path);
  },
  /** One report per account per post; the API refuses a repeat. */
  async report(id: string, reason: string, detail: string): Promise<void> {
    if (!reason) throw new ApiError(400, "REASON", "Choose a reason.");
    await api.post("/reports", { targetType: "LISTING", targetId: id, reason: toReportReason(reason), note: [reason, detail].filter(Boolean).join(": ").slice(0, 500) });
  },
  /** NO BACKEND YET: contact and share counters (Rule 5.10.4). */
  async recordContact(_id: string, _channel: ContactChannel): Promise<void> {},
  async recordShare(_id: string): Promise<void> {},

  /** NO BACKEND YET: the server-built .ics (AU 4.3.1). The screen builds the file in the browser instead. */
  calendarFileUrl(id: string, kind: string = "AUCTION"): string {
    return `${env.apiUrl.replace(/\/$/, "")}/${kind === "EVENT" ? "events" : "auctions"}/${id}/calendar.ics`;
  },
};
