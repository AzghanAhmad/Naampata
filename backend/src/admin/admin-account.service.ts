import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import type { Principal } from "../common/interfaces/principal";
import { pageArgs, paginated } from "../common/utils/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { adminActor } from "./admin-helpers";
import { planSourceLabel } from "../businesses/plan-switch";
import { ladderPosition } from "./ladder";
import { ageInDays, trustScore } from "./trust-score";

/** Where a violation points: the admin page of the thing it was about. */
function targetHref(type: string | null, id: string | null): string | null {
  if (!type || !id) return null;
  if (type === "BUSINESS") return `/listings/${id}`;
  if (type === "LISTING") return `/items/${id}`;
  if (type === "REVIEW") return `/items/review-${id}`;
  if (type === "USER") return `/accounts/${id}`;
  return null;
}

/**
 * The extra blocks of Account Detail (AP 4.6): trust and ladder, violations, appeals, analytics totals, linked sign-ins,
 * affiliate, plan source, notes, the purchase log, chats and History. Read-only except notes. There is deliberately
 * no method here that changes a plan.
 */
@Injectable()
export class AdminAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async mustFind(id: string) {
    const u = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, createdAt: true, emailVerifiedAt: true, googleLinkedAt: true, appleLinkedAt: true, referredByCode: true, business: { select: { id: true, plan: true, planSource: true, planSourceRef: true } } },
    });
    if (!u) throw new NotFoundException("Account not found.");
    return u;
  }

  async extras(id: string) {
    const u = await this.mustFind(id);
    const businessId = u.business?.id;
    const [violations, appeals, affiliate, logins, requests, reviews, chatsStarted, reportsFiled, reportsReceived, listingViews] = await Promise.all([
      this.prisma.violation.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 100 }),
      this.prisma.appeal.findMany({ where: { appellantId: id }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, status: true, targetType: true, targetId: true, reportId: true, text: true, createdAt: true, decidedAt: true } }),
      this.prisma.affiliate.findUnique({ where: { userId: id }, select: { id: true, code: true, status: true } }),
      this.prisma.loginAttempt.count({ where: { email: u.email, subjectType: "USER", success: true } }),
      this.prisma.consumerRequest.count({ where: { userId: id } }),
      this.prisma.review.count({ where: { authorId: id } }),
      this.prisma.chatThread.count({ where: { userId: id } }),
      this.prisma.report.count({ where: { reporterId: id } }),
      this.prisma.report.count({ where: { targetType: "USER", targetId: id } }),
      businessId ? this.prisma.listingView.count({ where: { listing: { businessId } } }) : Promise.resolve(null),
    ]);
    // One trust formula for the whole panel (trust-score.ts), the same number the Review Queue cards use.
    const score = trustScore({ accountAgeDays: ageInDays(u.createdAt), emailVerified: !!u.emailVerifiedAt, priorViolations: violations.filter((v) => v.kind !== "BAN" || v.confirmedAt).length, keptContributions: reviews });
    const business = u.business;
    return {
      trustScore: score,
      ladder: ladderPosition(violations.length),
      violations: violations.map((v) => ({ id: v.id, kind: v.kind, reason: v.reason, createdAt: v.createdAt, confirmedAt: v.confirmedAt, reportId: v.reportId, targetType: v.targetType, targetId: v.targetId, href: targetHref(v.targetType, v.targetId) })),
      appeals: appeals.map((a) => ({ ...a, href: `/queues/appeals/${a.id}` })),
      analytics: { logins, requestsPosted: requests, reviewsWritten: reviews, chatsStarted, reportsFiled, reportsReceived, listingViews },
      linked: { google: !!u.googleLinkedAt, apple: !!u.appleLinkedAt },
      affiliate: affiliate ? { id: affiliate.id, code: affiliate.code, status: affiliate.status, href: `/affiliates/${affiliate.id}` } : null,
      referredByCode: u.referredByCode ?? null,
      plan: business ? { plan: business.plan, source: business.planSource ?? null, sourceRef: business.planSourceRef ?? null, label: planSourceLabel(business.planSource, business.planSourceRef, business.plan) } : null,
    };
  }

  // ---- admin notes -------------------------------------------------------------------------------------------

  async notes(id: string) {
    await this.mustFind(id);
    return this.prisma.adminNote.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 200 });
  }

  async addNote(me: Principal, id: string, body: string, client?: ClientInfoValue) {
    await this.mustFind(id);
    const author = await this.prisma.adminUser.findUnique({ where: { id: me.id }, select: { name: true } });
    return this.prisma.$transaction(async (tx) => {
      const note = await tx.adminNote.create({ data: { userId: id, authorId: me.id, authorName: author?.name ?? me.email, body } });
      await this.audit.recordInTx(tx, { ...adminActor(me, client), action: "ACCOUNT_NOTE_ADDED", resourceType: "User", resourceId: id, reason: body.slice(0, 200), metadata: { noteId: note.id } });
      return note;
    });
  }

  // ---- purchase log ------------------------------------------------------------------------------------------

  /** NAAMPATA's own record of verified store purchases for the account and its business. Read-only; empty when there are none. */
  async purchases(id: string) {
    const u = await this.mustFind(id);
    return this.prisma.storePurchase.findMany({
      where: { OR: [{ userId: id }, ...(u.business ? [{ businessId: u.business.id }] : [])] },
      orderBy: { purchasedAt: "desc" },
      take: 200,
      select: { id: true, store: true, productId: true, amountMinor: true, currency: true, status: true, purchasedAt: true },
    });
  }

  // ---- chats -------------------------------------------------------------------------------------------------

  /** The account's chat threads (as customer, or as owner of a business). The list shows no message text. */
  async chats(id: string) {
    const u = await this.mustFind(id);
    const threads = await this.prisma.chatThread.findMany({
      where: { OR: [{ userId: id }, ...(u.business ? [{ businessId: u.business.id }] : [])] },
      orderBy: { lastMessageAt: "desc" },
      take: 100,
      select: { id: true, userId: true, businessId: true, lastMessageAt: true, createdAt: true, _count: { select: { messages: true } } },
    });
    const [users, businesses] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: [...new Set(threads.map((t) => t.userId))] } }, select: { id: true, displayName: true } }),
      this.prisma.business.findMany({ where: { id: { in: [...new Set(threads.map((t) => t.businessId))] } }, select: { id: true, name: true } }),
    ]);
    const uName = new Map(users.map((x) => [x.id, x.displayName]));
    const bName = new Map(businesses.map((x) => [x.id, x.name]));
    return threads.map((t) => ({ id: t.id, customer: uName.get(t.userId) ?? "Deleted account", business: bName.get(t.businessId) ?? "Deleted business", messages: t._count.messages, lastMessageAt: t.lastMessageAt, startedAt: t.createdAt }));
  }

  /** Reading a conversation is logged as CHAT_OPENED with the admin's reason. Every open is kept; none collapse. */
  async openChat(me: Principal, id: string, threadId: string, reason: string, client?: ClientInfoValue) {
    const u = await this.mustFind(id);
    const thread = await this.prisma.chatThread.findUnique({ where: { id: threadId } });
    if (!thread || (thread.userId !== id && thread.businessId !== u.business?.id)) throw new NotFoundException("Conversation not found for this account.");
    // Logged first and awaited: no message is returned without its audit row.
    await this.audit.record({ ...adminActor(me, client), action: "CHAT_OPENED", resourceType: "ChatThread", resourceId: threadId, reason, metadata: { accountId: id } });
    const messages = await this.prisma.chatMessage.findMany({ where: { threadId }, orderBy: { createdAt: "asc" }, take: 300, select: { id: true, fromBusiness: true, body: true, createdAt: true } });
    return { id: threadId, messages };
  }

  // ---- history -----------------------------------------------------------------------------------------------

  /** Audit rows about the account and its business, with the admin NAME, the action, the reason and old -> new values. */
  async history(id: string, query: PaginationQueryDto) {
    const u = await this.mustFind(id);
    const where: Prisma.AuditLogWhereInput = {
      OR: [{ resourceType: "User", resourceId: id }, { actorType: "USER", actorId: id }, ...(u.business ? [{ resourceType: "Business", resourceId: u.business.id }] : [])],
    };
    const [rows, total] = await Promise.all([this.prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, ...pageArgs(query) }), this.prisma.auditLog.count({ where })]);
    const labelled = await this.audit.withLabels(rows);
    const items = labelled.map((r) => ({
      id: r.id,
      at: r.createdAt,
      actorType: r.actorType,
      actorName: r.actorType === "SYSTEM" ? "System" : r.actorType === "USER" ? "The account holder" : (r.actorName ?? "An admin"),
      action: r.action,
      resourceLabel: r.resourceLabel,
      reason: r.reason,
      note: r.note,
      oldValue: r.oldValue,
      newValue: r.newValue,
    }));
    return paginated(items, total, query);
  }

  /** For Home: bans waiting for a second admin to confirm. */
  pendingBanConfirmations() {
    return this.prisma.violation.count({ where: { kind: "BAN", confirmedAt: null } });
  }
}
