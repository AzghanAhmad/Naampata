import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AlertSeverity, Prisma } from "@prisma/client";
import { adminActor } from "../admin/admin-helpers";
import { AuditService } from "../audit/audit.service";
import type { AppConfig } from "../config/configuration";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { ALERT_DEDUPE_WINDOW_MS, ALERT_EVALUATE_INTERVAL_MS, ALERT_TYPES } from "./alerts.constants";
import { ListAlertsQueryDto, UpdateAlertRuleDto } from "./dto/alerts.dto";

export interface RaiseAlertInput {
  type: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  href?: string;
  ruleKey?: string;
}

@Injectable()
export class AlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AlertsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  onModuleInit() {
    if (this.config.get("nodeEnv", { infer: true }) === "test") return;
    this.timer = setInterval(() => void this.evaluateRules(), ALERT_EVALUATE_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Raises an alert. An OPEN alert with the same type and title in the last hour is reused, not duplicated. Never throws. */
  async raise(input: RaiseAlertInput) {
    try {
      let ruleId: string | undefined;
      if (input.ruleKey) {
        const rule = await this.prisma.alertRule.findUnique({ where: { key: input.ruleKey } });
        if (rule && !rule.enabled) return null;
        ruleId = rule?.id;
      }
      const since = new Date(Date.now() - ALERT_DEDUPE_WINDOW_MS);
      const existing = await this.prisma.alert.findFirst({ where: { type: input.type, title: input.title, status: "OPEN", createdAt: { gte: since } } });
      if (existing) return existing;
      return await this.prisma.alert.create({
        data: { ruleId, type: input.type, severity: input.severity, title: input.title, description: input.description, href: input.href ?? null },
      });
    } catch (e) {
      this.logger.error(`Raising alert "${input.title}" failed: ${(e as Error).message}`);
      return null;
    }
  }

  async list(query: ListAlertsQueryDto) {
    const where: Prisma.AlertWhereInput = { status: query.status, severity: query.severity };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.alert.findMany({
        where,
        orderBy: orderByOf({ sortBy: query.sortBy, sortOrder: query.sortOrder }, ["createdAt", "severity", "status"] as const, "createdAt"),
        ...pageArgs(query),
        include: { acknowledgedBy: { select: { id: true, name: true } } },
      }),
      this.prisma.alert.count({ where }),
    ]);
    return paginated(rows, total, query);
  }

  async acknowledge(principal: Principal, id: string, client?: ClientInfoValue) {
    const alert = await this.prisma.alert.findUnique({ where: { id } });
    if (!alert) throw new NotFoundException("Alert not found.");
    if (alert.status === "ACKNOWLEDGED") return alert;
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.alert.update({ where: { id }, data: { status: "ACKNOWLEDGED", acknowledgedById: principal.id, acknowledgedAt: new Date() } });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ALERT_ACKNOWLEDGED",
        resourceType: "Alert",
        resourceId: id,
        oldValue: { status: alert.status },
        newValue: { status: "ACKNOWLEDGED", title: alert.title },
      });
      return updated;
    });
  }

  listRules() {
    return this.prisma.alertRule.findMany({ orderBy: { name: "asc" } });
  }

  async updateRule(principal: Principal, id: string, dto: UpdateAlertRuleDto, client?: ClientInfoValue) {
    const rule = await this.prisma.alertRule.findUnique({ where: { id } });
    if (!rule) throw new NotFoundException("Alert rule not found.");
    if (dto.threshold && Object.values(dto.threshold).some((v) => typeof v !== "number" || !Number.isFinite(v) || v < 0)) {
      throw new BadRequestException("Every threshold value must be a number of zero or more.");
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.alertRule.update({ where: { id }, data: { threshold: dto.threshold, enabled: dto.enabled, severity: dto.severity } });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ALERT_RULE_UPDATED",
        resourceType: "AlertRule",
        resourceId: id,
        oldValue: { threshold: rule.threshold, enabled: rule.enabled, severity: rule.severity },
        newValue: { threshold: updated.threshold, enabled: updated.enabled, severity: updated.severity },
      });
      return updated;
    });
  }

  /** Checks the rules that can be answered from the database. Safe to call at any time. */
  async evaluateRules(): Promise<void> {
    try {
      const rules = await this.prisma.alertRule.findMany({ where: { enabled: true } });
      for (const rule of rules) {
        const t = (rule.threshold ?? {}) as Record<string, number>;
        if (rule.key === ALERT_TYPES.QUEUE_OVER_LIMIT) await this.checkQueue(rule.severity, t.items ?? 30);
        else if (rule.key === ALERT_TYPES.ADMIN_LOCKOUT) await this.checkLockouts(rule.severity, t.count ?? 1);
        else if (rule.key === ALERT_TYPES.ADMIN_REMOVALS) await this.checkRemovals(rule.severity, t.removals ?? 20, t.hours ?? 24);
      }
    } catch (e) {
      this.logger.error(`Evaluating alert rules failed: ${(e as Error).message}`);
    }
  }

  private async checkQueue(severity: AlertSeverity, limit: number) {
    const [reviews, reports] = await Promise.all([this.prisma.review.count({ where: { status: "CHECKING" } }), this.prisma.report.count({ where: { status: "OPEN" } })]);
    const size = reviews + reports;
    if (size <= limit) return;
    await this.raise({
      type: ALERT_TYPES.QUEUE_OVER_LIMIT,
      severity,
      title: `Review queue is over ${limit} items`,
      description: `${size} items are waiting (${reviews} reviews, ${reports} reports).`,
      href: "/queues",
      ruleKey: ALERT_TYPES.QUEUE_OVER_LIMIT,
    });
  }

  private async checkLockouts(severity: AlertSeverity, count: number) {
    const locked = await this.prisma.adminUser.findMany({ where: { lockedUntil: { gt: new Date() } }, select: { id: true, name: true } });
    if (locked.length < count) return;
    await this.raise({
      type: ALERT_TYPES.ADMIN_LOCKOUT,
      severity,
      title: "Admin account locked out",
      description: `Locked now: ${locked.map((a) => a.name).join(", ")}.`,
      href: "/admin-people",
      ruleKey: ALERT_TYPES.ADMIN_LOCKOUT,
    });
  }

  private async checkRemovals(severity: AlertSeverity, removals: number, hours: number) {
    const since = new Date(Date.now() - hours * 3_600_000);
    const groups = await this.prisma.auditLog.groupBy({
      by: ["actorId"],
      where: { actorType: "ADMIN", actorId: { not: null }, action: { endsWith: "_REMOVED" }, resourceType: { not: "AdminUser" }, createdAt: { gte: since } },
      _count: { _all: true },
    });
    for (const g of groups) {
      if (g._count._all < removals) continue;
      const admin = g.actorId ? await this.prisma.adminUser.findUnique({ where: { id: g.actorId }, select: { name: true } }) : null;
      await this.raise({
        type: ALERT_TYPES.ADMIN_REMOVALS,
        severity,
        title: `${admin?.name ?? "An admin"} made ${removals} or more removals in ${hours} hours`,
        description: `${g._count._all} removals by ${admin?.name ?? g.actorId} in the last ${hours} hours.`,
        href: `/audit?actorId=${g.actorId}`,
        ruleKey: ALERT_TYPES.ADMIN_REMOVALS,
      });
    }
  }
}
