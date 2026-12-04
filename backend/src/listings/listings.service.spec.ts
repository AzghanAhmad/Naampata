import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { BusinessStatus, ListingKind, ListingStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { AnalyticsService } from "../analytics/analytics.service";
import { BusinessAccessService } from "../businesses/business-access.service";
import type { Principal } from "../common/interfaces/principal";
import { ListingsService } from "./listings.service";
import { ListingQueryDto, ListingSort } from "./dto/listing-query.dto";
import { validateListing } from "./listing-rules";

const user: Principal = { id: "u1", type: "USER", email: "a@b.c", roles: [], permissions: [] };

const query = (over: Partial<ListingQueryDto> = {}) => Object.assign(new ListingQueryDto(), { page: 1, limit: 20, sortOrder: "desc", sort: ListingSort.NEWEST }, over);

describe("ListingsService", () => {
  let prisma: Record<string, any>;
  let service: ListingsService;
  const access = { requireManage: jest.fn(), roleOf: jest.fn() };
  const audit = { recordInTx: jest.fn() };
  const notifications = { notify: jest.fn() };
  const analytics = { track: jest.fn() };

  const row = (over: Record<string, unknown> = {}) => ({
    id: "l1",
    businessId: "b1",
    kind: ListingKind.OFFER,
    title: "Sale",
    status: ListingStatus.DRAFT,
    daysBought: 5,
    daysUsed: 1,
    details: {},
    removedReason: null,
    business: { id: "b1", ownerId: "u1", name: "Shop", slug: "shop", status: BusinessStatus.LIVE },
    ...over,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = {
      listing: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), update: jest.fn(), updateMany: jest.fn(), create: jest.fn(), fields: { daysBought: "REF" } },
      listingMedia: { deleteMany: jest.fn(), createMany: jest.fn() },
      listingCategory: { findUnique: jest.fn() },
    };
    prisma.$transaction = jest.fn(async (arg: unknown) => (typeof arg === "function" ? (arg as (t: unknown) => unknown)(prisma) : Promise.all(arg as Promise<unknown>[])));
    access.requireManage.mockResolvedValue({ id: "b1", status: BusinessStatus.LIVE, myRole: "OWNER" });
    const mod = await Test.createTestingModule({
      providers: [
        ListingsService,
        { provide: PrismaService, useValue: prisma },
        { provide: BusinessAccessService, useValue: access },
        { provide: AuditService, useValue: audit },
        { provide: NotificationsService, useValue: notifications },
        { provide: AnalyticsService, useValue: analytics },
      ],
    }).compile();
    service = mod.get(ListingsService);
  });

  it.each([ListingStatus.ENDED, ListingStatus.REMOVED, ListingStatus.CANCELLED, ListingStatus.ARCHIVED])("refuses to edit a %s item with 409 and a duplicate hint", async (status) => {
    prisma.listing.findUnique.mockResolvedValue(row({ status }));
    await expect(service.update("l1", user, { title: "New" })).rejects.toThrow(/Duplicate/);
    await expect(service.update("l1", user, { title: "New" })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.listing.update).not.toHaveBeenCalled();
  });

  describe("editing an approved post", () => {
    beforeEach(() => {
      access.roleOf.mockResolvedValue({ role: "OWNER", business: { status: BusinessStatus.LIVE } });
      prisma.listing.update.mockResolvedValue(row());
    });

    it("applies a description fix to a LIVE post immediately, keeps it live and audits it", async () => {
      prisma.listing.findUnique.mockResolvedValue(row({ status: ListingStatus.LIVE }));
      await service.update("l1", user, { description: "Fixed typo" });
      expect(prisma.listing.update.mock.calls[0][0].data.status).toBeUndefined();
      expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "LISTING_UPDATED" }));
    });

    it.each([ListingStatus.LIVE, ListingStatus.SCHEDULED])("sends a %s post back to PENDING when the title changes, keeping the days", async (status) => {
      prisma.listing.findUnique.mockResolvedValue(row({ status }));
      await service.update("l1", user, { title: "Another title" });
      const data = prisma.listing.update.mock.calls[0][0].data;
      expect(data.status).toBe(ListingStatus.PENDING);
      expect(data.daysBought).toBeUndefined();
      expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "LISTING_SENT_BACK_FOR_REVIEW", oldValue: expect.objectContaining({ daysBought: 5, daysUsed: 1 }) }));
    });

    it("treats price text and booking link as safe but a changed entry type as material", async () => {
      prisma.listing.findUnique.mockResolvedValue(row({ status: ListingStatus.LIVE, kind: ListingKind.EVENT, startsAt: new Date("2027-01-01"), details: { values: { price: "5", entry: "Paid" } } }));
      await service.update("l1", user, { details: { values: { price: "7", entry: "Paid", bookingLink: "https://x.com" } } });
      expect(prisma.listing.update.mock.calls[0][0].data.status).toBeUndefined();
      await service.update("l1", user, { details: { values: { price: "7", entry: "Free" } } });
      expect(prisma.listing.update.mock.calls[1][0].data.status).toBe(ListingStatus.PENDING);
    });

    it("blocks price and start changes on an auction that has bids", async () => {
      prisma.listing.findUnique.mockResolvedValue(row({ status: ListingStatus.LIVE, kind: ListingKind.AUCTION, endsAt: new Date("2027-01-01"), details: { bidCount: 2, auction: { startingPrice: "10" } } }));
      await expect(service.update("l1", user, { details: { auction: { startingPrice: "5" } } })).rejects.toThrow(/bids/);
      expect(prisma.listing.update).not.toHaveBeenCalled();
    });

    it("keeps a PENDING post pending", async () => {
      prisma.listing.findUnique.mockResolvedValue(row({ status: ListingStatus.PENDING }));
      await service.update("l1", user, { title: "New" });
      expect(prisma.listing.update.mock.calls[0][0].data.status).toBeUndefined();
    });
  });

  it("edits a DRAFT", async () => {
    prisma.listing.findUnique.mockResolvedValue(row());
    prisma.listing.update.mockResolvedValue(row({ title: "New" }));
    await service.update("l1", user, { title: "New" });
    expect(prisma.listing.update.mock.calls[0][0].data.title).toBe("New");
  });

  it("public list applies only-live, days-left, filters, sort and pagination", async () => {
    await service.list(query({ kind: ListingKind.EVENT, countryCode: "pk", q: "tea", sort: ListingSort.ENDING_SOON, page: 2, limit: 10 }));
    const args = prisma.listing.findMany.mock.calls[0][0];
    expect(args.where.status).toBe(ListingStatus.LIVE);
    expect(args.where.daysUsed).toEqual({ lt: "REF" });
    expect(args.where.kind).toBe(ListingKind.EVENT);
    expect(args.where.business).toEqual({ status: BusinessStatus.LIVE, location: { countryCode: "PK" } });
    expect(args.where.AND).toHaveLength(3);
    expect(args.orderBy[0]).toEqual({ endsAt: { sort: "asc", nulls: "last" } });
    expect(args.skip).toBe(10);
    expect(args.take).toBe(10);
  });

  it("hides a LIVE listing with no days left from the public", async () => {
    prisma.listing.findUnique.mockResolvedValue(row({ status: ListingStatus.LIVE, daysBought: 3, daysUsed: 3 }));
    access.roleOf.mockResolvedValue({ role: null });
    await expect(service.findOne("l1", undefined)).rejects.toBeInstanceOf(NotFoundException);
  });

  it("shows a LIVE listing without private fields to outsiders", async () => {
    prisma.listing.findUnique.mockResolvedValue(row({ status: ListingStatus.LIVE, removedReason: "x" }));
    const out = (await service.findOne("l1", undefined)) as Record<string, any>;
    expect(out.removedReason).toBeUndefined();
    expect(out.business.ownerId).toBeUndefined();
    expect(analytics.track).toHaveBeenCalledWith(expect.objectContaining({ type: "LISTING_VIEW", listingId: "l1" }));
  });

  it("cannot cancel an opportunity", async () => {
    prisma.listing.findUnique.mockResolvedValue(row({ kind: ListingKind.OPPORTUNITY, status: ListingStatus.LIVE }));
    await expect(service.cancel("l1", user)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("admin remove audits in the transaction and notifies the owner", async () => {
    prisma.listing.findUnique.mockResolvedValue(row({ status: ListingStatus.LIVE }));
    prisma.listing.updateMany.mockResolvedValue({ count: 1 });
    await service.adminRemove("l1", { ...user, type: "ADMIN", roles: ["CONTENT_MODERATOR"] }, "Spam");
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "LISTING_REMOVED", reason: "Spam" }));
    expect(notifications.notify).toHaveBeenCalledWith("u1", expect.objectContaining({ category: "LISTINGS" }));
  });

  describe("kind rules", () => {
    it("require an event start and an auction end only when submitting", () => {
      expect(() => validateListing({ kind: ListingKind.EVENT }, false)).not.toThrow();
      expect(() => validateListing({ kind: ListingKind.EVENT }, true)).toThrow(BadRequestException);
      expect(() => validateListing({ kind: ListingKind.AUCTION }, true)).toThrow(BadRequestException);
      expect(() => validateListing({ kind: ListingKind.OPPORTUNITY, details: { type: "Franchise" } }, true)).not.toThrow();
    });

    it("rejects an end before the start and an opportunity open for over 180 days", () => {
      const a = new Date("2026-01-02");
      expect(() => validateListing({ kind: ListingKind.EVENT, startsAt: a, endsAt: new Date("2026-01-01") }, false)).toThrow(BadRequestException);
      expect(() => validateListing({ kind: ListingKind.OPPORTUNITY, visibleFrom: a, visibleUntil: new Date("2026-09-01") }, false)).toThrow(/180/);
    });
  });
});

import { cannotSubmitReason } from "./listing-rules";
describe("cannotSubmitReason", () => {
  it("allows LIVE and explains the other states", () => {
    expect(cannotSubmitReason("LIVE")).toBeNull();
    expect(cannotSubmitReason("DEACTIVATED")).toBe("Your listing is switched off. Switch it back on in Settings to send posts.");
    expect(cannotSubmitReason("DRAFT")).toMatch(/draft/);
  });
});
