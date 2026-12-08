import { AdminListsService } from "./admin-lists.service";

describe("AdminListsService.dashboard", () => {
  it("counts pending posts of every kind so they join the review queue badge", async () => {
    const count = jest.fn().mockResolvedValue(0);
    const listingCount = jest.fn().mockImplementation(({ where }) => Promise.resolve(where.status === "PENDING" ? 3 : 9));
    const prisma = {
      report: { count }, appeal: { count }, supportTicket: { count }, business: { count }, user: { count }, review: { count }, alert: { count },
      listing: { count: listingCount },
      violation: { count: jest.fn().mockResolvedValue(2) },
      csamCase: { count: jest.fn().mockResolvedValue(4) },
      platformSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const out = await new AdminListsService(prisma as never).dashboard();
    expect(out.pendingPosts).toBe(3);
    expect(listingCount).toHaveBeenCalledWith({ where: { status: "PENDING" } });
  });

  function mk(valve: unknown) {
    const count = jest.fn().mockResolvedValue(0);
    return {
      report: { count: jest.fn().mockResolvedValue(40) }, appeal: { count }, supportTicket: { count }, business: { count }, user: { count }, review: { count }, alert: { count }, listing: { count },
      violation: { count: jest.fn().mockResolvedValue(2) },
      csamCase: { count: jest.fn().mockResolvedValue(4) },
      platformSetting: { findUnique: jest.fn().mockResolvedValue(valve) },
    };
  }

  it("shows pending ban confirmations and the CSAM count only to Super Admin or a CSAM Reviewer", async () => {
    const svc = new AdminListsService(mk(null) as never);
    expect((await svc.dashboard({ roles: ["SUPER_ADMIN"], permissions: [] })).csamFlags).toBe(4);
    expect((await svc.dashboard({ roles: ["CSAM_REVIEWER"], permissions: ["csam.review"] })).csamFlags).toBe(4);
    const mod = await svc.dashboard({ roles: ["CONTENT_MODERATOR"], permissions: ["report.read"] });
    expect(mod.csamFlags).toBeNull();
    expect(mod.pendingBanConfirmations).toBe(2);
  });

  it("reports the queue valve as THROTTLED once the open queue reaches the limit", async () => {
    const svc = new AdminListsService(mk({ value: 40 }) as never);
    expect((await svc.dashboard()).queueValve).toEqual({ state: "THROTTLED", openItems: 40, limit: 40 });
    const open = new AdminListsService(mk(null) as never);
    expect((await open.dashboard()).queueValve.state).toBe("OPEN");
  });
});
