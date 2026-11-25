import { Test } from "@nestjs/testing";
import { PrismaService } from "../prisma/prisma.service";
import { AnalyticsService, FLOOR_LABEL, floor, windowStart } from "./analytics.service";

async function make() {
  const prisma: any = {
    searchEvent: { create: jest.fn().mockResolvedValue({}), groupBy: jest.fn() },
    businessView: { create: jest.fn().mockResolvedValue({}) },
    listingView: { create: jest.fn().mockResolvedValue({}) },
    reviewEvent: { create: jest.fn().mockResolvedValue({}) },
    businessCategory: { findMany: jest.fn().mockResolvedValue([{ id: "c1", name: "Food" }]) },
    $queryRaw: jest.fn(),
  };
  const mod = await Test.createTestingModule({ providers: [AnalyticsService, { provide: PrismaService, useValue: prisma }] }).compile();
  return { svc: mod.get(AnalyticsService), prisma };
}

describe("AnalyticsService", () => {
  it("floors counts below 5", () => {
    expect(floor(0)).toBe(FLOOR_LABEL);
    expect(floor(4)).toBe("fewer than 5");
    expect(floor(5)).toBe(5);
  });

  it("only the five fixed windows exist", () => {
    const now = new Date("2026-03-15T10:00:00Z");
    expect(windowStart("today", now)?.toISOString()).toBe("2026-03-15T00:00:00.000Z");
    expect(windowStart("7d", now)?.toISOString()).toBe("2026-03-09T00:00:00.000Z");
    expect(windowStart("all", now)).toBeNull();
  });

  it("demand-supply reports search counts under 5 as 'fewer than 5' and keeps exact supply", async () => {
    const { svc, prisma } = await make();
    prisma.searchEvent.groupBy.mockResolvedValue([
      { countryCode: "PK", cityName: "Lahore", categoryId: "c1", _count: { _all: 3 } },
      { countryCode: "PK", cityName: "Karachi", categoryId: "c1", _count: { _all: 12 } },
    ]);
    prisma.$queryRaw.mockResolvedValue([
      { countryCode: "PK", cityName: "Lahore", categoryId: "c1", live: 2 },
      { countryCode: "PK", cityName: "Karachi", categoryId: "c1", live: 4 },
    ]);
    const { items } = await svc.demandSupply("30d");
    const lahore = items.find((i) => i.cityName === "Lahore")!;
    const karachi = items.find((i) => i.cityName === "Karachi")!;
    expect(lahore.searches).toBe("fewer than 5");
    expect(lahore.searchesPerBusiness).toBeNull();
    expect(lahore.liveBusinesses).toBe(2);
    expect(karachi.searches).toBe(12);
    expect(karachi.searchesPerBusiness).toBe(3);
    expect(karachi.categoryName).toBe("Food");
  });

  it("top searches apply the floor", async () => {
    const { svc, prisma } = await make();
    prisma.searchEvent.groupBy.mockResolvedValue([{ query: "plumber", _count: { _all: 9 } }, { query: "rare", _count: { _all: 2 } }]);
    const out = await svc.topSearches("7d");
    expect(out.items).toEqual([{ query: "plumber", searches: 9 }, { query: "rare", searches: "fewer than 5" }]);
  });

  it("track never throws and swallows database errors", async () => {
    const { svc, prisma } = await make();
    prisma.searchEvent.create.mockRejectedValue(new Error("db down"));
    expect(() => svc.track({ type: "SEARCH", query: "Plumber" })).not.toThrow();
    expect(() => svc.track(undefined as never)).not.toThrow();
    await new Promise((r) => setImmediate(r));
    expect(prisma.searchEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({ query: "plumber" }) });
  });

  it("track writes views and skips events without a target", async () => {
    const { svc, prisma } = await make();
    svc.track({ type: "BUSINESS_VIEW", businessId: "b1", source: "search" });
    svc.track({ type: "LISTING_VIEW" });
    svc.track({ type: "LISTING_VIEW", listingId: "l1" });
    await new Promise((r) => setImmediate(r));
    expect(prisma.businessView.create).toHaveBeenCalledWith({ data: expect.objectContaining({ businessId: "b1", source: "search" }) });
    expect(prisma.listingView.create).toHaveBeenCalledTimes(1);
  });
});
