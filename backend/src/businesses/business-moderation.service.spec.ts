import { ConflictException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { BusinessStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import type { Principal } from "../common/interfaces/principal";
import { BusinessModerationService } from "./business-moderation.service";

const admin: Principal = { id: "a1", type: "ADMIN", email: "x@y.z", roles: ["CONTENT_MODERATOR"], permissions: [] };

describe("BusinessModerationService", () => {
  let prisma: Record<string, any>;
  let service: BusinessModerationService;
  const audit = { recordInTx: jest.fn() };
  const notifications = { notify: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = { business: { findUnique: jest.fn(), updateMany: jest.fn() } };
    prisma.$transaction = jest.fn(async (fn: (t: unknown) => unknown) => fn(prisma));
    prisma.business.findUnique.mockResolvedValue({ id: "b1", ownerId: "u1", name: "Shop", status: BusinessStatus.PENDING });
    prisma.business.updateMany.mockResolvedValue({ count: 1 });
    const mod = await Test.createTestingModule({
      providers: [BusinessModerationService, { provide: PrismaService, useValue: prisma }, { provide: AuditService, useValue: audit }, { provide: NotificationsService, useValue: notifications }],
    }).compile();
    service = mod.get(BusinessModerationService);
  });

  it("approves PENDING to LIVE, audits in the same transaction and notifies the owner", async () => {
    await expect(service.approve("b1", admin)).resolves.toEqual({ id: "b1", status: BusinessStatus.LIVE });
    expect(prisma.business.updateMany).toHaveBeenCalledWith({ where: { id: "b1", status: BusinessStatus.PENDING }, data: expect.objectContaining({ status: BusinessStatus.LIVE, publishedAt: expect.any(Date) }) });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "BUSINESS_APPROVED", actorId: "a1", oldValue: { status: "PENDING" }, newValue: { status: "LIVE" } }));
    expect(notifications.notify).toHaveBeenCalledWith("u1", expect.objectContaining({ category: "BUSINESS" }));
  });

  it("rejects PENDING to REJECTED and stores the reason", async () => {
    await service.reject("b1", admin, "Blurry photos");
    expect(prisma.business.updateMany.mock.calls[0][0].data).toEqual({ status: BusinessStatus.REJECTED, rejectedReason: "Blurry photos" });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "BUSINESS_REJECTED", reason: "Blurry photos" }));
  });

  it("suspends LIVE and restores SUSPENDED", async () => {
    await service.suspend("b1", admin, "Scam reports");
    expect(prisma.business.updateMany.mock.calls[0][0].where.status).toBe(BusinessStatus.LIVE);
    await service.restore("b1", admin);
    expect(prisma.business.updateMany.mock.calls[1][0].where.status).toBe(BusinessStatus.SUSPENDED);
    expect(prisma.business.updateMany.mock.calls[1][0].data.suspendedReason).toBeNull();
  });

  it("refuses an invalid transition with 409 and writes no audit row or notice", async () => {
    prisma.business.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.approve("b1", admin)).rejects.toBeInstanceOf(ConflictException);
    expect(audit.recordInTx).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("404s an unknown business", async () => {
    prisma.business.findUnique.mockResolvedValue(null);
    await expect(service.approve("nope", admin)).rejects.toBeInstanceOf(NotFoundException);
  });

  it("does not fail the action when the notification fails", async () => {
    notifications.notify.mockRejectedValueOnce(new Error("down"));
    await expect(service.approve("b1", admin)).resolves.toBeDefined();
  });
});
