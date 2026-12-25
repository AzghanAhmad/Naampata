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

  describe("photo messages", () => {
    const uploads = { dir: "./uploads", publicBase: "https://api.example.com", cloudinary: { cloudName: "", apiKey: "", apiSecret: "", folder: "" } };
    const img = "https://api.example.com/uploads/a.jpg";
    function withCfg() {
      const s = setup();
      const config = { get: jest.fn().mockReturnValue(uploads) };
      const svc = new ChatsService(s.prisma, s.access as any, undefined, config as any);
      s.prisma.chatThread.findUnique.mockResolvedValue({ id: "t1", userId: "u1", businessId: "b1" });
      s.prisma.chatMessage.create.mockImplementation(({ data }: any) => Promise.resolve({ id: "m1", body: data.body, imageUrl: data.imageUrl, createdAt: new Date() }));
      return { ...s, svc };
    }

    it("sends text only with imageUrl null", async () => {
      const { svc, prisma } = withCfg();
      const m = await svc.send(user, "t1", " hello ");
      expect(m).toMatchObject({ text: "hello", imageUrl: null });
      expect(prisma.chatThread.update.mock.calls[0][0].data.lastMessage).toBe("hello");
    });

    it("sends image only, stores empty body and labels the thread 'Photo'", async () => {
      const { svc, prisma } = withCfg();
      const m = await svc.send(user, "t1", undefined, img);
      expect(m).toMatchObject({ text: "", imageUrl: img });
      expect(prisma.chatMessage.create.mock.calls[0][0].data).toMatchObject({ body: "", imageUrl: img });
      expect(prisma.chatThread.update.mock.calls[0][0].data.lastMessage).toBe("Photo");
    });

    it("sends both, and the thread shows the text", async () => {
      const { svc, prisma } = withCfg();
      const m = await svc.send(user, "t1", "look", img);
      expect(m).toMatchObject({ text: "look", imageUrl: img });
      expect(prisma.chatThread.update.mock.calls[0][0].data.lastMessage).toBe("look");
    });

    it("rejects neither text nor image (send and start) before writing", async () => {
      const { svc, prisma } = withCfg();
      await expect(svc.send(user, "t1", "   ")).rejects.toBeInstanceOf(BadRequestException);
      await expect(svc.start(user, "b1")).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.chatMessage.create).not.toHaveBeenCalled();
    });

    it("rejects a foreign image URL", async () => {
      const { svc, prisma } = withCfg();
      await expect(svc.send(user, "t1", "x", "https://evil.com/track.png")).rejects.toBeInstanceOf(BadRequestException);
      await expect(svc.start(user, "b1", undefined, "https://evil.com/uploads/a.jpg")).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.chatMessage.create).not.toHaveBeenCalled();
    });

    it("starts a thread with a photo and lists messages with imageUrl", async () => {
      const { svc, prisma } = withCfg();
      await svc.start(user, "b1", undefined, img);
      expect(prisma.chatMessage.create.mock.calls[0][0].data.imageUrl).toBe(img);
      prisma.chatMessage.findMany.mockResolvedValue([{ id: "m1", threadId: "t1", body: "", imageUrl: img, fromBusiness: false, createdAt: new Date() }, { id: "m2", threadId: "t1", body: "hi", imageUrl: null, fromBusiness: true, createdAt: new Date() }]);
      prisma.chatMessage.count.mockResolvedValue(2);
      const out: any = await svc.messages(user, "t1", { page: 1, limit: 20, sortOrder: "desc" } as any);
      expect(out.data.map((d: any) => d.imageUrl)).toEqual([img, null]);
    });
  });
});
