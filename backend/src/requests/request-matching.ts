import { BusinessStatus, Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";

export const MAX_MATCHES = 100;
export const REQUEST_LIFETIME_MS = 7 * 86_400_000;

export interface MatchableRequest {
  userId: string;
  scope: string;
  categoryIds: string[];
  cityIds: string[];
  countryCode: string | null;
  radiusKm: number | null;
}

export interface Candidate {
  id: string;
  ownerId: string;
  location: { countryCode: string; cityId: string | null; cityName?: string | null; latitude: number | null; longitude: number | null } | null;
  /** Json the web app writes: `{ kind: "CITY"|"REGIONAL"|"NATIONAL"|"INTERNATIONAL", cityId, regionId, countryCode, countries, extras }`. */
  serviceArea: unknown;
}

export interface CityPoint {
  id: string;
  latitude: number | null;
  longitude: number | null;
  name?: string;
  regionId?: string | null;
  countryCode?: string;
}

export interface Matched {
  id: string;
  ownerId: string;
  distanceKm: number | null;
  wider: boolean;
}

export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

const norm = (s: unknown) => (typeof s === "string" ? s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim() : "");

/**
 * Does the stored service area reach the requested cities / country? Reads the shapes the web app really writes
 * (CITY / REGIONAL / NATIONAL / INTERNATIONAL) and the older `{ cityIds: [] }` shape.
 */
export function servesPlace(serviceArea: unknown, cities: CityPoint[], countryCode: string | null): boolean {
  if (!serviceArea || typeof serviceArea !== "object") return false;
  const sa = serviceArea as Record<string, unknown>;
  const ids = new Set(cities.map((c) => c.id));
  const names = new Set(cities.map((c) => norm(c.name)).filter(Boolean));
  if (Array.isArray(sa.cityIds) && sa.cityIds.some((c) => typeof c === "string" && ids.has(c))) return true;
  switch (sa.kind) {
    case "CITY":
      return (typeof sa.cityId === "string" && ids.has(sa.cityId)) || (!!norm(sa.cityName) && names.has(norm(sa.cityName)));
    case "REGIONAL":
      return typeof sa.regionId === "string" && cities.some((c) => c.regionId === sa.regionId);
    case "NATIONAL":
      return !!countryCode && typeof sa.countryCode === "string" && sa.countryCode.toUpperCase() === countryCode;
    case "INTERNATIONAL":
      return sa.countries === "WORLDWIDE" || (!!countryCode && Array.isArray(sa.countries) && sa.countries.some((c) => typeof c === "string" && c.toUpperCase() === countryCode));
    default:
      return false;
  }
}

/** The business's own category plus the extra categories a Paid listing keeps inside `serviceArea.extras`. */
export function businessCategoryIds(b: { categoryId?: string | null; serviceArea?: unknown }): string[] {
  const out = new Set<string>();
  if (b.categoryId) out.add(b.categoryId);
  const extras = b.serviceArea && typeof b.serviceArea === "object" ? ((b.serviceArea as Record<string, unknown>).extras as Record<string, unknown> | undefined) : undefined;
  const list = extras?.extraCategories;
  if (Array.isArray(list)) for (const c of list) if (c && typeof c === "object" && typeof (c as { id?: unknown }).id === "string") out.add((c as { id: string }).id);
  return [...out];
}

/**
 * Which candidate businesses (already filtered by status and category) fit the request's place.
 * LOCAL: same city (by id or by name), within the radius of a chosen city centre, or serving the city; NATIONAL: same country or serving it; INTERNATIONAL: all.
 * Returns the matches nearest first with the distance when it is known.
 */
export function selectByPlace(candidates: Candidate[], req: MatchableRequest, cities: CityPoint[]): Matched[] {
  const out: Matched[] = [];
  const names = new Set(cities.map((c) => norm(c.name)).filter(Boolean));
  for (const b of candidates) {
    if (b.ownerId === req.userId) continue;
    let distance: number | null = null;
    let ok: boolean;
    const loc = b.location;
    if (req.scope === "INTERNATIONAL") ok = true;
    else if (req.scope === "NATIONAL") ok = !req.countryCode || loc?.countryCode === req.countryCode || servesPlace(b.serviceArea, cities, req.countryCode);
    else {
      // The same city by id, or by name: a listing whose city was typed (no city id) or filed under an older duplicate City row still counts.
      const sameCountry = !req.countryCode || !loc?.countryCode || loc.countryCode === req.countryCode;
      ok = (!!loc?.cityId && req.cityIds.includes(loc.cityId)) || (sameCountry && !!norm(loc?.cityName) && names.has(norm(loc?.cityName)));
      if (ok && loc?.latitude != null && loc.longitude != null) {
        const c = cities.find((x) => x.id === loc.cityId) ?? cities.find((x) => norm(x.name) === norm(loc.cityName));
        if (c?.latitude != null && c.longitude != null) distance = distanceKm({ latitude: c.latitude, longitude: c.longitude }, { latitude: loc.latitude, longitude: loc.longitude });
      }
      if (!ok && req.radiusKm && loc?.latitude != null && loc.longitude != null) {
        for (const c of cities) {
          if (c.latitude == null || c.longitude == null) continue;
          const d = distanceKm({ latitude: c.latitude, longitude: c.longitude }, { latitude: loc.latitude, longitude: loc.longitude });
          if (d <= req.radiusKm && (distance === null || d < distance)) { ok = true; distance = d; }
        }
      }
      if (!ok && servesPlace(b.serviceArea, cities, req.countryCode)) ok = true;
    }
    if (ok) out.push({ id: b.id, ownerId: b.ownerId, distanceKm: distance, wider: false });
  }
  return out.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)).slice(0, MAX_MATCHES);
}

/** Same category, same country, any city: used only when nothing matched the chosen places. */
export function selectWider(candidates: Candidate[], req: MatchableRequest): Matched[] {
  if (!req.countryCode) return [];
  return candidates
    .filter((b) => b.ownerId !== req.userId && (b.location?.countryCode === req.countryCode || servesPlace(b.serviceArea, [], req.countryCode)))
    .slice(0, MAX_MATCHES)
    .map((b) => ({ id: b.id, ownerId: b.ownerId, distanceKm: null, wider: true }));
}

type CategoryRows = { id: string; parentId: string | null }[];

/** The selected categories with all of their sub-categories (any depth) and all of their parents: a request for "Food" reaches a "Cafe" two levels down, and the reverse. */
export function expandCategoryIds(rows: CategoryRows, ids: string[]): string[] {
  const parentOf = new Map(rows.map((r) => [r.id, r.parentId]));
  const kids = new Map<string, string[]>();
  rows.forEach((r) => { if (r.parentId) kids.set(r.parentId, [...(kids.get(r.parentId) ?? []), r.id]); });
  const set = new Set<string>(ids);
  const down = [...ids];
  while (down.length) for (const k of kids.get(down.pop()!) ?? []) if (!set.has(k)) { set.add(k); down.push(k); }
  for (const id of ids) for (let p = parentOf.get(id); p && !set.has(p); p = parentOf.get(p)) set.add(p);
  return [...set];
}

export async function expandCategories(prisma: Pick<PrismaService, "businessCategory">, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await prisma.businessCategory.findMany({ select: { id: true, parentId: true } });
  return expandCategoryIds(rows, ids);
}

/** Live businesses (not the requester's own or any they belong to) that fit the request's categories and place; widened to the same country when none fit. */
export async function findMatches(prisma: PrismaService, req: MatchableRequest): Promise<Matched[]> {
  const categories = await expandCategories(prisma, req.categoryIds);
  const catSet = new Set(categories);
  const where: Prisma.BusinessWhereInput = {
    status: BusinessStatus.LIVE,
    deletedAt: null,
    ownerId: { not: req.userId },
    members: { none: { userId: req.userId } },
  };
  // A Paid listing also keeps extra categories inside its service-area JSON, so those rows are read and checked here.
  if (categories.length) where.OR = [{ categoryId: { in: categories } }, { serviceArea: { not: Prisma.DbNull } }];
  const [rows, cities] = await Promise.all([
    prisma.business.findMany({
      where,
      take: 5000,
      select: { id: true, ownerId: true, categoryId: true, serviceArea: true, location: { select: { countryCode: true, cityId: true, cityName: true, latitude: true, longitude: true } } },
    }),
    req.cityIds.length ? prisma.city.findMany({ where: { id: { in: req.cityIds } }, select: { id: true, name: true, regionId: true, countryCode: true, latitude: true, longitude: true } }) : Promise.resolve([] as CityPoint[]),
  ]);
  const candidates: Candidate[] = rows.filter((b) => !catSet.size || businessCategoryIds(b).some((c) => catSet.has(c)));
  const strict = selectByPlace(candidates, req, cities);
  if (strict.length || req.scope !== "LOCAL") return strict;
  return selectWider(candidates, { ...req, countryCode: req.countryCode ?? cities[0]?.countryCode ?? null });
}

export interface OpenRequest extends MatchableRequest {
  id: string;
  matchedCount: number;
}

/**
 * The other direction: which of these open requests fit one business. Used when a business goes Live, changes its category or city,
 * or simply opens its Requests page, so a request posted before the business existed (or fit) is still delivered.
 * A request nobody else matched may reach the business by the widened match (same category, same country).
 */
export async function requestsFittingBusiness(
  prisma: Pick<PrismaService, "businessCategory" | "city">,
  business: { id: string; ownerId: string; categoryId: string | null; serviceArea: unknown; location: Candidate["location"] },
  requests: OpenRequest[],
): Promise<{ requestId: string; distanceKm: number | null; wider: boolean }[]> {
  if (!requests.length) return [];
  const mine = businessCategoryIds(business);
  const allCats = await prisma.businessCategory.findMany({ select: { id: true, parentId: true } });
  const cityIds = [...new Set(requests.flatMap((r) => r.cityIds))];
  const cities: CityPoint[] = cityIds.length ? await prisma.city.findMany({ where: { id: { in: cityIds } }, select: { id: true, name: true, regionId: true, countryCode: true, latitude: true, longitude: true } }) : [];
  const out: { requestId: string; distanceKm: number | null; wider: boolean }[] = [];
  for (const r of requests) {
    if (r.userId === business.ownerId) continue;
    if (r.categoryIds.length) {
      const wanted = new Set(expandCategoryIds(allCats, r.categoryIds));
      if (!mine.some((c) => wanted.has(c))) continue;
    }
    const own = cities.filter((c) => r.cityIds.includes(c.id));
    const hit = selectByPlace([business], r, own)[0];
    if (hit) out.push({ requestId: r.id, distanceKm: hit.distanceKm, wider: false });
    else if (r.scope === "LOCAL" && r.matchedCount === 0 && selectWider([business], { ...r, countryCode: r.countryCode ?? own[0]?.countryCode ?? null }).length) out.push({ requestId: r.id, distanceKm: null, wider: true });
  }
  return out;
}
