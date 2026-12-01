import { BusinessStatsService, windowFrom } from "./business-stats.service";

const owner = { id: "u-owner", type: "USER", roles: [] } as never;
const visitor = { id: "u-visitor", type: "USER", roles: [] } as never;

function setup(over: Record<string, unknown> = {}) {
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ status: "LIVE", ownerId: "u-owner" }) },
    businessMember: { findUnique: jest.fn().mockResolvedValue(null) },
    businessView: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({}), count: jest.fn().mockResolvedValue(7), findMany: jest.fn().mockResolvedValue([{ viewerKey: "a" }, { viewerKey: "b" }]) },
    savedItem: { count: jest.fn().mockResolvedValue(0) },
    ...over,
  };
  const access = { requireMember: jest.fn().mockResolvedValue({}) };
  return { prisma, access, service: new BusinessStatsService(prisma as never, access as never) };
}

describe("BusinessStatsService", () => {
  it("records a guest view by browser key", async () => {
    const { service, prisma } = setup();
    expect(await service.recordView("b1", undefined, "key-1")).toEqual({ recorded: true });
    expect(prisma.businessView.create).toHaveBeenCalledWith({ data: expect.objectContaining({ businessId: "b1", viewerKey: "key-1" }) });
  });
  it("does not count the owner, a repeat visit, or a call with no identity", async () => {
    expect((await setup().service.recordView("b1", owner, "k")).recorded).toBe(false);
    const repeat = setup({ businessView: { findFirst: jest.fn().mockResolvedValue({ id: "x" }), create: jest.fn() } });
    expect((await repeat.service.recordView("b1", visitor, "k")).recorded).toBe(false);
    expect((await setup().service.recordView("b1", undefined, undefined)).recorded).toBe(false);
  });
  it("counts a signed-in visitor who is not staff", async () => {
    const { service } = setup();
    expect((await service.recordView("b1", visitor, undefined)).recorded).toBe(true);
  });
  it("reads views and unique visitors for the team", async () => {
    const { service, access } = setup();
    expect(await service.stats("b1", owner, "7d")).toEqual({ window: "7d", views: 7, visitors: 2, saves: 0, shares: 0, contacts: 0 });
    expect(access.requireMember).toHaveBeenCalledWith("b1", "u-owner");
  });
  it("windows", () => {
    const now = new Date("2026-01-31T00:00:00Z");
    expect(windowFrom("all", now)).toBeNull();
    expect(windowFrom("7d", now)?.toISOString()).toBe("2026-01-24T00:00:00.000Z");
  });
});
