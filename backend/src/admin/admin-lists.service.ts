import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { SETTING_REGISTRY } from "../settings/settings.registry";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { withEffectiveStatus } from "../listings/listing-lifecycle.service";
import { PrismaService } from "../prisma/prisma.service";
import { ListAppealsQueryDto, ListBusinessesQueryDto, ListListingsQueryDto, ListReportsQueryDto, ListReviewsQueryDto } from "./dto/admin-lists.dto";

const range = (q: { from?: Date; to?: Date }) => (q.from || q.to ? { gte: q.from, lte: q.to } : undefined);
const contains = (s?: string) => (s?.trim() ? { contains: s.trim(), mode: "insensitive" as const } : undefined);

/** Read-only management lists. Decisions and edits live in the modules that own the data. */
@Injectable()
export class AdminListsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Counters only; no chart data on Home (AP 4.1). */
  async dashboard(caller?: Pick<Principal, "roles" | "permissions">) {
    const [openReports, openAppeals, openSupportTickets, businessesPendingApproval, users, businesses, listings, reviewsChecking, openAlerts, pendingPosts] = await Promise.all([
      this.prisma.report.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW", "ESCALATED"] } } }),
      this.prisma.appeal.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
      this.prisma.supportTicket.count({ where: { state: "OPEN" } }),
      this.prisma.business.count({ where: { status: "PENDING" } }),
      this.prisma.user.count({ where: { status: { not: "DELETED" } } }),
      this.prisma.business.count({ where: { status: { notIn: ["DELETED", "DRAFT"] } } }),
      this.prisma.listing.count({ where: { status: { notIn: ["DELETED", "DRAFT"] } } }),
      this.prisma.review.count({ where: { status: "CHECKING" } }),
      this.prisma.alert.count({ where: { status: "OPEN" } }),
      // Posts of every kind (offer, event, auction, opportunity) waiting for an admin decision: they join the Review Queue.
      this.prisma.listing.count({ where: { status: "PENDING" } }),
    ]);
    // AP 4.1 tiles. CSAM flags are for Super Admin and CSAM Reviewer only: everyone else gets null, never a number.
    const mayCsam = !!caller && (caller.roles.includes("SUPER_ADMIN") || caller.permissions.includes(PERMISSIONS.CSAM_REVIEW));
    const [pendingBanConfirmations, csamFlags, valveRow] = await Promise.all([
      this.prisma.violation.count({ where: { kind: "BAN", confirmedAt: null } }),
      mayCsam ? this.prisma.csamCase.count({ where: { status: "OPEN" } }) : Promise.resolve(null),
      this.prisma.platformSetting.findUnique({ where: { key: "QUEUE_VALVE_ITEMS" } }),
    ]);
    // The valve is automatic (Rulebook 7.8): when the open queue reaches QUEUE_VALVE_ITEMS, Threshold A rises. THROTTLED shows that it has.
    const limit = typeof valveRow?.value === "number" ? valveRow.value : (SETTING_REGISTRY.get("QUEUE_VALVE_ITEMS")?.default as number);
    const queueSize = openReports + reviewsChecking + pendingPosts + businessesPendingApproval;
    const queueValve = { state: queueSize >= limit ? ("THROTTLED" as const) : ("OPEN" as const), openItems: queueSize, limit };
    return { openReports, openAppeals, openSupportTickets, businessesPendingApproval, users, businesses, listings, reviewsChecking, openAlerts, pendingPosts, pendingBanConfirmations, csamFlags, queueValve, generatedAt: new Date() };
  }

  async businesses(q: ListBusinessesQueryDto) {
    const where: Prisma.BusinessWhereInput = {
      status: q.status,
      plan: q.plan,
      categoryId: q.categoryId,
      createdAt: range(q),
      OR: q.search?.trim() ? [{ name: contains(q.search) }, { slug: contains(q.search) }, { code: contains(q.search) }, { owner: { email: contains(q.search) } }] : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.business.findMany({
        where,
        orderBy: orderByOf(q, ["createdAt", "name", "status", "ratingAverage", "publishedAt"] as const, "createdAt"),
        ...pageArgs(q),
        select: {
          id: true, name: true, slug: true, code: true, status: true, plan: true, ratingAverage: true, ratingCount: true, createdAt: true, publishedAt: true,
          category: { select: { id: true, name: true } },
          owner: { select: { id: true, email: true, displayName: true } },
          location: { select: { countryCode: true, cityName: true } },
        },
      }),
      this.prisma.business.count({ where }),
    ]);
    return paginated(rows, total, q);
  }

  async listings(q: ListListingsQueryDto) {
    const where: Prisma.ListingWhereInput = {
      status: q.status,
      kind: q.kind,
      businessId: q.businessId,
      createdAt: range(q),
      OR: q.search?.trim() ? [{ title: contains(q.search) }, { slug: contains(q.search) }, { business: { name: contains(q.search) } }] : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.listing.findMany({
        where,
        orderBy: orderByOf(q, ["createdAt", "updatedAt", "title", "status", "kind", "visibleFrom"] as const, "createdAt"),
        ...pageArgs(q),
        select: {
          id: true, title: true, slug: true, kind: true, status: true, visibleFrom: true, visibleUntil: true, startsAt: true, endsAt: true, createdAt: true, updatedAt: true,
          reachLevel: true, reachPlace: true, reachCountries: true, reachCityOther: true, daysBought: true, daysUsed: true, removedReason: true, heldReason: true,
          media: { select: { url: true }, orderBy: { sortOrder: "asc" }, take: 1 },
          business: { select: { id: true, name: true, ownerId: true, owner: { select: { id: true, displayName: true } }, location: { select: { countryCode: true, cityName: true } } } },
        },
      }),
      this.prisma.listing.count({ where }),
    ]);
    return paginated(rows.map((r) => withEffectiveStatus(r)), total, q);
  }

  async reviews(q: ListReviewsQueryDto) {
    const where: Prisma.ReviewWhereInput = {
      status: q.status,
      businessId: q.businessId,
      listingId: q.listingId,
      rating: q.rating,
      createdAt: range(q),
      body: contains(q.search),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        orderBy: orderByOf(q, ["createdAt", "rating", "status"] as const, "createdAt"),
        ...pageArgs(q),
        select: {
          id: true, rating: true, body: true, status: true, createdAt: true, editedAt: true,
          author: { select: { id: true, displayName: true } },
          business: { select: { id: true, name: true } },
          listing: { select: { id: true, title: true } },
        },
      }),
      this.prisma.review.count({ where }),
    ]);
    return paginated(rows, total, q);
  }

  async reports(q: ListReportsQueryDto) {
    const where: Prisma.ReportWhereInput = {
      status: q.status,
      targetType: q.targetType,
      reason: q.reason,
      createdAt: range(q),
      note: contains(q.search),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.report.findMany({
        where,
        orderBy: orderByOf(q, ["createdAt", "status", "reason", "weight"] as const, "createdAt"),
        ...pageArgs(q),
        select: {
          id: true, targetType: true, targetId: true, reason: true, status: true, weight: true, note: true, createdAt: true, decidedAt: true,
          assignedTo: { select: { id: true, name: true } },
        },
      }),
      this.prisma.report.count({ where }),
    ]);
    return paginated(rows, total, q);
  }

  async appeals(q: ListAppealsQueryDto) {
    const where: Prisma.AppealWhereInput = {
      status: q.status,
      targetType: q.targetType,
      createdAt: range(q),
      text: contains(q.search),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.appeal.findMany({
        where,
        orderBy: orderByOf(q, ["createdAt", "status", "decidedAt"] as const, "createdAt"),
        ...pageArgs(q),
        select: {
          id: true, targetType: true, targetId: true, status: true, text: true, createdAt: true, decidedAt: true, reportId: true,
          appellant: { select: { id: true, displayName: true } },
        },
      }),
      this.prisma.appeal.count({ where }),
    ]);
    return paginated(rows, total, q);
  }
}
