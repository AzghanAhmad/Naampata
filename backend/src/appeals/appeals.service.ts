import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import { AppealStatus, Prisma, ReportTargetType } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { APPEAL_DECISION_REASONS } from "../reports/report-reasons";
import { isRemoved, requireTarget, restoreTarget } from "../reports/report-targets";
import { SettingsService } from "../settings/settings.service";
import { assertAppealTransition } from "./appeal-transitions";
import { AppealDecisionDto, CreateAppealDto, ListAppealsQueryDto, UpdateAppealDto } from "./dto/appeals.dto";

export interface OriginalDecision {
  deciderId: string | null;
  decidedAt: Date;
  reason: string | null;
  reportId: string | null;
}

const DAY_MS = 86_400_000;

@Injectable()
export class AppealsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  /** The latest removal decision on a target: from a report action, or else from the audit log. */
  async findOriginalDecision(type: ReportTargetType, id: string): Promise<OriginalDecision | null> {
    const act = await this.prisma.reportAction.findFirst({
      where: { action: { in: ["REMOVE", "RECORD_VIOLATION"] }, report: { targetType: type, targetId: id } },
      orderBy: { createdAt: "desc" },
      select: { adminId: true, createdAt: true, reason: true, reportId: true },
    });
    if (act) return { deciderId: act.adminId, decidedAt: act.createdAt, reason: act.reason, reportId: act.reportId };
    const log = await this.prisma.auditLog.findFirst({
      where: { resourceType: { equals: type, mode: "insensitive" }, resourceId: id, actorType: "ADMIN" },
      orderBy: { createdAt: "desc" },
      select: { actorId: true, createdAt: true, reason: true },
    });
    return log ? { deciderId: log.actorId, decidedAt: log.createdAt, reason: log.reason, reportId: null } : null;
  }

  async create(user: Principal, dto: CreateAppealDto) {
    const target = await requireTarget(this.prisma, dto.targetType, dto.targetId).catch(() => {
      throw new NotFoundException("Nothing to appeal here.");
    });
    if (target.ownerId !== user.id) throw new NotFoundException("Nothing to appeal here.");
    if (!isRemoved(target.type, target.status)) throw new ConflictException("This item has not been removed, so there is nothing to appeal.");
    const original = await this.findOriginalDecision(dto.targetType, dto.targetId);
    if (!original) throw new ConflictException("There is no moderation decision on this item to appeal.");

    const existing = await this.prisma.appeal.findFirst({ where: { appellantId: user.id, targetType: dto.targetType, targetId: dto.targetId }, select: { id: true } });
    if (existing) throw new ConflictException("You have already appealed this decision.");
    const perDay = await this.settings.get<number>("APPEALS_PER_DAY", 5);
    if ((await this.prisma.appeal.count({ where: { appellantId: user.id, createdAt: { gte: new Date(Date.now() - DAY_MS) } } })) >= perDay) {
      throw new HttpException(`You can send ${perDay} appeals a day. Try again tomorrow.`, HttpStatus.TOO_MANY_REQUESTS);
    }

    return this.prisma.appeal.create({
      data: {
        appellantId: user.id,
        reportId: original.reportId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        text: dto.text.trim(),
        originalDeciderId: original.deciderId,
        evidence: dto.evidenceUrls?.length ? { create: dto.evidenceUrls.map((url) => ({ url })) } : undefined,
      },
      include: { evidence: { select: { id: true, url: true } } },
      omit: { originalDeciderId: true },
    });
  }

  async mine(user: Principal, query: ListAppealsQueryDto) {
    const where: Prisma.AppealWhereInput = { appellantId: user.id, status: query.status, targetType: query.targetType };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.appeal.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { evidence: { select: { id: true, url: true } } },
        omit: { originalDeciderId: true, decidedById: true, decisionNote: true },
        ...pageArgs(query),
      }),
      this.prisma.appeal.count({ where }),
    ]);
    return paginated(rows, total, query);
  }

  async get(id: string, principal: Principal) {
    const appeal = await this.prisma.appeal.findUnique({
      where: { id },
      include: {
        evidence: { select: { id: true, url: true, note: true } },
        actions: { orderBy: { createdAt: "asc" }, include: { admin: { select: { id: true, name: true } } } },
        appellant: { select: { id: true, displayName: true } },
      },
    });
    if (!appeal) throw new NotFoundException("Appeal not found.");

    if (principal.type === "USER") {
      if (appeal.appellantId !== principal.id) throw new NotFoundException("Appeal not found.");
      const { appellantId, reportId, targetType, targetId, text, status, decisionReason, decidedAt, createdAt, updatedAt, evidence } = appeal;
      return { id: appeal.id, appellantId, reportId, targetType, targetId, text, status, decisionReason, decidedAt, createdAt, updatedAt, evidence };
    }
    if (!principal.permissions.includes("appeal.read")) throw new ForbiddenException("You do not have permission to do this.");

    const visible = appeal.originalDeciderId !== principal.id;
    const original = visible ? await this.findOriginalDecision(appeal.targetType, appeal.targetId) : null;
    const target = await requireTarget(this.prisma, appeal.targetType, appeal.targetId).catch(() => null);
    return {
      ...appeal,
      daysWaiting: this.daysWaiting(appeal),
      originalReasonVisible: visible,
      originalReason: visible ? (original?.reason ?? null) : null,
      target: target ? { type: target.type, id: target.id, status: target.status, label: target.label } : null,
    };
  }

  private daysWaiting(a: { status: AppealStatus; createdAt: Date; decidedAt: Date | null }) {
    const end = a.decidedAt ?? new Date();
    return Math.max(0, Math.floor((end.getTime() - a.createdAt.getTime()) / DAY_MS));
  }

  /** Admin queue, oldest first. The original reason is hidden on appeals against the viewer's own decision (AP 3.3). */
  async list(admin: Principal, query: ListAppealsQueryDto) {
    const where: Prisma.AppealWhereInput = { status: query.status, targetType: query.targetType };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.appeal.findMany({
        where,
        orderBy: orderByOf(query, ["createdAt", "status"] as const, "createdAt"),
        include: { appellant: { select: { id: true, displayName: true } }, _count: { select: { evidence: true } } },
        ...pageArgs(query),
      }),
      this.prisma.appeal.count({ where }),
    ]);
    const reportIds = rows.map((r) => r.reportId).filter((x): x is string => !!x);
    const ids = rows.map((r) => r.id);
    const [reportActions, assigns] = await Promise.all([
      reportIds.length
        ? this.prisma.reportAction.findMany({ where: { reportId: { in: reportIds }, action: { in: ["REMOVE", "RECORD_VIOLATION"] } }, orderBy: { createdAt: "desc" }, select: { reportId: true, reason: true } })
        : Promise.resolve([]),
      ids.length
        ? this.prisma.appealAction.findMany({ where: { appealId: { in: ids }, action: "ASSIGN" }, orderBy: { createdAt: "desc" }, select: { appealId: true, admin: { select: { id: true, name: true } } } })
        : Promise.resolve([]),
    ]);
    const reasonByReport = new Map<string, string>();
    for (const a of reportActions) if (!reasonByReport.has(a.reportId)) reasonByReport.set(a.reportId, a.reason);
    const assignee = new Map<string, { id: string; name: string }>();
    for (const a of assigns) if (!assignee.has(a.appealId)) assignee.set(a.appealId, a.admin);

    const data = rows.map(({ originalDeciderId, _count, ...a }) => {
      const visible = originalDeciderId !== admin.id;
      return {
        ...a,
        evidenceCount: _count.evidence,
        daysWaiting: this.daysWaiting(a),
        assignedTo: assignee.get(a.id) ?? null,
        originalReasonVisible: visible,
        originalReason: visible && a.reportId ? (reasonByReport.get(a.reportId) ?? null) : null,
      };
    });
    return paginated(data, total, query);
  }

  /** Assign to me and / or start the review. */
  async update(admin: Principal, id: string, dto: UpdateAppealDto, client?: ClientInfoValue) {
    if (!dto.assignToMe && !dto.startReview) throw new BadRequestException("Nothing to change.");
    const appeal = await this.prisma.appeal.findUnique({ where: { id } });
    if (!appeal) throw new NotFoundException("Appeal not found.");
    if (dto.startReview) assertAppealTransition(appeal.status, "UNDER_REVIEW");
    else if (appeal.status === "UPHELD" || appeal.status === "OVERTURNED") throw new ConflictException("This appeal is already decided. The decision is final.");

    return this.prisma.$transaction(async (tx) => {
      if (dto.startReview) {
        const res = await tx.appeal.updateMany({ where: { id, status: appeal.status }, data: { status: "UNDER_REVIEW" } });
        if (res.count !== 1) throw new ConflictException("Someone else changed this appeal. Reload it.");
      }
      if (dto.assignToMe) await tx.appealAction.create({ data: { appealId: id, adminId: admin.id, action: "ASSIGN", reason: "Assigned to self" } });
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: "ADMIN",
        roleUsed: admin.roles[0] ?? null,
        action: dto.startReview ? "APPEAL_REVIEW_STARTED" : "APPEAL_ASSIGNED",
        resourceType: "APPEAL",
        resourceId: id,
        oldValue: { status: appeal.status },
        newValue: { status: dto.startReview ? "UNDER_REVIEW" : appeal.status },
        ipAddress: client?.ipAddress,
        userAgent: client?.userAgent,
      });
      return tx.appeal.findUniqueOrThrow({ where: { id }, omit: { originalDeciderId: true } });
    });
  }

  /** Only one other moderator can decide when the viewer made the original decision; a sole moderator waits for the cooling period. */
  private async assertMayDecide(admin: Principal, originalDeciderId: string | null, original: OriginalDecision | null, note?: string) {
    if (!originalDeciderId || originalDeciderId !== admin.id) return;
    const holders = await this.prisma.adminUser.count({
      where: { status: "ACTIVE", roles: { some: { role: { retiredAt: null, permissions: { some: { permission: { key: "appeal.review" } } } } } } },
    });
    if (holders > 1) throw new ForbiddenException("The person who made the original decision cannot decide this appeal.");
    const hours = await this.settings.get<number>("SELF_APPEAL_COOLING_HOURS", 24);
    const decidedAt = original?.decidedAt ?? new Date();
    const waited = (Date.now() - decidedAt.getTime()) / 3_600_000;
    if (waited < hours) throw new ForbiddenException(`You made the original decision and are the only moderator. This appeal can be decided ${hours} hours after that decision.`);
    if (!note?.trim()) throw new BadRequestException("When you decide an appeal against your own decision, write a one-line reason in the note.");
  }

  async decide(admin: Principal, id: string, dto: AppealDecisionDto, client?: ClientInfoValue) {
    if (!(APPEAL_DECISION_REASONS as readonly string[]).includes(dto.reason)) throw new BadRequestException("Pick a reason from the appeal decision list.");
    const appeal = await this.prisma.appeal.findUnique({ where: { id } });
    if (!appeal) throw new NotFoundException("Appeal not found.");
    const to: AppealStatus = dto.decision === "UPHOLD" ? "UPHELD" : "OVERTURNED";
    // A new appeal passes through Under review: opening and deciding it is one step.
    let from = appeal.status;
    if (from === "SUBMITTED") {
      assertAppealTransition("SUBMITTED", "UNDER_REVIEW");
      from = "UNDER_REVIEW";
    }
    assertAppealTransition(from, to);

    const original = appeal.originalDeciderId ? await this.findOriginalDecision(appeal.targetType, appeal.targetId) : null;
    await this.assertMayDecide(admin, appeal.originalDeciderId, original, dto.note);

    await this.prisma.$transaction(async (tx) => {
      const res = await tx.appeal.updateMany({
        where: { id, status: appeal.status },
        data: { status: to, decidedById: admin.id, decisionReason: dto.reason, decisionNote: dto.note?.trim() || null, decidedAt: new Date() },
      });
      if (res.count !== 1) throw new ConflictException("This appeal was already decided. The decision is final.");

      let restored = false;
      if (to === "OVERTURNED") {
        const target = await requireTarget(tx, appeal.targetType, appeal.targetId);
        if (isRemoved(target.type, target.status)) {
          await restoreTarget(tx, target);
          restored = true;
        }
      }
      await tx.appealAction.create({ data: { appealId: id, adminId: admin.id, action: dto.decision, reason: dto.reason, note: dto.note?.trim() || null } });
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: "ADMIN",
        roleUsed: admin.roles[0] ?? null,
        action: to === "UPHELD" ? "APPEAL_UPHELD" : "APPEAL_OVERTURNED",
        resourceType: "APPEAL",
        resourceId: id,
        oldValue: { status: appeal.status },
        newValue: { status: to },
        reason: dto.reason,
        note: dto.note,
        metadata: { targetType: appeal.targetType, targetId: appeal.targetId, restored, soloDecision: appeal.originalDeciderId === admin.id },
        ipAddress: client?.ipAddress,
        userAgent: client?.userAgent,
      });
    });

    void this.notifications
      .notify(appeal.appellantId, {
        category: "APPEALS",
        title: to === "OVERTURNED" ? "Your appeal was successful" : "Your appeal was decided",
        body: to === "OVERTURNED" ? "The decision was overturned and your item is back." : `The original decision stands. Reason: ${dto.reason}. This decision is final.`,
        href: `/appeals/${id}`,
      })
      .catch(() => undefined);
    return { id, status: to };
  }
}
