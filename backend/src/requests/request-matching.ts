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
  location: { countryCode: string; cityId: string | null; latitude: number | null; longitude: number | null } | null;
  serviceArea: unknown;
}

export interface CityPoint {
  id: string;
  latitude: number | null;
  longitude: number | null;
}

export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function servesCity(serviceArea: unknown, cityIds: string[]) {
  if (!serviceArea || typeof serviceArea !== "object") return false;
  const ids = (serviceArea as { cityIds?: unknown }).cityIds;
  return Array.isArray(ids) && ids.some((c) => typeof c === "string" && cityIds.includes(c));
}

/**
 * Which candidate businesses (already filtered by status and category) fit the request's place.
 * LOCAL: same city, within the radius of a chosen city centre, or serving the city; NATIONAL: same country; INTERNATIONAL: all.
 * Returns the matches nearest first with the distance when it is known.
 */
export function selectByPlace(candidates: Candidate[], req: MatchableRequest, cities: CityPoint[]): { id: string; ownerId: string; distanceKm: number | null }[] {
  const out: { id: string; ownerId: string; distanceKm: number | null }[] = [];
  for (const b of candidates) {
    if (b.ownerId === req.userId) continue;
    let distance: number | null = null;
    let ok: boolean;
    if (req.scope === "INTERNATIONAL") ok = true;
    else if (req.scope === "NATIONAL") ok = !req.countryCode || b.location?.countryCode === req.countryCode;
    else {
      const loc = b.location;
      ok = !!loc?.cityId && req.cityIds.includes(loc.cityId);
      if (ok && loc?.latitude != null && loc.longitude != null) {
        const c = cities.find((x) => x.id === loc.cityId);
        if (c?.latitude != null && c.longitude != null) distance = distanceKm({ latitude: c.latitude, longitude: c.longitude }, { latitude: loc.latitude, longitude: loc.longitude });
      }
      if (!ok && req.radiusKm && loc?.latitude != null && loc.longitude != null) {
        for (const c of cities) {
          if (c.latitude == null || c.longitude == null) continue;
          const d = distanceKm({ latitude: c.latitude, longitude: c.longitude }, { latitude: loc.latitude, longitude: loc.longitude });
          if (d <= req.radiusKm && (distance === null || d < distance)) { ok = true; distance = d; }
        }
      }
      if (!ok && servesCity(b.serviceArea, req.cityIds)) ok = true;
    }
    if (ok) out.push({ id: b.id, ownerId: b.ownerId, distanceKm: distance });
  }
  return out.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)).slice(0, MAX_MATCHES);
}

/** Selected categories, their sub-categories and their parents: a request for "Food" reaches a "Cafe", and the reverse. */
export async function expandCategories(prisma: Pick<PrismaService, "businessCategory">, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await prisma.businessCategory.findMany({ where: { OR: [{ id: { in: ids } }, { parentId: { in: ids } }] }, select: { id: true, parentId: true } });
  const set = new Set<string>(ids);
  rows.forEach((r) => { set.add(r.id); });
  // parents of the selected ids
  const parents = await prisma.businessCategory.findMany({ where: { id: { in: ids }, parentId: { not: null } }, select: { parentId: true } });
  parents.forEach((p) => p.parentId && set.add(p.parentId));
  return [...set];
}

/** Live businesses (not the requester's own or any they belong to) that fit the request's categories and place. */
export async function findMatches(prisma: PrismaService, req: MatchableRequest) {
  const categories = await expandCategories(prisma, req.categoryIds);
  const where: Prisma.BusinessWhereInput = {
    status: BusinessStatus.LIVE,
    deletedAt: null,
    ownerId: { not: req.userId },
    members: { none: { userId: req.userId } },
  };
  if (categories.length) where.categoryId = { in: categories };
  if (req.scope !== "INTERNATIONAL" && req.countryCode) where.location = { is: { countryCode: req.countryCode } };
  const [candidates, cities] = await Promise.all([
    prisma.business.findMany({
      where,
      take: 2000,
      select: { id: true, ownerId: true, serviceArea: true, location: { select: { countryCode: true, cityId: true, latitude: true, longitude: true } } },
    }),
    req.cityIds.length ? prisma.city.findMany({ where: { id: { in: req.cityIds } }, select: { id: true, latitude: true, longitude: true } }) : Promise.resolve([] as CityPoint[]),
  ]);
  return selectByPlace(candidates, req, cities);
}
