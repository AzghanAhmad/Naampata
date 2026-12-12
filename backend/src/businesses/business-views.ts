import { planSourceLabel } from "./plan-switch";
import { Prisma } from "@prisma/client";
import { slugify } from "../common/utils/slug";
import { GeoPoint, isHomeBased } from "../common/geo/shown-point";

import { capForPlan } from "./plan-limits";
import { normalizeNumber } from "./phone-reports";

export { FREE_GALLERY_LIMIT, PAID_GALLERY_LIMIT } from "./plan-limits";

export const businessInclude = {
  category: { select: { id: true, name: true, slug: true, parentId: true } },
  location: { include: { city: { select: { timeZone: true } } } },
  hours: { orderBy: [{ dayOfWeek: "asc" }, { opensAt: "asc" }] },
  media: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.BusinessInclude;

export type BusinessFull = Prisma.BusinessGetPayload<{ include: typeof businessInclude }>;

/** The public address (BL 3.15): /{country}/{city}/{name-slug}-{code}. The slug column already ends with the code. */
export function publicPath(b: Pick<BusinessFull, "slug" | "location">): string {
  const country = (b.location?.countryCode ?? "xx").toLowerCase();
  const city = slugify(b.location?.cityName ?? "city");
  return `/${country}/${city}/${b.slug}`;
}

/**
 * What a stranger may see. Rejection and suspension reasons, deletion data and the owner id stay private, and
 * the street and landmark are shown only when the owner switched that on (BL 4.4.6).
 */
export function toPublicView(full: BusinessFull, publicPoint: (lat: number | null, lng: number | null) => GeoPoint | null = () => null, response: { responseMinutes: number | null; fastResponse: boolean } = { responseMinutes: null, fastResponse: false }, hiddenNumbers: ReadonlySet<string> = new Set()) {
  const b = capForPlan(full); // a downgraded listing shows only what its plan allows
  const loc = b.location;
  // A home-based listing never shows its street or its exact pin (BL 4.5.10): only a shown point 100 to 400 m away.
  const home = isHomeBased(b.operatingModes);
  const point = loc ? publicPoint(loc.latitude, loc.longitude) : null;
  // A number hidden after reports is left out everywhere, so its Call, SMS and WhatsApp buttons disappear too.
  const shown = (n: string | null) => (n && hiddenNumbers.has(normalizeNumber(n) ?? "") ? null : n);
  const sa = b.serviceArea as Record<string, any> | null;
  const extraPhones = sa?.extras?.extraPhones;
  const serviceArea = hiddenNumbers.size && Array.isArray(extraPhones) ? { ...sa, extras: { ...sa!.extras, extraPhones: extraPhones.filter((p: any) => !hiddenNumbers.has(normalizeNumber(p?.e164) ?? "")) } } : b.serviceArea;
  return {
    id: b.id,
    slug: b.slug,
    publicPath: publicPath(b),
    name: b.name,
    tagline: b.tagline,
    description: b.description,
    plan: b.plan,
    category: b.category,
    contactEmail: b.contactEmail,
    contactPhone: shown(b.contactPhone),
    whatsapp: shown(b.whatsapp),
    website: b.website,
    languages: b.languages,
    products: b.products,
    priceRange: b.priceRange,
    yearEstablished: b.yearEstablished,
    operatingModes: b.operatingModes,
    serviceArea,
    ratingAverage: b.ratingAverage,
    ratingCount: b.ratingCount,
    // Public response time only (BL 9.26.1); the rate stays private (BL 9.26.2).
    responseMinutes: response.responseMinutes,
    fastResponse: response.fastResponse,
    publishedAt: b.publishedAt,
    location: loc && {
      countryCode: loc.countryCode,
      cityId: loc.cityId,
      cityName: loc.cityName,
      area: loc.area,
      street: loc.showStreetPublicly && !home ? loc.street : null,
      landmark: loc.showStreetPublicly && !home ? loc.landmark : null,
      latitude: point?.lat ?? null,
      longitude: point?.lng ?? null,
      plusCode: home ? null : loc.plusCode,
    },
    hours: b.hours.map(({ dayOfWeek, open24h, closed, opensAt, closesAt, timeZone }) => ({ dayOfWeek, open24h, closed, opensAt, closesAt, timeZone: timeZone ?? loc?.city?.timeZone ?? null })),
    media: b.media.map(({ id, kind, url, alt, sortOrder }) => ({ id, kind, url, alt, sortOrder })),
  };
}

/** The full record for members and admins. */
export function toOwnerView(b: BusinessFull, myRole: string | null) {
  // Admins (myRole null) also get the read-only plan source: Store purchase #id, Test switch or Seed. No admin screen can change a plan.
  return { ...b, publicPath: publicPath(b), myRole, ...(myRole === null ? { planSourceLabel: planSourceLabel(b.planSource, b.planSourceRef, b.plan) } : {}) };
}
