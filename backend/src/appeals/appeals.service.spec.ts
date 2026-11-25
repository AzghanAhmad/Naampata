import { ConflictException, ForbiddenException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { AppealsService } from "./appeals.service";

const admin = { id: "a1", type: "ADMIN" as const, email: "a@b.c", roles: ["CONTENT_MODERATOR"], permissions: ["appeal.review"] };

async function setup(holders = 2) {
  const prisma: any = {
    appeal: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    appealAction: { create: jest.fn() },
    reportAction: { findFirst: jest.fn().mockResolvedValue({ adminId: "a1", createdAt: new Date(Date.now() - 48 * 3_600_000), reason: "Spam", reportId: "r1" }) },
    auditLog: { findFirst: jest.fn().mockResolvedValue(null) },
    adminUser: { count: jest.fn().mockResolvedValue(holders) },
    review: { findUnique: jest.fn().mockResolvedValue({ id: "t1", authorId: "u1", status: "REMOVED", businessId: null, rating: 1, body: null }), update: jest.fn() },
  };
  prisma.$transaction = jest.fn(async (arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const audit = { recordInTx: jest.fn() };
  const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
  const settings = { get: jest.fn((_k: string, d: unknown) => Promise.resolve(d)) };
  const mod = await Test.createTestingModule({
    providers: [AppealsService, { provide: PrismaService, useValue: prisma }, { provide: AuditService, useValue: audit }, { provide: NotificationsService, useValue: notifications }, { provide: SettingsService, useValue: settings }],
  }).compile();
  return { svc: mod.get(AppealsService), prisma, audit, notifications };
}

const appeal = (over: object = {}) => ({ id: "ap1", appellantId: "u1", targetType: "REVIEW", targetId: "t1", status: "UNDER_REVIEW", originalDeciderId: "other", ...over });

describe("AppealsService", () => {
  it("refuses the admin who made the original decision when another reviewer exists", async () => {
    const { svc, prisma } = await setup(2);
    prisma.appeal.findUnique.mockResolvedValue(appeal({ originalDeciderId: "a1" }));
    await expect(svc.decide(admin, "ap1", { decision: "UPHOLD", reason: "Original decision correct" })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("solo moderator: refused before the cooling period, needs a note, then allowed", async () => {
    const { svc, prisma } = await setup(1);
    prisma.appeal.findUnique.mockResolvedValue(appeal({ originalDeciderId: "a1" }));
    prisma.reportAction.findFirst.mockResolvedValue({ adminId: "a1", createdAt: new Date(Date.now() - 2 * 3_600_000), reason: "Spam", reportId: "r1" });
    await expect(svc.decide(admin, "ap1", { decision: "UPHOLD", reason: "Original decision correct", note: "ok" })).rejects.toBeInstanceOf(ForbiddenException);
    prisma.reportAction.findFirst.mockResolvedValue({ adminId: "a1", createdAt: new Date(Date.now() - 30 * 3_600_000), reason: "Spam", reportId: "r1" });
    await expect(svc.decide(admin, "ap1", { decision: "UPHOLD", reason: "Original decision correct" })).rejects.toThrow(/one-line reason/);
    await expect(svc.decide(admin, "ap1", { decision: "UPHOLD", reason: "Original decision correct", note: "Rechecked fresh." })).resolves.toMatchObject({ status: "UPHELD" });
  });

  it("OVERTURN restores the target and writes the action row, audit and notification", async () => {
    const { svc, prisma, audit, notifications } = await setup();
    prisma.appeal.findUnique.mockResolvedValue(appeal());
    const res = await svc.decide(admin, "ap1", { decision: "OVERTURN", reason: "Original decision wrong" });
    expect(res).toEqual({ id: "ap1", status: "OVERTURNED" });
    expect(prisma.review.update).toHaveBeenCalledWith({ where: { id: "t1" }, data: { status: "PUBLISHED", removedReason: null } });
    expect(prisma.appealAction.create.mock.calls[0][0].data).toMatchObject({ action: "OVERTURN" });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "APPEAL_OVERTURNED" }));
    expect(notifications.notify).toHaveBeenCalledWith("u1", expect.objectContaining({ category: "APPEALS" }));
  });

  it("a decided appeal is final: a second decision gets 409", async () => {
    const { svc, prisma } = await setup();
    prisma.appeal.findUnique.mockResolvedValue(appeal({ status: "OVERTURNED" }));
    await expect(svc.decide(admin, "ap1", { decision: "UPHOLD", reason: "Original decision correct" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("hides the original reason from the original decider in the queue", async () => {
    const { svc, prisma } = await setup();
    prisma.appeal.findMany = jest.fn().mockResolvedValue([
      { id: "ap1", reportId: "r1", status: "SUBMITTED", originalDeciderId: "a1", createdAt: new Date(Date.now() - 3 * 86_400_000), decidedAt: null, _count: { evidence: 0 } },
      { id: "ap2", reportId: "r1", status: "SUBMITTED", originalDeciderId: "zz", createdAt: new Date(), decidedAt: null, _count: { evidence: 0 } },
    ]);
    prisma.appeal.count = jest.fn().mockResolvedValue(2);
    prisma.reportAction.findMany = jest.fn().mockResolvedValue([{ reportId: "r1", reason: "Spam" }]);
    prisma.appealAction.findMany = jest.fn().mockResolvedValue([]);
    const res = await svc.list(admin, { page: 1, limit: 20, sortOrder: "asc" } as never);
    expect(res.data[0]).toMatchObject({ originalReasonVisible: false, originalReason: null, daysWaiting: 3 });
    expect(res.data[1]).toMatchObject({ originalReasonVisible: true, originalReason: "Spam" });
  });
});
