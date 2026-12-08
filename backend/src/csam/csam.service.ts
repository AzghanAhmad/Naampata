import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { CsamSource, CsamStatus, ListingStatus, ReportTargetType } from "@prisma/client";
import { adminActor } from "../admin/admin-helpers";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";

export const CSAM_CONFIRM_REASONS = ["Image shows child sexual abuse material", "Matches a known hash"] as const;
export const CSAM_CLEAR_REASONS = ["Not CSAM: false match", "Not CSAM: adult content or other", "Duplicate case"] as const;

/**
 * The CSAM queue (AP 4.16). Cases come from a scanner (none exists yet: source SCAN is ready for it) or from a user
 * report with reason CHILD_SAFETY. The image is never stored here or returned in a list: the reviewer asks for it
 * one case at a time and every such request, and every list opening, writes an audit row.
 */
@Injectable()
export class CsamService {
  private readonly logger = new Logger(CsamService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Ingestion hook for the reports module. Never throws: a failure here must not lose the report itself. */
  async createFromReport(report: { id: string; targetType: ReportTargetType; targetId: string }): Promise<void> {
    try {
      let listingId: string | null = null;
      let businessId: string | null = null;
      let imageUrl: string | null = null;
      if (report.targetType === ReportTargetType.LISTING) {
        const l = await this.prisma.listing.findUnique({ where: { id: report.targetId }, select: { id: true, businessId: true, media: { select: { url: true }, orderBy: { sortOrder: "asc" }, take: 1 } } });
        listingId = l?.id ?? null;
        businessId = l?.businessId ?? null;
        imageUrl = l?.media[0]?.url ?? null;
      } else if (report.targetType === ReportTargetType.BUSINESS) {
        const b = await this.prisma.business.findUnique({ where: { id: report.targetId }, select: { id: true } });
        businessId = b?.id ?? null;
      }
      await this.prisma.csamCase.upsert({
        where: { reportId: report.id },
        update: {},
        create: { source: CsamSource.REPORT, reportId: report.id, listingId, businessId, imageUrl },
      });
    } catch (e) {
      this.logger.error(`Could not open a CSAM case for report ${report.id}: ${(e as Error).message}`);
    }
  }

  async list(admin: Principal, status: CsamStatus | undefined, client?: ClientInfoValue) {
    const rows = await this.prisma.csamCase.findMany({
      where: { status },
      orderBy: { detectedAt: "asc" },
      take: 100,
      select: { id: true, source: true, status: true, listingId: true, businessId: true, detectedAt: true, decidedAt: true, note: true, escalationNote: true, imageUrl: true },
    });
    await this.audit.record({ ...adminActor(admin, client), action: "CSAM_QUEUE_OPENED", resourceType: "CsamCase", metadata: { count: rows.length } });
    // The list never carries the image address, only whether one exists.
    return rows.map(({ imageUrl, ...r }) => ({ ...r, hasImage: !!imageUrl }));
  }

  async openCount() {
    return { open: await this.prisma.csamCase.count({ where: { status: CsamStatus.OPEN } }) };
  }

  /** Click-to-reveal: returns the image address for one case and writes an audit row. */
  async reveal(admin: Principal, id: string, client?: ClientInfoValue) {
    const c = await this.prisma.csamCase.findUnique({ where: { id }, select: { id: true, imageUrl: true } });
    if (!c) throw new NotFoundException("Case not found.");
    await this.audit.record({ ...adminActor(admin, client), action: "CSAM_IMAGE_VIEWED", resourceType: "CsamCase", resourceId: id });
    return { id, url: c.imageUrl };
  }

  async decide(admin: Principal, id: string, decision: "CONFIRM" | "CLEAR", reason: string, escalationNote: string | undefined, client?: ClientInfoValue) {
    const allowed: readonly string[] = decision === "CONFIRM" ? CSAM_CONFIRM_REASONS : CSAM_CLEAR_REASONS;
    if (!allowed.includes(reason)) throw new BadRequestException(`Pick one of: ${allowed.join("; ")}.`);
    if (decision === "CONFIRM" && !escalationNote?.trim()) throw new BadRequestException("Add an escalation note for a confirmed case.");
    const c = await this.prisma.csamCase.findUnique({ where: { id } });
    if (!c) throw new NotFoundException("Case not found.");
    const next = decision === "CONFIRM" ? CsamStatus.CONFIRMED : CsamStatus.CLEARED;
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.csamCase.updateMany({
        where: { id, status: CsamStatus.OPEN },
        data: { status: next, decidedById: admin.id, decidedAt: new Date(), note: reason, escalationNote: escalationNote?.trim() || null },
      });
      if (res.count === 0) throw new ConflictException("This case was already decided.");
      // Confirmed: the post disappears at once. The legal report and any account ban are done by the operator.
      if (decision === "CONFIRM" && c.listingId) await tx.listing.updateMany({ where: { id: c.listingId, status: { not: ListingStatus.DELETED } }, data: { status: ListingStatus.REMOVED, removedReason: "Removed by the safety team" } });
      await this.audit.recordInTx(tx, {
        ...adminActor(admin, client),
        action: decision === "CONFIRM" ? "CSAM_CONFIRMED" : "CSAM_CLEARED",
        resourceType: "CsamCase",
        resourceId: id,
        oldValue: { status: c.status },
        newValue: { status: next },
        reason,
        note: escalationNote?.trim() || null,
      });
    });
    return { id, status: next };
  }
}
