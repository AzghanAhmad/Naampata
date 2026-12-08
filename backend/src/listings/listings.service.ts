import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ActorType, AnalyticsEventType, BusinessStatus, ListingDaysType, ListingKind, ListingStatus, NotificationCategory, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { AnalyticsService } from "../analytics/analytics.service";
import { SettingsService } from "../settings/settings.service";
import { ContentFilterService } from "../reviews/content-filter.service";
import { BusinessAccessService } from "../businesses/business-access.service";
import { PERMISSIONS } from "../common/constants/permissions";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { shortCode, slugify } from "../common/utils/slug";
import type { Principal } from "../common/interfaces/principal";
import { CreateListingDto, UpdateListingDto } from "./dto/listing-fields.dto";
import { ListingQueryDto, ListingSort, MyListingsQueryDto } from "./dto/listing-query.dto";
import { itemZone, venueCityId, withZone } from "./listing-timezone";
import { effectiveStatus, withEffectiveStatus } from "./listing-lifecycle.service";
import { APPROVED_STATUSES, EDITABLE_STATUSES, bidCount, bidLockedChanges, cannotSubmitReason, materialChanges, validateListing, type EditableState } from "./listing-rules";

const listingSelect = {
  id: true,
  businessId: true,
  kind: true,
  slug: true,
  title: true,
  description: true,
  status: true,
  categoryId: true,
  reachLevel: true,
  reachPlace: true,
  reachCountries: true,
  reachCityOther: true,
  visibleFrom: true,
  visibleUntil: true,
  startsAt: true,
  endsAt: true,
  daysBought: true,
  daysUsed: true,
  searchTerms: true,
  details: true,
  removedReason: true,
  heldReason: true,
  createdAt: true,
  updatedAt: true,
  category: { select: { id: true, name: true, slug: true } },
  media: { select: { id: true, url: true, alt: true, sortOrder: true }, orderBy: { sortOrder: "asc" } },
  business: { select: { id: true, name: true, slug: true, status: true, ownerId: true, location: { select: { countryCode: true, cityId: true, cityName: true, area: true } } } },
} satisfies Prisma.ListingSelect;

type ListingRow = Prisma.ListingGetPayload<{ select: typeof listingSelect }>;

/** `ownerId` and the removal reason are private; strangers get neither. */
function toPublic({ removedReason: _removedReason, heldReason: _heldReason, business, ...rest }: ListingRow) {
  const { ownerId: _ownerId, status: _status, ...publicBusiness } = business;
  return { ...rest, business: publicBusiness };
}

/** The fields kept in an item version (AP 4.8). Days, counters and media order are not part of the words an admin compares. */
export function versionSnapshot(r: Pick<ListingRow, "title" | "description" | "status" | "categoryId" | "reachLevel" | "reachPlace" | "reachCountries" | "reachCityOther" | "visibleFrom" | "visibleUntil" | "startsAt" | "endsAt" | "searchTerms" | "details"> & { media?: { url: string }[] }): Prisma.InputJsonValue {
  return {
    title: r.title, description: r.description, status: r.status, categoryId: r.categoryId,
    reachLevel: r.reachLevel, reachPlace: r.reachPlace, reachCountries: r.reachCountries, reachCityOther: r.reachCityOther,
    visibleFrom: r.visibleFrom?.toISOString() ?? null, visibleUntil: r.visibleUntil?.toISOString() ?? null,
    startsAt: r.startsAt?.toISOString() ?? null, endsAt: r.endsAt?.toISOString() ?? null,
    searchTerms: r.searchTerms, details: (r.details ?? {}) as Prisma.InputJsonValue,
    ...(r.media ? { images: r.media.map((m) => m.url) } : {}),
  } as Prisma.InputJsonValue;
}

const SORTABLE_MINE = ["createdAt", "updatedAt", "startsAt", "endsAt", "title"] as const;

@Injectable()
export class ListingsService {
  private readonly logger = new Logger(ListingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly analytics: AnalyticsService,
    private readonly settings: SettingsService,
    private readonly filter: ContentFilterService,
  ) {}

  /** Platform Setting REQUIRE_POST_APPROVAL. Off (default, Rulebook 3.2): no approval queue; the automatic checks decide. */
  async approvalRequired(): Promise<boolean> {
    return (await this.settings.get<boolean>("REQUIRE_POST_APPROVAL", false)) === true;
  }

  /** The automatic check: returns why a post is held, or null when it passes (content filter, banned words, link rules). */
  async autoCheck(title: string, description: string, searchTerms: string[] = []): Promise<string | null> {
    const hit = await this.filter.firstHit(title, description, searchTerms.join(" "));
    return hit ? `Automatic check: contains a blocked word or link ("${hit}")` : null;
  }

  /**
   * Where a submitted post goes. Switch on: always PENDING (waits for approval). Switch off: LIVE straight away, or PENDING
   * with the reason when an automatic check flags it. A LIVE post still needs paid days to be public.
   */
  async submitOutcome(title: string, description: string, searchTerms: string[] = []): Promise<{ status: ListingStatus; heldReason: string | null }> {
    const held = await this.autoCheck(title, description, searchTerms);
    if (held) return { status: ListingStatus.PENDING, heldReason: held };
    if (await this.approvalRequired()) return { status: ListingStatus.PENDING, heldReason: null };
    return { status: ListingStatus.LIVE, heldReason: null };
  }

  /** Public rule: status LIVE and paid days not yet used up (days are bought in the mobile app). */
  isPubliclyVisible(l: Pick<ListingRow, "status" | "daysBought" | "daysUsed" | "business"> & { endsAt?: Date | null }): boolean {
    return effectiveStatus(l) === ListingStatus.LIVE && l.daysBought > l.daysUsed && l.business.status === BusinessStatus.LIVE;
  }

  private async uniqueSlug(title: string): Promise<string> {
    for (let i = 0; i < 8; i++) {
      const slug = `${slugify(title)}-${shortCode(5)}`;
      if (!(await this.prisma.listing.findUnique({ where: { slug }, select: { id: true } }))) return slug;
    }
    throw new ConflictException("Could not allocate an address for this item. Please try again.");
  }

  /** The time zone an item must carry: its listing's city (or an event's venue city). Client-sent zones are ignored (OF 5.6). */
  async zoneFor(businessId: string, kind: ListingKind, details: unknown): Promise<string | null> {
    const loc = await this.prisma.businessLocation.findUnique({ where: { businessId }, select: { city: { select: { timeZone: true } } } });
    const vId = venueCityId(details);
    const venue = vId ? await this.prisma.city.findUnique({ where: { id: vId }, select: { timeZone: true } }) : null;
    return itemZone(kind, details, loc?.city?.timeZone ?? null, venue?.timeZone ?? null);
  }

  private async nextVersion(tx: Prisma.TransactionClient, listingId: string): Promise<number> {
    const last = await tx.listingVersion.aggregate({ where: { listingId }, _max: { version: true } });
    return (last._max.version ?? 0) + 1;
  }

  private async assertCategory(kind: ListingKind, categoryId?: string) {
    if (!categoryId) return;
    const cat = await this.prisma.listingCategory.findUnique({ where: { id: categoryId }, select: { kind: true, hidden: true } });
    if (!cat || cat.hidden) throw new BadRequestException("That category does not exist.");
    if (cat.kind !== kind) throw new BadRequestException("That category belongs to a different kind of post.");
  }

  async create(user: Principal, dto: CreateListingDto) {
    const business = await this.access.requireManage(dto.businessId, user.id);
    const submitting = !dto.draft;
    if (business.status === BusinessStatus.SUSPENDED || business.status === BusinessStatus.REJECTED) throw new ConflictException("This business cannot post right now.");
    if (submitting) { const why = cannotSubmitReason(business.status); if (why) throw new ConflictException(why); }
    validateListing(dto, submitting);
    await this.assertCategory(dto.kind, dto.categoryId);

    const slug = await this.uniqueSlug(dto.title);
    const details = withZone(dto.details, await this.zoneFor(dto.businessId, dto.kind, dto.details));
    const outcome = submitting ? await this.submitOutcome(dto.title, dto.description, dto.searchTerms) : null;
    const created = await this.prisma.listing.create({
      data: {
        businessId: dto.businessId,
        kind: dto.kind,
        slug,
        title: dto.title.trim(),
        description: dto.description.trim(),
        status: outcome ? outcome.status : ListingStatus.DRAFT,
        heldReason: outcome?.heldReason ?? null,
        categoryId: dto.categoryId ?? null,
        reachLevel: dto.reachLevel ?? null,
        reachPlace: dto.reachPlace ?? null,
        reachCountries: dto.reachCountries?.map((c) => c.toUpperCase()) ?? [],
        reachCityOther: dto.reachCityOther?.trim() || null,
        visibleFrom: dto.visibleFrom ?? null,
        visibleUntil: dto.visibleUntil ?? null,
        startsAt: dto.startsAt ?? null,
        endsAt: dto.endsAt ?? null,
        searchTerms: (dto.searchTerms ?? []).map((t) => t.toLowerCase()),
        details: details as Prisma.InputJsonValue,
        media: { create: (dto.images ?? []).map((url, i) => ({ url, sortOrder: i })) },
      },
      select: listingSelect,
    });
    await this.prisma.listingVersion.create({ data: { listingId: created.id, version: 1, snapshot: versionSnapshot({ ...created, media: created.media }), changedBy: user.id } });
    return created;
  }

  /** Public list: LIVE items whose business is LIVE and whose bought days are not used up. */
  async list(q: ListingQueryDto) {
    const now = new Date();
    const and: Prisma.ListingWhereInput[] = [
      { OR: [{ visibleFrom: null }, { visibleFrom: { lte: now } }] },
      { OR: [{ visibleUntil: null }, { visibleUntil: { gte: now } }] },
      // Never Live after the end time, even before the lifecycle job has moved the row to Ended (OF 5.2).
      { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    ];
    if (q.q?.trim()) {
      const text = q.q.trim();
      and.push({
        OR: [
          { title: { contains: text, mode: "insensitive" } },
          { description: { contains: text, mode: "insensitive" } },
          { searchTerms: { has: text.toLowerCase() } },
          { business: { name: { contains: text, mode: "insensitive" } } },
        ],
      });
    }
    const locationFilter: Prisma.BusinessLocationWhereInput = {};
    if (q.countryCode) locationFilter.countryCode = q.countryCode.toUpperCase();
    if (q.cityId) locationFilter.cityId = q.cityId;
    if (q.regionId) locationFilter.city = { regionId: q.regionId };

    const where: Prisma.ListingWhereInput = {
      status: ListingStatus.LIVE,
      // Column-to-column comparison through a Prisma field reference: daysUsed < daysBought.
      daysUsed: { lt: this.prisma.listing.fields.daysBought },
      kind: q.kind,
      categoryId: q.categoryId,
      businessId: q.businessId,
      startsAt: q.startsFrom || q.startsTo ? { gte: q.startsFrom, lte: q.startsTo } : undefined,
      business: { status: BusinessStatus.LIVE, ...(Object.keys(locationFilter).length ? { location: locationFilter } : {}) },
      AND: and,
    };
    const nullsLast = (field: "endsAt" | "startsAt") => [{ [field]: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }] as Prisma.ListingOrderByWithRelationInput[];
    const orderBy: Prisma.ListingOrderByWithRelationInput[] =
      q.sort === ListingSort.ENDING_SOON ? nullsLast("endsAt") : q.sort === ListingSort.STARTS_SOON ? nullsLast("startsAt") : [{ createdAt: "desc" }];

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.listing.findMany({ where, orderBy, select: listingSelect, ...pageArgs(q) }),
      this.prisma.listing.count({ where }),
    ]);
    return paginated(rows.map(toPublic), total, q);
  }

  /** Listings of the business the caller owns or helps run. */
  async mine(userId: string, q: MyListingsQueryDto) {
    const where: Prisma.ListingWhereInput = {
      kind: q.kind,
      status: q.status ?? { not: ListingStatus.DELETED },
      business: { status: { not: BusinessStatus.DELETED }, OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.listing.findMany({ where, orderBy: orderByOf(q, SORTABLE_MINE, "createdAt"), select: listingSelect, ...pageArgs(q) }),
      this.prisma.listing.count({ where }),
    ]);
    return paginated(rows.map((r) => withEffectiveStatus(r)), total, q);
  }

  private async findRow(id: string): Promise<ListingRow> {
    const row = await this.prisma.listing.findUnique({ where: { id }, select: listingSelect });
    if (!row || row.status === ListingStatus.DELETED) throw new NotFoundException("Listing not found.");
    return row;
  }

  async findOne(id: string, principal?: Principal) {
    const row = await this.findRow(id);
    const isAdmin = principal?.type === "ADMIN" && principal.permissions.includes(PERMISSIONS.LISTING_READ);
    let member = false;
    if (principal?.type === "USER") {
      const { role } = await this.access.roleOf(row.businessId, principal.id).catch(() => ({ role: null }));
      member = role !== null;
    }
    if (member || isAdmin) return withEffectiveStatus(row);
    if (!this.isPubliclyVisible(row)) throw new NotFoundException("Listing not found.");
    this.analytics.track({ type: AnalyticsEventType.LISTING_VIEW, userId: principal?.type === "USER" ? principal.id : undefined, viewerKey: principal?.id, businessId: row.businessId, listingId: row.id });
    return toPublic(row);
  }

  async update(id: string, user: Principal, dto: UpdateListingDto) {
    const row = await this.findRow(id);
    await this.access.requireManage(row.businessId, user.id);
    if (!EDITABLE_STATUSES.includes(row.status)) {
      throw new ConflictException("This post has ended or been removed, so it cannot be edited. Duplicate it, change the copy and send that instead.");
    }
    const approved = APPROVED_STATUSES.includes(row.status);
    // A Draft (including a declined one) is free to edit; Pending stays Pending; a Live or Scheduled post is re-reviewed if the edit is material.
    const submitting = row.status !== ListingStatus.DRAFT || !!dto.submit;
    if (dto.submit && row.status === ListingStatus.DRAFT) {
      const { role: _r, business } = await this.access.roleOf(row.businessId, user.id);
      const why = cannotSubmitReason(business.status);
      if (why) throw new ConflictException(why);
    }
    const edit: Partial<EditableState> = {
      title: dto.title, categoryId: dto.categoryId, reachLevel: dto.reachLevel, reachPlace: dto.reachPlace, reachCountries: dto.reachCountries, reachCityOther: dto.reachCityOther,
      visibleFrom: dto.visibleFrom, visibleUntil: dto.visibleUntil, startsAt: dto.startsAt, endsAt: dto.endsAt, details: dto.details,
    };
    if (approved && row.kind === ListingKind.AUCTION && bidCount(row.details) > 0) {
      const locked = bidLockedChanges(row, edit);
      if (locked.length) throw new ConflictException(`This auction already has bids, so its ${locked.join(", ")} cannot be changed.`);
    }
    const material = approved ? materialChanges(row, edit) : [];
    const sendBack = material.length > 0;
    if (sendBack && (await this.approvalRequired())) {
      const { role: _r, business } = await this.access.roleOf(row.businessId, user.id);
      const why = cannotSubmitReason(business.status);
      if (why) throw new ConflictException(why);
    }
    const merged = {
      kind: row.kind,
      reachLevel: dto.reachLevel ?? row.reachLevel,
      reachPlace: dto.reachPlace ?? row.reachPlace,
      reachCountries: dto.reachCountries ?? row.reachCountries,
      reachCityOther: dto.reachCityOther ?? row.reachCityOther,
      visibleFrom: dto.visibleFrom ?? row.visibleFrom,
      visibleUntil: dto.visibleUntil ?? row.visibleUntil,
      startsAt: dto.startsAt ?? row.startsAt,
      endsAt: dto.endsAt ?? row.endsAt,
      details: dto.details ?? (row.details as Record<string, unknown>),
    };
    validateListing(merged, submitting);
    await this.assertCategory(row.kind, dto.categoryId);
    // The time zone is the listing's, whatever the client sent (OF 5.6).
    const forcedDetails = dto.details ? withZone(dto.details, await this.zoneFor(row.businessId, row.kind, dto.details)) : undefined;

    // Where the post goes after this save. Switch on: the old rules (a first send and a material edit wait for approval).
    // Switch off: a first send goes LIVE unless an automatic check flags it; an edit to a live post goes to review only when flagged.
    const required = await this.approvalRequired();
    const mergedTitle = dto.title ?? row.title;
    const mergedDescription = dto.description ?? row.description;
    const textChanged = dto.title !== undefined || dto.description !== undefined || dto.searchTerms !== undefined;
    const flagged = textChanged || (dto.submit && row.status === ListingStatus.DRAFT) ? await this.autoCheck(mergedTitle, mergedDescription, dto.searchTerms ?? undefined) : null;
    let nextStatus: ListingStatus | undefined;
    let heldReason: string | null | undefined;
    const goesBack = approved && (required ? sendBack : !!flagged);
    if (goesBack) {
      nextStatus = ListingStatus.PENDING;
      heldReason = flagged;
    } else if (dto.submit && row.status === ListingStatus.DRAFT) {
      nextStatus = required || flagged ? ListingStatus.PENDING : ListingStatus.LIVE;
      heldReason = flagged;
    } else if (row.status === ListingStatus.PENDING && !required && row.heldReason && textChanged) {
      // The owner fixed a post an automatic check held: the checks run again and decide.
      nextStatus = flagged ? undefined : ListingStatus.LIVE;
      heldReason = flagged ?? null;
    }
    return this.prisma.$transaction(async (tx) => {
      if (dto.images) {
        await tx.listingMedia.deleteMany({ where: { listingId: id } });
        await tx.listingMedia.createMany({ data: dto.images.map((url, i) => ({ listingId: id, url, sortOrder: i })) });
      }
      const saved = await tx.listing.update({
        where: { id },
        data: {
          title: dto.title?.trim(),
          description: dto.description?.trim(),
          categoryId: dto.categoryId,
          reachLevel: dto.reachLevel,
          reachPlace: dto.reachPlace,
          reachCountries: dto.reachCountries?.map((c) => c.toUpperCase()),
          reachCityOther: dto.reachCityOther === undefined ? undefined : dto.reachCityOther.trim() || null,
          visibleFrom: dto.visibleFrom,
          visibleUntil: dto.visibleUntil,
          startsAt: dto.startsAt,
          endsAt: dto.endsAt,
          searchTerms: dto.searchTerms?.map((t) => t.toLowerCase()),
          details: forcedDetails as Prisma.InputJsonValue | undefined,
          status: nextStatus,
          heldReason,
        },
        select: listingSelect,
      });
      await tx.listingVersion.create({ data: { listingId: id, version: await this.nextVersion(tx, id), snapshot: versionSnapshot(saved), changedBy: user.id } });
      // Changes to an approved post are audited; a material one also puts it back in the admin Review Queue (PENDING). Paid days are untouched.
      if (approved) {
        await this.audit.recordInTx(tx, {
          actorId: user.id,
          actorType: ActorType.USER,
          action: goesBack ? "LISTING_SENT_BACK_FOR_REVIEW" : "LISTING_UPDATED",
          resourceType: "Item",
        metadata: { kind: row.kind },
          resourceId: id,
          oldValue: { status: row.status, daysBought: row.daysBought, daysUsed: row.daysUsed },
          newValue: { status: nextStatus ?? row.status, changed: goesBack && required ? material : Object.keys(dto).filter((k) => k !== "submit") },
        });
      }
      return saved;
    });
  }

  /** Owner soft delete; bought days are not returned (spec Rule 2.5.6). */
  async remove(id: string, user: Principal) {
    const row = await this.findRow(id);
    await this.access.requireManage(row.businessId, user.id);
    if (row.status === ListingStatus.DELETED) throw new NotFoundException("Listing not found.");
    await this.prisma.listing.update({ where: { id }, data: { status: ListingStatus.DELETED } });
    return { id, status: ListingStatus.DELETED };
  }

  /** A fresh DRAFT with the same content: the way to "edit" something that is live. */
  async duplicate(id: string, user: Principal) {
    const row = await this.prisma.listing.findUnique({ where: { id }, include: { media: { orderBy: { sortOrder: "asc" } } } });
    if (!row || row.status === ListingStatus.DELETED) throw new NotFoundException("Listing not found.");
    await this.access.requireManage(row.businessId, user.id);
    const slug = await this.uniqueSlug(row.title);
    return this.prisma.listing.create({
      data: {
        businessId: row.businessId,
        kind: row.kind,
        slug,
        title: row.title,
        description: row.description,
        status: ListingStatus.DRAFT,
        categoryId: row.categoryId,
        reachLevel: row.reachLevel,
        reachPlace: row.reachPlace,
        reachCountries: row.reachCountries,
        reachCityOther: row.reachCityOther,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        searchTerms: row.searchTerms,
        details: (row.details ?? {}) as Prisma.InputJsonValue,
        media: { create: row.media.map((m) => ({ url: m.url, alt: m.alt, sortOrder: m.sortOrder })) },
      },
      select: listingSelect,
    });
  }

  /** Stops a scheduled or live item. Opportunities are ended or deleted instead (BO lifecycle). */
  async cancel(id: string, user: Principal) {
    const row = await this.findRow(id);
    await this.access.requireManage(row.businessId, user.id);
    if (row.kind === ListingKind.OPPORTUNITY) throw new BadRequestException("A business opportunity cannot be cancelled. End or delete it instead.");
    const res = await this.prisma.listing.updateMany({ where: { id, status: { in: [ListingStatus.SCHEDULED, ListingStatus.LIVE] } }, data: { status: ListingStatus.CANCELLED } });
    if (res.count === 0) throw new ConflictException("Only a scheduled or live item can be cancelled.");
    return { id, status: ListingStatus.CANCELLED };
  }

  // ---- admin ---------------------------------------------------------------------------------------------------

  async adminRemove(id: string, admin: Principal, reason: string, ip?: string, ua?: string) {
    const row = await this.findRow(id);
    const removable: ListingStatus[] = [ListingStatus.PENDING, ListingStatus.SCHEDULED, ListingStatus.LIVE];
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.listing.updateMany({ where: { id, status: { in: removable } }, data: { status: ListingStatus.REMOVED, removedReason: reason } });
      if (res.count === 0) throw new ConflictException("Only a pending, scheduled or live item can be removed.");
      await tx.listingDaysEntry.create({ data: { listingId: id, type: ListingDaysType.PAUSED, days: Math.max(0, row.daysBought - row.daysUsed), note: "Paused while removed" } });
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: ActorType.ADMIN,
        roleUsed: admin.roles[0] ?? null,
        action: "LISTING_REMOVED",
        resourceType: "Item",
        metadata: { kind: row.kind },
        resourceId: id,
        oldValue: { status: row.status },
        newValue: { status: ListingStatus.REMOVED },
        reason,
        ipAddress: ip,
        userAgent: ua,
      });
    });
    await this.tellOwner(row, "Your post was removed", `"${row.title}" was removed. Reason: ${reason}`);
    return { id, status: ListingStatus.REMOVED };
  }

  /**
   * Admin approval: a PENDING post becomes LIVE. It is public only while it also has paid days left (isPubliclyVisible),
   * so approving an unpaid offer does not show it yet.
   */
  async adminApprove(id: string, admin: Principal, reason: string, ip?: string, ua?: string) {
    const row = await this.findRow(id);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.listing.updateMany({ where: { id, status: ListingStatus.PENDING }, data: { status: ListingStatus.LIVE, removedReason: null, heldReason: null } });
      if (res.count === 0) throw new ConflictException("Only a pending item can be approved.");
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: ActorType.ADMIN,
        roleUsed: admin.roles[0] ?? null,
        action: "LISTING_APPROVED",
        resourceType: "Item",
        metadata: { kind: row.kind },
        resourceId: id,
        oldValue: { status: row.status },
        newValue: { status: ListingStatus.LIVE },
        reason,
        ipAddress: ip,
        userAgent: ua,
      });
    });
    await this.tellOwner(row, "Your post was approved", `"${row.title}" passed its check and is approved.`);
    return { id, status: ListingStatus.LIVE };
  }

  /** Admin decline: a PENDING post goes back to DRAFT with the reason, so the owner can fix it and send it again. */
  async adminDecline(id: string, admin: Principal, reason: string, ip?: string, ua?: string) {
    const row = await this.findRow(id);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.listing.updateMany({ where: { id, status: ListingStatus.PENDING }, data: { status: ListingStatus.DRAFT, removedReason: reason, heldReason: null } });
      if (res.count === 0) throw new ConflictException("Only a pending item can be declined.");
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: ActorType.ADMIN,
        roleUsed: admin.roles[0] ?? null,
        action: "LISTING_DECLINED",
        resourceType: "Item",
        metadata: { kind: row.kind },
        resourceId: id,
        oldValue: { status: row.status },
        newValue: { status: ListingStatus.DRAFT },
        reason,
        ipAddress: ip,
        userAgent: ua,
      });
    });
    await this.tellOwner(row, "Your post was sent back", `"${row.title}" was not approved. Reason: ${reason}`);
    return { id, status: ListingStatus.DRAFT };
  }

  /** A restored item goes live again if days remain and its end has not passed; otherwise it is ENDED. */
  async adminRestore(id: string, admin: Principal, reason: string, ip?: string, ua?: string) {
    const row = await this.findRow(id);
    if (row.status !== ListingStatus.REMOVED) throw new ConflictException("Only a removed item can be restored.");
    const live = row.daysBought > row.daysUsed && (!row.endsAt || row.endsAt > new Date());
    const next = live ? ListingStatus.LIVE : ListingStatus.ENDED;
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.listing.updateMany({ where: { id, status: ListingStatus.REMOVED }, data: { status: next, removedReason: null } });
      if (res.count === 0) throw new ConflictException("Only a removed item can be restored.");
      await tx.listingDaysEntry.create({ data: { listingId: id, type: ListingDaysType.ADDED_BACK, days: Math.max(0, row.daysBought - row.daysUsed), note: "Added back after restore" } });
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: ActorType.ADMIN,
        roleUsed: admin.roles[0] ?? null,
        action: "LISTING_RESTORED",
        resourceType: "Item",
        metadata: { kind: row.kind },
        resourceId: id,
        oldValue: { status: ListingStatus.REMOVED },
        newValue: { status: next },
        reason,
        ipAddress: ip,
        userAgent: ua,
      });
    });
    await this.tellOwner(row, "Your post was restored", `"${row.title}" was restored.`);
    return { id, status: next };
  }

  private async tellOwner(row: ListingRow, title: string, body: string) {
    try {
      await this.notifications.notify(row.business.ownerId, { category: NotificationCategory.LISTINGS, title, body, href: "/business/posts" });
    } catch (e) {
      this.logger.warn(`Owner notification failed for listing ${row.id}: ${(e as Error).message}`);
    }
  }
}
