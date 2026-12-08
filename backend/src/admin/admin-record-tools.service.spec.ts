import { BadRequestException, ConflictException } from "@nestjs/common";
import { ROLES_KEY } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { AdminRecordToolsController } from "./admin-record-tools.controller";
import { AdminRecordToolsService } from "./admin-record-tools.service";
import { trustScore } from "./trust-score";

const admin: Principal = { id: "a1", type: "ADMIN", email: "a@b.c", roles: ["SUPER_ADMIN"], permissions: [] };

describe("AdminRecordToolsService", () => {
  let prisma: any;
  const audit = { recordInTx: jest.fn() };
  const notifications = { notify: jest.fn() };
  let service: AdminRecordToolsService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma = {
      business: { findUnique: jest.fn(), update: jest.fn() },
      businessLocation: { update: jest.fn() },
      businessCategory: { findUnique: jest.fn() },
      listing: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      listingDaysEntry: { create: jest.fn() },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((fn: any) => fn(prisma));
    service = new AdminRecordToolsService(prisma, audit as any, notifications as any);
  });

  it("only a Super Admin can move a pin, correct a category or change days (route guard)", () => {
    for (const m of ["pin", "category", "days"] as const) {
      expect(Reflect.getMetadata(ROLES_KEY, AdminRecordToolsController.prototype[m])).toEqual(["SUPER_ADMIN"]);
    }
  });

  it("moving a pin audits old and new and tells the owner both", async () => {
    prisma.business.findUnique.mockResolvedValue({ id: "b1", name: "Syam Cafe", ownerId: "o1", location: { id: "l", latitude: 24.1, longitude: 67.1 } });
    await service.movePin("b1", admin, { lat: 24.8, lng: 67.0, reason: "Pin in the wrong place" });
    expect(prisma.businessLocation.update).toHaveBeenCalledWith({ where: { businessId: "b1" }, data: { latitude: 24.8, longitude: 67.0 } });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "BUSINESS_PIN_MOVED", oldValue: { lat: 24.1, lng: 67.1 }, newValue: { lat: 24.8, lng: 67.0 } }));
    const body = notifications.notify.mock.calls[0][1].body as string;
    expect(body).toContain("24.10000, 67.10000");
    expect(body).toContain("24.80000, 67.00000");
  });

  it("correcting a category audits the names and tells the owner old and new", async () => {
    prisma.business.findUnique.mockResolvedValue({ id: "b1", name: "Syam Cafe", ownerId: "o1", category: { id: "c1", name: "Bakery" } });
    prisma.businessCategory.findUnique.mockResolvedValue({ id: "c2", name: "Cafe" });
    await service.changeCategory("b1", admin, { categoryId: "c2", reason: "Wrong category" });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "BUSINESS_CATEGORY_CHANGED", oldValue: { categoryId: "c1", category: "Bakery" }, newValue: { categoryId: "c2", category: "Cafe" } }));
    expect(notifications.notify.mock.calls[0][1].body).toMatch(/from Bakery to Cafe/);
    prisma.businessCategory.findUnique.mockResolvedValueOnce(null);
    await expect(service.changeCategory("b1", admin, { categoryId: "nope", reason: "x" })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("adding days writes an ADMIN_ADDED ledger entry, an audit row and tells the owner", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: "l1", title: "Sale", daysBought: 5, daysUsed: 2, business: { ownerId: "o1" } });
    const res = await service.adjustDays("l1", admin, { delta: 3, reason: "Store purchase not applied" });
    expect(res).toEqual({ id: "l1", daysBought: 8, daysUsed: 2, remaining: 6 });
    expect(prisma.listingDaysEntry.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: "ADMIN_ADDED", days: 3, actorId: "a1" }) });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "LISTING_DAYS_ADDED", oldValue: { daysBought: 5 }, newValue: { daysBought: 8 } }));
    expect(notifications.notify).toHaveBeenCalled();
  });

  it("removing days can never go below the days already used", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: "l1", title: "Sale", daysBought: 5, daysUsed: 4, business: { ownerId: "o1" } });
    await expect(service.adjustDays("l1", admin, { delta: -2, reason: "Days counted twice" })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.adjustDays("l1", admin, { delta: 0, reason: "x" })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.listingDaysEntry.create).not.toHaveBeenCalled();
    const ok = await service.adjustDays("l1", admin, { delta: -1, reason: "Days counted twice" });
    expect(ok.daysBought).toBe(4);
    expect(prisma.listingDaysEntry.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: "ADMIN_REMOVED", days: 1 }) });
  });

  it("saved-by shows display names and dates, never email", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: "l1", daysBought: 5, daysUsed: 1 });
    prisma.listingVersion = { findMany: jest.fn().mockResolvedValue([]) };
    prisma.listingDaysEntry.findMany = jest.fn().mockResolvedValue([]);
    prisma.listingView = { count: jest.fn().mockResolvedValue(7) };
    prisma.savedItem = { findMany: jest.fn().mockResolvedValue([{ userId: "u9", createdAt: new Date("2026-12-01") }]), count: jest.fn().mockResolvedValue(1) };
    prisma.user = { findMany: jest.fn().mockResolvedValue([{ id: "u9", displayName: "Ayesha" }]) };
    prisma.adminUser = { findMany: jest.fn().mockResolvedValue([]) };
    const res = await service.itemInsights("l1");
    expect(res.savedBy).toEqual([{ accountId: "u9", displayName: "Ayesha", at: new Date("2026-12-01") }]);
    expect(prisma.user.findMany.mock.calls[0][0].select).toEqual({ id: true, displayName: true });
    expect(res.numbers).toMatchObject({ views: 7, saves: 1, contacts: null });
    expect(res.balance).toEqual({ bought: 5, used: 1, remaining: 4 });
  });

  it("history shows the admin name, not the role", async () => {
    prisma.auditLog = { findMany: jest.fn().mockResolvedValue([{ id: "x", action: "BUSINESS_PLAN_CHANGED", createdAt: new Date(), actorType: "ADMIN", actorId: "a1", oldValue: { plan: "FREE" }, newValue: { plan: "PAID" }, reason: null, note: null }]) };
    prisma.adminUser = { findMany: jest.fn().mockResolvedValue([{ id: "a1", name: "Sara Khan" }]) };
    prisma.user = { findMany: jest.fn().mockResolvedValue([]) };
    const rows = await service.history({ ...admin, permissions: ["business.read"] }, "Business", "b1");
    expect(rows[0]).toMatchObject({ actorName: "Sara Khan", oldValue: { plan: "FREE" }, newValue: { plan: "PAID" } });
    await expect(service.history({ ...admin, permissions: [] }, "Business", "b1")).rejects.toBeDefined();
  });
});

describe("trustScore", () => {
  it("rises with age and verification, falls with violations, stays in 0..100", () => {
    expect(trustScore({ accountAgeDays: 0, priorViolations: 0 })).toBe(50);
    expect(trustScore({ accountAgeDays: 365, emailVerified: true, priorViolations: 0, keptContributions: 10 })).toBe(100);
    expect(trustScore({ accountAgeDays: 365, emailVerified: true, priorViolations: 2 })).toBe(60);
    expect(trustScore({ accountAgeDays: 0, priorViolations: 9 })).toBe(0);
  });
});
