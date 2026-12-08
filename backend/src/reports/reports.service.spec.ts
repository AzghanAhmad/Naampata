import { BadRequestException, ConflictException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { ReportsService } from "./reports.service";

const admin = { id: "a1", type: "ADMIN" as const, email: "a@b.c", roles: ["CONTENT_MODERATOR"], permissions: ["report.resolve"] };
const user = { id: "u1", type: "USER" as const, email: "u@b.c", roles: [], permissions: [] };

async function setup() {
  const prisma: any = {
    report: { findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    reportAction: { create: jest.fn() },
    violation: { create: jest.fn() },
    review: { findUnique: jest.fn(), update: jest.fn(), aggregate: jest.fn().mockResolvedValue({ _avg: { rating: 5 }, _count: { _all: 1 } }) },
    business: { update: jest.fn() },
  };
  prisma.$transaction = jest.fn(async (arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const audit = { recordInTx: jest.fn() };
  const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
  const mod = await Test.createTestingModule({
    providers: [ReportsService, { provide: PrismaService, useValue: prisma }, { provide: AuditService, useValue: audit }, { provide: NotificationsService, useValue: notifications }],
  }).compile();
  return { svc: mod.get(ReportsService), prisma, audit, notifications };
}

const reviewTarget = { id: "t1", authorId: "author", status: "PUBLISHED", businessId: "b1", rating: 1, body: "bad" };

describe("ReportsService", () => {
  it("refuses a second open report from the same user on the same target", async () => {
    const { svc, prisma } = await setup();
    prisma.review.findUnique.mockResolvedValue(reviewTarget);
    prisma.report.findFirst.mockResolvedValue({ id: "r0" });
    await expect(svc.create(user, { targetType: "REVIEW", targetId: "t1", reason: "SPAM" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("lets a guest report (no reporter id, weight 1)", async () => {
    const { svc, prisma } = await setup();
    prisma.review.findUnique.mockResolvedValue(reviewTarget);
    prisma.report.create.mockResolvedValue({ id: "r1" });
    await svc.create(undefined, { targetType: "REVIEW", targetId: "t1", reason: "SPAM" });
    expect(prisma.report.create.mock.calls[0][0].data).toMatchObject({ reporterId: null, weight: 1 });
  });

  it("REMOVE runs in one transaction: target change, report status, action row, audit, owner notice", async () => {
    const { svc, prisma, audit, notifications } = await setup();
    prisma.report.findUnique.mockResolvedValue({ id: "r1", status: "OPEN", targetType: "REVIEW", targetId: "t1", assignedToId: null });
    prisma.review.findUnique.mockResolvedValue(reviewTarget);
    const res = await svc.act(admin, "r1", { action: "REMOVE", reason: "Spam", note: "n" });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.review.update).toHaveBeenCalledWith({ where: { id: "t1" }, data: { status: "REMOVED", removedReason: "Spam" } });
    expect(prisma.report.updateMany.mock.calls[0][0].data).toMatchObject({ status: "RESOLVED", decidedById: "a1" });
    expect(prisma.reportAction.create).toHaveBeenCalled();
    // A removal is one step on the owner's ladder (Account Detail).
    expect(prisma.violation.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: "author", reportId: "r1", reason: "Spam" }) });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "REPORT_REMOVE", resourceId: "r1" }));
    expect(notifications.notify).toHaveBeenCalledWith("author", expect.objectContaining({ category: "REPORTS" }));
    expect(res).toMatchObject({ reportStatus: "RESOLVED", targetStatus: "REMOVED" });
  });

  it("rejects a reason that is not on the fixed list for the action", async () => {
    const { svc } = await setup();
    await expect(svc.act(admin, "r1", { action: "CLEAR", reason: "Spam" })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("refuses arbitrary transitions: a decided report cannot be cleared, an escalated one cannot be removed", async () => {
    const { svc, prisma } = await setup();
    prisma.review.findUnique.mockResolvedValue(reviewTarget);
    prisma.report.findUnique.mockResolvedValue({ id: "r1", status: "RESOLVED", targetType: "REVIEW", targetId: "t1" });
    await expect(svc.act(admin, "r1", { action: "CLEAR", reason: "Report was false" })).rejects.toBeInstanceOf(ConflictException);
    prisma.report.findUnique.mockResolvedValue({ id: "r1", status: "ESCALATED", targetType: "REVIEW", targetId: "t1" });
    await expect(svc.act(admin, "r1", { action: "REMOVE", reason: "Spam" })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("PATCH cannot decide a report", async () => {
    const { svc } = await setup();
    await expect(svc.update(admin, "r1", { status: "RESOLVED" })).rejects.toBeInstanceOf(BadRequestException);
  });
});
