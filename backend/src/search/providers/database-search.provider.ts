import { Injectable, Optional } from "@nestjs/common";
import { ShownPointService } from "../../common/geo/shown-point.service";
import { BusinessStatus, ListingStatus, MediaKind, Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { CategoriesService } from "../../businesses/categories.service";
import { slugify } from "../../common/utils/slug";
import { SearchProvider } from "../search.provider";
import { SearchQuery, SearchResultItem, SearchResultPage, SearchSort, SearchSuggestion } from "../search.types";
import { boundingBox, haversineKm } from "../geo";
import { isOpenNow } from "../open-now";
import { ResponseMetricsService, publicResponse } from "../../chats/response-metrics.service";

/** Rows pulled from PostgreSQL before grouping and ranking. Bigger result sets are what OpenSearch is for. */
export const CANDIDATE_CAP = 1000;
const MAX_TOKENS = 6;

/** Lower-cased words of the typed text: punctuation dropped, duplicates removed, at most six. */
export function tokenise(text?: string): string[] {
  const words = (text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter(Boolean);
  return [...new Set(words)].slice(0, MAX_TOKENS);
}

/** Makes `%` and `_` in a typed word literal inside an ILIKE pattern. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** One typed word, matched partially (so "bak" finds "bakery") and without case, across everything a person would search by. */
export function textClause(token: string, extraIds: string[] = []): Prisma.BusinessWhereInput {
  const has = { contains: token, mode: "insensitive" as const };
  const or: Prisma.BusinessWhereInput[] = [
    { name: has },
    { tagline: has },
    { description: has },
    { category: { name: has } },
    { category: { parent: { name: has } } },
    { location: { area: has } },
    { location: { cityName: has } },
    { listings: { some: { status: ListingStatus.LIVE, OR: [{ title: has }, { description: has }] } } },
  ];
  if (extraIds.length) or.push({ id: { in: extraIds } });
  return { OR: or };
}

const select = {
  id: true,
  slug: true,
  name: true,
  tagline: true,
  description: true,
  products: true,
  priceRange: true,
  ratingAverage: true,
  ratingCount: true,
  publishedAt: true,
  createdAt: true,
  category: { select: { id: true, name: true } },
  operatingModes: true,
  location: { select: { countryCode: true, cityId: true, cityName: true, area: true, latitude: true, longitude: true, city: { select: { timeZone: true } } } },
  hours: { select: { dayOfWeek: true, open24h: true, closed: true, opensAt: true, closesAt: true, timeZone: true } },
  media: { where: { kind: { in: [MediaKind.GALLERY, MediaKind.LOGO] } }, orderBy: { sortOrder: "asc" }, take: 2, select: { kind: true, url: true } },
} satisfies Prisma.BusinessSelect;

type Row = Prisma.BusinessGetPayload<{ select: typeof select }>;
type Scored = SearchResultItem & { _score: number; _recency: number };

/**
 * Default engine: PostgreSQL through Prisma. It is correct and needs no extra service, which is why it is the
 * default; switch to OpenSearch (SEARCH_PROVIDER=opensearch) when the catalogue outgrows the candidate cap.
 * Only LIVE businesses are ever returned, and nothing here can be influenced by payment (no paid ranking).
 */
@Injectable()
export class DatabaseSearchProvider extends SearchProvider {
  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
    @Optional() private readonly shownPoint?: ShownPointService,
    @Optional() private readonly metrics?: ResponseMetricsService,
  ) {
    super();
  }

  async search(q: SearchQuery): Promise<SearchResultPage> {
    const where = await this.buildWhere(q);
    const rows = await this.prisma.business.findMany({ where, select, take: CANDIDATE_CAP, orderBy: { id: "asc" } });
    const tokens = this.tokens(q.text);
    const now = new Date();

    let items = rows.map((r) => this.toItem(r, q, tokens, now));
    if (this.metrics && items.length) {
      const m = await this.metrics.forBusinesses(items.map((i) => i.id));
      items = items.map((i) => ({ ...i, ...publicResponse(m.get(i.id)) }));
    }
    if (q.openNow) items = items.filter((i) => i.openNow === true);
    if (!q.includeOtherCities) items = items.filter((i) => i.group !== "ALSO_AVAILABLE");

    const sort = q.sort === SearchSort.NEAREST && (q.lat == null || q.lng == null) ? SearchSort.RELEVANCE : q.sort;
    items.sort((a, b) => this.compare(a, b, sort));

    const start = (q.page - 1) * q.limit;
    const page = items.slice(start, start + q.limit).map(({ _score, _recency, ...item }) => item);
    return { items: page, total: items.length, page: q.page, limit: q.limit };
  }

  async suggest(text: string, countryCode?: string): Promise<SearchSuggestion[]> {
    const term = text.trim();
    if (term.length < 2) return [];
    const [businesses, categories] = await Promise.all([
      this.prisma.business.findMany({
        where: { status: BusinessStatus.LIVE, name: { contains: term, mode: "insensitive" }, location: countryCode ? { countryCode: countryCode.toUpperCase() } : undefined },
        select: { name: true, slug: true },
        orderBy: [{ ratingCount: "desc" }, { id: "asc" }],
        take: 5,
      }),
      this.prisma.businessCategory.findMany({ where: { name: { contains: term, mode: "insensitive" } }, select: { name: true, slug: true }, orderBy: { name: "asc" }, take: 3 }),
    ]);
    return [...categories.map((c): SearchSuggestion => ({ type: "category", text: c.name, slug: c.slug })), ...businesses.map((b): SearchSuggestion => ({ type: "business", text: b.name, slug: b.slug }))];
  }

  private tokens(text?: string): string[] {
    return tokenise(text);
  }

  /**
   * Ids of businesses whose product names or live offer/event search words contain the token. `products` and
   * `searchTerms` are text arrays, which Prisma can only match exactly; this makes them partial and case-insensitive.
   * Best effort: a failure here must never turn a search into an error.
   */
  private async arrayMatchIds(token: string): Promise<string[]> {
    if (typeof this.prisma.$queryRaw !== "function") return [];
    const pattern = `%${escapeLike(token)}%`;
    try {
      const rows = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT b."id" FROM "Business" b
        WHERE b."status" = 'LIVE' AND (
          EXISTS (SELECT 1 FROM unnest(b."products") p WHERE p ILIKE ${pattern})
          OR EXISTS (SELECT 1 FROM "Listing" l WHERE l."businessId" = b."id" AND l."status" = 'LIVE'
                     AND EXISTS (SELECT 1 FROM unnest(l."searchTerms") t WHERE t ILIKE ${pattern}))
        ) LIMIT 5000`);
      return rows.map((r) => r.id);
    } catch {
      return [];
    }
  }

  /** Every word must match somewhere (name, tagline, description, category, products, offers/events, area or city); filters narrow the set further. */
  private async buildWhere(q: SearchQuery): Promise<Prisma.BusinessWhereInput> {
    const tokens = this.tokens(q.text);
    const matches = await Promise.all(tokens.map((t) => this.arrayMatchIds(t)));
    const and: Prisma.BusinessWhereInput[] = tokens.map((t, i) => textClause(t, matches[i]));

    const location: Prisma.BusinessLocationWhereInput = {};
    if (q.countryCode) location.countryCode = q.countryCode.toUpperCase();
    if (q.cityId && !q.includeOtherCities) location.cityId = q.cityId;
    if (q.lat != null && q.lng != null && !q.includeOtherCities) {
      // +0.5 km so a home-based listing whose shown point is inside the radius is still a candidate.
      const box = boundingBox(q.lat, q.lng, q.radiusKm + 0.5);
      location.latitude = { gte: box.minLat, lte: box.maxLat };
      location.longitude = { gte: box.minLng, lte: box.maxLng };
    }

    const categoryIds = q.categoryId ? await this.categories.descendantIds(q.categoryId) : undefined;
    return {
      status: BusinessStatus.LIVE,
      categoryId: categoryIds ? { in: categoryIds } : undefined,
      priceRange: q.priceRange?.length ? { in: q.priceRange } : undefined,
      location: Object.keys(location).length ? location : undefined,
      AND: and,
    };
  }

  private toItem(r: Row, q: SearchQuery, tokens: string[], now: Date): Scored {
    const loc = r.location;
    const hasPoint = q.lat != null && q.lng != null;
    // Distance uses the point the public may see: a home-based listing's shown point, never its exact pin (Rulebook 4.8.2).
    const pin = this.shownPoint?.publicPoint(r, loc?.latitude ?? null, loc?.longitude ?? null) ?? null;
    const distance = hasPoint && pin ? haversineKm(q.lat as number, q.lng as number, pin.lat, pin.lng) : null;

    // Nearby needs a real pin in the viewer's city and/or inside the radius; everything else is Also available.
    let group: SearchResultItem["group"] = null;
    if (hasPoint || q.cityId) {
      const inCity = q.cityId ? loc?.cityId === q.cityId : true;
      const inRadius = hasPoint ? distance !== null && distance <= q.radiusKm : true;
      group = inCity && inRadius ? "NEARBY" : "ALSO_AVAILABLE";
    }
    const thumb = r.media.find((m) => m.kind === MediaKind.GALLERY) ?? r.media.find((m) => m.kind === MediaKind.LOGO);
    return {
      id: r.id,
      slug: r.slug,
      publicPath: `/${(loc?.countryCode ?? "xx").toLowerCase()}/${slugify(loc?.cityName ?? "city")}/${r.slug}`,
      name: r.name,
      tagline: r.tagline,
      categoryName: r.category?.name ?? null,
      categoryId: r.category?.id ?? null,
      area: loc?.area ?? null,
      cityName: loc?.cityName ?? null,
      countryCode: loc?.countryCode ?? null,
      thumbnailUrl: thumb?.url ?? null,
      ratingAverage: r.ratingAverage,
      ratingCount: r.ratingCount,
      priceRange: r.priceRange,
      openNow: isOpenNow(r.hours, now, loc?.city?.timeZone),
      distanceKm: group === "NEARBY" && distance !== null ? Math.round(distance * 10) / 10 : null,
      group,
      _score: this.relevance(r, tokens),
      _recency: (r.publishedAt ?? r.createdAt).getTime(),
    };
  }

  /** Name beats products and category beat tagline beat area; a prefix match on the name counts extra. */
  private relevance(r: Row, tokens: string[]): number {
    if (tokens.length === 0) return 0;
    const name = r.name.toLowerCase();
    const tagline = (r.tagline ?? "").toLowerCase();
    const description = (r.description ?? "").toLowerCase();
    const category = (r.category?.name ?? "").toLowerCase();
    const area = (r.location?.area ?? "").toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (name.startsWith(t)) score += 8;
      else if (name.includes(t)) score += 5;
      if (r.products.some((p) => p.toLowerCase().includes(t))) score += 3;
      if (category.includes(t)) score += 3;
      if (tagline.includes(t)) score += 2;
      if (description.includes(t)) score += 1;
      if (area.includes(t)) score += 1;
    }
    return score;
  }

  /** Groups never mix (Nearby first); inside a group the chosen sort applies and the id ends every chain (S 4.4.8). */
  private compare(a: Scored, b: Scored, sort: SearchSort): number {
    const rank = (i: Scored) => (i.group === "ALSO_AVAILABLE" ? 1 : 0);
    const byGroup = rank(a) - rank(b);
    if (byGroup !== 0) return byGroup;
    let primary = 0;
    switch (sort) {
      case SearchSort.NEAREST:
        primary = (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY);
        if (Number.isNaN(primary)) primary = 0;
        break;
      case SearchSort.RATING:
        primary = b.ratingAverage - a.ratingAverage || b.ratingCount - a.ratingCount;
        break;
      case SearchSort.REVIEWS:
        primary = b.ratingCount - a.ratingCount;
        break;
      case SearchSort.NEWEST:
        primary = b._recency - a._recency;
        break;
      case SearchSort.FASTEST:
        // Measured median itself, fewest minutes first; listings without a figure go last (BL 9.26.6).
        primary = (a.responseMinutes ?? Number.POSITIVE_INFINITY) - (b.responseMinutes ?? Number.POSITIVE_INFINITY);
        if (Number.isNaN(primary)) primary = 0;
        break;
      default:
        primary = b._score - a._score || b.ratingAverage - a.ratingAverage;
    }
    return primary || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }
}
