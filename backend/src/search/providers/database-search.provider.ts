import { Injectable, Optional } from "@nestjs/common";
import { ShownPointService } from "../../common/geo/shown-point.service";
import { BusinessStatus, ListingStatus, MediaKind, PhoneHideStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { CategoriesService } from "../../businesses/categories.service";
import { slugify } from "../../common/utils/slug";
import { SearchProvider } from "../search.provider";
import { SearchFacets, SearchQuery, SearchResultItem, SearchResultPage, SearchSort, SearchSuggestion } from "../search.types";
import { correctTokens } from "../fuzzy";
import { normalizeNumber } from "../../businesses/phone-reports";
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
  yearEstablished: true,
  serviceArea: true,
  contactEmail: true,
  contactPhone: true,
  whatsapp: true,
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

type Entry = { row: Row; item: Scored };
type Dim = "priceRange" | "amenities" | "workModes" | "sellsTo" | "experience" | "open";
interface Selection {
  price: string[];
  amenities: string[];
  workModes: string[];
  sellsTo: string[];
  experience?: number;
  open: boolean;
}

const selection = (q: SearchQuery): Selection => ({ price: q.priceRange ?? [], amenities: q.amenities ?? [], workModes: q.workModes ?? [], sellsTo: q.sellsTo ?? [], experience: q.experience, open: Boolean(q.openNow || q.onlineNow) });

/** The web app keeps profile answers inside `serviceArea.extras`. */
export const extrasOf = (serviceArea: unknown): Record<string, unknown> => {
  const e = serviceArea && typeof serviceArea === "object" ? (serviceArea as Record<string, unknown>)["extras"] : undefined;
  return e && typeof e === "object" ? (e as Record<string, unknown>) : {};
};
const listOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
/** Whole years since the founding year; 0 when the business has not given one (it then matches no experience filter). */
export const yearsOf = (r: { yearEstablished?: number | null }, at: Date): number => (r.yearEstablished ? Math.max(0, at.getFullYear() - r.yearEstablished) : 0);

/** All profile filters except `skip`, which facet counting needs to leave out. */
function passes(e: Entry, s: Selection, skip?: Dim): boolean {
  const x = extrasOf(e.row.serviceArea);
  if (skip !== "priceRange" && s.price.length && !(e.item.priceRange && s.price.includes(e.item.priceRange))) return false;
  if (skip !== "amenities" && s.amenities.length) {
    const have = listOf(x["amenities"]);
    if (!s.amenities.every((a) => have.includes(a))) return false;
  }
  if (skip !== "workModes" && s.workModes.length && !listOf(x["workModes"]).some((m) => s.workModes.includes(m))) return false;
  if (skip !== "sellsTo" && s.sellsTo.length && !listOf(x["sellsTo"]).some((m) => s.sellsTo.includes(m))) return false;
  if (skip !== "experience" && s.experience && yearsOf(e.row, new Date()) < s.experience) return false;
  if (skip !== "open" && s.open && e.item.openNow !== true) return false;
  return true;
}

/**
 * Default engine: PostgreSQL through Prisma. It is correct and needs no extra service, which is why it is the
 * default; switch to OpenSearch (SEARCH_PROVIDER=opensearch) when the catalogue outgrows the candidate cap.
 * Only LIVE businesses are ever returned, and nothing here can be influenced by payment (no paid ranking).
 */
@Injectable()
export class DatabaseSearchProvider extends SearchProvider {
  private dict?: { at: number; words: Set<string>; categories: Map<string, { name: string; path: string }> };
  /** undefined = not tried yet, false = pg_trgm is not installed. */
  private trgm?: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
    @Optional() private readonly shownPoint?: ShownPointService,
    @Optional() private readonly metrics?: ResponseMetricsService,
  ) {
    super();
  }

  async search(q: SearchQuery): Promise<SearchResultPage> {
    let query = q;
    let tokens = this.tokens(q.text);
    let rows = await this.candidates(query);
    let didYouMean: string | undefined;
    let corrected = false;

    // Nothing found for the typed words: try the closest dictionary spelling ("plumbr" finds plumbers, S 4.3.9).
    if (rows.length === 0 && tokens.length) {
      const fixed = await this.correction(tokens);
      if (fixed) {
        didYouMean = fixed.join(" ");
        query = { ...q, text: didYouMean };
        tokens = fixed;
        rows = await this.candidates(query);
        corrected = rows.length > 0;
      }
    }

    const now = new Date();
    const rowById = new Map(rows.map((r) => [r.id, r]));
    let entries: Entry[] = rows.map((r) => ({ row: r, item: this.toItem(r, query, tokens, now) }));
    if (this.metrics && entries.length) {
      const m = await this.metrics.forBusinesses(entries.map((e) => e.item.id));
      entries = entries.map((e) => ({ ...e, item: { ...e.item, ...publicResponse(m.get(e.item.id)) } }));
    }
    if (!query.includeOtherCities) entries = entries.filter((e) => e.item.group !== "ALSO_AVAILABLE");

    const sel = selection(query);
    const facets = this.facets(entries, sel);
    const items = entries.filter((e) => passes(e, sel)).map((e) => e.item);

    const sort = query.sort === SearchSort.NEAREST && (query.lat == null || query.lng == null) ? SearchSort.RELEVANCE : query.sort;
    items.sort((a, b) => this.compare(a, b, sort));

    const start = (query.page - 1) * query.limit;
    const slice = items.slice(start, start + query.limit);
    const contacts = await this.contacts(slice.map((i) => rowById.get(i.id)).filter((r): r is Row => !!r));
    const page = slice.map(({ _score, _recency, ...item }) => ({ ...item, contact: contacts.get(item.id) }));
    return { items: page, total: items.length, page: query.page, limit: query.limit, facets, didYouMean, corrected };
  }

  /** Candidate rows for the text, place and category; profile filters are applied afterwards so facet counts can see them. */
  private async candidates(q: SearchQuery): Promise<Row[]> {
    const where = await this.buildWhere(q);
    return this.prisma.business.findMany({ where, select, take: CANDIDATE_CAP, orderBy: { id: "asc" } });
  }

  /**
   * Phone, WhatsApp and email exactly as the public page shows them (S 4.4.3). A number hidden after reports is
   * left out, so its Call, SMS and WhatsApp buttons never appear. One query for the whole page of results.
   */
  private async contacts(rows: Row[]): Promise<Map<string, NonNullable<SearchResultItem["contact"]>>> {
    const out = new Map<string, NonNullable<SearchResultItem["contact"]>>();
    if (!rows.length) return out;
    const hidden = new Map<string, Set<string>>();
    try {
      const hides = await this.prisma.phoneNumberHide?.findMany({ where: { businessId: { in: rows.map((r) => r.id) }, status: { in: [PhoneHideStatus.HIDDEN_AUTO, PhoneHideStatus.CONFIRMED_HIDDEN] } }, select: { businessId: true, number: true } });
      for (const h of hides ?? []) {
        const set = hidden.get(h.businessId) ?? new Set<string>();
        set.add(h.number);
        hidden.set(h.businessId, set);
      }
    } catch {
      /* best effort: a failed lookup must not hide the whole results page */
    }
    for (const r of rows) {
      const gone = hidden.get(r.id);
      const shown = (n: string | null) => (n && !gone?.has(normalizeNumber(n) ?? "") ? n : null);
      out.set(r.id, { phone: shown(r.contactPhone), whatsapp: shown(r.whatsapp), email: r.contactEmail || null });
    }
    return out;
  }

  /** Per-value result counts for the current query and filters; a value that would give 0 results reads 0 (S 4.5.8). */
  private facets(entries: Entry[], sel: Selection): SearchFacets {
    const others = (dim: Dim) => entries.filter((e) => passes(e, sel, dim));
    const tally = (dim: Dim, values: (e: Entry) => string[], withValue: (e: Entry, v: string) => boolean) => {
      const base = others(dim);
      const seen = new Set<string>(base.flatMap(values));
      return Object.fromEntries([...seen].map((v) => [v, base.filter((e) => withValue(e, v)).length]));
    };
    const amenityOf = (e: Entry) => listOf(extrasOf(e.row.serviceArea).amenities);
    const modesOf = (e: Entry) => listOf(extrasOf(e.row.serviceArea).workModes);
    const sellsOf = (e: Entry) => listOf(extrasOf(e.row.serviceArea).sellsTo);
    const exp = others("experience");
    const at = new Date();
    return {
      priceRange: tally("priceRange", (e) => (e.item.priceRange ? [e.item.priceRange] : []), (e, v) => e.item.priceRange === v),
      // Amenities must all match, so a value counts rows that would still match with it added to the picked ones.
      amenities: tally("amenities", amenityOf, (e, v) => [...new Set([...sel.amenities, v])].every((a) => amenityOf(e).includes(a))),
      workModes: tally("workModes", modesOf, (e, v) => modesOf(e).includes(v)),
      sellsTo: tally("sellsTo", sellsOf, (e, v) => sellsOf(e).includes(v)),
      experience: { "5": exp.filter((e) => yearsOf(e.row, at) >= 5).length, "10": exp.filter((e) => yearsOf(e.row, at) >= 10).length },
      openNow: others("open").filter((e) => e.item.openNow === true).length,
    };
  }

  /** Dictionary of category, business and product words, kept for a minute: used for typos and "Did you mean". */
  private async dictionary(): Promise<{ words: Set<string>; categories: Map<string, { name: string; path: string }> }> {
    if (this.dict && Date.now() - this.dict.at < 60_000) return this.dict;
    const [cats, biz] = await Promise.all([
      this.prisma.businessCategory.findMany({ select: { id: true, name: true, parentId: true } }),
      this.prisma.business.findMany({ where: { status: BusinessStatus.LIVE }, select: { name: true, products: true }, take: 5000 }),
    ]);
    const byId = new Map((cats ?? []).map((c) => [c.id, c]));
    const categories = new Map<string, { name: string; path: string }>();
    for (const c of cats ?? []) {
      const names = [c.name];
      let p = c.parentId ? byId.get(c.parentId) : undefined;
      for (let i = 0; p && i < 5; i++) {
        names.unshift(p.name);
        p = p.parentId ? byId.get(p.parentId) : undefined;
      }
      categories.set(c.id, { name: c.name, path: names.join(" › ") });
    }
    const words = new Set<string>();
    const add = (text?: string | null) => tokenise(text ?? "").forEach((w) => w.length >= 3 && words.add(w));
    for (const c of cats ?? []) add(c.name);
    for (const b of (biz ?? []) as { name: string; products?: string[] }[]) {
      add(b.name);
      (b.products ?? []).forEach(add);
    }
    this.dict = { at: Date.now(), words, categories };
    return this.dict;
  }

  /**
   * Words from names that are trigram-close to the typed word (pg_trgm, indexed). Used on top of the in-memory
   * dictionary; when the extension is not installed the first failure switches this off and the dictionary alone answers.
   */
  private async trigramWords(token: string): Promise<string[]> {
    if (this.trgm === false || token.length < 4 || typeof this.prisma.$queryRaw !== "function") return [];
    try {
      const rows = await this.prisma.$queryRaw<{ name?: string }[]>(Prisma.sql`
        (SELECT lower("name") AS name FROM "BusinessCategory" WHERE lower("name") % ${token} LIMIT 20)
        UNION ALL
        (SELECT lower("name") AS name FROM "Business" WHERE "status" = 'LIVE' AND lower("name") % ${token} LIMIT 20)`);
      this.trgm = true;
      return (Array.isArray(rows) ? rows : []).flatMap((r) => (typeof r?.name === "string" ? tokenise(r.name) : []));
    } catch {
      this.trgm = false; // extension missing: the in-memory dictionary answers alone
      return [];
    }
  }

  /** The closest spelling of the typed words, or null when they already match something or nothing is close. */
  private async correction(tokens: string[]): Promise<string[] | null> {
    const dict = await this.dictionary();
    const extra = (await Promise.all(tokens.map((t) => this.trigramWords(t)))).flat();
    return correctTokens(tokens, extra.length ? new Set([...dict.words, ...extra]) : dict.words);
  }

  /**
   * Type-ahead, in this order (S 4.3.3): Did you mean, Businesses, Categories (with their full path), Products,
   * Popular searches. The closing `Search "text"` row is added by the screen so it is there even when this fails.
   */
  async suggest(text: string, countryCode?: string): Promise<SearchSuggestion[]> {
    const term = text.trim();
    if (term.length < 2) return [];
    const has = { contains: term, mode: "insensitive" as const };
    const pattern = `%${escapeLike(term)}%`;
    const [dictionary, businesses, products, popular] = await Promise.all([
      this.dictionary(),
      this.prisma.business.findMany({
        where: { status: BusinessStatus.LIVE, name: has, location: countryCode ? { countryCode: countryCode.toUpperCase() } : undefined },
        select: { name: true, slug: true },
        orderBy: [{ ratingCount: "desc" }, { id: "asc" }],
        take: 5,
      }),
      this.productNames(pattern),
      this.popular(term),
    ]);
    const lower = term.toLowerCase();
    const starts = (n: string) => Number(n.toLowerCase().startsWith(lower));
    const categories = [...dictionary.categories.entries()]
      .filter(([, c]) => c.name.toLowerCase().includes(lower))
      .sort((a, b) => starts(b[1].name) - starts(a[1].name) || a[1].path.localeCompare(b[1].path))
      .slice(0, 4);

    const out: SearchSuggestion[] = [];
    const fixed = correctTokens(tokenise(term), dictionary.words);
    if (fixed) out.push({ type: "didYouMean", text: fixed.join(" "), query: fixed.join(" ") });
    for (const b of businesses ?? []) out.push({ type: "business", text: b.name, query: b.name, slug: b.slug });
    for (const [id, c] of categories) out.push({ type: "category", text: c.path, query: c.name, categoryId: id });
    for (const p of products) out.push({ type: "product", text: p, query: p });
    for (const p of popular) out.push({ type: "popular", text: p, query: p });
    return out;
  }

  private async productNames(pattern: string): Promise<string[]> {
    if (typeof this.prisma.$queryRaw !== "function") return [];
    try {
      const rows = await this.prisma.$queryRaw<{ name: string }[]>(Prisma.sql`
        SELECT DISTINCT p AS name FROM "Business" b, unnest(b."products") p
        WHERE b."status" = 'LIVE' AND p ILIKE ${pattern} ORDER BY p LIMIT 4`);
      return (Array.isArray(rows) ? rows : []).map((r) => r.name).filter((n) => typeof n === "string");
    } catch {
      return [];
    }
  }

  /** Searches people actually made that found something, most common first (last 90 days). */
  private async popular(term: string): Promise<string[]> {
    try {
      const since = new Date(Date.now() - 90 * 86_400_000);
      const rows = await this.prisma.searchEvent.groupBy({ by: ["query"], where: { query: { startsWith: term, mode: "insensitive" }, resultCount: { gt: 0 }, createdAt: { gte: since } }, _count: { query: true }, orderBy: { _count: { query: "desc" } }, take: 3 });
      return rows.map((r) => r.query).filter((v): v is string => !!v && v.toLowerCase() !== term.toLowerCase());
    } catch {
      return [];
    }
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
    if (q.area) location.area = { contains: q.area, mode: "insensitive" };
    if (q.cityId && !q.includeOtherCities) location.cityId = q.cityId;
    if (q.regionId && !q.cityId) location.city = { regionId: q.regionId };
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
