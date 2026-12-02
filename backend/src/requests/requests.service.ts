import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from "@nestjs/common";
import { BusinessStatus, ConsumerRequestStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { Principal } from "../common/interfaces/principal";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import { pageArgs, paginated } from "../common/utils/pagination";
import { BusinessAccessService } from "../businesses/business-access.service";
import { NotificationsService } from "../notifications/notifications.service";
import { CreateRequestDto, FeedQueryDto, RespondRequestDto } from "./dto/requests.dto";
import { findMatches, MatchableRequest, REQUEST_LIFETIME_MS } from "./request-matching";

export const REQUESTS_PER_DAY = 5;
const LINK = /(https?:\/\/|www\.)\S+/i;

const select = {
  id: true, title: true, description: true, categoryId: true, cityId: true, countryCode: true, budget: true, status: true, createdAt: true,
  scope: true, categoryIds: true, cityIds: true, radiusKm: true, matchedCount: true, responseCount: true, matchedAt: true, expiresAt: true,
} satisfies Prisma.ConsumerRequestSelect;

@Injectable()
export class RequestsService implements OnApplicationBootstrap {
  private readonly log = new Logger(RequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Requests posted before matching existed, or whose matching failed, are matched once at start-up. */
  async onApplicationBootstrap() {
    try {
      const rows = await this.prisma.consumerRequest.findMany({
        where: { status: ConsumerRequestStatus.OPEN, matchedAt: null, expiresAt: { gt: new Date() } },
        take: 200,
        select: { id: true, userId: true, title: true, scope: true, categoryIds: true, cityIds: true, countryCode: true, radiusKm: true, categoryId: true, cityId: true },
      });
      for (const r of rows) {
        await this.match({ ...r, categoryIds: r.categoryIds.length ? r.categoryIds : r.categoryId ? [r.categoryId] : [], cityIds: r.cityIds.length ? r.cityIds : r.cityId ? [r.cityId] : [] });
      }
    } catch (e) {
      this.log.warn(`Could not match pending requests: ${(e as Error).message}`);
    }
  }

  async create(user: Principal, dto: CreateRequestDto) {
    const me = await this.prisma.user.findUnique({ where: { id: user.id }, select: { requestsRestrictedAt: true } });
    if (me?.requestsRestrictedAt) throw new ForbiddenException("Your account cannot post new Requests right now. Contact support if you think this is a mistake.");
    if (LINK.test(dto.title + " " + dto.description)) throw new BadRequestException("Requests cannot contain links.");
    const since = new Date(Date.now() - 86_400_000);
    const today = await this.prisma.consumerRequest.count({ where: { userId: user.id, createdAt: { gte: since } } });
    if (today >= REQUESTS_PER_DAY) throw new ConflictException(`You have reached the limit of ${REQUESTS_PER_DAY} requests a day. Try again tomorrow.`);

    const cityIds = [...new Set([...(dto.cityIds ?? []), ...(dto.cityId ? [dto.cityId] : [])])].slice(0, 3);
    const categoryIds = [...new Set([...(dto.categoryIds ?? []), ...(dto.categoryId ? [dto.categoryId] : [])])].slice(0, 3);
    let countryCode = dto.countryCode;
    if (cityIds.length) {
      const cities = await this.prisma.city.findMany({ where: { id: { in: cityIds } }, select: { countryCode: true } });
      if (!cities || cities.length !== cityIds.length) throw new BadRequestException("That city does not exist.");
      countryCode = cities[0].countryCode;
    }
    if (categoryIds.length) {
      const found = await this.prisma.businessCategory.findMany({ where: { id: { in: categoryIds } }, select: { id: true } });
      if (found.length !== categoryIds.length) throw new BadRequestException("That category does not exist.");
    }
    const scope = dto.scope ?? (cityIds.length ? "LOCAL" : countryCode ? "NATIONAL" : "INTERNATIONAL");
    if (scope === "LOCAL" && !cityIds.length) throw new BadRequestException("Choose a city for a local request.");

    const row = await this.prisma.consumerRequest.create({
      data: {
        userId: user.id, title: dto.title, description: dto.description,
        categoryId: categoryIds[0] ?? null, cityId: cityIds[0] ?? null, categoryIds, cityIds,
        countryCode: scope === "INTERNATIONAL" ? null : countryCode ?? null,
        scope, radiusKm: scope === "LOCAL" ? dto.radiusKm ?? null : null, budget: dto.budget ?? null,
        expiresAt: new Date(Date.now() + REQUEST_LIFETIME_MS),
      },
      select,
    });
    // Matching runs now, in this request: the row is never left "checking". A failure leaves matchedAt empty so start-up retries it.
    try {
      const matched = await this.match({ id: row.id, userId: user.id, title: row.title, scope, categoryIds, cityIds, countryCode: row.countryCode, radiusKm: row.radiusKm });
      return { ...row, matchedCount: matched, matchedAt: new Date() };
    } catch (e) {
      this.log.error(`Matching request ${row.id} failed: ${(e as Error).message}`);
      return row;
    }
  }

  /** Finds the businesses a request fits, records them, and tells their owners. Returns how many were matched. */
  async match(req: MatchableRequest & { id: string; title: string }): Promise<number> {
    const found = await findMatches(this.prisma, req);
    if (found.length) await this.prisma.requestMatch.createMany({ data: found.map((f) => ({ requestId: req.id, businessId: f.id, distanceKm: f.distanceKm })), skipDuplicates: true });
    await this.prisma.consumerRequest.update({ where: { id: req.id }, data: { matchedCount: found.length, matchedAt: new Date() } });
    await Promise.all(
      found.map((f) =>
        this.notifications
          .notify(f.ownerId, { category: "BUSINESS", title: "New customer request", body: `A customer is looking for: ${req.title}`, href: "/account/business/requests" })
          .catch(() => undefined),
      ),
    );
    return found.length;
  }

  async mine(user: Principal, query: PaginationQueryDto) {
    const where = { userId: user.id };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.consumerRequest.findMany({ where, orderBy: { createdAt: "desc" }, select, ...pageArgs(query) }),
      this.prisma.consumerRequest.count({ where }),
    ]);
    return paginated(rows, total, query);
  }

  async close(user: Principal, id: string) {
    const row = await this.prisma.consumerRequest.findUnique({ where: { id }, select: { userId: true } });
    if (!row || row.userId !== user.id) throw new NotFoundException("Request not found.");
    return this.prisma.consumerRequest.update({ where: { id }, data: { status: ConsumerRequestStatus.CLOSED }, select });
  }

  private async leadBusiness(user: Principal, businessId?: string) {
    const id = businessId ?? user.businessId;
    if (!id) throw new NotFoundException("You have no business.");
    await this.access.requireMember(id, user.id);
    return id;
  }

  /** Requests delivered to a business, by tab. Any member may read it. The poster is never named. */
  async feed(user: Principal, query: FeedQueryDto) {
    const businessId = await this.leadBusiness(user, query.businessId);
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { status: true } });
    if (!business || business.status !== BusinessStatus.LIVE) return paginated([], 0, query);

    const tab = query.tab ?? "NEW";
    if (tab === "SENT") return paginated([], 0, query);
    const now = new Date();
    const open: Prisma.ConsumerRequestWhereInput = { status: ConsumerRequestStatus.OPEN, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
    const ended: Prisma.ConsumerRequestWhereInput = { OR: [{ status: ConsumerRequestStatus.CLOSED }, { expiresAt: { lte: now } }] };
    const where: Prisma.RequestMatchWhereInput =
      tab === "NEW" ? { state: "NEW", request: open }
      : tab === "RESPONDED" ? { state: "RESPONDED" }
      : tab === "DISMISSED" ? { state: "DISMISSED" }
      : { state: "NEW", request: ended };
    const full = { businessId, ...where };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.requestMatch.findMany({ where: full, orderBy: { createdAt: "desc" }, select: { state: true, threadId: true, request: { select } }, ...pageArgs(query) }),
      this.prisma.requestMatch.count({ where: full }),
    ]);
    return paginated(rows.map((m) => ({ ...m.request, matchState: m.state, threadId: m.threadId })), total, query);
  }

  /** A business answers a request: a chat with the poster opens and the first message is sent. */
  async respond(user: Principal, id: string, dto: RespondRequestDto) {
    const businessId = await this.leadBusiness(user, dto.businessId);
    const match = await this.prisma.requestMatch.findUnique({ where: { requestId_businessId: { requestId: id, businessId } }, select: { id: true, state: true, request: { select: { userId: true, title: true, status: true, expiresAt: true } } } });
    if (!match) throw new NotFoundException("Request not found.");
    const r = match.request;
    if (r.status !== ConsumerRequestStatus.OPEN || (r.expiresAt && r.expiresAt <= new Date())) throw new ConflictException("This request has ended.");
    if (match.state === "RESPONDED") throw new ConflictException("You have already responded to this request.");
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true } });
    const body = dto.message.trim();
    const threadId = await this.prisma.$transaction(async (tx) => {
      const thread = await tx.chatThread.upsert({
        where: { userId_businessId: { userId: r.userId, businessId } },
        create: { userId: r.userId, businessId, lastMessage: body.slice(0, 200), userUnread: 1 },
        update: { lastMessage: body.slice(0, 200), lastMessageAt: new Date(), userUnread: { increment: 1 } },
        select: { id: true },
      });
      await tx.chatMessage.create({ data: { threadId: thread.id, senderId: user.id, fromBusiness: true, body } });
      await tx.requestMatch.update({ where: { id: match.id }, data: { state: "RESPONDED", threadId: thread.id } });
      await tx.consumerRequest.update({ where: { id }, data: { responseCount: { increment: 1 } } });
      return thread.id;
    });
    await this.notifications
      .notify(r.userId, { category: "BUSINESS", title: "A business replied to your request", body: `${business?.name ?? "A business"} responded to "${r.title}".`, href: `/account/messages?thread=${threadId}` })
      .catch(() => undefined);
    return { threadId };
  }

  async setLeadState(user: Principal, id: string, businessId: string | undefined, state: "DISMISSED" | "NEW") {
    const bid = await this.leadBusiness(user, businessId);
    const res = await this.prisma.requestMatch.updateMany({ where: { requestId: id, businessId: bid, state: state === "DISMISSED" ? "NEW" : "DISMISSED" }, data: { state } });
    if (!res.count) throw new NotFoundException("Request not found.");
  }
}
