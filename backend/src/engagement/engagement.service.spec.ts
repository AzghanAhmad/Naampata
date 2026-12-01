import { BadRequestException, NotFoundException } from "@nestjs/common";
import { EngagementService } from "./engagement.service";

const user = { id: "u1", type: "USER" as const, email: "a@b.c", roles: [], permissions: [], businessId: null };

function setup() {
  const prisma: any = {
    business: { findUnique: jest.fn().mockResolvedValue({ id: "b1", status: "LIVE", name: "Syam Cafe", ownerId: "owner" }) },
    savedItem: { upsert: jest.fn(), deleteMany: jest.fn(), count: jest.fn().mockResolvedValue(3) },
    businessFollow: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn(), deleteMany: jest.fn(), count: jest.fn().mockResolvedValue(2) },
  };
  const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
  return { svc: new EngagementService(prisma, {} as any, notifications as any), prisma, notifications };
}

describe("EngagementService", () => {
  it("saves a live business once per user and returns fresh counters", async () => {
    const { svc, prisma } = setup();
    const out = await svc.setSaved(user, "BUSINESS", "b1", true);
    expect(prisma.savedItem.upsert.mock.calls[0][0].create).toEqual({ userId: "u1", targetType: "BUSINESS", targetId: "b1" });
    expect(out).toEqual({ saved: true, saves: 3, followers: 2 });
  });

  it("unsaves without checking the business", async () => {
    const { svc, prisma } = setup();
    await svc.setSaved(user, "BUSINESS", "b1", false);
    expect(prisma.savedItem.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1", targetType: "BUSINESS", targetId: "b1" } });
    expect(prisma.business.findUnique).not.toHaveBeenCalled();
  });

  it("follows, tells the owner, and does not notify twice", async () => {
    const { svc, prisma, notifications } = setup();
    await svc.setFollowing(user, "b1", true);
    expect(prisma.businessFollow.create).toHaveBeenCalledWith({ data: { userId: "u1", businessId: "b1" } });
    expect(notifications.notify).toHaveBeenCalledWith("owner", expect.objectContaining({ href: "/account/business/followers" }));
    prisma.businessFollow.findUnique.mockResolvedValue({});
    await svc.setFollowing(user, "b1", true);
    expect(prisma.businessFollow.create).toHaveBeenCalledTimes(1);
  });

  it("refuses your own business and a business that is not live", async () => {
    const { svc, prisma } = setup();
    await expect(svc.setFollowing({ ...user, id: "owner" }, "b1", true)).rejects.toBeInstanceOf(BadRequestException);
    prisma.business.findUnique.mockResolvedValue({ id: "b1", status: "SUSPENDED", ownerId: "x" });
    await expect(svc.setSaved(user, "BUSINESS", "b1", true)).rejects.toBeInstanceOf(NotFoundException);
  });
});
