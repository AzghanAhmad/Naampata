import { AdminListsService } from "./admin-lists.service";

describe("AdminListsService.dashboard", () => {
  it("counts pending posts of every kind so they join the review queue badge", async () => {
    const count = jest.fn().mockResolvedValue(0);
    const listingCount = jest.fn().mockImplementation(({ where }) => Promise.resolve(where.status === "PENDING" ? 3 : 9));
    const prisma = {
      report: { count }, appeal: { count }, supportTicket: { count }, business: { count }, user: { count }, review: { count }, alert: { count },
      listing: { count: listingCount },
    };
    const out = await new AdminListsService(prisma as never).dashboard();
    expect(out.pendingPosts).toBe(3);
    expect(listingCount).toHaveBeenCalledWith({ where: { status: "PENDING" } });
  });
});
