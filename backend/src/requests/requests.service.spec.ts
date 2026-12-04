import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { RequestsService, REQUESTS_PER_DAY } from "./requests.service";
import { businessCategoryIds, expandCategoryIds, selectByPlace, selectWider, servesPlace, type Candidate } from "./request-matching";

const user = { id: "u1", type: "USER" as const, email: "a@b.c", roles: [], permissions: [], businessId: "b1" };

function setup() {
  const prisma: any = {
    consumerRequest: { count: jest.fn().mockResolvedValue(0), create: jest.fn(async ({ data }: any) => ({ id: "r1", title: data.title, ...data })), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), update: jest.fn() },
    user: { findUnique: jest.fn().mockResolvedValue(null) },
    city: { findMany: jest.fn().mockResolvedValue([]) },
    businessCategory: { findMany: jest.fn().mockResolvedValue([]) },
    business: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null) },
    businessMember: { findMany: jest.fn().mockResolvedValue([]) },
    requestMatch: { createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
  };
  prisma.$transaction = jest.fn((ops: Promise<unknown>[]) => Promise.all(ops));
  const access = { requireMember: jest.fn().mockResolvedValue({}) };
  const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
  return { svc: new RequestsService(prisma, access as any, notifications as any), prisma, access, notifications };
}

const biz = (id: string, cityId: string | null, lat: number | null, lng: number | null, ownerId = `o-${id}`): Candidate => ({ id, ownerId, serviceArea: null, location: { countryCode: "PK", cityId, latitude: lat, longitude: lng } });
const KARACHI = { id: "khi", latitude: 24.86, longitude: 67.0 };

describe("selectByPlace", () => {
  const req = { userId: "u1", scope: "LOCAL", categoryIds: [], cityIds: ["khi"], countryCode: "PK", radiusKm: null };

  it("LOCAL: same city matches, another city does not", () => {
    const r = selectByPlace([biz("a", "khi", 24.9, 67.1), biz("b", "lhr", 31.5, 74.3)], req, [KARACHI]);
    expect(r.map((x) => x.id)).toEqual(["a"]);
  });

  it("LOCAL with a radius also reaches nearby businesses in other cities, nearest first", () => {
    const near = biz("near", "other", 24.95, 67.05);
    const far = biz("far", "lhr", 31.5, 74.3);
    const same = biz("same", "khi", 24.87, 67.0);
    const r = selectByPlace([near, far, same], { ...req, radiusKm: 50 }, [KARACHI]);
    expect(r.map((x) => x.id)).toEqual(["same", "near"]);
  });

  it("never matches the requester's own business", () => {
    expect(selectByPlace([biz("mine", "khi", null, null, "u1")], req, [KARACHI])).toEqual([]);
  });

  it("NATIONAL matches the country, INTERNATIONAL matches everyone", () => {
    const pk = biz("pk", "lhr", null, null);
    const us: Candidate = { id: "us", ownerId: "o2", serviceArea: null, location: { countryCode: "US", cityId: null, latitude: null, longitude: null } };
    expect(selectByPlace([pk, us], { ...req, scope: "NATIONAL", cityIds: [] }, []).map((x) => x.id)).toEqual(["pk"]);
    expect(selectByPlace([pk, us], { ...req, scope: "INTERNATIONAL", cityIds: [] }, []).map((x) => x.id).sort()).toEqual(["pk", "us"]);
  });
});

describe("RequestsService", () => {
  describe("update", () => {
    const dto = { title: "Piano tuning again", description: "Upright piano needs tuning", countryCode: "PK" };
    const open = { userId: "u1", status: "OPEN", expiresAt: new Date(Date.now() + 86_400_000) };

    it("edits an open request without counting a new daily post, marks it edited and drops only unanswered leads that no longer fit", async () => {
      const { svc, prisma } = setup();
      prisma.consumerRequest.findUnique.mockResolvedValue(open);
      prisma.consumerRequest.update.mockResolvedValue({ id: "r1", title: dto.title });
      prisma.business.findMany.mockResolvedValue([{ id: "bz", ownerId: "o1", serviceArea: null, location: { countryCode: "PK", cityId: null, latitude: null, longitude: null } }]);
      prisma.requestMatch.findMany.mockResolvedValue([
        { businessId: "gone", threadId: null, respondedAt: null },
        { businessId: "answered", threadId: "t1", respondedAt: new Date() },
        { businessId: "bz", threadId: null, respondedAt: null },
      ]);
      prisma.requestMatch.deleteMany = jest.fn();
      await svc.update(user, "r1", dto);
      expect(prisma.consumerRequest.count).not.toHaveBeenCalled();
      expect(prisma.consumerRequest.update.mock.calls[0][0].data.editedAt).toBeInstanceOf(Date);
      expect(prisma.requestMatch.deleteMany).toHaveBeenCalledWith({ where: { requestId: "r1", businessId: { in: ["gone"] } } });
    });

    it("refuses someone else's, closed and expired requests", async () => {
      const { svc, prisma } = setup();
      prisma.consumerRequest.findUnique.mockResolvedValue({ ...open, userId: "other" });
      await expect(svc.update(user, "r1", dto)).rejects.toThrow(/not found/);
      prisma.consumerRequest.findUnique.mockResolvedValue({ ...open, status: "CLOSED" });
      await expect(svc.update(user, "r1", dto)).rejects.toBeInstanceOf(ConflictException);
      prisma.consumerRequest.findUnique.mockResolvedValue({ ...open, expiresAt: new Date(Date.now() - 1000) });
      await expect(svc.update(user, "r1", dto)).rejects.toBeInstanceOf(ConflictException);
    });

    it("blocks links like create does", async () => {
      const { svc, prisma } = setup();
      prisma.consumerRequest.findUnique.mockResolvedValue(open);
      await expect(svc.update(user, "r1", { ...dto, description: "see https://x.com for details" })).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  it("creates an open request, takes the country from the city, matches businesses and notifies their owners", async () => {
    const { svc, prisma, notifications } = setup();
    prisma.city.findMany.mockResolvedValue([{ countryCode: "PK", id: "khi", latitude: 24.86, longitude: 67.0 }]);
    prisma.business.findMany.mockResolvedValue([{ id: "bz", ownerId: "owner1", serviceArea: null, location: { countryCode: "PK", cityId: "khi", latitude: null, longitude: null } }]);
    const out = await svc.create(user, { title: "Piano tuning", description: "Upright piano needs tuning", cityIds: ["khi"], radiusKm: 50 });
    expect(prisma.consumerRequest.create.mock.calls[0][0].data).toMatchObject({ userId: "u1", cityIds: ["khi"], countryCode: "PK", scope: "LOCAL", radiusKm: 50 });
    expect(prisma.requestMatch.createMany.mock.calls[0][0].data).toMatchObject([{ requestId: "r1", businessId: "bz" }]);
    expect(prisma.consumerRequest.update.mock.calls[0][0].data).toMatchObject({ matchedCount: 1 });
    expect(notifications.notify).toHaveBeenCalledWith("owner1", expect.objectContaining({ href: "/account/business/requests" }));
    expect(out.matchedCount).toBe(1);
  });

  it("expands the selected categories to their sub-categories when matching", async () => {
    const { svc, prisma } = setup();
    prisma.businessCategory.findMany.mockResolvedValueOnce([{ id: "food" }]).mockResolvedValue([{ id: "food", parentId: null }, { id: "cafe", parentId: "food" }]);
    await svc.create(user, { title: "Catering", description: "Need catering for 50 people", categoryIds: ["food"], countryCode: "PK" });
    const where = prisma.business.findMany.mock.calls[0][0].where;
    expect(where.status).toBe("LIVE");
    expect(where.OR[0].categoryId.in).toEqual(expect.arrayContaining(["food", "cafe"]));
  });

  it("refuses links and the daily limit", async () => {
    const { svc, prisma } = setup();
    await expect(svc.create(user, { title: "Look", description: "see https://x.com now please" })).rejects.toBeInstanceOf(BadRequestException);
    prisma.consumerRequest.count.mockResolvedValue(REQUESTS_PER_DAY.FREE);
    await expect(svc.create(user, { title: "Piano tuning", description: "Upright piano needs tuning" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("feeds a member the requests matched to the business, new ones first", async () => {
    const { svc, prisma, access } = setup();
    prisma.business.findUnique.mockResolvedValue({ status: "LIVE", plan: "PAID" });
    await svc.feed(user, { page: 1, limit: 20, sortOrder: "desc" });
    expect(access.requireMember).toHaveBeenCalledWith("b1", "u1");
    const where = prisma.requestMatch.findMany.mock.calls.at(-1)[0].where;
    expect(where).toMatchObject({ businessId: "b1", state: "NEW" });
    expect(JSON.stringify(prisma.requestMatch.findMany.mock.calls.at(-1)[0].select)).not.toContain("userId");
  });
});

describe("why businesses did not see requests", () => {
  const khi = { id: "khi", name: "Karachi", latitude: 24.86, longitude: 67.0, regionId: "sindh", countryCode: "PK" };
  const req = { userId: "u1", scope: "LOCAL", categoryIds: [], cityIds: ["khi"], countryCode: "PK", radiusKm: null };

  it("a listing whose city was typed (no city id) or filed under a duplicate City row still matches by name", () => {
    const typed: Candidate = { id: "t", ownerId: "o", serviceArea: null, location: { countryCode: "PK", cityId: null, cityName: " karachi ", latitude: null, longitude: null } };
    const dup: Candidate = { id: "d", ownerId: "o2", serviceArea: null, location: { countryCode: "PK", cityId: "old-khi", cityName: "Karachi", latitude: null, longitude: null } };
    expect(selectByPlace([typed, dup], req, [khi]).map((x) => x.id).sort()).toEqual(["d", "t"]);
  });

  it("reads the service area the web app really writes (CITY, REGIONAL, NATIONAL, INTERNATIONAL)", () => {
    expect(servesPlace({ kind: "CITY", cityId: "khi" }, [khi], "PK")).toBe(true);
    expect(servesPlace({ kind: "REGIONAL", regionId: "sindh" }, [khi], "PK")).toBe(true);
    expect(servesPlace({ kind: "NATIONAL", countryCode: "PK" }, [khi], "PK")).toBe(true);
    expect(servesPlace({ kind: "INTERNATIONAL", countries: "WORLDWIDE" }, [khi], "PK")).toBe(true);
    expect(servesPlace({ kind: "INTERNATIONAL", countries: ["US"] }, [khi], "PK")).toBe(false);
    const lahore: Candidate = { id: "l", ownerId: "o", serviceArea: { kind: "NATIONAL", countryCode: "PK" }, location: { countryCode: "PK", cityId: "lhr", cityName: "Lahore", latitude: null, longitude: null } };
    expect(selectByPlace([lahore], req, [khi]).map((x) => x.id)).toEqual(["l"]);
  });

  it("extra categories of a Paid listing count, and a Food request reaches a Cafe three levels down", () => {
    expect(businessCategoryIds({ categoryId: "a", serviceArea: { extras: { extraCategories: [{ id: "b", name: "x" }, { id: "c" }] } } }).sort()).toEqual(["a", "b", "c"]);
    const rows = [{ id: "food", parentId: null }, { id: "rest", parentId: "food" }, { id: "cafe", parentId: "rest" }, { id: "auto", parentId: null }];
    expect(expandCategoryIds(rows, ["food"]).sort()).toEqual(["cafe", "food", "rest"]);
    expect(expandCategoryIds(rows, ["cafe"]).sort()).toEqual(["cafe", "food", "rest"]);
  });

  it("widens to the same country, marked as a wider match, when the city has nobody", () => {
    const lhr: Candidate = { id: "l", ownerId: "o", serviceArea: null, location: { countryCode: "PK", cityId: "lhr", cityName: "Lahore", latitude: null, longitude: null } };
    const us: Candidate = { id: "u", ownerId: "o2", serviceArea: null, location: { countryCode: "US", cityId: null, cityName: "Austin", latitude: null, longitude: null } };
    expect(selectByPlace([lhr, us], req, [khi])).toEqual([]);
    expect(selectWider([lhr, us], req)).toEqual([{ id: "l", ownerId: "o", distanceKm: null, wider: true }]);
  });
});

describe("plan rules on requests (BL 6.4)", () => {
  it("Free posts 3 a day, Paid 10", async () => {
    const { svc, prisma } = setup();
    const dto = { title: "Piano tuning", description: "Upright piano needs tuning" };
    prisma.consumerRequest.count.mockResolvedValue(3);
    await expect(svc.create(user, dto)).rejects.toBeInstanceOf(ConflictException);
    prisma.business.findUnique.mockResolvedValue({ plan: "PAID" });
    await expect(svc.create(user, dto)).resolves.toBeDefined();
    prisma.consumerRequest.count.mockResolvedValue(10);
    await expect(svc.create(user, dto)).rejects.toBeInstanceOf(ConflictException);
  });

  it("refuses a repeat of an open request", async () => {
    const { svc, prisma } = setup();
    prisma.consumerRequest.findMany.mockResolvedValue([{ title: "Piano tuning", description: "Upright  piano needs tuning" }]);
    await expect(svc.create(user, { title: "piano tuning", description: "upright piano needs tuning" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("Free sees the summary only; Paid reads in full", async () => {
    const { svc, prisma } = setup();
    const row = { id: "r1", title: "Piano", description: "secret detail", photos: ["http://x/uploads/a.jpg"] };
    prisma.requestMatch.findMany.mockResolvedValue([{ state: "NEW", threadId: null, wider: false, seenAt: null, request: row }]);
    prisma.business.findUnique.mockResolvedValue({ status: "LIVE", plan: "FREE" });
    const free = (await svc.feed(user, { page: 1, limit: 20, sortOrder: "desc", tab: "RESPONDED" })).data[0] as any;
    expect(free).toMatchObject({ description: "", photos: [], photoCount: 1, detailsLocked: true, unseen: true });
    prisma.business.findUnique.mockResolvedValue({ status: "LIVE", plan: "PAID" });
    const paid = (await svc.feed(user, { page: 1, limit: 20, sortOrder: "desc", tab: "RESPONDED" })).data[0] as any;
    expect(paid).toMatchObject({ description: "secret detail", photos: row.photos });
  });

  it("only Paid can respond", async () => {
    const { svc, prisma } = setup();
    prisma.business.findUnique.mockResolvedValue({ plan: "FREE", status: "LIVE" });
    await expect(svc.respond(user, "r1", { message: "hi" })).rejects.toBeInstanceOf(ForbiddenException);
  });
});
