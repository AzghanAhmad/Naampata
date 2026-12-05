import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { ActorType, BusinessStatus, NotificationCategory, PhoneHideStatus, PhoneReportReason, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { SettingsService } from "../settings/settings.service";
import { sha256 } from "../common/utils/crypto";
import type { Principal } from "../common/interfaces/principal";
import { BusinessAccessService } from "./business-access.service";
import { PHONE_REPORT_DEFAULTS, PHONE_REPORT_THRESHOLD_KEY, PHONE_REPORT_WINDOW_DAYS_KEY, currentNumbers, evaluateReports, type Rule } from "./phone-reports";

export interface ReportInput {
  numberKey: string;
  reason: PhoneReportReason;
  note?: string;
}

/** Number reports: a number is hidden automatically once enough distinct reporters flag it. Reporter identity is never exposed. */
@Injectable()
export class PhoneReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly access: BusinessAccessService,
    @Optional() private readonly settings?: SettingsService,
  ) {}

  /** The rule in force: Platform Settings when set, otherwise the defaults in phone-reports.ts. */
  async rule(): Promise<Rule> {
    const threshold = (await this.settings?.get<number>(PHONE_REPORT_THRESHOLD_KEY, PHONE_REPORT_DEFAULTS.threshold)) ?? PHONE_REPORT_DEFAULTS.threshold;
    const windowDays = (await this.settings?.get<number>(PHONE_REPORT_WINDOW_DAYS_KEY, PHONE_REPORT_DEFAULTS.windowDays)) ?? PHONE_REPORT_DEFAULTS.windowDays;
    return { threshold, windowDays };
  }

  /** Numbers that must not be shown now. Only numbers the listing still carries count, so editing a number clears its old reports' effect. */
  async hiddenNumbers(businessId: string): Promise<Set<string>> {
    const rows = await this.prisma.phoneNumberHide.findMany({ where: { businessId, status: { in: [PhoneHideStatus.HIDDEN_AUTO, PhoneHideStatus.CONFIRMED_HIDDEN] } }, select: { number: true } });
    return new Set(rows.map((r) => r.number));
  }

  async report(businessId: string, user: Principal | undefined, client: { ipAddress?: string; userAgent?: string }, input: ReportInput) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true, ownerId: true, name: true, status: true, contactPhone: true, whatsapp: true, serviceArea: true } });
    if (!business || business.status !== BusinessStatus.LIVE) throw new NotFoundException("Business not found.");
    const userId = user?.type === "USER" ? user.id : undefined;
    if (userId && userId === business.ownerId) throw new ForbiddenException("You cannot report your own number.");
    const target = currentNumbers(business).find((n) => n.key === input.numberKey);
    if (!target) throw new BadRequestException("That number is not on this listing.");

    const reporterKeyHash = userId ? sha256(`user:${userId}`) : sha256(`guest:${client.ipAddress ?? ""}|${client.userAgent ?? ""}`);
    const note = input.note?.trim().slice(0, PHONE_REPORT_DEFAULTS.noteMax) || null;
    const key = { businessId, number: target.number, reporterKeyHash };
    // One reporter counts once per number: a repeat updates the same row (and refreshes its date) instead of adding one.
    await this.prisma.phoneNumberReport.upsert({
      where: { businessId_number_reporterKeyHash: key },
      create: { ...key, reporterId: userId ?? null, reason: input.reason, note },
      update: { reason: input.reason, note, createdAt: new Date() },
    });
    const hidden = await this.evaluate(business, target.number);
    return { ok: true, hidden };
  }

  /** Applies the rule to one number and hides it when the threshold is reached. Returns whether the number is now hidden. */
  async evaluate(business: { id: string; ownerId: string; name: string }, number: string): Promise<boolean> {
    const existing = await this.prisma.phoneNumberHide.findUnique({ where: { businessId_number: { businessId: business.id, number } } });
    if (existing && existing.status !== PhoneHideStatus.RESTORED) return true;
    const reports = await this.prisma.phoneNumberReport.findMany({ where: { businessId: business.id, number }, select: { reporterKeyHash: true, createdAt: true } });
    const { hide } = evaluateReports(reports, await this.rule(), new Date(), existing?.decidedAt);
    if (!hide) return false;
    await this.prisma.phoneNumberHide.upsert({
      where: { businessId_number: { businessId: business.id, number } },
      create: { businessId: business.id, number, status: PhoneHideStatus.HIDDEN_AUTO },
      update: { status: PhoneHideStatus.HIDDEN_AUTO, hiddenAt: new Date(), reason: null },
    });
    await this.audit.record({ actorType: ActorType.SYSTEM, action: "PHONE_NUMBER_AUTO_HIDDEN", resourceType: "Business", resourceId: business.id, newValue: { number }, note: "Hidden after reports" });
    await this.notifyOwner(business, `Your number ${number} was hidden after reports. Contact support if this is a mistake.`, "A number was hidden");
    return true;
  }

  private async notifyOwner(business: { id: string; ownerId: string }, body: string, title: string) {
    try {
      await this.notifications.notify(business.ownerId, { category: NotificationCategory.BUSINESS, title, body, href: "/account/business" });
    } catch {
      // a failed notice never blocks the report or the admin decision
    }
  }

  /** For the owner's dashboard banner: which of the current numbers are hidden. No reporter detail. */
  async hiddenForOwner(businessId: string, user: Principal) {
    const business = await this.access.requireManage(businessId, user.id);
    const hidden = await this.hiddenNumbers(businessId);
    return currentNumbers(business as any).filter((n) => hidden.has(n.number)).map((n) => ({ numberKey: n.key, number: n.number, label: n.label ?? null }));
  }

  // ---- admin -------------------------------------------------------------------------------------------------------

  /** Reported numbers still on their listing, with counts, reasons and status. */
  async adminList() {
    const rule = await this.rule();
    const reports = await this.prisma.phoneNumberReport.findMany({ orderBy: { createdAt: "desc" }, take: 5000, select: { businessId: true, number: true, reason: true, reporterKeyHash: true, createdAt: true } });
    const groups = new Map<string, typeof reports>();
    for (const r of reports) {
      const k = `${r.businessId}|${r.number}`;
      groups.set(k, [...(groups.get(k) ?? []), r]);
    }
    const ids = [...new Set(reports.map((r) => r.businessId))];
    const [businesses, hides] = await Promise.all([
      this.prisma.business.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, slug: true, contactPhone: true, whatsapp: true, serviceArea: true, location: { select: { countryCode: true, cityName: true } } } }),
      this.prisma.phoneNumberHide.findMany({ where: { businessId: { in: ids } } }),
    ]);
    const rows: Record<string, unknown>[] = [];
    for (const [k, list] of groups) {
      const [businessId, number] = k.split("|");
      const b = businesses.find((x) => x.id === businessId);
      if (!b) continue;
      const current = currentNumbers(b).find((n) => n.number === number);
      if (!current) continue; // the owner changed the number: the old reports no longer apply
      const hide = hides.find((h) => h.businessId === businessId && h.number === number);
      const reasons: Record<string, number> = {};
      for (const r of list) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
      const status = hide?.status === PhoneHideStatus.HIDDEN_AUTO ? "HIDDEN_AUTO" : hide?.status === PhoneHideStatus.CONFIRMED_HIDDEN ? "CONFIRMED_HIDDEN" : hide?.status === PhoneHideStatus.RESTORED ? "RESTORED" : "VISIBLE";
      rows.push({
        id: `${businessId}:${number}`,
        businessId,
        businessName: b.name,
        businessPath: `/${(b.location?.countryCode ?? "xx").toLowerCase()}/${(b.location?.cityName ?? "city").toLowerCase().replace(/[^a-z0-9]+/g, "-")}/${b.slug}`,
        number,
        numberKey: current.key,
        reports: new Set(list.map((r) => r.reporterKeyHash)).size,
        recentReports: evaluateReports(list, rule, new Date(), hide?.decidedAt).distinct,
        reasons,
        lastReportAt: list[0].createdAt,
        status,
        decidedAt: hide?.decidedAt ?? null,
        reason: hide?.reason ?? null,
      });
    }
    rows.sort((a, b) => Number(b.recentReports) - Number(a.recentReports));
    return { items: rows, rule };
  }

  /** Restore shows the number again and ignores earlier reports; keep-hidden confirms an automatic hide. Both are audited and the owner is told. */
  async decide(businessId: string, number: string, decision: "RESTORE" | "KEEP_HIDDEN", reason: string, admin: Principal, ip?: string, ua?: string) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true, ownerId: true, name: true } });
    if (!business) throw new NotFoundException("Business not found.");
    const hide = await this.prisma.phoneNumberHide.findUnique({ where: { businessId_number: { businessId, number } } });
    if (decision === "KEEP_HIDDEN" && hide?.status !== PhoneHideStatus.HIDDEN_AUTO) throw new ConflictException("Only a number hidden automatically can be confirmed.");
    if (decision === "RESTORE" && (!hide || hide.status === PhoneHideStatus.RESTORED)) throw new ConflictException("This number is not hidden.");
    const status = decision === "RESTORE" ? PhoneHideStatus.RESTORED : PhoneHideStatus.CONFIRMED_HIDDEN;
    const decidedAt = new Date();
    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.phoneNumberHide.update({ where: { businessId_number: { businessId, number } }, data: { status, decidedById: admin.id, decidedAt, reason } });
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: ActorType.ADMIN,
        action: decision === "RESTORE" ? "PHONE_NUMBER_RESTORED" : "PHONE_NUMBER_HIDE_CONFIRMED",
        resourceType: "Business",
        resourceId: businessId,
        oldValue: { status: hide?.status },
        newValue: { status, number },
        reason,
        ipAddress: ip,
        userAgent: ua,
      });
    });
    await this.notifyOwner(
      business,
      decision === "RESTORE" ? `Your number ${number} is visible again after review.` : `Your number ${number} stays hidden after review. Reason: ${reason}`,
      decision === "RESTORE" ? "Number restored" : "Number stays hidden",
    );
    return { businessId, number, status };
  }
}
