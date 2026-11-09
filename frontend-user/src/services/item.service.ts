import { api } from "@/lib/api-client";
import { env, useMocks } from "@/config/env";
import { delay, fail, paginate } from "./mock/delay";
import { itemReviews, items } from "./mock/content.data";
import { cityGeo as cityRows, itemStats, storedAreas } from "./mock/business.data";
import { listings } from "./mock/listings.data";
import { cities, countries, regions } from "./mock/geo.data";
import { haversineKm } from "@/features/items/lib/location";
import { utcToZonedInput, zonedToUtc } from "@/features/items/lib/time";
import type { Review } from "@/types/engagement";
import type { ListingContact } from "@/types/listing";
import { ITEM_LABELS, ITEM_SORTS, type AuctionBrowseParams, type AuctionBrowseResult, type AuctionCardData, type ItemBase, type ItemBrowseParams, type ItemBrowseResult, type ItemCardData, type ItemDetails, type ItemFlag, type ItemSort, type LatLng, type SharedItemKind } from "@/types/item";
import { boMoneyLine, boType } from "@/features/items/lib/opportunity-fields";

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

/** Rule 5.5.2 hiding flags. Under Review is not one of them (Rule 3.8.5). */
const HIDING: ItemFlag[] = ["CHECKING", "EMERGENCY_HIDDEN", "RULE_HIDDEN", "LINK_HIDDEN"];
const isPubliclyVisible = (i: ItemBase) => i.state === "LIVE" && !i.daysExhausted && !(i.flags ?? []).some((f) => HIDING.includes(f));

const AREA_PIN_MAX_KM = 3; // Rule 4.4.14.4
const DEFAULT_RADIUS_KM = 10; // Rule 7.7, ADMIN
const ENDING_SOON_HOURS = 24; // Rule 7.8, ADMIN
const SOONNESS_ZERO_HOURS = 720; // Rule 7.8, ADMIN
const FRESHNESS_ZERO_HOURS = 720; // Rule 7.8.3, ADMIN
const CANDIDATE_POOL = 200; // Ranking S 9.10.2
/** AU 9.5 AUCTION_RECOMMENDED_WEIGHTS (ADMIN). Mock copy; the server owns the live values. */
const WEIGHTS = { distance: 40, popularity: 25, rating: 20, soonness: 15 };

const savedIds = new Set<string>();

/** Shared mock city table (centre, zone, radius) also used by the listing editor. */
const cityGeo: Record<string, { center: LatLng; timezone: string; radiusKm: number }> = Object.fromEntries(
  Object.entries(cityRows).map(([id, g]) => [id, { center: { lat: g.lat, lng: g.lng }, timezone: g.timezone, radiusKm: g.radiusKm }]),
);
const areasOf = (cityId: string) => storedAreas.filter((a) => a.cityId === cityId && (a.geonames || a.listings >= 3));

function cityLabel(id: string) {
  const c = cities.find((x) => x.id === id);
  return c ? `${c.name}, ${c.region}` : id;
}

/** Rule 4.4.10: the nearest centre plus every city whose circle holds the point. */
function citiesForPoint(p: LatLng) {
  const rows = cities.map((c) => ({ c, g: cityGeo[c.id] })).filter((r) => r.g).map((r) => ({ ...r, d: haversineKm(p, r.g.center) }));
  rows.sort((a, b) => a.d - b.d);
  const nearest = rows[0];
  return { nearest, set: rows.filter((r) => r === nearest || r.d <= r.g.radiusKm) };
}

/** A place ID's chain for the reach test (Rule 4.11.6): city → region → country. */
function chain(placeId: string | null | undefined): { city?: string; region?: string; country?: string } {
  if (!placeId || placeId === "WORLDWIDE") return {};
  const city = cities.find((c) => c.id === placeId);
  if (city) return { city: city.id, region: regions.find((r) => r.name === city.region && r.countryCode === city.countryCode)?.id, country: city.countryCode };
  const region = regions.find((r) => r.id === placeId);
  if (region) return { region: region.id, country: region.countryCode };
  return { country: placeId };
}

function contains(outer: ReturnType<typeof chain>, inner: ReturnType<typeof chain>) {
  if (!outer.country) return true; // Worldwide holds everything
  if (outer.country !== inner.country) return false;
  if (outer.city) return outer.city === inner.city;
  if (outer.region) return outer.region === inner.region;
  return true;
}

function dayBounds(dateStr: string, zone: string) {
  const start = zonedToUtc(`${dateStr}T00:00`, zone).getTime();
  const [y, m, d] = dateStr.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return { start, end: zonedToUtc(`${next}T00:00`, zone).getTime() };
}

function addDays(dateStr: string, n: number) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function mockBrowse(p: AuctionBrowseParams): AuctionBrowseResult {
  const now = Date.now();
  const zone = p.viewerZone ?? "UTC";
  const radius = p.radiusKm ?? DEFAULT_RADIUS_KM;
  // Rule 4.11.1: chosen place, else the GPS country, else the account country (mock: US).
  const gpsCountry = p.gps ? citiesForPoint(p.gps).nearest?.c.countryCode : undefined;
  const scopeId = p.placeId ?? gpsCountry ?? "US";
  const viewer = chain(scopeId);
  const anchor: LatLng | undefined = viewer.city ? cityGeo[viewer.city]?.center : p.gps;
  const oneCity = viewer.city ?? (!p.placeId && p.gps ? citiesForPoint(p.gps).set.map((r) => r.c.id)[0] : undefined);

  const q = p.q?.trim().toLowerCase() ?? "";
  type Row = { i: ItemBase; card: AuctionCardData; relevance: number; saves: number; rating: number };
  const rows: Row[] = [];
  for (const i of items) {
    if (i.kind !== "AUCTION" || !isPubliclyVisible(i) || !i.startsAt || !i.endsAt || !i.auction?.reserve || !i.delivery) continue;
    const listing = listings.find((l) => l.id === i.listingId);
    if (!listing || listing.state !== "LIVE") continue;
    if (!contains(viewer, chain(i.reach.placeId)) && !contains(chain(i.reach.placeId), viewer)) continue;

    // Rule 4.8.1, venue pin only (exception 21).
    let distanceKm: number | undefined;
    let fromPin = false;
    if (i.delivery === "ONLINE") distanceKm = anchor ? Math.min(radius / 2, 10) : undefined;
    else if (anchor && i.venue?.pin) {
      const d = haversineKm(anchor, i.venue.pin);
      if (d <= radius) { distanceKm = d; fromPin = true; }
      else {
        const narrower = i.reach.level === "CITY" && i.reach.placeId ? cityGeo[i.reach.placeId]?.center : viewer.city ? cityGeo[viewer.city]?.center : undefined;
        distanceKm = narrower ? haversineKm(anchor, narrower) : undefined;
      }
    }

    // AU 9.2 field-strength order; Rulebook 5.4 typo tolerance belongs to the search engine.
    let relevance = 0;
    if (q) {
      const title = i.title.toLowerCase();
      const fields: [boolean, number][] = [
        [title === q, 9],
        [title.includes(q), 8],
        [i.searchTerms.some((t) => t.toLowerCase().includes(q)), 7],
        [(i.category ?? "").toLowerCase().includes(q), 6],
        [(i.venue?.name ?? "").toLowerCase().includes(q), 5],
        [i.listingName.toLowerCase().includes(q), 4],
        [!!i.venue?.area && i.venue.area.toLowerCase().includes(q) && !!i.venue.areaChecked && i.venue.cityId === oneCity, 3],
        [listing.primaryCategory.path.some((s) => s.toLowerCase().includes(q)), 2],
        [i.description.toLowerCase().includes(q) || (!!i.venue?.area && i.venue.area.toLowerCase().includes(q)), 1],
      ];
      relevance = fields.find(([hit]) => hit)?.[1] ?? 0;
      if (!relevance) continue;
    }

    rows.push({
      i,
      relevance,
      saves: itemStats.find((s) => s.itemId === i.id)?.saves ?? 0,
      rating: listing.rating.count ? listing.rating.average : 0,
      card: {
        id: i.id, title: i.title, thumbnail: i.images[0], businessName: i.listingName, listingId: i.listingId, category: i.category ?? "Other",
        reach: i.reach, delivery: i.delivery, venue: i.venue && { name: i.venue.name, cityName: i.venue.cityName, area: i.venue.area, areaChecked: i.venue.areaChecked },
        startsAt: i.startsAt, endsAt: i.endsAt, biddingMethod: i.auction.biddingMethod, reserve: i.auction.reserve, startingPrice: i.auction.startingPrice,
        distanceKm, distanceFromPin: fromPin, state: i.state,
      },
    });
  }

  const today = utcToZonedInput(new Date(now), zone).slice(0, 10);
  const whenDays = p.when === "TODAY" ? [today] : p.when === "TOMORROW" ? [addDays(today, 1)] : p.when === "WEEK" ? [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(today, n)) : p.when === "DATE" && p.date ? [p.date] : [];
  const overlaps = (c: AuctionCardData) => whenDays.some((d) => {
    const b = dayBounds(d, zone);
    return new Date(c.startsAt).getTime() < b.end && new Date(c.endsAt).getTime() > b.start;
  });

  const passes = (r: Row, skip?: "category" | "area") => {
    const c = r.card;
    if (skip !== "category" && p.categories?.length && !p.categories.includes(c.category)) return false;
    if (p.businessCategory) {
      const l = listings.find((x) => x.id === c.listingId);
      if (!l?.primaryCategory.path.some((s) => s.toLowerCase().includes(p.businessCategory!.toLowerCase()))) return false;
    }
    if (p.reach === "CITY" && c.reach.level !== "CITY") return false;
    if (p.reach === "REGIONAL" && !["CITY", "REGIONAL"].includes(c.reach.level)) return false;
    if (p.reach === "NATIONAL" && c.reach.level === "WORLDWIDE") return false;
    if (p.delivery && p.delivery.length < 3) {
      const ok = p.delivery.some((d) => d === c.delivery || (c.delivery === "HYBRID" && (d === "IN_PERSON" || d === "ONLINE")));
      if (!ok) return false;
    }
    // Rule 4.11.7: only a real pin farther than the radius removes an item.
    if (p.radiusKm && anchor && c.venue && c.delivery !== "ONLINE" && !c.distanceFromPin) return false;
    if (skip !== "area" && p.areas?.length && !(c.venue?.areaChecked && c.venue.area && p.areas.includes(c.venue.area))) return false;
    if (whenDays.length && !overlaps(c)) return false;
    if (p.startingSoon) {
      const s = new Date(c.startsAt).getTime();
      if (s < now || s > now + ENDING_SOON_HOURS * 3_600_000) return false;
    }
    if (p.methods?.length && !(c.biddingMethod && p.methods.includes(c.biddingMethod))) return false;
    if (p.noReserveOnly && c.reserve !== "NO_RESERVE") return false;
    return true;
  };

  const result = rows.filter((r) => passes(r));
  const categoryCounts: Record<string, number> = {};
  for (const r of rows.filter((x) => passes(x, "category"))) categoryCounts[r.card.category] = (categoryCounts[r.card.category] ?? 0) + 1;
  const areaCounts: Record<string, number> = {};
  if (oneCity) for (const r of rows.filter((x) => passes(x, "area"))) {
    const v = r.card.venue;
    if (v?.areaChecked && v.area && r.i.venue?.cityId === oneCity) areaCounts[v.area] = (areaCounts[v.area] ?? 0) + 1;
  }

  const sort = p.sort ?? (q ? "RELEVANCE" : "SOONEST");
  const maxSaves = Math.max(1, ...result.slice(0, CANDIDATE_POOL).map((r) => r.saves));
  const score = (r: Row) => {
    const d = r.card.distanceKm === undefined ? 0 : Math.max(0, 100 * (1 - r.card.distanceKm / radius));
    const hours = (new Date(r.card.startsAt).getTime() - now) / 3_600_000;
    const soon = hours <= 0 ? 100 : Math.max(0, 100 * (1 - hours / SOONNESS_ZERO_HOURS));
    return (WEIGHTS.distance * d + WEIGHTS.popularity * ((r.saves / maxSaves) * 100) + WEIGHTS.rating * ((r.rating / 5) * 100) + WEIGHTS.soonness * soon) / 100;
  };
  const cmp: Record<string, (a: Row, b: Row) => number> = {
    SOONEST: (a, b) => a.card.startsAt.localeCompare(b.card.startsAt),
    NEAREST: (a, b) => (a.card.distanceKm ?? Infinity) - (b.card.distanceKm ?? Infinity) || Number(b.card.distanceFromPin) - Number(a.card.distanceFromPin),
    NEWEST: (a, b) => b.i.visibleFrom.localeCompare(a.i.visibleFrom),
    POPULAR: (a, b) => b.saves - a.saves,
    RECOMMENDED: (a, b) => score(b) - score(a),
    RELEVANCE: (a, b) => b.relevance - a.relevance,
  };
  // Rule 5.8.5: every sort ends on item ID ascending.
  result.sort((a, b) => (cmp[sort]?.(a, b) || 0) || a.i.id.localeCompare(b.i.id));
  const page = paginate(result.map((r) => r.card), p.cursor, 12);

  const viewingPlace = p.placeId ? (p.placeId === "WORLDWIDE" ? "Worldwide" : cities.some((c) => c.id === p.placeId) ? cityLabel(p.placeId) : regions.find((r) => r.id === p.placeId)?.name ?? countries.find((c) => c.code === p.placeId)?.name) : undefined;
  return { items: page.items, nextCursor: page.nextCursor, total: result.length, categoryCounts, areaCounts, hasAnchor: !!anchor, viewingPlace };
}

/** OF 9 / EV 9 / BO 9 mock browse. Offers and opportunities use the listing's pin and area; events the venue pin. */
function mockBrowseItems(kind: SharedItemKind, p: ItemBrowseParams): ItemBrowseResult {
  const now = Date.now();
  const zone = p.viewerZone ?? "UTC";
  const radius = p.radiusKm ?? DEFAULT_RADIUS_KM;
  const gpsCountry = p.gps ? citiesForPoint(p.gps).nearest?.c.countryCode : undefined;
  const viewer = chain(p.placeId ?? gpsCountry ?? "US");
  const anchor: LatLng | undefined = viewer.city ? cityGeo[viewer.city]?.center : p.gps;
  const oneCity = viewer.city ?? (!p.placeId && p.gps ? citiesForPoint(p.gps).set.map((r) => r.c.id)[0] : undefined);
  const q = p.q?.trim().toLowerCase() ?? "";
  const sortCfg = ITEM_SORTS[kind];
  const detailsOf = (i: ItemBase) => (i as ItemBase & { details?: ItemDetails }).details ?? {};

  type Row = { i: ItemBase; card: ItemCardData; relevance: number; saves: number; rating: number };
  const rows: Row[] = [];
  for (const i of items) {
    if (i.kind !== kind || !isPubliclyVisible(i)) continue;
    if (kind !== "OPPORTUNITY" && (!i.startsAt || !i.endsAt)) continue;
    const listing = listings.find((l) => l.id === i.listingId);
    if (!listing || listing.state !== "LIVE") continue;
    if (!contains(viewer, chain(i.reach.placeId)) && !contains(chain(i.reach.placeId), viewer)) continue;
    const d = detailsOf(i);

    // Rule 4.8.1: events use the venue pin (exception 21); offers and opportunities the listing's pin.
    const pin = kind === "EVENT" ? i.venue?.pin : listing.address.pin;
    let distanceKm: number | undefined;
    let fromPin = false;
    if (kind === "EVENT" && i.delivery === "ONLINE") distanceKm = anchor ? Math.min(radius / 2, 10) : undefined;
    else if (anchor && pin) {
      const dist = haversineKm(anchor, pin);
      if (dist <= radius) { distanceKm = dist; fromPin = true; }
      else {
        const narrower = i.reach.level === "CITY" && i.reach.placeId ? cityGeo[i.reach.placeId]?.center : viewer.city ? cityGeo[viewer.city]?.center : undefined;
        distanceKm = narrower ? haversineKm(anchor, narrower) : undefined;
      }
    }
    const area = kind === "EVENT" ? i.venue?.area : listing.address.area;
    const areaChecked = kind === "EVENT" ? i.venue?.areaChecked : listing.areaChecked;
    const areaCity = kind === "EVENT" ? i.venue?.cityId : listing.address.cityId;
    const def = boType(i.category);

    // OF 9.2 / EV 9.2 / BO 9.2 field-strength order; typo tolerance belongs to the search engine (Rule 5.4).
    let relevance = 0;
    if (q) {
      const title = i.title.toLowerCase();
      const has = (s?: string) => !!s && s.toLowerCase().includes(q);
      const areaHit = !!area && has(area) && !!areaChecked && areaCity === oneCity;
      const boText = (def?.searchKeys ?? []).some((k) => has(typeof d[k] === "string" ? (d[k] as string) : undefined));
      const fields: [boolean, number][] =
        kind === "OPPORTUNITY"
          ? [[title === q, 8], [title.includes(q), 7], [has(i.category), 6], [has(i.listingName), 5], [areaHit, 4], [listing.primaryCategory.path.some(has), 3], [boText, 2], [has(i.description), 1]]
          : [
              [title === q, 10], [title.includes(q), 9], [i.searchTerms.some(has), 8], [has(i.category), 7],
              ...(kind === "EVENT" ? ([[has(i.venue?.name), 6]] as [boolean, number][]) : []),
              [has(i.listingName), 5], [areaHit, 4], [listing.primaryCategory.path.some(has), 3], [has(i.description) || has(area), 1],
            ];
      relevance = fields.find(([hit]) => hit)?.[1] ?? 0;
      if (!relevance) continue;
    }
    rows.push({
      i, relevance, saves: itemStats.find((s) => s.itemId === i.id)?.saves ?? 0, rating: listing.rating.count ? listing.rating.average : 0,
      card: {
        id: i.id, kind, title: i.title, thumbnail: i.images[0] ?? (kind === "OPPORTUNITY" ? listing.logoUrl : undefined), businessName: i.listingName, listingId: i.listingId,
        category: i.category ?? "Other", reach: i.reach, delivery: i.delivery,
        venue: kind === "EVENT" ? i.venue && { name: i.venue.name, cityName: i.venue.cityName, area: i.venue.area, areaChecked: i.venue.areaChecked } : { name: listing.name, cityName: listing.address.cityName, area, areaChecked },
        startsAt: i.startsAt, endsAt: i.endsAt, entry: kind === "EVENT" && (d.entry === "Free" || d.entry === "Paid") ? d.entry : undefined,
        moneyLine: kind === "OPPORTUNITY" ? boMoneyLine(i.category, d) : undefined, distanceKm, distanceFromPin: fromPin, state: i.state,
      },
    });
  }

  const today = utcToZonedInput(new Date(now), zone).slice(0, 10);
  const whenDays = p.when === "TODAY" ? [today] : p.when === "TOMORROW" ? [addDays(today, 1)] : p.when === "WEEK" ? [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(today, n)) : p.when === "DATE" && p.date ? [p.date] : [];
  const hrs = ENDING_SOON_HOURS * 3_600_000;
  type Skip = "category" | "area" | { opt: string };
  const passes = (r: Row, skip?: Skip) => {
    const c = r.card;
    const d = detailsOf(r.i);
    if (skip !== "category" && kind !== "OPPORTUNITY" && p.categories?.length && !p.categories.includes(c.category)) return false;
    if (kind === "OPPORTUNITY" && p.oppType && c.category !== p.oppType) return false;
    if (p.businessCategory) {
      const l = listings.find((x) => x.id === c.listingId);
      if (!l?.primaryCategory.path.some((s) => s.toLowerCase().includes(p.businessCategory!.toLowerCase()))) return false;
    }
    if (p.reach === "CITY" && c.reach.level !== "CITY") return false;
    if (p.reach === "REGIONAL" && !["CITY", "REGIONAL"].includes(c.reach.level)) return false;
    if (p.reach === "NATIONAL" && c.reach.level === "WORLDWIDE") return false;
    if (kind !== "OPPORTUNITY" && p.delivery && p.delivery.length < 3) {
      if (!p.delivery.some((x) => x === c.delivery || (c.delivery === "HYBRID" && (x === "IN_PERSON" || x === "ONLINE")))) return false;
    }
    if (p.radiusKm && anchor && c.delivery !== "ONLINE" && !c.distanceFromPin) return false;
    if (skip !== "area" && p.areas?.length && !(c.venue?.areaChecked && c.venue.area && p.areas.includes(c.venue.area))) return false;
    if (kind === "EVENT") {
      if (whenDays.length && !whenDays.some((day) => { const b = dayBounds(day, zone); return new Date(c.startsAt!).getTime() < b.end && new Date(c.endsAt!).getTime() > b.start; })) return false;
      if (p.entry?.length && !(c.entry && p.entry.includes(c.entry))) return false;
    }
    if (kind !== "OPPORTUNITY" && p.startingSoon) { const s = new Date(c.startsAt!).getTime(); if (s < now || s > now + hrs) return false; }
    if (kind === "OFFER") {
      if (p.activeNow && !(new Date(c.startsAt!).getTime() <= now && new Date(c.endsAt!).getTime() > now)) return false;
      if (p.endingSoon) { const e = new Date(c.endsAt!).getTime(); if (e < now || e > now + hrs) return false; }
    }
    if (kind === "OPPORTUNITY" && p.oppType) {
      for (const [key, vals] of Object.entries(p.oppFilters ?? {})) {
        if (!vals.length || (typeof skip === "object" && skip.opt === key)) continue;
        const have = d[key];
        const list = Array.isArray(have) ? have : typeof have === "string" ? [have] : [];
        if (!vals.some((v) => list.includes(v))) return false;
      }
      if (p.noInvestment && d.investmentNeeded !== "None") return false;
      if (p.negotiableOnly && d.negotiable !== "Yes") return false;
    }
    return true;
  };

  const result = rows.filter((r) => passes(r));
  const categoryCounts: Record<string, number> = {};
  for (const r of rows.filter((x) => passes(x, "category"))) categoryCounts[r.card.category] = (categoryCounts[r.card.category] ?? 0) + 1;
  const areaCounts: Record<string, number> = {};
  if (oneCity) for (const r of rows.filter((x) => passes(x, "area"))) {
    const v = r.card.venue;
    const city = kind === "EVENT" ? r.i.venue?.cityId : listings.find((l) => l.id === r.card.listingId)?.address.cityId;
    if (v?.areaChecked && v.area && city === oneCity) areaCounts[v.area] = (areaCounts[v.area] ?? 0) + 1;
  }
  // BO 9.3 / Rule 5.7.5: options with no live post of the chosen type are hidden, each shown with its count.
  const optionCounts: Record<string, Record<string, number>> = {};
  if (kind === "OPPORTUNITY" && p.oppType) {
    for (const f of boType(p.oppType)?.filters ?? []) {
      const counts: Record<string, number> = {};
      for (const r of rows.filter((x) => passes(x, { opt: f.key }))) {
        const have = detailsOf(r.i)[f.key];
        for (const v of Array.isArray(have) ? have : typeof have === "string" ? [have] : []) counts[v] = (counts[v] ?? 0) + 1;
      }
      optionCounts[f.key] = counts;
    }
  }

  const sort: ItemSort = p.sort && (sortCfg.options.includes(p.sort) || p.sort === "RELEVANCE") ? p.sort : q ? "RELEVANCE" : sortCfg.default;
  const maxSaves = Math.max(1, ...result.slice(0, CANDIDATE_POOL).map((r) => r.saves));
  const score = (r: Row) => {
    const dist = r.card.distanceKm === undefined ? 0 : Math.max(0, 100 * (1 - r.card.distanceKm / radius));
    const pop = (r.saves / maxSaves) * 100;
    const rate = (r.rating / 5) * 100;
    // EV 9.5 uses soonness; OF 9.5 uses freshness since Visible from.
    const last = kind === "EVENT"
      ? (() => { const h = (new Date(r.card.startsAt!).getTime() - now) / 3_600_000; return h <= 0 ? 100 : Math.max(0, 100 * (1 - h / SOONNESS_ZERO_HOURS)); })()
      : Math.max(0, 100 * (1 - (now - new Date(r.i.visibleFrom).getTime()) / 3_600_000 / FRESHNESS_ZERO_HOURS));
    return (WEIGHTS.distance * dist + WEIGHTS.popularity * pop + WEIGHTS.rating * rate + WEIGHTS.soonness * last) / 100;
  };
  const cmp: Partial<Record<ItemSort, (a: Row, b: Row) => number>> = {
    SOONEST: (a, b) => a.card.startsAt!.localeCompare(b.card.startsAt!),
    NEAREST: (a, b) => (a.card.distanceKm ?? Infinity) - (b.card.distanceKm ?? Infinity) || Number(b.card.distanceFromPin) - Number(a.card.distanceFromPin),
    NEWEST: (a, b) => b.i.visibleFrom.localeCompare(a.i.visibleFrom),
    ENDING_SOON: (a, b) => a.card.endsAt!.localeCompare(b.card.endsAt!),
    POPULAR: (a, b) => b.saves - a.saves,
    RECOMMENDED: (a, b) => score(b) - score(a),
    RELEVANCE: (a, b) => b.relevance - a.relevance,
  };
  // Rules 4.11.3 / 5.8.2 (OF 13.15): with no anchor Nearest has nothing to sort by, so the default falls to Newest.
  const effective: ItemSort = sort === "NEAREST" && !anchor ? "NEWEST" : sort;
  result.sort((a, b) => (cmp[effective]?.(a, b) || 0) || a.i.id.localeCompare(b.i.id));
  const page = paginate(result.map((r) => r.card), p.cursor, 12);
  const viewingPlace = p.placeId ? (p.placeId === "WORLDWIDE" ? "Worldwide" : cities.some((c) => c.id === p.placeId) ? cityLabel(p.placeId) : regions.find((r) => r.id === p.placeId)?.name ?? countries.find((c) => c.code === p.placeId)?.name) : undefined;
  return { items: page.items, nextCursor: page.nextCursor, total: result.length, categoryCounts, areaCounts, optionCounts, hasAnchor: !!anchor, viewingPlace };
}

export const itemService = {
  /** Zone, centre and radius of one city from the geo database (Rules 4.4.1, 6.7.2). */
  cityInfo(cityId: string): Promise<CityGeoInfo | null> {
    if (useMocks) {
      const g = cityGeo[cityId];
      return delay(g ? { timezone: g.timezone, center: g.center, radiusKm: g.radiusKm } : null, 50);
    }
    return api.get(`/geo/cities/${cityId}/info`);
  },

  /**
   * Rule 4.7.4 venue pin plausibility: on land, inside the picked country, and the picked city is one the
   * pin belongs to. The mock has no land polygons, so it treats a pin far from every known city as water.
   */
  checkVenuePin(input: { pin: LatLng; countryCode: string; cityId: string }): Promise<VenuePinCheck> {
    if (useMocks) {
      const { nearest, set } = citiesForPoint(input.pin);
      const options = set.map((r) => ({ id: r.c.id, name: `${r.c.name}, ${r.c.region}` }));
      if (!nearest || nearest.d > 400) return delay({ ok: false, test: "LAND", message: "The pin looks like it's in water. Please move it to your location.", cities: [] } as VenuePinCheck, 300);
      if (nearest.c.countryCode !== input.countryCode) {
        const country = countries.find((c) => c.code === input.countryCode)?.name ?? input.countryCode;
        return delay({ ok: false, test: "COUNTRY", message: `The pin must be inside ${country}.`, cities: [] } as VenuePinCheck, 300);
      }
      if (!set.some((r) => r.c.id === input.cityId)) {
        return delay({ ok: false, test: "CITY", message: `Your pin is not in ${cities.find((c) => c.id === input.cityId)?.name ?? "that city"}. Pick your city:`, cities: options } as VenuePinCheck, 300);
      }
      return delay({ ok: true } as VenuePinCheck, 300);
    }
    return api.post(`/geo/pin-check`, input);
  },

  /** Rule 4.4.14.3 (b): after 2 characters, up to 5 stored areas of that city. */
  areaSuggestions(cityId: string, q: string): Promise<string[]> {
    if (useMocks) {
      const t = q.trim().toLowerCase();
      if (t.length < 2) return delay([], 0);
      return delay(areasOf(cityId).sort((a, b) => b.listings - a.listings).map((a) => a.name).filter((n) => n.toLowerCase().includes(t)).slice(0, 5), 80);
    }
    return api.get(`/geo/cities/${cityId}/areas`, { query: { q } });
  },

  /** Rule 4.4.14.4: stored areas within 3 km of the pin, nearest first (empty when none). */
  nearbyAreas(cityId: string, pin: LatLng): Promise<string[]> {
    if (useMocks) {
      const rows = areasOf(cityId).map((a) => ({ a, d: haversineKm(pin, { lat: a.lat, lng: a.lng }) })).filter((r) => r.d <= AREA_PIN_MAX_KM).sort((x, y) => x.d - y.d);
      return delay(rows.map((r) => r.a.name), 80);
    }
    return api.get(`/geo/cities/${cityId}/areas/near`, { query: { lat: pin.lat, lng: pin.lng } });
  },

  /** Rule 2.4.5: one day price for every pack. Mock value; the store console holds the real one. */
  dayPrice(): Promise<{ amount: number; currency: string }> {
    if (useMocks) return delay({ amount: 1.5, currency: "USD" }, 80);
    return api.get(`/day-packs/price`);
  },

  auction(id: string): Promise<PublicAuction> {
    if (useMocks) {
      const i = items.find((x) => x.id === id && x.kind === "AUCTION");
      if (!i || ["DRAFT", "PENDING", "REMOVED"].includes(i.state) || (i.state === "LIVE" && !isPubliclyVisible(i)) || i.state === "SCHEDULED") return fail(404, "NOT_FOUND", "This auction isn't available.");
      // Rule 8.7.3: a deleted auction reads "No longer available".
      if (i.state === "DELETED") return fail(410, "GONE", "No longer available");
      const l = listings.find((x) => x.id === i.listingId);
      if (!l) return fail(404, "NOT_FOUND", "This auction isn't available.");
      return delay({
        item: i,
        business: { id: l.id, name: l.name, rating: { average: l.rating.average, count: l.rating.count }, contact: l.contact, publicPath: `/${l.address.countryCode.toLowerCase()}/${l.address.cityName.toLowerCase().replace(/\s+/g, "-")}/${l.slug}-${l.code}` },
        reviews: itemReviews[i.id] ?? [],
      });
    }
    return api.get(`/auctions/${id}`);
  },

  browseAuctions(params: AuctionBrowseParams): Promise<AuctionBrowseResult> {
    if (useMocks) return delay(mockBrowse(params), 250);
    const { gps, ...rest } = params;
    return api.get(`/auctions`, { query: { ...rest, lat: gps?.lat, lng: gps?.lng } as Record<string, string | number | boolean | string[] | undefined> });
  },

  /** One public Offer, Event or Opportunity page (OF 4.3, EV 4.3, BO 4.4). */
  publicItem(kind: SharedItemKind, id: string): Promise<PublicAuction> {
    const noun = ITEM_LABELS[kind].noun;
    if (useMocks) {
      const i = items.find((x) => x.id === id && x.kind === kind);
      if (!i || ["DRAFT", "PENDING", "REMOVED"].includes(i.state) || (i.state === "LIVE" && !isPubliclyVisible(i)) || i.state === "SCHEDULED") return fail(404, "NOT_FOUND", `This ${noun} isn't available.`);
      if (i.state === "DELETED") return fail(410, "GONE", "No longer available");
      const l = listings.find((x) => x.id === i.listingId);
      if (!l) return fail(404, "NOT_FOUND", `This ${noun} isn't available.`);
      return delay({
        item: i,
        business: { id: l.id, name: l.name, rating: { average: l.rating.average, count: l.rating.count }, contact: l.contact, yearEstablished: l.yearEstablished, publicPath: `/${l.address.countryCode.toLowerCase()}/${l.address.cityName.toLowerCase().replace(/\s+/g, "-")}/${l.slug}-${l.code}` },
        reviews: itemReviews[i.id] ?? [],
      });
    }
    return api.get(`/${ITEM_LABELS[kind].segment}/${id}`);
  },

  browseItems(kind: SharedItemKind, params: ItemBrowseParams): Promise<ItemBrowseResult> {
    if (useMocks) return delay(mockBrowseItems(kind, params), 250);
    const { gps, oppFilters, ...rest } = params;
    return api.get(`/${ITEM_LABELS[kind].segment}`, { query: { ...rest, filters: oppFilters ? JSON.stringify(oppFilters) : undefined, lat: gps?.lat, lng: gps?.lng } as Record<string, string | number | boolean | string[] | undefined> });
  },

  isSaved(id: string): Promise<boolean> {
    if (useMocks) return delay(savedIds.has(id), 50);
    return api.get(`/me/saved/items/${id}`);
  },
  /** Save toggles with one tap and no confirmation (Rule 12.6.1). Saving is private (BL 4A.4.2). */
  toggleSave(id: string): Promise<{ saved: boolean }> {
    if (useMocks) {
      if (savedIds.has(id)) savedIds.delete(id);
      else savedIds.add(id);
      return delay({ saved: savedIds.has(id) }, 200);
    }
    return api.post(`/me/saved/items/${id}/toggle`);
  },
  report(id: string, reason: string, detail: string): Promise<void> {
    if (useMocks) return reason ? delay(undefined, 300) : fail(400, "REASON", "Choose a reason.");
    return api.post(`/items/${id}/reports`, { reason, detail });
  },
  /** Contact taps are counted (Rule 5.10.4); calendar and bidding-link taps never are (AU 12.4). */
  recordContact(id: string, channel: ContactChannel): Promise<void> {
    if (useMocks) return delay(undefined, 0);
    return api.post(`/items/${id}/contacts`, { channel });
  },
  recordShare(id: string): Promise<void> {
    if (useMocks) return delay(undefined, 0);
    return api.post(`/items/${id}/shares`);
  },
  /** AU 4.3.1: the .ics file is built by the server from stored fields. */
  calendarFileUrl(id: string, kind: string = "AUCTION"): string {
    return `${env.apiUrl.replace(/\/$/, "")}/${kind === "EVENT" ? "events" : "auctions"}/${id}/calendar.ics`;
  },
};
