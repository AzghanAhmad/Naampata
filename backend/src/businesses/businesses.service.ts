import { BadRequestException, ConflictException, ForbiddenException, Injectable, InternalServerErrorException, NotFoundException, Optional } from "@nestjs/common";
import { ActorType, AnalyticsEventType, BusinessMemberRole, BusinessStatus, MediaKind, Prisma, PlanSource, PlanTier } from "@prisma/client";
import { freePlanSwitchAllowed } from "./plan-switch";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { AnalyticsService } from "../analytics/analytics.service";
import { slugify, shortCode } from "../common/utils/slug";
import type { Principal } from "../common/interfaces/principal";
import { BusinessAccessService } from "./business-access.service";
import { ShownPointService } from "../common/geo/shown-point.service";
import { ResponseMetricsService, publicResponse } from "../chats/response-metrics.service";
import { PhoneReportsService } from "./phone-reports.service";
import { toE164 } from "../common/utils/phone";
import { BusinessFull, businessInclude, toOwnerView, toPublicView } from "./business-views";
import { assertWithinPlan, galleryLimitOf, photoLimitMessage } from "./plan-limits";
import { CreateBusinessDto, BusinessFieldsDto } from "./dto/create-business.dto";
import { UpdateBusinessDto } from "./dto/update-business.dto";
import { BusinessLocationDto } from "./dto/location.dto";
import { HoursRowDto } from "./dto/hours.dto";

/** Statuses in which an owner may still edit the profile. A suspended business is frozen until an admin restores it. */
const EDITABLE: BusinessStatus[] = [BusinessStatus.DRAFT, BusinessStatus.PENDING, BusinessStatus.LIVE, BusinessStatus.DEACTIVATED, BusinessStatus.DORMANT, BusinessStatus.REJECTED];

export { galleryLimitOf };

/** Copies only the whitelisted profile fields so clients can never write status, plan, ratings or slug. */
export function profileData(dto: BusinessFieldsDto, region?: string | null): Prisma.BusinessUncheckedUpdateInput {
  const data: Prisma.BusinessUncheckedUpdateInput = {};
  const keys = ["tagline", "description", "categoryId", "contactEmail", "contactPhone", "whatsapp", "website", "languages", "products", "priceRange", "yearEstablished", "operatingModes"] as const;
  for (const k of keys) if (dto[k] !== undefined) (data as Record<string, unknown>)[k] = k === "contactPhone" || k === "whatsapp" ? toE164(dto[k], region) : dto[k];
  if (dto.serviceArea !== undefined) {
    // Extra named numbers are stored as E.164 too (BL 4.7.1).
    const sa = dto.serviceArea as Record<string, any>;
    const extras = sa?.extras?.extraPhones;
    data.serviceArea = (Array.isArray(extras) ? { ...sa, extras: { ...sa.extras, extraPhones: extras.map((p: any) => (p && typeof p.e164 === "string" ? { ...p, e164: toE164(p.e164, region) } : p)) } } : dto.serviceArea) as Prisma.InputJsonValue;
  }
  return data;
}

export function hoursRows(businessId: string, hours: HoursRowDto[]): Prisma.BusinessHoursCreateManyInput[] {
  return hours.map((h) => {
    const open24h = !!h.open24h;
    const closed = !!h.closed;
    if (open24h && closed) throw new BadRequestException("A day cannot be both closed and open 24 hours.");
    if (!open24h && !closed) {
      if (!h.opensAt || !h.closesAt) throw new BadRequestException("Opening and closing times are needed for an open day.");
      if (h.opensAt >= h.closesAt) throw new BadRequestException("Closing time must be after opening time.");
    }
    return {
      businessId,
      dayOfWeek: h.dayOfWeek,
      open24h,
      closed,
      opensAt: open24h || closed ? null : h.opensAt,
      closesAt: open24h || closed ? null : h.closesAt,
      timeZone: h.timeZone ?? null,
    };
  });
}

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
    private readonly audit: AuditService,
    private readonly analytics: AnalyticsService,
    @Optional() private readonly shownPoint?: ShownPointService,
    @Optional() private readonly metrics?: ResponseMetricsService,
    @Optional() private readonly phoneReports?: PhoneReportsService,
  ) {}

  /** A 4-character code that no other business uses; the slug repeats it so the public URL never changes (BL 3.15). */
  private async uniqueCode(): Promise<string> {
    for (let i = 0; i < 8; i++) {
      const code = shortCode(4);
      if (!(await this.prisma.business.findUnique({ where: { code }, select: { id: true } }))) return code;
    }
    throw new InternalServerErrorException("Could not allocate a business code. Please try again.");
  }

  private async assertCity(loc: BusinessLocationDto) {
    loc.countryCode = loc.countryCode.toUpperCase();
    if (!loc.cityId) return;
    const city = await this.prisma.city.findUnique({ where: { id: loc.cityId }, select: { countryCode: true } });
    if (!city) throw new BadRequestException("That city does not exist.");
    if (city.countryCode !== loc.countryCode) throw new BadRequestException("The city does not belong to the chosen country.");
  }

  private locationData(loc: BusinessLocationDto) {
    if ((loc.latitude == null) !== (loc.longitude == null)) throw new BadRequestException("Send both latitude and longitude, or neither.");
    return {
      countryCode: loc.countryCode,
      cityId: loc.cityId ?? null,
      cityName: loc.cityName,
      area: loc.area ?? null,
      street: loc.street ?? null,
      landmark: loc.landmark ?? null,
      showStreetPublicly: loc.showStreetPublicly ?? false,
      latitude: loc.latitude ?? null,
      longitude: loc.longitude ?? null,
      plusCode: loc.plusCode ?? null,
    };
  }

  async create(user: Principal, dto: CreateBusinessDto) {
    await this.assertCity(dto.location);
    const gallery = (dto.media ?? []).filter((m) => m.kind === MediaKind.GALLERY).length;
    if (gallery > galleryLimitOf(PlanTier.FREE)) throw new BadRequestException(photoLimitMessage(PlanTier.FREE));
    assertWithinPlan(PlanTier.FREE, dto); // every new listing starts on Free
    const code = await this.uniqueCode();
    const hours = dto.hours ?? [];

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.business.findUnique({ where: { ownerId: user.id }, select: { id: true } });
        if (existing) throw new ConflictException("Your account already has a business. One account can run one business.");

        const business = await tx.business.create({
          data: {
            ...(profileData(dto, dto.location?.countryCode) as Prisma.BusinessUncheckedCreateInput),
            ownerId: user.id,
            name: dto.name.trim(),
            code,
            slug: `${slugify(dto.name)}-${code}`,
            status: dto.draft ? BusinessStatus.DRAFT : BusinessStatus.LIVE,
            ...(dto.draft ? {} : { approvedAt: new Date(), publishedAt: new Date() }),
            location: { create: this.locationData(dto.location) },
            media: { create: (dto.media ?? []).map((m, i) => ({ kind: m.kind, url: m.url, alt: m.alt ?? null, sortOrder: m.sortOrder ?? i })) },
          },
          select: { id: true },
        });
        if (hours.length) await tx.businessHours.createMany({ data: hoursRows(business.id, hours) });
        await tx.businessMember.create({ data: { businessId: business.id, userId: user.id, role: BusinessMemberRole.OWNER } });

        const role = await tx.role.findUnique({ where: { key: "BUSINESS_OWNER" }, select: { id: true } });
        if (!role) throw new InternalServerErrorException("The BUSINESS_OWNER role is not set up.");
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: user.id, roleId: role.id } },
          create: { userId: user.id, roleId: role.id },
          update: {},
        });

        const full = await tx.business.findUniqueOrThrow({ where: { id: business.id }, include: businessInclude });
        return toOwnerView(full, BusinessMemberRole.OWNER);
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException("Your account already has a business. One account can run one business.");
      }
      throw e;
    }
  }

  /** The business the caller owns or helps run, or `null` when they have none. */
  async mine(userId: string) {
    const business = await this.prisma.business.findFirst({
      where: { status: { not: BusinessStatus.DELETED }, OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
      include: { ...businessInclude, members: { where: { userId }, select: { role: true } } },
    });
    if (!business) return null;
    const { members, ...rest } = business;
    return toOwnerView(rest, business.ownerId === userId ? BusinessMemberRole.OWNER : (members[0]?.role ?? null));
  }

  /** Members and admins see everything; everyone else only a LIVE business, and gets 404 for any other state. */
  async findOne(id: string, principal?: Principal) {
    const business = await this.prisma.business.findUnique({ where: { id }, include: businessInclude });
    if (!business) throw new NotFoundException("Business not found.");
    const role = await this.roleFor(business, principal);
    if (role) return toOwnerView(business, role);
    if (principal?.type === "ADMIN") return toOwnerView(business, null);
    if (business.status !== BusinessStatus.LIVE) throw new NotFoundException("Business not found.");
    return toPublicView(business, (lat, lng) => this.shownPoint?.publicPoint(business, lat, lng) ?? null, await this.publicResponse(business.id), await this.phoneReports?.hiddenNumbers(business.id));
  }

  private async publicResponse(id: string) {
    return this.metrics ? publicResponse(await this.metrics.forBusiness(id)) : undefined;
  }

  private async roleFor(business: BusinessFull & { ownerId: string }, principal?: Principal): Promise<BusinessMemberRole | null> {
    if (!principal || principal.type !== "USER") return null;
    if (business.ownerId === principal.id) return BusinessMemberRole.OWNER;
    const m = await this.prisma.businessMember.findUnique({ where: { businessId_userId: { businessId: business.id, userId: principal.id } }, select: { role: true } });
    return m?.role ?? null;
  }

  /** Public profile by slug. Records a view without ever delaying or failing the response. */
  async findBySlug(slug: string, principal: Principal | undefined, viewerHeader?: string) {
    const business = await this.prisma.business.findUnique({ where: { slug }, include: businessInclude });
    if (!business || business.status !== BusinessStatus.LIVE) throw new NotFoundException("Business not found.");
    const userId = principal?.type === "USER" ? principal.id : undefined;
    // The web app renders this page from a cached server fetch that carries no visitor identity; it counts the visit
    // itself through POST /businesses/:id/views. Only identified callers are counted here.
    if (userId || viewerHeader) this.analytics.track({
      type: AnalyticsEventType.BUSINESS_VIEW,
      userId,
      viewerKey: userId ?? viewerHeader?.slice(0, 100),
      businessId: business.id,
      source: "profile",
    });
    return toPublicView(business, (lat, lng) => this.shownPoint?.publicPoint(business, lat, lng) ?? null, await this.publicResponse(business.id), await this.phoneReports?.hiddenNumbers(business.id));
  }

  async update(id: string, user: Principal, dto: UpdateBusinessDto) {
    const current = await this.access.requireManage(id, user.id);
    if (!EDITABLE.includes(current.status)) throw new ConflictException("This business cannot be edited in its current state.");
    if (dto.location) await this.assertCity(dto.location);

    assertWithinPlan(current.plan, dto, current);
    const data = profileData(dto, dto.location?.countryCode);
    if (dto.name !== undefined) data.name = dto.name.trim(); // the slug and code never change (BL 3.15)
    // Editing keeps a LIVE business LIVE (BL); only a draft or a rejected one goes (back) to review, on request.
    if (dto.submit && (current.status === BusinessStatus.DRAFT || current.status === BusinessStatus.REJECTED)) {
      data.status = BusinessStatus.LIVE;
      data.rejectedReason = null;
      data.approvedAt = new Date();
      data.publishedAt = current.publishedAt ?? new Date();
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.location) {
        const loc = this.locationData(dto.location);
        await tx.businessLocation.upsert({ where: { businessId: id }, create: { businessId: id, ...loc }, update: loc });
      }
      return tx.business.update({ where: { id }, data, include: businessInclude });
    });
    return toOwnerView(updated, current.myRole);
  }

  /** Soft delete; the owner must type the exact name. Deleted businesses leave search and public pages at once. */
  async remove(id: string, user: Principal, confirmName: string, ip?: string) {
    const business = await this.access.requireOwner(id, user.id);
    if (confirmName !== business.name) throw new BadRequestException("The name you typed does not match the business name.");
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id }, data: { status: BusinessStatus.DELETED, deletedAt: new Date() } });
      await this.audit.recordInTx(tx, {
        actorId: user.id,
        actorType: ActorType.USER,
        action: "BUSINESS_DELETED",
        resourceType: "Business",
        resourceId: id,
        oldValue: { status: business.status },
        newValue: { status: BusinessStatus.DELETED },
        ipAddress: ip,
      });
    });
    return { id, status: BusinessStatus.DELETED };
  }

  /**
   * Plan switch without payment, for testing only. Going to Free is always allowed. Going to Paid needs ALLOW_FREE_PLAN_SWITCH
   * (default on outside production, off in production): a Paid plan otherwise comes only from a verified store purchase
   * (applyVerifiedPurchase). The way the plan was set is stored in planSource and shown read-only in the admin panel.
   */
  async changePlan(id: string, user: Principal, plan: PlanTier, ip?: string) {
    const business = await this.access.requireOwner(id, user.id);
    if (business.status === BusinessStatus.DELETED) throw new ConflictException("This business was deleted.");
    if (business.plan === plan) return { id, plan, changed: false };
    if (plan === PlanTier.PAID && !freePlanSwitchAllowed()) {
      throw new ForbiddenException({ code: "PLAN_REQUIRES_PURCHASE", message: "The Paid plan starts with a purchase in the app store. It cannot be switched on here." });
    }
    // Going back to Free keeps everything stored; the public page shows only what Free allows (capForPlan).
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id }, data: { plan, planSource: plan === PlanTier.PAID ? PlanSource.TEST_SWITCH : null, planSourceRef: null } });
      await this.audit.recordInTx(tx, { actorId: user.id, actorType: ActorType.USER, action: "BUSINESS_PLAN_CHANGED", resourceType: "Business", resourceId: id, oldValue: { plan: business.plan }, newValue: { plan, planSource: plan === PlanTier.PAID ? "TEST_SWITCH" : null }, ipAddress: ip });
    });
    return { id, plan, changed: true };
  }

  /**
   * The store hook: the only way a plan becomes Paid in production. Called with a purchase the store check has already
   * verified (status VERIFIED). It is not an HTTP endpoint and no admin screen can call it.
   */
  async applyVerifiedPurchase(purchaseId: string) {
    const purchase = await this.prisma.storePurchase.findUnique({ where: { id: purchaseId } });
    if (!purchase || purchase.status !== "VERIFIED" || !purchase.businessId) throw new ConflictException("Only a verified purchase for a business can start the Paid plan.");
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id: purchase.businessId as string }, data: { plan: PlanTier.PAID, planSource: PlanSource.STORE, planSourceRef: purchase.id } });
      await this.audit.recordInTx(tx, { actorType: ActorType.SYSTEM, action: "BUSINESS_PLAN_CHANGED", resourceType: "Business", resourceId: purchase.businessId, newValue: { plan: "PAID", planSource: "STORE" }, metadata: { storePurchaseId: purchase.id, store: purchase.store } });
    });
    return { id: purchase.businessId, plan: PlanTier.PAID };
  }

  async deactivate(id: string, user: Principal) {
    await this.access.requireManage(id, user.id);
    return this.moveOwnerState(id, [BusinessStatus.LIVE], BusinessStatus.DEACTIVATED, "Only a live business can be deactivated.");
  }

  async reactivate(id: string, user: Principal) {
    await this.access.requireManage(id, user.id);
    return this.moveOwnerState(id, [BusinessStatus.DEACTIVATED, BusinessStatus.DORMANT], BusinessStatus.LIVE, "Only a deactivated or dormant business can be reactivated.");
  }

  private async moveOwnerState(id: string, from: BusinessStatus[], to: BusinessStatus, message: string) {
    const res = await this.prisma.business.updateMany({ where: { id, status: { in: from } }, data: { status: to } });
    if (res.count === 0) throw new ConflictException(message);
    return { id, status: to };
  }
}
