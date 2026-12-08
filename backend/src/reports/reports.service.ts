import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { Prisma, ReportReason, ReportStatus } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreateReportDto, ListReportsQueryDto, ReportActionDto, UpdateReportDto } from "./dto/reports.dto";
import { ACTION_TO_PRISMA, REASONS_BY_ACTION } from "./report-reasons";
import { CsamService } from "../csam/csam.service";
import { ReportContextService } from "./report-context.service";
import { CatalogDocsService } from "../catalog/catalog-docs.service";
import { isRemoved, loadTarget, removeTarget, requireTarget, restoreTarget, TargetInfo } from "./report-targets";
import { assertReportTransition, OPEN_REPORT_STATUSES } from "./report-transitions";

/** Hook for weighting reports by how trustworthy the reporter is. Everyone counts as 1 for now. */
export function reporterWeight(_reporter?: Principal): number {
  return 1;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly catalog?: CatalogDocsService,
    @Optional() private readonly csam?: CsamService,
    @Optional() private readonly context?: ReportContextService,
  ) {}

  /** Anyone may report; a signed-in user may have only one open report per target. */
  async create(reporter: Principal | undefined, dto: CreateReportDto) {
    await requireTarget(this.prisma, dto.targetType, dto.targetId);
    const reporterId = reporter?.type === "USER" ? reporter.id : null;
    if (reporterId) {
      const dup = await this.prisma.report.findFirst({
        where: { reporterId, targetType: dto.targetType, targetId: dto.targetId, status: { in: OPEN_REPORT_STATUSES } },
        select: { id: true },
      });
      if (dup) throw new ConflictException("You already have an open report on this.");
    }
    const report = await this.prisma.report.create({
      data: { reporterId, targetType: dto.targetType, targetId: dto.targetId, reason: dto.reason, note: dto.note?.trim() || null, weight: reporterWeight(reporter) },
      select: { id: true, status: true, createdAt: true },
    });
    // A child-safety report also opens a case in the CSAM queue (AP 4.16).
    if (dto.reason === ReportReason.CHILD_SAFETY) await this.csam?.createFromReport({ id: report.id, targetType: dto.targetType, targetId: dto.targetId });
    return report;
  }

  async list(query: ListReportsQueryDto) {
    const extra = this.context ? await this.context.filterWhere({ threshold: query.threshold, country: query.country }) : undefined;
    const empty = extra === null;
    const where: Prisma.ReportWhereInput = {
      status: query.status,
      targetType: query.targetType,
      targetId: query.targetId,
      reason: query.reason,
      createdAt: query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
      ...(extra ? { AND: [extra] } : {}),
    };
    if (empty) return paginated([], 0, query);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.report.findMany({
        where,
        orderBy: orderByOf(query, ["createdAt", "status", "targetType", "reason"] as const, "createdAt"),
        include: { reporter: { select: { id: true, displayName: true } }, assignedTo: { select: { id: true, name: true } } },
        ...pageArgs(query),
      }),
      this.prisma.report.count({ where }),
    ]);
    // Review Queue card extras: account age, trust score, prior violations, reporter trust, threshold, paid days paused since (AP 4.2).
    const ctx = this.context ? await this.context.forRows(rows.map((r) => ({ id: r.id, reporterId: r.reporterId, targetType: r.targetType, targetId: r.targetId }))) : new Map();
    return paginated(rows.map((r) => ({ ...r, context: ctx.get(r.id) ?? null })), total, query);
  }

  async get(id: string) {
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: {
        reporter: { select: { id: true, displayName: true } },
        assignedTo: { select: { id: true, name: true } },
        decidedBy: { select: { id: true, name: true } },
        actions: { orderBy: { createdAt: "asc" }, include: { admin: { select: { id: true, name: true } } } },
      },
    });
    if (!report) throw new NotFoundException("Report not found.");
    const target = await loadTarget(this.prisma, report.targetType, report.targetId);
    return { ...report, target: target ? { type: target.type, id: target.id, status: target.status, label: target.label, removed: isRemoved(target.type, target.status) } : null };
  }

  /** Assign to me and / or start the review. Decisions need a reason, so they go through `act`. */
  async update(admin: Principal, id: string, dto: UpdateReportDto, client?: ClientInfoValue) {
    if (!dto.assignToMe && !dto.status) throw new BadRequestException("Nothing to change.");
    if (dto.status && dto.status !== ReportStatus.UNDER_REVIEW) throw new BadRequestException("Decide a report with POST /reports/:id/actions; a decision needs a reason.");
    const report = await this.prisma.report.findUnique({ where: { id } });
    if (!report) throw new NotFoundException("Report not found.");
    if (dto.status) assertReportTransition(report.status, dto.status);
    if (dto.assignToMe && (report.status === "RESOLVED" || report.status === "DISMISSED")) throw new ConflictException("This report is already decided.");

    return this.prisma.$transaction(async (tx) => {
      if (dto.status) {
        const res = await tx.report.updateMany({ where: { id, status: report.status }, data: { status: dto.status, assignedToId: report.assignedToId ?? admin.id } });
        if (res.count !== 1) throw new ConflictException("Someone else changed this report. Reload it.");
      }
      if (dto.assignToMe) {
        await tx.report.update({ where: { id }, data: { assignedToId: admin.id } });
        await tx.reportAction.create({ data: { reportId: id, adminId: admin.id, action: "ASSIGN", reason: "Assigned to self" } });
      }
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: "ADMIN",
        roleUsed: admin.roles[0] ?? null,
        action: dto.status ? "REPORT_REVIEW_STARTED" : "REPORT_ASSIGNED",
        resourceType: "REPORT",
        resourceId: id,
        oldValue: { status: report.status, assignedToId: report.assignedToId },
        newValue: { status: dto.status ?? report.status, assignedToId: dto.assignToMe ? admin.id : report.assignedToId },
        ipAddress: client?.ipAddress,
        userAgent: client?.userAgent,
      });
      return tx.report.findUniqueOrThrow({ where: { id } });
    });
  }

  /** Where the report ends up after an action, or null when the status stays as it is (restoring after a decision). */
  private nextStatus(action: ReportActionDto["action"], from: ReportStatus): ReportStatus | null {
    if (action === "RESTORE" && (from === "RESOLVED" || from === "DISMISSED")) return null;
    const to: ReportStatus = action === "CLEAR" ? "DISMISSED" : action === "ESCALATE" ? "ESCALATED" : "RESOLVED";
    // OPEN passes through UNDER_REVIEW: picking up the report and deciding it is one step for the admin.
    let current = from;
    if (current === "OPEN") {
      assertReportTransition("OPEN", "UNDER_REVIEW");
      current = "UNDER_REVIEW";
    }
    assertReportTransition(current, to);
    return to;
  }

  /** One decision on one report: ReportAction row, target change, report status, and audit in a single transaction. */
  async act(admin: Principal, id: string, dto: ReportActionDto, client?: ClientInfoValue) {
    const reasonOk = this.catalog ? await this.catalog.reasonAllowed(dto.action.toLowerCase(), dto.reason, REASONS_BY_ACTION[dto.action]) : REASONS_BY_ACTION[dto.action].includes(dto.reason);
    if (!reasonOk) throw new BadRequestException(`Pick a reason from the ${dto.action.replace("_", " ").toLowerCase()} list.`);
    const report = await this.prisma.report.findUnique({ where: { id } });
    if (!report) throw new NotFoundException("Report not found.");
    const target = await requireTarget(this.prisma, report.targetType, report.targetId);
    const next = this.nextStatus(dto.action, report.status);

    if (dto.action === "REMOVE" && isRemoved(target.type, target.status)) throw new ConflictException("This item is already removed.");
    if (dto.action === "RESTORE" && !isRemoved(target.type, target.status)) throw new ConflictException("This item is not removed, so there is nothing to restore.");

    const outcome = await this.prisma.$transaction(async (tx) => {
      let targetStatus: string | null = target.status;
      if (dto.action === "REMOVE") targetStatus = await removeTarget(tx, target, dto.reason);
      else if (dto.action === "RESTORE") targetStatus = await restoreTarget(tx, target);

      if (next) {
        const decided = next === "RESOLVED" || next === "DISMISSED";
        const res = await tx.report.updateMany({
          where: { id, status: report.status },
          data: {
            status: next,
            assignedToId: report.assignedToId ?? admin.id,
            ...(decided ? { decidedById: admin.id, decisionReason: dto.reason, decidedAt: new Date() } : {}),
          },
        });
        if (res.count !== 1) throw new ConflictException("Someone else changed this report. Reload it.");
      }
      await tx.reportAction.create({ data: { reportId: id, adminId: admin.id, action: ACTION_TO_PRISMA[dto.action], reason: dto.reason, note: dto.note?.trim() || null } });
      // A recorded violation or a removal puts one step on the owner's ladder (shown on Account Detail, AP 4.6).
      if (target.ownerId && (dto.action === "RECORD_VIOLATION" || dto.action === "REMOVE")) {
        await tx.violation.create({ data: { userId: target.ownerId, kind: "WARNING", reason: dto.reason, reportId: id, targetType: target.type, targetId: target.id, recordedById: admin.id } });
      }
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: "ADMIN",
        roleUsed: admin.roles[0] ?? null,
        action: `REPORT_${dto.action}`,
        resourceType: "REPORT",
        resourceId: id,
        oldValue: { status: report.status, targetStatus: target.status },
        newValue: { status: next ?? report.status, targetStatus },
        reason: dto.reason,
        note: dto.note,
        metadata: { targetType: target.type, targetId: target.id },
        ipAddress: client?.ipAddress,
        userAgent: client?.userAgent,
      });
      return { status: next ?? report.status, targetStatus };
    });

    // "Escalate to CSAM" opens a case in the CSAM queue (AP 4.4); the same hook the child-safety report reason uses.
    if (dto.action === "ESCALATE") await this.csam?.createFromReport({ id: report.id, targetType: target.type, targetId: target.id });
    this.notifyOwner(target, dto);
    return { id, action: dto.action, reportStatus: outcome.status, targetStatus: outcome.targetStatus };
  }

  private notifyOwner(target: TargetInfo, dto: ReportActionDto) {
    if (!target.ownerId || !["REMOVE", "RESTORE", "RECORD_VIOLATION"].includes(dto.action)) return;
    const what = target.type.toLowerCase();
    const title = dto.action === "REMOVE" ? `Your ${what} was removed` : dto.action === "RESTORE" ? `Your ${what} was restored` : "A rule violation was recorded";
    const body = dto.action === "REMOVE" ? `Reason: ${dto.reason}. You can appeal this decision.` : `Reason: ${dto.reason}.`;
    void this.notifications.notify(target.ownerId, { category: "REPORTS", title, body, href: "/appeals" }).catch(() => undefined);
  }
}
