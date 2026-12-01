import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { ChatsService } from "./chats.service";

const user = { id: "u1", type: "USER" as const, email: "a@b.c", roles: [], permissions: [] };

function setup() {
  const prisma: any = {
    business: { findUnique: jest.fn().mockResolvedValue({ id: "b1", ownerId: "owner", status: "LIVE" }), findMany: jest.fn().mockResolvedValue([{ id: "b1", name: "Shop", slug: "shop" }]) },
    user: { findMany: jest.fn().mockResolvedValue([{ id: "u1", displayName: "A" }]) },
    businessMember: { findUnique: jest.fn().mockResolvedValue(null) },
    chatThread: {
      upsert: jest.fn().mockResolvedValue({ id: "t1" }),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: "t1", businessId: "b1", userId: "u1", lastMessage: "hi", lastMessageAt: new Date(), userUnread: 0, businessUnread: 1 }),
      update: jest.fn().mockResolvedValue({}),
    },
    chatMessage: { create: jest.fn().mockResolvedValue({ id: "m1", body: "hi", createdAt: new Date() }), findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
  };
  prisma.$transaction = jest.fn((ops: Promise<unknown>[]) => Promise.all(ops));
  const access = { requireMember: jest.fn() };
  return { svc: new ChatsService(prisma, access as any), prisma, access };
}

describe("ChatsService", () => {
  it("starts or reuses one thread per customer and business, and counts the first message as unread for the business", async () => {
    const { svc, prisma } = setup();
    const t = await svc.start(user, "b1", " hi ");
    expect(prisma.chatThread.upsert.mock.calls[0][0].where).toEqual({ userId_businessId: { userId: "u1", businessId: "b1" } });
    expect(prisma.chatMessage.create.mock.calls[0][0].data).toMatchObject({ threadId: "t1", senderId: "u1", fromBusiness: false, body: "hi" });
    expect(prisma.chatThread.update.mock.calls[0][0].data.businessUnread).toEqual({ increment: 1 });
    expect(t.side).toBe("USER");
  });

  it("refuses chatting with your own business", async () => {
    const { svc, prisma } = setup();
    prisma.businessMember.findUnique.mockResolvedValue({ id: "m" });
    await expect(svc.start(user, "b1", "hi")).rejects.toBeInstanceOf(BadRequestException);
  });

  it("lets a business member reply, and hides the thread from outsiders", async () => {
    const { svc, prisma, access } = setup();
    prisma.chatThread.findUnique.mockResolvedValue({ id: "t1", userId: "someone", businessId: "b1" });
    const m = await svc.send(user, "t1", "welcome");
    expect(m.fromBusiness).toBe(true);
    access.requireMember.mockRejectedValue(new ForbiddenException());
    await expect(svc.send(user, "t1", "x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("lists business chats across every business the caller owns or belongs to", async () => {
    const { svc, prisma } = setup();
    const rows = [{ id: "t1", businessId: "b2", userId: "c1", lastMessage: "hi", lastMessageAt: new Date(), userUnread: 0, businessUnread: 1 }];
    prisma.business.findMany.mockImplementation((a: any) => Promise.resolve(a.select?.id && a.where.OR ? [{ id: "b1" }, { id: "b2" }] : [{ id: "b2", name: "Cafe", slug: "cafe" }]));
    prisma.chatThread.findMany = jest.fn().mockResolvedValue(rows);
    prisma.chatThread.count = jest.fn().mockResolvedValue(1);
    const out: any = await svc.forBusiness({ ...user, businessId: "b1" }, undefined, { page: 1, limit: 20, sortOrder: "desc" } as any);
    expect(prisma.chatThread.findMany.mock.calls[0][0].where).toEqual({ businessId: { in: ["b1", "b2"] } });
    expect(out.data[0]).toMatchObject({ side: "BUSINESS", unread: 1, businessName: "Cafe" });
  });
});
