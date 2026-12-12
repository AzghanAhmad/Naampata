import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnApplicationBootstrap, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BusinessStatus, ConsumerRequestStatus, PlanTier, Prisma } from "@prisma/client";
import type { AppConfig } from "../config/configuration";
import { PrismaService } from "../prisma/prisma.service";
import type { Principal } from "../common/interfaces/principal";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import { pageArgs, paginated } from "../common/utils/pagination";
import { BusinessAccessService } from "../businesses/business-access.service";
import { NotificationsService } from "../notifications/notifications.service";
import { CreateRequestDto, FeedQueryDto, RespondRequestDto } from "./dto/requests.dto";
import { findMatches, MatchableRequest, REQUEST_LIFETIME_MS, requestsFittingBusiness } from "./request-matching";

/** BL 6.4: Free accounts post up to 3 requests a day, Paid up to 10. */
export const REQUESTS_PER_DAY = { FREE: 3, PAID: 10 } as const;
export const UPGRADE_MESSAGE = "Upgrade to Paid Plan to view full details and respond to requests.";
export const MAX_REQUEST_PHOTOS = 3;
const LINK = /(https?:\/\/|www\.)\S+/i;

const select = {
  id: true, title: true, description: true, categoryId: true, cityId: true, countryCode: true, budget: true, status: true, createdAt: true,
  scope: true, categoryIds: true, cityIds: true, radiusKm: true, matchedCount: true, responseCount: true, matchedAt: true, expiresAt: true, photos: true, editedAt: true,
} satisfies Prisma.ConsumerRequestSelect;

@Injectable()
export class RequestsService implements OnApplicationBootstrap {
  private readonly log = new Logger(RequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly config?: ConfigService<AppConfig, true>,
  ) {}

  /** Photo URLs must come from our own upload host (local disk or Cloudinary), never an arbitrary site. */
  private assertOwnPhotos(urls: string[]) {
    const u = this.config?.get("uploads", { infer: true });
    const prefixes = [u?.publicBase ? `${u.publicBase.replace(/\/+$/, "")}/uploads/` : "", u?.cloudinary?.cloudName ? `https://res.cloudinary.com/${u.cloudinary.cloudName}/` : ""].filter(Boolean);
    // Without config (tests) only the shape is checked; the DTO already requires http(s) URLs.
    if (u && urls.some((x) => !prefixes.some((p) => x.startsWith(p)))) throw new BadRequestException("Photos must be uploaded through NAAMPATA.");
  }

  /** Requests posted before matching existed, or whose matching failed or found nobody, are matched at start-up. */
  async onApplicationBootstrap() {
    try {
      await this.rematch({ onlyUnmatched: true });
    } catch (e) {
      this.log.warn(`Could not match pending requests: ${(e as Error).message}`);
    }
  }

  /**
   * Runs matching again for open requests (admin, start-up). Existing matches and their state are kept; only new businesses are added.
   * `onlyUnmatched` limits it to requests never matched or matched to nobody; otherwise every open request is re-checked.
   */
  async rematch(opts: { onlyUnmatched?: boolean; requestId?: string } = {}) {
    const rows = await this.prisma.consumerRequest.findMany({
      where: {
        status: ConsumerRequestStatus.OPEN,
        expiresAt: { gt: new Date() },
        ...(opts.requestId ? { id: opts.requestId } : {}),
        ...(opts.onlyUnmatched ? { OR: [{ matchedAt: null }, { matchedCount: 0 }] } : {}),
      },
      take: 500,
      orderBy: { createdAt: "desc" },
      select: { id: true, userId: true, title: true, scope: true, categoryIds: true, cityIds: true, countryCode: true, radiusKm: true, categoryId: true, cityId: true },
    });
    let matched = 0;
    for (const r of rows) {
      try {
        matched += await this.match({ ...r, categoryIds: r.categoryIds.length ? r.categoryIds : r.categoryId ? [r.categoryId] : [], cityIds: r.cityIds.length ? r.cityIds : r.cityId ? [r.cityId] : [] });
      } catch (e) {
        this.log.warn(`Rematching ${r.id} failed: ${(e as Error).message}`);
      }
    }
    return { requests: rows.length, matched };
  }

  /** Validation shared by create and edit: same text rules, photo rules, category / city checks and scope handling. */
  private async prepare(userId: string, dto: CreateRequestDto, excludeId?: string) {
    if (LINK.test(dto.title + " " + dto.description)) throw new BadRequestException("Requests cannot contain links.");
    const same = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
    const open = (await this.prisma.consumerRequest.findMany({ where: { userId, status: ConsumerRequestStatus.OPEN, expiresAt: { gt: new Date() }, ...(excludeId ? { id: { not: excludeId } } : {}) }, select: { title: true, description: true }, take: 50 })) ?? [];
    if (open.some((r) => same(r.title + r.description) === same(dto.title + dto.description)))
      throw new ConflictException("You already have a request with the same text. Change the text, or manage the existing request in My Requests.");
    const photos = [...new Set(dto.photos ?? [])].slice(0, MAX_REQUEST_PHOTOS);
    this.assertOwnPhotos(photos);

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

    return { photos, cityIds, categoryIds, countryCode: scope === "INTERNATIONAL" ? null : countryCode ?? null, scope, radiusKm: scope === "LOCAL" ? dto.radiusKm ?? null : null };
  }

  async create(user: Principal, dto: CreateRequestDto) {
    const me = await this.prisma.user.findUnique({ where: { id: user.id }, select: { requestsRestrictedAt: true } });
    if (me?.requestsRestrictedAt) throw new ForbiddenException("Your account cannot post new Requests right now. Contact support if you think this is a mistake.");
    const since = new Date(Date.now() - 86_400_000);
    const mine = await this.prisma.business.findUnique({ where: { ownerId: user.id }, select: { plan: true } });
    const perDay = mine?.plan === PlanTier.PAID ? REQUESTS_PER_DAY.PAID : REQUESTS_PER_DAY.FREE;
    // Every row counts, closed or deleted ones too (RQ 6.2).
    const today = await this.prisma.consumerRequest.count({ where: { userId: user.id, createdAt: { gte: since } } });
    if (today >= perDay) throw new ConflictException(`You've reached today's limit of ${perDay} requests. Try again tomorrow.${perDay === REQUESTS_PER_DAY.FREE ? ` Paid Plan allows up to ${REQUESTS_PER_DAY.PAID} a day.` : ""}`);
    const { photos, cityIds, categoryIds, countryCode, scope, radiusKm } = await this.prepare(user.id, dto);

    const row = await this.prisma.consumerRequest.create({
      data: {
        userId: user.id, title: dto.title, description: dto.description,
        categoryId: categoryIds[0] ?? null, cityId: cityIds[0] ?? null, categoryIds, cityIds,
        countryCode, scope, radiusKm, budget: dto.budget ?? null,
        expiresAt: new Date(Date.now() + REQUEST_LIFETIME_MS),
        photos,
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

  /**
   * Edit my own open request. Matching is re-run: businesses already matched keep their lead (and are told it was edited by the "Edited" marker),
   * new fits are notified once, and leads that no longer fit are dropped only when the business never responded. An edit is not a new daily post.
   */
  async update(user: Principal, id: string, dto: CreateRequestDto) {
    const row = await this.prisma.consumerRequest.findUnique({ where: { id }, select: { userId: true, status: true, expiresAt: true } });
    if (!row || row.userId !== user.id) throw new NotFoundException("Request not found.");
    if (row.status !== ConsumerRequestStatus.OPEN || (row.expiresAt && row.expiresAt <= new Date()))
      throw new ConflictException("Only an open request can be edited. Post it again to start a new one.");
    const { photos, cityIds, categoryIds, countryCode, scope, radiusKm } = await this.prepare(user.id, dto, id);
    const updated = await this.prisma.consumerRequest.update({
      where: { id },
      data: { title: dto.title, description: dto.description, categoryId: categoryIds[0] ?? null, cityId: cityIds[0] ?? null, categoryIds, cityIds, countryCode, scope, radiusKm, budget: dto.budget ?? null, photos, editedAt: new Date() },
      select,
    });
    try {
      const found = await findMatches(this.prisma, { userId: user.id, scope, categoryIds, cityIds, countryCode, radiusKm });
      const keep = new Set(found.map((f) => f.id));
      const existing = (await this.prisma.requestMatch.findMany({ where: { requestId: id }, select: { businessId: true, threadId: true, respondedAt: true } })) ?? [];
      const drop = existing.filter((m) => !keep.has(m.businessId) && !m.threadId && !m.respondedAt).map((m) => m.businessId);
      if (drop.length) await this.prisma.requestMatch.deleteMany({ where: { requestId: id, businessId: { in: drop } } });
      const matched = await this.match({ id, userId: user.id, title: updated.title, scope, categoryIds, cityIds, countryCode, radiusKm });
      return { ...updated, matchedCount: matched, matchedAt: new Date() };
    } catch (e) {
      this.log.error(`Re-matching edited request ${id} failed: ${(e as Error).message}`);
      return updated;
    }
  }

  /** Finds the businesses a request fits, records them, and tells their owners. Returns how many were matched. */
  async match(req: MatchableRequest & { id: string; title: string }): Promise<number> {
    const found = await findMatches(this.prisma, req);
    // Only businesses not already matched are new: they alone are notified, so a re-run never repeats a notice.
    const before = new Set(((await this.prisma.requestMatch.findMany({ where: { requestId: req.id }, select: { businessId: true } })) ?? []).map((m) => m.businessId));
    const fresh = found.filter((f) => !before.has(f.id));
    if (fresh.length) await this.prisma.requestMatch.createMany({ data: fresh.map((f) => ({ requestId: req.id, businessId: f.id, distanceKm: f.distanceKm, wider: f.wider })), skipDuplicates: true });
    const total = before.size + fresh.length;
    await this.prisma.consumerRequest.update({ where: { id: req.id }, data: { matchedCount: total, matchedAt: new Date() } });
    await Promise.all(fresh.map((f) => this.notifyBusiness(f.id, f.ownerId, req.userId, req.title, f.wider)));
    return total;
  }

  /** Tells the owner and every manager or staff member (never the poster) that a request reached their business. */
  private async notifyBusiness(businessId: string, ownerId: string, posterId: string, title: string, wider: boolean) {
    try {
      const members = (await this.prisma.businessMember.findMany({ where: { businessId }, select: { userId: true } })) ?? [];
      const ids = [...new Set([ownerId, ...members.map((m) => m.userId)])].filter((id) => id !== posterId);
      await Promise.all(
        ids.map((id) =>
          this.notifications
            .notify(id, { category: "BUSINESS", title: wider ? "New customer request (wider match)" : "New customer request", body: `A customer is looking for: ${title}`, href: "/account/business/requests" })
            .catch(() => undefined),
        ),
      );
    } catch {
      /* a failed notice never fails the matching */
    }
  }

  async mine(user: Principal, query: PaginationQueryDto) {
    const where = { userId: user.id };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.consumerRequest.findMany({ where, orderBy: { createdAt: "desc" }, select, ...pageArgs(query) }),
      this.prisma.consumerRequest.count({ where }),
    ]);
    // "Sent to N businesses" and "N responded" are counted from the lead rows now, so they never drift from the stored counters.
    const ids = rows.map((r) => r.id);
    const leads = ids.length ? ((await this.prisma.requestMatch.findMany({ where: { requestId: { in: ids } }, select: { requestId: true, respondedAt: true, threadId: true } })) ?? []) : [];
    const live = new Map<string, { sent: number; responded: number }>();
    for (const l of leads) {
      const c = live.get(l.requestId) ?? { sent: 0, responded: 0 };
      c.sent += 1;
      if (l.respondedAt || l.threadId) c.responded += 1;
      live.set(l.requestId, c);
    }
    const items = rows.map((r) => {
      const c = live.get(r.id);
      return c ? { ...r, matchedCount: c.sent, responseCount: c.responded } : r;
    });
    return paginated(items, total, query);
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

  /** Open requests posted in the last 7 days that fit this business but were never delivered to it (it went Live later, or changed city or category). At most once every 2 minutes per business. */
  private readonly backfilled = new Map<string, number>();
  async backfill(businessId: string): Promise<number> {
    const last = this.backfilled.get(businessId) ?? 0;
    if (Date.now() - last < 120_000) return 0;
    this.backfilled.set(businessId, Date.now());
    try {
      const b = await this.prisma.business.findUnique({
        where: { id: businessId },
        select: { id: true, ownerId: true, status: true, categoryId: true, serviceArea: true, location: { select: { countryCode: true, cityId: true, cityName: true, latitude: true, longitude: true } } },
      });
      if (!b || b.status !== BusinessStatus.LIVE) return 0;
      const delivered = ((await this.prisma.requestMatch.findMany({ where: { businessId }, select: { requestId: true } })) ?? []).map((m) => m.requestId);
      const open = await this.prisma.consumerRequest.findMany({
        where: { status: ConsumerRequestStatus.OPEN, expiresAt: { gt: new Date() }, ...(delivered.length ? { id: { notIn: delivered } } : {}) },
        take: 300,
        orderBy: { createdAt: "desc" },
        select: { id: true, userId: true, scope: true, categoryIds: true, cityIds: true, countryCode: true, radiusKm: true, matchedCount: true, categoryId: true, cityId: true },
      });
      const fits = await requestsFittingBusiness(
        this.prisma,
        b,
        open.map((r) => ({ ...r, categoryIds: r.categoryIds.length ? r.categoryIds : r.categoryId ? [r.categoryId] : [], cityIds: r.cityIds.length ? r.cityIds : r.cityId ? [r.cityId] : [] })),
      );
      if (!fits.length) return 0;
      await this.prisma.requestMatch.createMany({ data: fits.map((f) => ({ requestId: f.requestId, businessId, distanceKm: f.distanceKm, wider: f.wider })), skipDuplicates: true });
      for (const f of fits) await this.prisma.consumerRequest.update({ where: { id: f.requestId }, data: { matchedCount: { increment: 1 }, matchedAt: new Date() } });
      return fits.length;
    } catch (e) {
      this.log.warn(`Backfilling leads for ${businessId} failed: ${(e as Error).message}`);
      return 0;
    }
  }

  private async planOf(businessId: string): Promise<{ status: BusinessStatus; paid: boolean } | null> {
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { status: true, plan: true } });
    return b ? { status: b.status, paid: b.plan === PlanTier.PAID } : null;
  }

  /**
   * Requests delivered to a business, by tab. Any member may read it. The poster is never named.
   * BL 6.4: a Free business gets the summary only (no description, no photo links, just how many photos); Paid reads in full.
   */
  async feed(user: Principal, query: FeedQueryDto) {
    const businessId = await this.leadBusiness(user, query.businessId);
    const business = await this.planOf(businessId);
    if (!business || business.status !== BusinessStatus.LIVE) return paginated([], 0, query);

    const tab = query.tab ?? "NEW";
    if (tab === "SENT") return paginated([], 0, query);
    if (tab === "NEW" && (query.page ?? 1) === 1) await this.backfill(businessId);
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
      this.prisma.requestMatch.findMany({ where: full, orderBy: { createdAt: "desc" }, select: { state: true, threadId: true, wider: true, seenAt: true, request: { select } }, ...pageArgs(query) }),
      this.prisma.requestMatch.count({ where: full }),
    ]);
    return paginated(
      rows.map((m) => {
        const { photos, description, ...rest } = m.request;
        const base = { ...rest, matchState: m.state, threadId: m.threadId, wider: m.wider, unseen: !m.seenAt, paid: business.paid, photoCount: photos.length };
        return business.paid ? { ...base, description, photos } : { ...base, description: "", photos: [] as string[], detailsLocked: true };
      }),
      total,
      query,
    );
  }

  /** How many matched requests the business has not looked at yet (the sidebar badge). */
  async unread(user: Principal, businessId?: string) {
    const id = await this.leadBusiness(user, businessId);
    const business = await this.planOf(id);
    if (!business || business.status !== BusinessStatus.LIVE) return { count: 0 };
    await this.backfill(id);
    const now = new Date();
    return { count: await this.prisma.requestMatch.count({ where: { businessId: id, state: "NEW", seenAt: null, request: { status: ConsumerRequestStatus.OPEN, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } } }) };
  }

  /** The business opened its list: everything delivered so far counts as seen. */
  async markSeen(user: Principal, businessId?: string) {
    const id = await this.leadBusiness(user, businessId);
    const res = await this.prisma.requestMatch.updateMany({ where: { businessId: id, seenAt: null }, data: { seenAt: new Date() } });
    return { seen: res.count };
  }

  /** A business answers a request: a chat with the poster opens and the first message is sent. */
  async respond(user: Principal, id: string, dto: RespondRequestDto) {
    const businessId = await this.leadBusiness(user, dto.businessId);
    // BL 6.4: only a Paid listing replies to customer requests.
    const plan = await this.planOf(businessId);
    if (!plan?.paid) throw new ForbiddenException(UPGRADE_MESSAGE);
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
      await tx.requestMatch.update({ where: { id: match.id }, data: { state: "RESPONDED", threadId: thread.id, respondedAt: new Date(), seenAt: new Date() } });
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
