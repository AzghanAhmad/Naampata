import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { BusinessMemberRole, BusinessStatus, ListingStatus, Prisma, ReviewStatus } from "@prisma/client";
import { AnalyticsService } from "../analytics/analytics.service";
import { AuditService } from "../audit/audit.service";
import { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { pageArgs, paginated } from "../common/utils/pagination";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { ReportsService } from "../reports/reports.service";
import { REASONS_BY_ACTION } from "../reports/report-reasons";
import { CatalogDocsService } from "../catalog/catalog-docs.service";
import { SettingsService } from "../settings/settings.service";
import { ContentFilterService } from "./content-filter.service";
import { CreateReviewDto, ListReviewsQueryDto, ModerateReviewDto, MyReviewsQueryDto, ReportReviewDto, UpdateReviewDto } from "./dto/reviews.dto";
import { recalculateBusinessRating } from "./rating.util";
import { assertReviewTransition } from "./review-transitions";

const reviewInclude = {
  author: { select: { id: true, displayName: true } },
  photos: { select: { id: true, url: true }, orderBy: { createdAt: "asc" } },
  reply: { select: { id: true, body: true, createdAt: true, updatedAt: true } },
  _count: { select: { helpful: true } },
} satisfies Prisma.ReviewInclude;

type ReviewRow = Prisma.ReviewGetPayload<{ include: typeof reviewInclude }>;

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly analytics: AnalyticsService,
    private readonly settings: SettingsService,
    private readonly filter: ContentFilterService,
    private readonly reports: ReportsService,
    @Optional() private readonly catalog?: CatalogDocsService,
  ) {}

  private view(r: ReviewRow, markedHelpful = false) {
    const { _count, ...rest } = r;
    return { ...rest, helpfulCount: _count.helpful, markedHelpful };
  }

  private notifySafe(userId: string, title: string, body: string, href: string) {
    void this.notifications.notify(userId, { category: "REVIEWS", title, body, href }).catch(() => undefined);
  }

  private async helpfulSet(userId: string | undefined, ids: string[]) {
    if (!userId || !ids.length) return new Set<string>();
    const rows = await this.prisma.reviewHelpful.findMany({ where: { userId, reviewId: { in: ids } }, select: { reviewId: true } });
    return new Set(rows.map((r) => r.reviewId));
  }

  /** The business a review belongs to (directly, or through the reviewed item). */
  private async reviewContext(id: string) {
    const review = await this.prisma.review.findUnique({
      where: { id },
      include: { listing: { select: { businessId: true, business: { select: { ownerId: true } } } }, business: { select: { ownerId: true } } },
    });
    if (!review) throw new NotFoundException("Review not found.");
    const businessId = review.businessId ?? review.listing?.businessId ?? null;
    const ownerId = review.business?.ownerId ?? review.listing?.business.ownerId ?? null;
    return { review, businessId, ownerId };
  }

  private async isBusinessTeam(userId: string, businessId: string | null, ownerId: string | null, roles?: BusinessMemberRole[]) {
    if (!businessId) return false;
    if (ownerId === userId) return true;
    const m = await this.prisma.businessMember.findUnique({ where: { businessId_userId: { businessId, userId } }, select: { role: true } });
    return !!m && (!roles || roles.includes(m.role));
  }

  async create(user: Principal, dto: CreateReviewDto) {
    if (!!dto.businessId === !!dto.listingId) throw new BadRequestException("Review either a business or an item, not both.");

    let ratedBusinessId: string | null = null;
    let teamBusinessId: string;
    let ownerId: string;
    if (dto.businessId) {
      const b = await this.prisma.business.findUnique({ where: { id: dto.businessId }, select: { id: true, ownerId: true, status: true } });
      if (!b || b.status !== BusinessStatus.LIVE) throw new NotFoundException("This business is not available for reviews.");
      ratedBusinessId = b.id;
      teamBusinessId = b.id;
      ownerId = b.ownerId;
    } else {
      const l = await this.prisma.listing.findUnique({ where: { id: dto.listingId }, select: { id: true, status: true, businessId: true, business: { select: { ownerId: true, status: true } } } });
      if (!l || l.status !== ListingStatus.LIVE || l.business.status !== BusinessStatus.LIVE) throw new NotFoundException("This item is not available for reviews.");
      teamBusinessId = l.businessId;
      ownerId = l.business.ownerId;
    }
    if (await this.isBusinessTeam(user.id, teamBusinessId, ownerId)) throw new ForbiddenException("You cannot review your own business.");

    const perDay = await this.settings.get<number>("REVIEWS_PER_DAY", 5);
    const since = new Date(Date.now() - 24 * 3_600_000);
    if ((await this.prisma.review.count({ where: { authorId: user.id, createdAt: { gte: since } } })) >= perDay) {
      throw new HttpException(`You can write ${perDay} reviews a day. Try again tomorrow.`, HttpStatus.TOO_MANY_REQUESTS);
    }

    const target = dto.businessId ? { businessId: dto.businessId } : { listingId: dto.listingId };
    const existing = await this.prisma.review.findFirst({ where: { authorId: user.id, ...target }, select: { id: true } });
    if (existing) throw new ConflictException("You have already reviewed this.");

    const status = (await this.filter.passes(dto.body)) ? ReviewStatus.PUBLISHED : ReviewStatus.CHECKING;
    let created: ReviewRow;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.review.create({
          data: {
            authorId: user.id,
            ...target,
            rating: dto.rating,
            body: dto.body?.trim() || null,
            status,
            photos: dto.photoUrls?.length ? { create: dto.photoUrls.map((url) => ({ url })) } : undefined,
          },
          include: reviewInclude,
        });
        if (status === ReviewStatus.PUBLISHED && ratedBusinessId) await recalculateBusinessRating(tx, ratedBusinessId);
        return row;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new ConflictException("You have already reviewed this.");
      throw e;
    }
    this.analytics.track({ type: "REVIEW", userId: user.id, businessId: ratedBusinessId ?? undefined, listingId: dto.listingId });
    if (status === ReviewStatus.PUBLISHED) this.notifySafe(ownerId, "New review", `You received a ${dto.rating} star review.`, "/account/business/reviews");
    return this.view(created);
  }

  async list(query: ListReviewsQueryDto, viewerId?: string) {
    const where: Prisma.ReviewWhereInput = {
      status: ReviewStatus.PUBLISHED,
      businessId: query.businessId,
      listingId: query.listingId,
      photos: query.sort === "withPhotos" ? { some: {} } : undefined,
      // A switched-off, suspended or deleted business keeps its reviews private: only its own team still sees them.
      AND: [{
        OR: [
          { business: { status: BusinessStatus.LIVE } },
          { listing: { business: { status: BusinessStatus.LIVE } } },
          ...(viewerId ? [{ business: { OR: [{ ownerId: viewerId }, { members: { some: { userId: viewerId } } }] } }] : []),
        ],
      }],
    };
    const orderBy: Prisma.ReviewOrderByWithRelationInput[] =
      query.sort === "highest" ? [{ rating: "desc" }, { createdAt: "desc" }] : query.sort === "lowest" ? [{ rating: "asc" }, { createdAt: "desc" }] : [{ createdAt: "desc" }];
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({ where, orderBy, include: reviewInclude, ...pageArgs(query) }),
      this.prisma.review.count({ where }),
    ]);
    const mine = await this.helpfulSet(viewerId, rows.map((r) => r.id));
    return paginated(rows.map((r) => this.view(r, mine.has(r.id))), total, query);
  }

  async mine(user: Principal, query: MyReviewsQueryDto) {
    const where: Prisma.ReviewWhereInput = { authorId: user.id, status: query.status };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        include: { ...reviewInclude, business: { select: { id: true, name: true, slug: true } }, listing: { select: { id: true, title: true, slug: true } } },
        ...pageArgs(query),
      }),
      this.prisma.review.count({ where }),
    ]);
    return paginated(rows.map((r) => this.view(r)), total, query);
  }

  async getOne(id: string, principal?: Principal) {
    const r = await this.prisma.review.findUnique({ where: { id }, include: reviewInclude });
    if (!r) throw new NotFoundException("Review not found.");
    const isAdmin = principal?.type === "ADMIN" && principal.permissions.includes("review.read");
    if (r.status !== ReviewStatus.PUBLISHED && !isAdmin && r.authorId !== principal?.id) throw new NotFoundException("Review not found.");
    const mine = await this.helpfulSet(principal?.type === "USER" ? principal.id : undefined, [r.id]);
    return this.view(r, mine.has(r.id));
  }

  async update(user: Principal, id: string, dto: UpdateReviewDto) {
    const r = await this.prisma.review.findUnique({ where: { id } });
    if (!r || r.authorId !== user.id) throw new NotFoundException("Review not found.");
    if (r.status === ReviewStatus.REMOVED || r.status === ReviewStatus.DELETED) throw new ConflictException("This review can no longer be edited.");
    const hours = await this.settings.get<number>("REVIEW_EDIT_HOURS", 24);
    if (Date.now() - r.createdAt.getTime() > hours * 3_600_000) throw new ForbiddenException(`A review can be edited for ${hours} hours after it is written.`);
    if (dto.rating === undefined && dto.body === undefined && dto.photoUrls === undefined) throw new BadRequestException("Nothing to change.");

    const body = dto.body !== undefined ? dto.body.trim() || null : r.body;
    const status = (await this.filter.passes(body)) ? ReviewStatus.PUBLISHED : ReviewStatus.CHECKING;
    if (status !== r.status) assertReviewTransition(r.status, status);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.photoUrls) await tx.reviewPhoto.deleteMany({ where: { reviewId: id } });
      const row = await tx.review.update({
        where: { id },
        data: {
          rating: dto.rating,
          body,
          status,
          editedAt: new Date(),
          photos: dto.photoUrls?.length ? { create: dto.photoUrls.map((url) => ({ url })) } : undefined,
        },
        include: reviewInclude,
      });
      if (r.businessId) await recalculateBusinessRating(tx, r.businessId);
      return row;
    });
    return this.view(updated);
  }

  async remove(user: Principal, id: string) {
    const r = await this.prisma.review.findUnique({ where: { id } });
    if (!r || r.authorId !== user.id) throw new NotFoundException("Review not found.");
    assertReviewTransition(r.status, ReviewStatus.DELETED);
    await this.prisma.$transaction(async (tx) => {
      await tx.review.update({ where: { id }, data: { status: ReviewStatus.DELETED } });
      if (r.businessId) await recalculateBusinessRating(tx, r.businessId);
    });
    return { id, status: ReviewStatus.DELETED };
  }

  async reply(user: Principal, id: string, body: string, edit: boolean) {
    const { review, businessId, ownerId } = await this.reviewContext(id);
    if (!(await this.isBusinessTeam(user.id, businessId, ownerId, [BusinessMemberRole.OWNER, BusinessMemberRole.MANAGER]))) {
      throw new ForbiddenException("Only the owner or a manager of the reviewed business can reply.");
    }
    if (review.status !== ReviewStatus.PUBLISHED) throw new ConflictException("You can only reply to a published review.");
    const existing = await this.prisma.reviewReply.findUnique({ where: { reviewId: id } });
    if (!edit && existing) throw new ConflictException("This review already has a reply. Edit it instead.");
    if (edit && !existing) throw new NotFoundException("This review has no reply yet.");
    const text = body.trim();
    if (!text) throw new BadRequestException("Write a reply.");
    const reply = edit
      ? await this.prisma.reviewReply.update({ where: { reviewId: id }, data: { body: text } })
      : await this.prisma.reviewReply.create({ data: { reviewId: id, authorId: user.id, body: text } });
    if (!edit) this.notifySafe(review.authorId, "The business replied to your review", text.slice(0, 120), "/account/reviews");
    return reply;
  }

  async toggleHelpful(user: Principal, id: string) {
    const { review, businessId, ownerId } = await this.reviewContext(id);
    if (review.status !== ReviewStatus.PUBLISHED) throw new NotFoundException("Review not found.");
    if (review.authorId === user.id || (await this.isBusinessTeam(user.id, businessId, ownerId))) throw new ForbiddenException("You cannot mark this review as helpful.");
    const key = { reviewId_userId: { reviewId: id, userId: user.id } };
    const existing = await this.prisma.reviewHelpful.findUnique({ where: key });
    if (existing) await this.prisma.reviewHelpful.delete({ where: key });
    else await this.prisma.reviewHelpful.create({ data: { reviewId: id, userId: user.id } });
    const helpfulCount = await this.prisma.reviewHelpful.count({ where: { reviewId: id } });
    return { helpful: !existing, helpfulCount };
  }

  async report(user: Principal, id: string, dto: ReportReviewDto) {
    const r = await this.prisma.review.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!r || r.status === ReviewStatus.DELETED) throw new NotFoundException("Review not found.");
    return this.reports.create(user, { targetType: "REVIEW", targetId: id, reason: dto.reason, note: dto.note });
  }

  /** Admin: REMOVE or RESTORE one review, with status check, rating recalculation, notification and audit in one transaction. */
  async moderate(admin: Principal, id: string, dto: ModerateReviewDto, client?: ClientInfoValue) {
    const reasonOk = this.catalog ? await this.catalog.reasonAllowed(dto.action.toLowerCase(), dto.reason, REASONS_BY_ACTION[dto.action]) : REASONS_BY_ACTION[dto.action].includes(dto.reason);
    if (!reasonOk) throw new BadRequestException(`Pick a reason from the ${dto.action.toLowerCase()} list.`);
    const { review, ownerId } = await this.reviewContext(id);
    const to = dto.action === "REMOVE" ? ReviewStatus.REMOVED : ReviewStatus.PUBLISHED;
    assertReviewTransition(review.status, to);
    const result = await this.prisma.$transaction(async (tx) => {
      const row = await tx.review.update({ where: { id }, data: { status: to, removedReason: to === ReviewStatus.REMOVED ? dto.reason : null } });
      if (review.businessId) await recalculateBusinessRating(tx, review.businessId);
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: "ADMIN",
        roleUsed: admin.roles[0] ?? null,
        action: dto.action === "REMOVE" ? "REVIEW_REMOVED" : "REVIEW_RESTORED",
        resourceType: "REVIEW",
        resourceId: id,
        oldValue: { status: review.status },
        newValue: { status: to },
        reason: dto.reason,
        note: dto.note,
        ipAddress: client?.ipAddress,
        userAgent: client?.userAgent,
      });
      return row;
    });
    const verb = dto.action === "REMOVE" ? "removed" : "restored";
    for (const uid of new Set([review.authorId, ...(ownerId ? [ownerId] : [])])) {
      this.notifySafe(uid, `A review was ${verb}`, `Reason: ${dto.reason}.`, uid === review.authorId ? "/account/reviews" : "/account/business/reviews");
    }
    return { id: result.id, status: result.status };
  }
}
