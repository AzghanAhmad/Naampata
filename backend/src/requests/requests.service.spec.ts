import { BadRequestException, ConflictException } from "@nestjs/common";
import { RequestsService, REQUESTS_PER_DAY } from "./requests.service";
import { selectByPlace, type Candidate } from "./request-matching";

const user = { id: "u1", type: "USER" as const, email: "a@b.c", roles: [], permissions: [], businessId: "b1" };

function setup() {
  const prisma: any = {
    consumerRequest: { count: jest.fn().mockResolvedValue(0), create: jest.fn(async ({ data }: any) => ({ id: "r1", title: data.title, ...data })), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), update: jest.fn() },
    user: { findUnique: jest.fn().mockResolvedValue(null) },
    city: { findMany: jest.fn().mockResolvedValue([]) },
    businessCategory: { findMany: jest.fn().mockResolvedValue([]) },
    business: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn() },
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
    prisma.businessCategory.findMany.mockResolvedValueOnce([{ id: "food" }]).mockResolvedValueOnce([{ id: "food", parentId: null }, { id: "cafe", parentId: "food" }]);
    await svc.create(user, { title: "Catering", description: "Need catering for 50 people", categoryIds: ["food"], countryCode: "PK" });
    const where = prisma.business.findMany.mock.calls[0][0].where;
    expect(where.status).toBe("LIVE");
    expect(where.categoryId.in).toEqual(expect.arrayContaining(["food", "cafe"]));
  });

  it("refuses links and the daily limit", async () => {
    const { svc, prisma } = setup();
    await expect(svc.create(user, { title: "Look", description: "see https://x.com now please" })).rejects.toBeInstanceOf(BadRequestException);
    prisma.consumerRequest.count.mockResolvedValue(REQUESTS_PER_DAY);
    await expect(svc.create(user, { title: "Piano tuning", description: "Upright piano needs tuning" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("feeds a member the requests matched to the business, new ones first", async () => {
    const { svc, prisma, access } = setup();
    prisma.business.findUnique.mockResolvedValue({ status: "LIVE" });
    await svc.feed(user, { page: 1, limit: 20, sortOrder: "desc" });
    expect(access.requireMember).toHaveBeenCalledWith("b1", "u1");
    const where = prisma.requestMatch.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ businessId: "b1", state: "NEW" });
    expect(JSON.stringify(prisma.requestMatch.findMany.mock.calls[0][0].select)).not.toContain("userId");
  });
});
