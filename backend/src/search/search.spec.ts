import { BadGatewayException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ShownPointService } from "../common/geo/shown-point.service";
import { PrismaService } from "../prisma/prisma.service";
import { AnalyticsService } from "../analytics/analytics.service";
import { CategoriesService } from "../businesses/categories.service";
import { GoogleSearchService } from "../integrations/google/google-search.service";
import { GoogleSearchProvider } from "../integrations/google/google-search.provider";
import { sanitiseGoogleResponse } from "../integrations/google/google-response";
import { OpenSearchSearchProvider } from "../integrations/opensearch/opensearch-search.provider";
import { ConfigService } from "@nestjs/config";
import { DatabaseSearchProvider, escapeLike, textClause, tokenise } from "./providers/database-search.provider";
import { selectSearchProvider } from "./search-provider.factory";
import { SearchProvider } from "./search.provider";
import { SearchService } from "./search.service";
import { SearchQueryDto } from "./dto/search-query.dto";
import { SearchQuery, SearchSort } from "./search.types";
import { isOpenNow } from "./open-now";
import { bestCorrection, correctTokens, levenshtein } from "./fuzzy";
import { boundingBox, haversineKm } from "./geo";

const base: SearchQuery = { radiusKm: 25, includeOtherCities: true, sort: SearchSort.RELEVANCE, page: 1, limit: 20 };

const biz = (id: string, over: Record<string, any> = {}) => ({
  id,
  slug: `${id}-abcd`,
  name: id,
  tagline: null,
  description: null,
  products: [],
  priceRange: null,
  ratingAverage: 0,
  ratingCount: 0,
  publishedAt: new Date("2026-01-01"),
  createdAt: new Date("2026-01-01"),
  category: null,
  location: { countryCode: "PK", cityId: "c1", cityName: "Lahore", area: null, latitude: 31.5, longitude: 74.3, city: { timeZone: "Asia/Karachi" } },
  hours: [],
  media: [],
  ...over,
});

describe("selectSearchProvider", () => {
  const providers = { database: { id: "db" }, google: { id: "g" }, opensearch: { id: "os" } } as unknown as Record<"database" | "google" | "opensearch", SearchProvider>;
  it("picks the configured provider and falls back to the database", () => {
    expect(selectSearchProvider("google", providers)).toBe(providers.google);
    expect(selectSearchProvider("opensearch", providers)).toBe(providers.opensearch);
    expect(selectSearchProvider("database", providers)).toBe(providers.database);
    expect(selectSearchProvider("typo", providers)).toBe(providers.database);
  });
});

describe("SearchService", () => {
  it("delegates to the provider, tracks a SEARCH event and never lets analytics break the call", async () => {
    const provider = { search: jest.fn().mockResolvedValue({ items: [{ id: "1" }], total: 7, page: 1, limit: 20 }), suggest: jest.fn() };
    const analytics = { track: jest.fn(() => { throw new Error("boom"); }) };
    const mod = await Test.createTestingModule({ providers: [SearchService, { provide: SearchProvider, useValue: provider }, { provide: AnalyticsService, useValue: analytics }] }).compile();
    const dto = Object.assign(new SearchQueryDto(), { q: "  bakery ", countryCode: "pk" });
    const res = await mod.get(SearchService).search(dto, { id: "u1", type: "USER", email: "", roles: [], permissions: [] });
    expect(provider.search).toHaveBeenCalledWith(expect.objectContaining({ text: "bakery", countryCode: "PK" }));
    expect(analytics.track).toHaveBeenCalledWith(expect.objectContaining({ type: "SEARCH", userId: "u1", resultCount: 7 }));
    expect(res.meta.total).toBe(7);
  });
});

describe("DatabaseSearchProvider", () => {
  let prisma: Record<string, any>;
  let provider: DatabaseSearchProvider;
  const categories = { descendantIds: jest.fn() };
  // Same behaviour as the real service: exact pin for a physical business, a shifted point for a home-based one.
  const shownPoints = new ShownPointService({ get: () => ({ refreshSecret: "x".repeat(40) }) } as never);

  beforeEach(async () => {
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ id: "p1" }]), business: { findMany: jest.fn().mockResolvedValue([]) }, businessCategory: { findMany: jest.fn().mockResolvedValue([]) } };
    categories.descendantIds.mockResolvedValue(["cat", "child"]);
    const mod = await Test.createTestingModule({ providers: [DatabaseSearchProvider, { provide: PrismaService, useValue: prisma }, { provide: CategoriesService, useValue: categories }, { provide: ShownPointService, useValue: shownPoints }] }).compile();
    provider = mod.get(DatabaseSearchProvider);
  });

  it("only searches LIVE businesses and filters by category tree, country, price and each word", async () => {
    await provider.search({ ...base, text: "fresh bread", categoryId: "cat", countryCode: "PK", priceRange: ["$$"] });
    const where = prisma.business.findMany.mock.calls[0][0].where;
    expect(where.status).toBe("LIVE");
    expect(where.categoryId).toEqual({ in: ["cat", "child"] });
    expect(where.priceRange).toBeUndefined(); // price is filtered in memory so its facet counts can see every range
    expect(where.location).toEqual({ countryCode: "PK" });
    expect(where.AND).toHaveLength(2);
  });

  it("tokenises words, partial and case-insensitive, over name, description, category, offers and product matches", async () => {
    expect(tokenise("  Fresh-BREAD, bread!  ")).toEqual(["fresh", "bread"]);
    expect(tokenise(undefined)).toEqual([]);
    expect(escapeLike("50%_off")).toBe(String.raw`50\%\_off`);
    const clause = textClause("bak", ["p1"]) as { OR: Record<string, any>[] };
    expect(clause.OR[0]).toEqual({ name: { contains: "bak", mode: "insensitive" } });
    expect(clause.OR.some((c) => c.description)).toBe(true);
    expect(clause.OR.some((c) => c.listings?.some?.status === "LIVE")).toBe(true);
    expect(clause.OR).toContainEqual({ id: { in: ["p1"] } });
    prisma.business.findMany.mockResolvedValue([biz("hit")]);
    await provider.search({ ...base, text: "Bak shop" });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.business.findMany.mock.calls[0][0].where.AND).toHaveLength(2);
  });

  it("adds a bounding box only when other cities are switched off", async () => {
    await provider.search({ ...base, lat: 31.5, lng: 74.3, includeOtherCities: false });
    const loc = prisma.business.findMany.mock.calls[0][0].where.location;
    expect(loc.latitude.gte).toBeLessThan(31.5);
    expect(loc.longitude.lte).toBeGreaterThan(74.3);
  });

  it("splits Nearby from Also available, hides distance in group 2 and keeps Nearby first", async () => {
    prisma.business.findMany.mockResolvedValue([
      biz("far", { location: { ...biz("x").location, latitude: 24.8, longitude: 67.0, cityId: "c2" } }),
      biz("near", { location: { ...biz("x").location, latitude: 31.51, longitude: 74.31 } }),
      biz("nopin", { location: { ...biz("x").location, latitude: null, longitude: null } }),
    ]);
    const page = await provider.search({ ...base, lat: 31.5, lng: 74.3, sort: SearchSort.NEAREST });
    expect(page.items.map((i) => [i.id, i.group])).toEqual([["near", "NEARBY"], ["far", "ALSO_AVAILABLE"], ["nopin", "ALSO_AVAILABLE"]]);
    expect(page.items[0].distanceKm).toBeGreaterThan(0);
    expect(page.items[1].distanceKm).toBeNull();
  });

  it("drops Also available when includeOtherCities is false", async () => {
    prisma.business.findMany.mockResolvedValue([biz("in"), biz("out", { location: { ...biz("x").location, cityId: "c9" } })]);
    const page = await provider.search({ ...base, cityId: "c1", includeOtherCities: false });
    expect(page.items.map((i) => i.id)).toEqual(["in"]);
  });

  it("sorts by the whitelisted sorts and ends every sort with the id", async () => {
    prisma.business.findMany.mockResolvedValue([
      biz("b", { ratingAverage: 4, ratingCount: 10, publishedAt: new Date("2026-03-01") }),
      biz("a", { ratingAverage: 4, ratingCount: 10, publishedAt: new Date("2026-02-01") }),
      biz("c", { ratingAverage: 5, ratingCount: 1, publishedAt: new Date("2026-01-01") }),
    ]);
    const ids = async (sort: SearchSort) => (await provider.search({ ...base, sort })).items.map((i) => i.id);
    expect(await ids(SearchSort.RATING)).toEqual(["c", "a", "b"]);
    expect(await ids(SearchSort.REVIEWS)).toEqual(["a", "b", "c"]);
    expect(await ids(SearchSort.NEWEST)).toEqual(["b", "a", "c"]);
  });

  it("ranks name matches above tagline matches for relevance", async () => {
    prisma.business.findMany.mockResolvedValue([biz("t", { name: "Zed", tagline: "great bread" }), biz("n", { name: "Bread House" })]);
    const page = await provider.search({ ...base, text: "bread" });
    expect(page.items.map((i) => i.id)).toEqual(["n", "t"]);
  });

  it("filters open now and paginates in memory", async () => {
    const allDay = [{ dayOfWeek: 0, open24h: true, closed: false, opensAt: null, closesAt: null, timeZone: null }];
    const hours = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ ...allDay[0], dayOfWeek: d }));
    prisma.business.findMany.mockResolvedValue([biz("open1", { hours }), biz("shut", { hours: hours.map((h) => ({ ...h, open24h: false, closed: true })) }), biz("open2", { hours })]);
    const page = await provider.search({ ...base, openNow: true, limit: 1, page: 2 });
    expect(page.total).toBe(2);
    expect(page.items.map((i) => i.id)).toEqual(["open2"]);
  });

  it("suggests nothing under 2 characters", async () => {
    expect(await provider.suggest("a")).toEqual([]);
    expect(prisma.business.findMany).not.toHaveBeenCalled();
  });

  it("measures a home-based business from its shown point, never its exact pin", async () => {
    const exact = { latitude: 31.51, longitude: 74.31 };
    prisma.business.findMany.mockResolvedValue([
      biz("home", { operatingModes: ["HOME_BASED"], location: { ...biz("x").location, ...exact } }),
      biz("shop", { operatingModes: ["PHYSICAL"], location: { ...biz("x").location, ...exact } }),
    ]);
    const page = await provider.search({ ...base, lat: 31.5, lng: 74.3, includeOtherCities: false, cityId: "c1" });
    const home = page.items.find((i) => i.id === "home")!;
    const shop = page.items.find((i) => i.id === "shop")!;
    // The shop is measured to its real pin; the home business to the point the public may see.
    expect(shop.distanceKm).toBe(Math.round(haversineKm(31.5, 74.3, exact.latitude, exact.longitude) * 10) / 10);
    const shown = shownPoints.publicPoint({ id: "home", operatingModes: ["HOME_BASED"] }, exact.latitude, exact.longitude)!;
    expect(shown).not.toEqual({ lat: exact.latitude, lng: exact.longitude });
    expect(home.distanceKm).toBe(Math.round(haversineKm(31.5, 74.3, shown.lat, shown.lng) * 10) / 10);
  });
});

describe("open now and geo helpers", () => {
  it("evaluates hours in the business time zone and reports unknown without hours", () => {
    // 2026-06-01 is a Monday; 08:00 UTC is 13:00 in Karachi.
    const now = new Date("2026-06-01T08:00:00Z");
    const row = { dayOfWeek: 1, open24h: false, closed: false, opensAt: "09:00", closesAt: "18:00", timeZone: "Asia/Karachi" };
    expect(isOpenNow([row], now)).toBe(true);
    expect(isOpenNow([{ ...row, timeZone: "UTC" }], now)).toBe(false);
    expect(isOpenNow([], now)).toBeNull();
    expect(isOpenNow([{ ...row, timeZone: "Not/AZone" }], now)).toBe(false);
  });

  it("computes distances and boxes", () => {
    expect(haversineKm(31.5, 74.3, 31.5, 74.3)).toBe(0);
    expect(haversineKm(31.5497, 74.3436, 24.8607, 67.0011)).toBeGreaterThan(1000);
    const box = boundingBox(31.5, 74.3, 10);
    expect(box.maxLat - box.minLat).toBeCloseTo(0.18, 1);
  });
});

describe("Google provider", () => {
  it("sanitises markup, control characters, bad links and oversize text", () => {
    const page = sanitiseGoogleResponse({
      searchInformation: { totalResults: "1234" },
      items: [
        { title: "<b>Good</b> \u0007 shop", snippet: "x".repeat(900), link: "https://example.com/a", displayLink: "example.com" },
        { title: "Bad link", link: "javascript:alert(1)" },
        { title: "", link: "https://example.com/b" },
        "garbage",
        null,
      ],
    });
    expect(page.total).toBe(1234);
    expect(page.results).toHaveLength(1);
    expect(page.results[0].title).toBe("Good shop");
    expect(page.results[0].snippet).toHaveLength(500);
  });

  it("rejects a non-object response", () => {
    expect(() => sanitiseGoogleResponse("nope")).toThrow();
    expect(sanitiseGoogleResponse({}).results).toEqual([]);
  });

  const config = (search: Record<string, string>) => ({ get: () => ({ provider: "google", opensearchUrl: "", ...search }) }) as unknown as ConfigService<never, true>;

  it("turns upstream failures into a safe 502 that never contains the API key", async () => {
    const original = global.fetch;
    global.fetch = jest.fn().mockRejectedValue(new Error("https://www.googleapis.com/customsearch/v1?key=SECRETKEY failed")) as never;
    const service = new GoogleSearchService(config({ googleApiKey: "SECRETKEY", googleEngineId: "cx" }));
    try {
      await service.search("tea", 1, 10);
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(BadGatewayException);
      expect(JSON.stringify((e as BadGatewayException).getResponse())).not.toContain("SECRETKEY");
    } finally {
      global.fetch = original;
    }
  });

  it("fails with 502 when not configured and maps results to items", async () => {
    await expect(new GoogleSearchService(config({ googleApiKey: "", googleEngineId: "" })).search("tea", 1, 10)).rejects.toBeInstanceOf(BadGatewayException);
    const stub = { search: jest.fn().mockResolvedValue({ total: 1, results: [{ title: "T", snippet: "S", link: "https://e.com", displayLink: "e.com" }] }) };
    const out = await new GoogleSearchProvider(stub as unknown as GoogleSearchService).search({ ...base, text: "tea" });
    expect(out.items[0]).toMatchObject({ name: "T", externalUrl: "https://e.com", group: null });
  });
});

describe("OpenSearch provider", () => {
  it("builds a LIVE-only filtered query with a stable id tie-break", () => {
    const p = new OpenSearchSearchProvider({ get: () => ({ opensearchUrl: "http://os:9200/" }) } as unknown as ConfigService<never, true>);
    const body = p.buildBody({ ...base, text: "tea", categoryId: "c", sort: SearchSort.RATING, page: 3, limit: 10 }) as { from: number; sort: unknown[]; query: { bool: { filter: unknown[] } } };
    expect(body.from).toBe(20);
    expect(body.query.bool.filter).toContainEqual({ term: { status: "LIVE" } });
    expect(body.sort[body.sort.length - 1]).toEqual({ id: "asc" });
  });

  it("answers 502 when no URL is configured", async () => {
    const p = new OpenSearchSearchProvider({ get: () => ({ opensearchUrl: "" }) } as unknown as ConfigService<never, true>);
    await expect(p.search(base)).rejects.toBeInstanceOf(BadGatewayException);
  });
});

describe("typo tolerance", () => {
  const words = new Set(["plumbers", "bakeries", "bakery", "dentists", "food", "dining"]);
  it("measures edits and picks the closest dictionary word", () => {
    expect(levenshtein("plumbr", "plumber")).toBe(1);
    expect(bestCorrection("plumbr", words)).toBe("plumbers");
    expect(bestCorrection("bakry", words)).toBe("bakery");
    expect(bestCorrection("xyz", words)).toBeNull();
    expect(correctTokens(["plumbr"], words)).toEqual(["plumbers"]);
    expect(correctTokens(["plumb"], words)).toBeNull(); // already a prefix of a real word
  });
});

describe("DatabaseSearchProvider extras", () => {
  let prisma: Record<string, any>;
  let provider: DatabaseSearchProvider;
  const categories = { descendantIds: jest.fn() };
  const year = new Date().getFullYear();
  const withProfile = (id: string, extras: Record<string, unknown>, over: Record<string, any> = {}) => biz(id, { serviceArea: { kind: "CITY", extras }, ...over });

  beforeEach(async () => {
    prisma = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      business: { findMany: jest.fn().mockResolvedValue([]) },
      businessCategory: { findMany: jest.fn().mockResolvedValue([{ id: "c1", name: "Food & Dining", parentId: null }, { id: "c2", name: "Plumbers", parentId: null }, { id: "c3", name: "Bakeries", parentId: "c1" }]) },
      phoneNumberHide: { findMany: jest.fn().mockResolvedValue([]) },
      searchEvent: { groupBy: jest.fn().mockResolvedValue([{ query: "plumber near me" }]) },
    };
    const mod = await Test.createTestingModule({ providers: [DatabaseSearchProvider, { provide: PrismaService, useValue: prisma }, { provide: CategoriesService, useValue: categories }] }).compile();
    provider = mod.get(DatabaseSearchProvider);
  });

  it("finds plumbers for the typo plumbr and offers it as Did you mean", async () => {
    prisma.business.findMany.mockImplementation(async (args: any) => {
      if (args.where?.AND?.length) {
        const first = JSON.stringify(args.where.AND[0]);
        return first.includes("plumbers") ? [biz("p1", { name: "Pipe Pros", category: { id: "c2", name: "Plumbers" } })] : [];
      }
      return [{ name: "Pipe Pros", products: [] }];
    });
    const page = await provider.search({ ...base, text: "plumbr" });
    expect(page.didYouMean).toBe("plumbers");
    expect(page.corrected).toBe(true);
    expect(page.items.map((i) => i.id)).toEqual(["p1"]);
  });

  it("suggests in order: did you mean, businesses, categories with full path, products, popular", async () => {
    prisma.business.findMany.mockResolvedValue([{ name: "Plumb Perfect", slug: "plumb-perfect-ab12" }]);
    prisma.$queryRaw.mockResolvedValue([{ name: "plumbing tools" }]);
    const out = await provider.suggest("plumbr");
    expect(out.map((s) => s.type)).toEqual(["didYouMean", "business", "product", "popular"]);
    expect(out[0].text).toBe("plumbers");
    const bakes = await provider.suggest("bak");
    expect(bakes.find((s) => s.type === "category")?.text).toBe("Food & Dining › Bakeries");
    const types = bakes.map((s) => s.type);
    expect(types.indexOf("business")).toBeLessThan(types.indexOf("category"));
    expect(types.indexOf("category")).toBeLessThan(types.indexOf("product"));
    expect(types.indexOf("product")).toBeLessThan(types.indexOf("popular"));
  });

  it("filters by amenities (all), how they work and who they sell to (any), and experience", async () => {
    prisma.business.findMany.mockResolvedValue([
      withProfile("a", { amenities: ["Parking", "Wi-Fi"], workModes: ["Retailer"], sellsTo: ["Businesses"] }, { yearEstablished: year - 12 }),
      withProfile("b", { amenities: ["Parking"], workModes: ["Wholesaler"], sellsTo: ["Government"] }, { yearEstablished: year - 6 }),
      withProfile("c", {}, { yearEstablished: null }),
    ]);
    const ids = async (over: Partial<SearchQuery>) => (await provider.search({ ...base, ...over })).items.map((i) => i.id).sort();
    expect(await ids({ amenities: ["Parking", "Wi-Fi"] })).toEqual(["a"]);
    expect(await ids({ workModes: ["Retailer", "Wholesaler"] })).toEqual(["a", "b"]);
    expect(await ids({ sellsTo: ["Government"] })).toEqual(["b"]);
    expect(await ids({ experience: 5 })).toEqual(["a", "b"]);
    expect(await ids({ experience: 10 })).toEqual(["a"]);
    expect(prisma.business.findMany.mock.calls.length).toBeGreaterThan(0);
  });

  it("returns facet counts with zero for values that would give no results", async () => {
    prisma.business.findMany.mockResolvedValue([
      withProfile("a", { amenities: ["Parking"] }, { priceRange: "BUDGET", yearEstablished: year - 12 }),
      withProfile("b", { amenities: ["Wi-Fi"] }, { priceRange: "BUDGET", yearEstablished: year - 2 }),
    ]);
    const page = await provider.search({ ...base, amenities: ["Parking"] });
    expect(page.facets?.priceRange).toEqual({ BUDGET: 1 });
    expect(page.facets?.priceRange["PREMIUM"]).toBeUndefined();
    expect(page.facets?.amenities["Wi-Fi"]).toBe(0); // Parking and Wi-Fi together: nobody
    expect(page.facets?.experience).toEqual({ "5": 1, "10": 1 });
    const none = await provider.search({ ...base, experience: 10 });
    expect(none.facets?.experience["10"]).toBe(1);
  });

  it("supports Online now by opening hours and the area filter", async () => {
    const all = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, open24h: true, closed: false, opensAt: null, closesAt: null, timeZone: null }));
    prisma.business.findMany.mockResolvedValue([biz("on", { hours: all }), biz("unknown")]);
    const page = await provider.search({ ...base, onlineNow: true, area: "Gulberg" });
    expect(page.items.map((i) => i.id)).toEqual(["on"]);
    expect(prisma.business.findMany.mock.calls[0][0].where.location.area).toEqual({ contains: "Gulberg", mode: "insensitive" });
    expect(page.facets?.openNow).toBe(1);
  });

  it("carries the public contact values and drops a number hidden after reports", async () => {
    prisma.business.findMany.mockResolvedValue([biz("x", { contactPhone: "+923001234567", whatsapp: "+923007654321", contactEmail: "hi@x.pk" })]);
    prisma.phoneNumberHide.findMany.mockResolvedValue([{ businessId: "x", number: "+923007654321" }]);
    const page = await provider.search(base);
    expect(page.items[0].contact).toEqual({ phone: "+923001234567", whatsapp: null, email: "hi@x.pk" });
  });
});
