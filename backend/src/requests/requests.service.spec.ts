import { BadRequestException, ConflictException } from "@nestjs/common";
import { RequestsService, REQUESTS_PER_DAY } from "./requests.service";

const user = { id: "u1", type: "USER" as const, email: "a@b.c", roles: [], permissions: [], businessId: "b1" };

function setup() {
  const prisma: any = {
    consumerRequest: { count: jest.fn().mockResolvedValue(0), create: jest.fn(async ({ data }: any) => ({ id: "r1", ...data })), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), update: jest.fn() },
    city: { findUnique: jest.fn() },
    businessCategory: { findUnique: jest.fn() },
    business: { findUnique: jest.fn() },
  };
  prisma.$transaction = jest.fn((ops: Promise<unknown>[]) => Promise.all(ops));
  const access = { requireMember: jest.fn().mockResolvedValue({}) };
  return { svc: new RequestsService(prisma, access as any), prisma, access };
}

describe("RequestsService", () => {
  it("creates an open request and takes the country from the city", async () => {
    const { svc, prisma } = setup();
    prisma.city.findUnique.mockResolvedValue({ countryCode: "PK" });
    await svc.create(user, { title: "Piano tuning", description: "Upright piano needs tuning", cityId: "c1" });
    expect(prisma.consumerRequest.create.mock.calls[0][0].data).toMatchObject({ userId: "u1", cityId: "c1", countryCode: "PK" });
  });

  it("refuses links and the daily limit", async () => {
    const { svc, prisma } = setup();
    await expect(svc.create(user, { title: "Look", description: "see https://x.com now please" })).rejects.toBeInstanceOf(BadRequestException);
    prisma.consumerRequest.count.mockResolvedValue(REQUESTS_PER_DAY);
    await expect(svc.create(user, { title: "Piano tuning", description: "Upright piano needs tuning" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("feeds a member only open requests matching the business category and place, excluding their own", async () => {
    const { svc, prisma, access } = setup();
    prisma.business.findUnique.mockResolvedValue({ status: "LIVE", categoryId: "cat", category: { parentId: "par" }, location: { countryCode: "PK", cityId: "c1" } });
    await svc.feed(user, { page: 1, limit: 20, sortOrder: "desc" });
    expect(access.requireMember).toHaveBeenCalledWith("b1", "u1");
    const call = prisma.consumerRequest.findMany.mock.calls[0][0];
    const where = JSON.stringify(call.where);
    expect(where).toContain('"status":"OPEN"');
    expect(where).toContain('"in":["cat","par"]');
    expect(where).toContain('"userId":{"not":"u1"}');
    expect(call.orderBy).toEqual({ createdAt: "desc" });
  });
});
