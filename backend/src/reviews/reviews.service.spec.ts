import { ConflictException, ForbiddenException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AnalyticsService } from "../analytics/analytics.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { ReportsService } from "../reports/reports.service";
import { SettingsService } from "../settings/settings.service";
import { ContentFilterService } from "./content-filter.service";
import { ReviewsService } from "./reviews.service";

const user = { id: "u1", type: "USER" as const, email: "a@b.c", roles: [], permissions: [] };
const admin = { id: "a1", type: "ADMIN" as const, email: "x@y.z", roles: ["CONTENT_MODERATOR"], permissions: ["review.moderate"] };

async function setup() {
  const prisma: any = {
    business: { findUnique: jest.fn(), update: jest.fn() },
    listing: { findUnique: jest.fn() },
    businessMember: { findUnique: jest.fn().mockResolvedValue(null) },
    review: { findUnique: jest.fn(), findFirst: jest.fn().mockResolvedValue(null), count: jest.fn().mockResolvedValue(0), create: jest.fn(), update: jest.fn(), aggregate: jest.fn() },
    reviewPhoto: { deleteMany: jest.fn() },
  };
  prisma.$transaction = jest.fn(async (arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const audit = { recordInTx: jest.fn() };
  const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
  const analytics = { track: jest.fn() };
  const settings = { get: jest.fn((_k: string, d: unknown) => Promise.resolve(d)) };
  const mod = await Test.createTestingModule({
    providers: [
      ReviewsService,
      ContentFilterService,
      { provide: PrismaService, useValue: prisma },
      { provide: AuditService, useValue: audit },
      { provide: NotificationsService, useValue: notifications },
      { provide: AnalyticsService, useValue: analytics },
      { provide: SettingsService, useValue: settings },
      { provide: ReportsService, useValue: { create: jest.fn() } },
    ],
  }).compile();
  return { svc: mod.get(ReviewsService), prisma, audit, analytics };
}

describe("ReviewsService", () => {
  const live = { id: "b1", ownerId: "owner", status: "LIVE" };

  it("rejects a second review of the same business with 409", async () => {
    const { svc, prisma } = await setup();
    prisma.business.findUnique.mockResolvedValue(live);
    prisma.review.findFirst.mockResolvedValue({ id: "r0" });
    await expect(svc.create(user, { businessId: "b1", rating: 5 })).rejects.toBeInstanceOf(ConflictException);
  });

  it("refuses a review of your own business", async () => {
    const { svc, prisma } = await setup();
    prisma.business.findUnique.mockResolvedValue({ ...live, ownerId: "u1" });
    await expect(svc.create(user, { businessId: "b1", rating: 5 })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("publishes a clean review and recalculates the business rating in the same transaction", async () => {
    const { svc, prisma, analytics } = await setup();
    prisma.business.findUnique.mockResolvedValue(live);
    prisma.review.create.mockResolvedValue({ id: "r1", status: "PUBLISHED", _count: { helpful: 0 } });
    prisma.review.aggregate.mockResolvedValue({ _avg: { rating: 4.26 }, _count: { _all: 3 } });
    const res = await svc.create(user, { businessId: "b1", rating: 4, body: "Great shop" });
    expect(prisma.review.create.mock.calls[0][0].data.status).toBe("PUBLISHED");
    expect(prisma.business.update).toHaveBeenCalledWith({ where: { id: "b1" }, data: { ratingAverage: 4.3, ratingCount: 3 } });
    expect(analytics.track).toHaveBeenCalled();
    expect(res.helpfulCount).toBe(0);
  });

  it("keeps a review that trips the word filter in Checking and does not touch the rating", async () => {
    const { svc, prisma } = await setup();
    prisma.business.findUnique.mockResolvedValue(live);
    prisma.review.create.mockResolvedValue({ id: "r1", status: "CHECKING", _count: { helpful: 0 } });
    await svc.create(user, { businessId: "b1", rating: 1, body: "total scam" });
    expect(prisma.review.create.mock.calls[0][0].data.status).toBe("CHECKING");
    expect(prisma.business.update).not.toHaveBeenCalled();
  });

  it("allows an edit inside the window and refuses it after REVIEW_EDIT_HOURS", async () => {
    const { svc, prisma } = await setup();
    prisma.review.findUnique.mockResolvedValue({ id: "r1", authorId: "u1", status: "PUBLISHED", businessId: null, body: "x", createdAt: new Date(Date.now() - 23 * 3_600_000) });
    prisma.review.update.mockResolvedValue({ id: "r1", _count: { helpful: 0 } });
    await expect(svc.update(user, "r1", { rating: 3 })).resolves.toBeDefined();
    expect(prisma.review.update.mock.calls[0][0].data.editedAt).toBeInstanceOf(Date);

    prisma.review.findUnique.mockResolvedValue({ id: "r1", authorId: "u1", status: "PUBLISHED", businessId: null, body: "x", createdAt: new Date(Date.now() - 25 * 3_600_000) });
    await expect(svc.update(user, "r1", { rating: 2 })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("moderate: removes with audit in the transaction and refuses an invalid transition", async () => {
    const { svc, prisma, audit } = await setup();
    prisma.review.findUnique.mockResolvedValue({ id: "r1", authorId: "u2", status: "PUBLISHED", businessId: "b1", business: { ownerId: "owner" }, listing: null });
    prisma.review.update.mockResolvedValue({ id: "r1", status: "REMOVED" });
    prisma.review.aggregate.mockResolvedValue({ _avg: { rating: null }, _count: { _all: 0 } });
    await svc.moderate(admin, "r1", { action: "REMOVE", reason: "Spam" });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "REVIEW_REMOVED", reason: "Spam" }));
    expect(prisma.business.update).toHaveBeenCalled();

    prisma.review.findUnique.mockResolvedValue({ id: "r1", authorId: "u2", status: "DELETED", businessId: "b1", business: { ownerId: "owner" }, listing: null });
    await expect(svc.moderate(admin, "r1", { action: "RESTORE", reason: "Hidden by mistake" })).rejects.toBeInstanceOf(ConflictException);
  });
});
