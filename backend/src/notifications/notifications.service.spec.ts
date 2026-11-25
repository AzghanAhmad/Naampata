import { NotFoundException } from "@nestjs/common";
import { NotificationsService } from "./notifications.service";

function build() {
  const prisma: any = {
    notificationPreference: { findUnique: jest.fn().mockResolvedValue(null) },
    notification: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), updateMany: jest.fn(), findFirst: jest.fn() },
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  return { svc: new NotificationsService(prisma), prisma };
}

describe("NotificationsService", () => {
  it("skips a category the user switched off, but never a security one", async () => {
    const { svc, prisma } = build();
    prisma.notificationPreference.findUnique.mockResolvedValue({ inApp: false });
    await svc.notify("u1", { category: "REVIEWS", title: "t", body: "b" });
    expect(prisma.notification.create).not.toHaveBeenCalled();
    await svc.notify("u1", { category: "SECURITY", title: "t", body: "b" });
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
  });

  it("filters unread and scopes to the user", async () => {
    const { svc, prisma } = build();
    await svc.list("u1", { page: 1, limit: 20, sortOrder: "desc", unread: true });
    expect(prisma.notification.findMany.mock.calls[0][0].where).toEqual({ userId: "u1", readAt: null });
  });

  it("marking someone else's notification read is a 404", async () => {
    const { svc, prisma } = build();
    prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    prisma.notification.findFirst.mockResolvedValue(null);
    await expect(svc.markRead("u1", "n1")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("read-all and unread-count", async () => {
    const { svc, prisma } = build();
    prisma.notification.updateMany.mockResolvedValue({ count: 3 });
    prisma.notification.count.mockResolvedValue(7);
    expect(await svc.markAllRead("u1")).toEqual({ updated: 3 });
    expect(await svc.unreadCount("u1")).toEqual({ count: 7 });
  });
});
