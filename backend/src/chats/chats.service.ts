import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional, ServiceUnavailableException } from "@nestjs/common";
import { BusinessStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { Principal } from "../common/interfaces/principal";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import { pageArgs, paginated } from "../common/utils/pagination";
import { BusinessAccessService } from "../businesses/business-access.service";
import { CatalogDocsService } from "../catalog/catalog-docs.service";

type ThreadRow = Prisma.ChatThreadGetPayload<object>;
type Names = { businesses: Map<string, { name: string; slug: string }>; users: Map<string, string> };

/** `side` is the viewer's side: the customer, or the business (owner, manager or staff). */
function threadView(t: ThreadRow, side: "USER" | "BUSINESS", n: Names) {
  const b = n.businesses.get(t.businessId);
  return {
    id: t.id,
    businessId: t.businessId,
    businessName: b?.name ?? "Business",
    businessSlug: b?.slug ?? null,
    userId: t.userId,
    userName: n.users.get(t.userId) ?? "Customer",
    side,
    lastMessage: t.lastMessage,
    lastMessageAt: t.lastMessageAt,
    unread: side === "USER" ? t.userUnread : t.businessUnread,
  };
}

@Injectable()
export class ChatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
    @Optional() private readonly emergency?: CatalogDocsService,
  ) {}

  /** Start a chat with a business, or add to the one already open (one thread per customer and business). */
  async start(user: Principal, businessId: string, text: string) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true, ownerId: true, status: true } });
    if (!business || business.status !== BusinessStatus.LIVE) throw new NotFoundException("Business not found.");
    const member = await this.prisma.businessMember.findUnique({ where: { businessId_userId: { businessId, userId: user.id } }, select: { id: true } });
    if (business.ownerId === user.id || member) throw new BadRequestException("You cannot chat with your own business.");
    const thread = await this.prisma.chatThread.upsert({
      where: { userId_businessId: { userId: user.id, businessId } },
      create: { userId: user.id, businessId },
      update: {},
      select: { id: true },
    });
    await this.post(thread.id, user.id, false, text);
    const row = await this.prisma.chatThread.findUniqueOrThrow({ where: { id: thread.id } });
    return threadView(row, "USER", await this.names([row]));
  }

  /** Threads where the caller is the customer. */
  async mine(user: Principal, query: PaginationQueryDto) {
    const where = { userId: user.id };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.chatThread.findMany({ where, orderBy: { lastMessageAt: "desc" }, ...pageArgs(query) }),
      this.prisma.chatThread.count({ where }),
    ]);
    const n = await this.names(rows);
    return paginated(rows.map((r) => threadView(r, "USER", n)), total, query);
  }

  /**
   * Business ids the account may read chats for: businesses it owns plus those it is a member of (any role),
   * never deleted ones. Pure so the visibility rule is unit-testable.
   */
  async businessIdsFor(userId: string): Promise<string[]> {
    const rows = await this.prisma.business.findMany({
      where: { status: { not: BusinessStatus.DELETED }, OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /**
   * Threads customers started with the caller's business (any member may read them). Without `businessId` it
   * covers every business the caller owns or belongs to, so a thread is never hidden by picking the wrong one.
   */
  async forBusiness(user: Principal, businessId: string | undefined, query: PaginationQueryDto) {
    let ids: string[];
    if (businessId) {
      await this.access.requireMember(businessId, user.id);
      ids = [businessId];
    } else {
      ids = await this.businessIdsFor(user.id);
      if (user.businessId && !ids.includes(user.businessId)) ids.push(user.businessId);
    }
    if (ids.length === 0) return paginated([], 0, query);
    const where = { businessId: { in: ids } };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.chatThread.findMany({ where, orderBy: { lastMessageAt: "desc" }, ...pageArgs(query) }),
      this.prisma.chatThread.count({ where }),
    ]);
    const n = await this.names(rows);
    return paginated(rows.map((r) => threadView(r, "BUSINESS", n)), total, query);
  }

  private async names(rows: ThreadRow[]): Promise<Names> {
    const [bs, us] = await Promise.all([
      this.prisma.business.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.businessId))] } }, select: { id: true, name: true, slug: true } }),
      this.prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } }, select: { id: true, displayName: true } }),
    ]);
    return { businesses: new Map(bs.map((b) => [b.id, { name: b.name, slug: b.slug }])), users: new Map(us.map((u) => [u.id, u.displayName])) };
  }

  /** Which side the caller is on for this thread; 404 for anyone else. */
  private async sideOf(user: Principal, threadId: string) {
    const t = await this.prisma.chatThread.findUnique({ where: { id: threadId }, select: { id: true, userId: true, businessId: true } });
    if (!t) throw new NotFoundException("Chat not found.");
    if (t.userId === user.id) return "USER" as const;
    try {
      await this.access.requireMember(t.businessId, user.id);
      return "BUSINESS" as const;
    } catch (e) {
      if (e instanceof ForbiddenException || e instanceof NotFoundException) throw new NotFoundException("Chat not found.");
      throw e;
    }
  }

  async messages(user: Principal, threadId: string, query: PaginationQueryDto) {
    const side = await this.sideOf(user, threadId);
    const where = { threadId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.chatMessage.findMany({ where, orderBy: { createdAt: "asc" }, ...pageArgs(query) }),
      this.prisma.chatMessage.count({ where }),
    ]);
    await this.prisma.chatThread.update({ where: { id: threadId }, data: side === "USER" ? { userUnread: 0 } : { businessUnread: 0 } });
    return paginated(
      rows.map((m) => ({ id: m.id, threadId: m.threadId, text: m.body, fromBusiness: m.fromBusiness, fromMe: m.fromBusiness === (side === "BUSINESS"), sentAt: m.createdAt })),
      total,
      query,
    );
  }

  async send(user: Principal, threadId: string, text: string) {
    const side = await this.sideOf(user, threadId);
    return this.post(threadId, user.id, side === "BUSINESS", text);
  }

  private async post(threadId: string, senderId: string, fromBusiness: boolean, text: string) {
    // Emergency switch (AP 11.4): no chat message goes out while chat sending is paused.
    if (await this.emergency?.isPaused("chat")) throw new ServiceUnavailableException("Chat is paused for a moment. Try again soon.");
    const body = text.trim();
    if (!body) throw new BadRequestException("Write a message.");
    const [msg] = await this.prisma.$transaction([
      this.prisma.chatMessage.create({ data: { threadId, senderId, fromBusiness, body } }),
      this.prisma.chatThread.update({
        where: { id: threadId },
        data: { lastMessage: body.slice(0, 200), lastMessageAt: new Date(), ...(fromBusiness ? { userUnread: { increment: 1 } } : { businessUnread: { increment: 1 } }) },
      }),
    ]);
    return { id: msg.id, threadId, text: msg.body, fromBusiness, fromMe: true, sentAt: msg.createdAt };
  }
}
