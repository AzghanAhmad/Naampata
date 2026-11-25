import { ConflictException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AuditService } from "../audit/audit.service";
import type { Principal } from "../common/interfaces/principal";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { AdminUsersService } from "./admin-users.service";

const me: Principal = { id: "me", type: "ADMIN", email: "me@x.test", roles: ["CONTENT_MODERATOR"], permissions: [] };

async function make() {
  const prisma: any = {
    user: { findUnique: jest.fn(), update: jest.fn() },
    session: { updateMany: jest.fn().mockResolvedValue({ count: 3 }) },
  };
  prisma.$transaction = jest.fn((arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const audit = { recordInTx: jest.fn() };
  const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
  const mod = await Test.createTestingModule({
    providers: [AdminUsersService, { provide: PrismaService, useValue: prisma }, { provide: AuditService, useValue: audit }, { provide: NotificationsService, useValue: notifications }],
  }).compile();
  return { svc: mod.get(AdminUsersService), prisma, audit, notifications };
}

describe("AdminUsersService", () => {
  it("suspends: sets status, revokes sessions, audits with reason and notifies", async () => {
    const { svc, prisma, audit, notifications } = await make();
    prisma.user.findUnique.mockResolvedValue({ id: "u1", status: "ACTIVE" });
    const out = await svc.suspend(me, "u1", "Under 18", { ipAddress: "1.1.1.1", userAgent: "jest" });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { status: "SUSPENDED" } });
    expect(prisma.session.updateMany).toHaveBeenCalledWith({ where: { userId: "u1", revokedAt: null }, data: { revokedAt: expect.any(Date) } });
    expect(audit.recordInTx).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ action: "USER_SUSPENDED", reason: "Under 18", roleUsed: "CONTENT_MODERATOR", ipAddress: "1.1.1.1", oldValue: { status: "ACTIVE" } }),
    );
    expect(notifications.notify).toHaveBeenCalledWith("u1", expect.objectContaining({ category: "ACCOUNT" }));
    expect(out.sessionsEnded).toBe(3);
  });

  it("does not suspend twice", async () => {
    const { svc, prisma } = await make();
    prisma.user.findUnique.mockResolvedValue({ id: "u1", status: "SUSPENDED" });
    await expect(svc.suspend(me, "u1", "again")).rejects.toThrow(ConflictException);
  });

  it("a failing notification never breaks the suspension", async () => {
    const { svc, prisma, notifications } = await make();
    prisma.user.findUnique.mockResolvedValue({ id: "u1", status: "ACTIVE" });
    notifications.notify.mockRejectedValue(new Error("down"));
    await expect(svc.suspend(me, "u1", "Spam")).resolves.toBeDefined();
  });

  it("activates only a suspended account", async () => {
    const { svc, prisma, audit } = await make();
    prisma.user.findUnique.mockResolvedValue({ id: "u1", status: "SUSPENDED", emailVerifiedAt: new Date() });
    await svc.activate(me, "u1", undefined);
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: expect.objectContaining({ status: "ACTIVE" }) });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "USER_ACTIVATED" }));
    prisma.user.findUnique.mockResolvedValue({ id: "u2", status: "ACTIVE" });
    await expect(svc.activate(me, "u2", undefined)).rejects.toThrow(/suspended/);
  });
});
