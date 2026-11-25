import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { BusinessMemberRole, BusinessStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { AnalyticsService } from "../analytics/analytics.service";
import type { Principal } from "../common/interfaces/principal";
import { BusinessAccessService } from "./business-access.service";
import { BusinessesService } from "./businesses.service";
import { CreateBusinessDto } from "./dto/create-business.dto";

const user: Principal = { id: "u1", type: "USER", email: "a@b.c", roles: [], permissions: [] };
const stranger: Principal = { ...user, id: "u2" };

function makePrisma() {
  const p: Record<string, any> = {
    business: { findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    businessMember: { findUnique: jest.fn(), create: jest.fn() },
    businessHours: { createMany: jest.fn() },
    businessLocation: { upsert: jest.fn() },
    role: { findUnique: jest.fn() },
    userRole: { upsert: jest.fn() },
    city: { findUnique: jest.fn() },
  };
  p.$transaction = jest.fn(async (arg: unknown) => (typeof arg === "function" ? (arg as (t: unknown) => unknown)(p) : Promise.all(arg as Promise<unknown>[])));
  return p;
}

const dto = (over: Partial<CreateBusinessDto> = {}): CreateBusinessDto =>
  ({ name: "Al-Madina Bakery", location: { countryCode: "pk", cityName: "Lahore" }, hours: [{ dayOfWeek: 1, opensAt: "09:00", closesAt: "18:00" }], ...over }) as CreateBusinessDto;

describe("BusinessesService", () => {
  let prisma: ReturnType<typeof makePrisma>;
  let service: BusinessesService;
  const audit = { recordInTx: jest.fn() };
  const analytics = { track: jest.fn() };

  beforeEach(async () => {
    prisma = makePrisma();
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      providers: [
        BusinessesService,
        BusinessAccessService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
        { provide: AnalyticsService, useValue: analytics },
      ],
    }).compile();
    service = mod.get(BusinessesService);
  });

  describe("create", () => {
    beforeEach(() => {
      prisma.business.findUnique.mockResolvedValue(null); // no code collision, no existing business
      prisma.business.create.mockResolvedValue({ id: "b1" });
      prisma.business.findUniqueOrThrow.mockResolvedValue({ id: "b1", slug: "x", location: { countryCode: "PK", cityName: "Lahore" }, hours: [], media: [] });
      prisma.role.findUnique.mockResolvedValue({ id: "r1" });
    });

    it("creates business, hours, owner member and role in one transaction as PENDING", async () => {
      await service.create(user, dto());
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      const data = prisma.business.create.mock.calls[0][0].data;
      expect(data.status).toBe(BusinessStatus.PENDING);
      expect(data.ownerId).toBe("u1");
      expect(data.slug).toBe(`al-madina-bakery-${data.code}`);
      expect(data.code).toHaveLength(4);
      expect(data.location.create.countryCode).toBe("PK");
      expect(prisma.businessHours.createMany).toHaveBeenCalled();
      expect(prisma.businessMember.create).toHaveBeenCalledWith({ data: { businessId: "b1", userId: "u1", role: BusinessMemberRole.OWNER } });
      expect(prisma.userRole.upsert).toHaveBeenCalled();
    });

    it("saves a DRAFT when asked", async () => {
      await service.create(user, dto({ draft: true }));
      expect(prisma.business.create.mock.calls[0][0].data.status).toBe(BusinessStatus.DRAFT);
    });

    it("answers 409 when the account already has a business", async () => {
      prisma.business.findUnique.mockImplementation(({ where }: { where: Record<string, string> }) => (where.ownerId ? { id: "old" } : null));
      await expect(service.create(user, dto())).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.business.create).not.toHaveBeenCalled();
    });

    it("rejects a fourth gallery photo on the Free plan", async () => {
      const media = Array.from({ length: 4 }, (_, i) => ({ kind: "GALLERY", url: `https://x.test/${i}.jpg` }));
      await expect(service.create(user, dto({ media: media as never }))).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("owner-only changes", () => {
    const business = { id: "b1", ownerId: "u1", name: "Shop", status: BusinessStatus.LIVE };

    beforeEach(() => {
      prisma.business.findUnique.mockResolvedValue(business);
      prisma.businessMember.findUnique.mockResolvedValue(null);
    });

    it("refuses an outsider's update and delete", async () => {
      await expect(service.update("b1", stranger, { tagline: "x" })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.remove("b1", stranger, "Shop")).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("keeps a LIVE business LIVE on edit and ignores status fields", async () => {
      prisma.business.update.mockResolvedValue({ ...business, tagline: "new", location: null, hours: [], media: [] });
      await service.update("b1", user, { tagline: "new", status: "SUSPENDED" } as never);
      const data = prisma.business.update.mock.calls[0][0].data;
      expect(data.tagline).toBe("new");
      expect(data.status).toBeUndefined();
    });

    it("requires the exact name to delete, then soft deletes with audit", async () => {
      await expect(service.remove("b1", user, "shop")).rejects.toBeInstanceOf(BadRequestException);
      await service.remove("b1", user, "Shop");
      expect(prisma.business.update.mock.calls[0][0].data.status).toBe(BusinessStatus.DELETED);
      expect(prisma.business.update.mock.calls[0][0].data.deletedAt).toBeInstanceOf(Date);
      expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "BUSINESS_DELETED" }));
    });

    it("lets a manager edit but not delete", async () => {
      prisma.businessMember.findUnique.mockResolvedValue({ role: BusinessMemberRole.MANAGER });
      prisma.business.update.mockResolvedValue({ ...business, location: null, hours: [], media: [] });
      await expect(service.update("b1", stranger, { tagline: "m" })).resolves.toBeDefined();
      await expect(service.remove("b1", stranger, "Shop")).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("public view", () => {
    const row = (status: BusinessStatus) => ({
      id: "b1",
      ownerId: "u1",
      slug: "shop-abcd",
      name: "Shop",
      status,
      rejectedReason: "secret",
      suspendedReason: "secret",
      location: { countryCode: "PK", cityName: "Lahore", showStreetPublicly: false, street: "1 Mall Rd", landmark: "x", latitude: 1, longitude: 2 },
      hours: [],
      media: [],
    });

    it("hides a non-LIVE business from outsiders with 404", async () => {
      prisma.business.findUnique.mockResolvedValue(row(BusinessStatus.PENDING));
      prisma.businessMember.findUnique.mockResolvedValue(null);
      await expect(service.findOne("b1", stranger)).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.findOne("b1", undefined)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("shows the owner the full record and strangers a scrubbed one", async () => {
      prisma.business.findUnique.mockResolvedValue(row(BusinessStatus.LIVE));
      prisma.businessMember.findUnique.mockResolvedValue(null);
      const own = (await service.findOne("b1", user)) as Record<string, unknown>;
      expect(own.rejectedReason).toBe("secret");
      const pub = (await service.findOne("b1", stranger)) as Record<string, any>;
      expect(pub.rejectedReason).toBeUndefined();
      expect(pub.ownerId).toBeUndefined();
      expect(pub.location.street).toBeNull();
      expect(pub.publicPath).toBe("/pk/lahore/shop-abcd");
    });

    it("records a view by slug using the header key for guests", async () => {
      prisma.business.findUnique.mockResolvedValue(row(BusinessStatus.LIVE));
      await service.findBySlug("shop-abcd", undefined, "guest-key");
      expect(analytics.track).toHaveBeenCalledWith(expect.objectContaining({ type: "BUSINESS_VIEW", businessId: "b1", viewerKey: "guest-key" }));
    });

    it("404s a non-LIVE slug and records nothing", async () => {
      prisma.business.findUnique.mockResolvedValue(row(BusinessStatus.SUSPENDED));
      await expect(service.findBySlug("shop-abcd", undefined)).rejects.toBeInstanceOf(NotFoundException);
      expect(analytics.track).not.toHaveBeenCalled();
    });
  });
});
