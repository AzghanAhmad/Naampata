import { BadGatewayException, BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { CampaignAudience, CampaignStatus, MarketingCampaign, Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { pageArgs, paginated } from "../common/utils/pagination";
import type { AppConfig } from "../config/configuration";
import { EmailService } from "../email/email.service";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { CampaignReportQueryDto, CreateCampaignDto, SendCampaignDto, UpdateCampaignDto } from "./dto/marketing.dto";
import { foreignLinks, MARKETING_PAUSED_KEY, NO_RECIPIENTS_MESSAGE, PAUSED_MESSAGE } from "./marketing-rules";
import { signUnsubscribeToken, verifyUnsubscribeToken } from "./unsubscribe-token";

const BATCH_SIZE = 50;

@Injectable()
export class MarketingService {
  private readonly logger = new Logger(MarketingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  // ---------- helpers ----------

  private async find(id: string) {
    const c = await this.prisma.marketingCampaign.findUnique({ where: { id } });
    if (!c) throw new NotFoundException("Campaign not found.");
    return c;
  }

  private validateContent(subject: string, body: string, audience: CampaignAudience, countries: string[]) {
    if (subject.trim().length < 1 || subject.length > 100) throw new BadRequestException("The subject must be 1 to 100 characters.");
    if (body.trim().length < 1 || body.length > 5000) throw new BadRequestException("The text must be 1 to 5000 characters.");
    const bad = foreignLinks(`${subject}\n${body}`);
    if (bad.length) throw new BadRequestException(`Links must start with https://naampata.com. Remove: ${bad.slice(0, 3).join(", ")}`);
    if (audience === CampaignAudience.COUNTRIES && !countries.length) throw new BadRequestException("Choose at least one country.");
  }

  /** Read straight from the database (not the settings cache) so the emergency switch takes effect at once. */
  async isPaused(): Promise<boolean> {
    const row = await this.prisma.platformSetting.findUnique({ where: { key: MARKETING_PAUSED_KEY } });
    return row ? row.value === true : await this.settings.get<boolean>(MARKETING_PAUSED_KEY, false);
  }

  recipientWhere(c: Pick<MarketingCampaign, "audience" | "audienceCountries">): Prisma.UserWhereInput {
    const where: Prisma.UserWhereInput = { marketingOptIn: true, status: "ACTIVE", deletedAt: null };
    if (c.audience === CampaignAudience.COUNTRIES) where.countryCode = { in: c.audienceCountries };
    if (c.audience === CampaignAudience.BUSINESS_OWNERS) where.business = { isNot: null };
    if (c.audience === CampaignAudience.NON_BUSINESS_OWNERS) where.business = { is: null };
    return where;
  }

  /** The automatic, uneditable ending of every news email: unsubscribe line and the privacy link. */
  renderText(body: string, unsubscribeUrl: string): string {
    return `${body.trim()}\n\n--\nYou get this email because you said yes to news from NAAMPATA.\nUnsubscribe: ${unsubscribeUrl}\nPrivacy: https://naampata.com/privacy`;
  }

  private unsubscribeUrl(userId: string) {
    const secret = this.config.get("jwt", { infer: true }).accessSecret;
    const base = this.config.get("frontend", { infer: true }).userUrl;
    return `${base}/unsubscribe?token=${signUnsubscribeToken(secret, userId)}`;
  }

  // ---------- CRUD ----------

  async list(query: CampaignReportQueryDto) {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.marketingCampaign.findMany({ orderBy: { createdAt: "desc" }, ...pageArgs(query), include: { createdBy: { select: { id: true, name: true } } } }),
      this.prisma.marketingCampaign.count(),
    ]);
    return paginated(rows, total, query);
  }

  async get(id: string) {
    const c = await this.prisma.marketingCampaign.findUnique({ where: { id }, include: { createdBy: { select: { id: true, name: true } } } });
    if (!c) throw new NotFoundException("Campaign not found.");
    return c;
  }

  async create(admin: Principal, dto: CreateCampaignDto) {
    const audience = dto.audience ?? CampaignAudience.ALL_OPTED_IN;
    const countries = (dto.audienceCountries ?? []).map((x) => x.toUpperCase());
    this.validateContent(dto.subject, dto.body, audience, countries);
    return this.prisma.marketingCampaign.create({
      data: { subject: dto.subject.trim(), body: dto.body, audience, audienceCountries: countries, createdById: admin.id },
    });
  }

  /** Editing a Tested draft returns it to Draft, so the test has to be sent again. */
  async update(admin: Principal, id: string, dto: UpdateCampaignDto) {
    const c = await this.find(id);
    if (c.status !== CampaignStatus.DRAFT && c.status !== CampaignStatus.TESTED) throw new ConflictException("This email is already sending or sent and cannot be edited.");
    const subject = dto.subject?.trim() ?? c.subject;
    const body = dto.body ?? c.body;
    const audience = dto.audience ?? c.audience;
    const countries = (dto.audienceCountries ?? c.audienceCountries).map((x) => x.toUpperCase());
    this.validateContent(subject, body, audience, countries);
    const res = await this.prisma.marketingCampaign.updateMany({
      where: { id, status: { in: [CampaignStatus.DRAFT, CampaignStatus.TESTED] } },
      data: { subject, body, audience, audienceCountries: countries, status: CampaignStatus.DRAFT, testSentAt: null, lastEditedAt: new Date() },
    });
    if (res.count !== 1) throw new ConflictException("This email changed while you edited it. Reload it.");
    return this.find(id);
  }

  // ---------- test, preview, send ----------

  async test(admin: Principal, id: string) {
    const c = await this.find(id);
    if (c.status !== CampaignStatus.DRAFT && c.status !== CampaignStatus.TESTED) throw new ConflictException("This email is already sending or sent.");
    this.validateContent(c.subject, c.body, c.audience, c.audienceCountries);
    const ok = await this.email.send({ to: admin.email, subject: `[Test] ${c.subject}`, text: this.renderText(c.body, `${this.config.get("frontend", { infer: true }).userUrl}/unsubscribe?token=TEST`) });
    if (!ok) throw new BadGatewayException("The test email could not be sent. Try again.");
    const now = new Date();
    const res = await this.prisma.marketingCampaign.updateMany({
      where: { id, lastEditedAt: c.lastEditedAt, status: { in: [CampaignStatus.DRAFT, CampaignStatus.TESTED] } },
      data: { status: CampaignStatus.TESTED, testSentAt: now },
    });
    if (res.count !== 1) throw new ConflictException("This email was edited while the test was sent. Send a new test.");
    return { id, status: CampaignStatus.TESTED, testSentAt: now, sentTo: admin.email };
  }

  async preview(id: string) {
    const c = await this.find(id);
    const estimatedRecipients = await this.prisma.user.count({ where: this.recipientWhere(c) });
    if (c.status === CampaignStatus.DRAFT || c.status === CampaignStatus.TESTED) await this.prisma.marketingCampaign.update({ where: { id }, data: { estimatedRecipients } });
    return { id, subject: c.subject, estimatedRecipients, text: this.renderText(c.body, `${this.config.get("frontend", { infer: true }).userUrl}/unsubscribe?token=...`) };
  }

  async send(admin: Principal, id: string, dto: SendCampaignDto, client?: ClientInfoValue) {
    const c = await this.find(id);
    if (c.status !== CampaignStatus.TESTED || !c.testSentAt || c.testSentAt < c.lastEditedAt) {
      throw new ConflictException(c.status === CampaignStatus.SENDING || c.status === CampaignStatus.SENT ? "This email is already sending or sent." : "Send a test to yourself first. Editing the email asks for a new test.");
    }
    if (await this.isPaused()) throw new ConflictException(PAUSED_MESSAGE);
    this.validateContent(c.subject, c.body, c.audience, c.audienceCountries);
    const count = await this.prisma.user.count({ where: this.recipientWhere(c) });
    if (count === 0) throw new ConflictException(NO_RECIPIENTS_MESSAGE);
    if (count !== dto.expectedRecipients) throw new ConflictException(`The group changed: it now reaches ${count} people, not ${dto.expectedRecipients}. Check the number and confirm again.`);

    await this.prisma.$transaction(async (tx) => {
      const res = await tx.marketingCampaign.updateMany({ where: { id, status: CampaignStatus.TESTED, lastEditedAt: c.lastEditedAt }, data: { status: CampaignStatus.SENDING, estimatedRecipients: count, reachedCount: 0 } });
      if (res.count !== 1) throw new ConflictException("This email changed or was already sent. Reload it.");
      const entry = {
        actorId: admin.id,
        actorType: "ADMIN" as const,
        roleUsed: admin.roles[0] ?? null,
        action: "MARKETING_EMAIL_SENT",
        resourceType: "MARKETING_CAMPAIGN",
        resourceId: id,
        newValue: { subject: c.subject, audience: c.audience, recipients: count },
        ipAddress: client?.ipAddress,
        userAgent: client?.userAgent,
      };
      await this.audit.recordInTx(tx, entry);
      // Every other Super Admin gets a row of their own, so nobody can send news email unseen (Rulebook 8.12.4).
      const others = await tx.adminUser.findMany({ where: { id: { not: admin.id }, status: "ACTIVE", roles: { some: { role: { key: "SUPER_ADMIN" } } } }, select: { id: true } });
      for (const o of others) await this.audit.recordInTx(tx, { ...entry, action: "MARKETING_EMAIL_SENT_NOTICE", metadata: { noticeFor: o.id } });
    });

    void this.deliver(id).catch((e: Error) => this.logger.error(`Delivery of campaign ${id} failed: ${e.message}`));
    return { id, status: CampaignStatus.SENDING, recipients: count };
  }

  /** Sends in batches, writes one log row per address and stops cleanly when marketing is paused. */
  async deliver(id: string): Promise<{ sent: number; failed: number; stopped: boolean }> {
    const c = await this.find(id);
    const where = this.recipientWhere(c);
    let cursor: string | undefined;
    let sent = 0;
    let failed = 0;
    let stopped = false;
    try {
      for (;;) {
        if (await this.isPaused()) {
          stopped = true;
          break;
        }
        const users = await this.prisma.user.findMany({ where, orderBy: { id: "asc" }, take: BATCH_SIZE, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}), select: { id: true, email: true } });
        if (!users.length) break;
        cursor = users[users.length - 1].id;
        await this.prisma.marketingRecipient.createMany({ data: users.map((u) => ({ campaignId: id, userId: u.id })), skipDuplicates: true });
        const results = await Promise.all(users.map(async (u) => ({ u, ok: await this.email.send({ to: u.email, subject: c.subject, text: this.renderText(c.body, this.unsubscribeUrl(u.id)) }) })));
        const okIds = results.filter((r) => r.ok).map((r) => r.u.id);
        const badIds = results.filter((r) => !r.ok).map((r) => r.u.id);
        sent += okIds.length;
        failed += badIds.length;
        await this.prisma.$transaction([
          this.prisma.marketingEmailLog.createMany({
            data: results.map((r) => ({ campaignId: id, userId: r.u.id, email: r.u.email, kind: "NEWS", status: r.ok ? ("SENT" as const) : ("FAILED" as const), error: r.ok ? null : "Send failed" })),
          }),
          this.prisma.marketingRecipient.updateMany({ where: { campaignId: id, userId: { in: okIds } }, data: { status: "SENT", sentAt: new Date() } }),
          this.prisma.marketingRecipient.updateMany({ where: { campaignId: id, userId: { in: badIds } }, data: { status: "FAILED" } }),
          this.prisma.marketingCampaign.update({ where: { id }, data: { reachedCount: { increment: okIds.length } } }),
        ]);
      }
    } catch (e) {
      await this.prisma.marketingCampaign.update({ where: { id }, data: { status: CampaignStatus.STOPPED, stoppedAt: new Date() } });
      throw e;
    }
    await this.prisma.marketingCampaign.update({
      where: { id },
      data: stopped ? { status: CampaignStatus.STOPPED, stoppedAt: new Date() } : { status: CampaignStatus.SENT, sentAt: new Date() },
    });
    return { sent, failed, stopped };
  }

  // ---------- emergency switch ----------

  private async setPaused(admin: Principal, paused: boolean, reason: string, client?: ClientInfoValue) {
    const value = paused;
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.platformSetting.findUnique({ where: { key: MARKETING_PAUSED_KEY } });
      const row = await tx.platformSetting.upsert({
        where: { key: MARKETING_PAUSED_KEY },
        create: { key: MARKETING_PAUSED_KEY, value, description: "Emergency switch: stops all marketing email." },
        update: { value, version: { increment: 1 } },
      });
      await tx.settingVersion.create({ data: { key: MARKETING_PAUSED_KEY, version: row.version, value, changedById: admin.id, reason } });
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: "ADMIN",
        roleUsed: admin.roles[0] ?? null,
        action: paused ? "MARKETING_PAUSED" : "MARKETING_RESTARTED",
        resourceType: "PlatformSetting",
        resourceId: MARKETING_PAUSED_KEY,
        oldValue: { paused: before ? before.value : false },
        newValue: { paused },
        reason,
        ipAddress: client?.ipAddress,
        userAgent: client?.userAgent,
      });
    });
    return { paused };
  }

  pause(admin: Principal, reason: string, client?: ClientInfoValue) {
    return this.setPaused(admin, true, reason, client);
  }

  restart(admin: Principal, reason: string, client?: ClientInfoValue) {
    return this.setPaused(admin, false, reason, client);
  }

  // ---------- report ----------

  /** Totals per campaign only. Never person-level data. */
  async report(query: CampaignReportQueryDto) {
    const where: Prisma.MarketingCampaignWhereInput = { status: { in: [CampaignStatus.SENDING, CampaignStatus.SENT, CampaignStatus.STOPPED] } };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.marketingCampaign.findMany({
        where,
        orderBy: { createdAt: "desc" },
        select: { id: true, subject: true, audience: true, status: true, estimatedRecipients: true, reachedCount: true, sentAt: true, createdBy: { select: { name: true } } },
        ...pageArgs(query),
      }),
      this.prisma.marketingCampaign.count({ where }),
    ]);
    const groups = rows.length
      ? await this.prisma.marketingEmailLog.groupBy({ by: ["campaignId", "status"], where: { campaignId: { in: rows.map((r) => r.id) }, kind: "NEWS" }, _count: { _all: true } })
      : [];
    const tally = (cid: string, status: string) => groups.find((g) => g.campaignId === cid && g.status === status)?._count._all ?? 0;
    const data = rows.map(({ createdBy, ...r }) => ({ ...r, sentBy: createdBy.name, sent: tally(r.id, "SENT"), failed: tally(r.id, "FAILED"), skipped: tally(r.id, "SKIPPED") }));
    return paginated(data, total, query);
  }

  // ---------- unsubscribe ----------

  async unsubscribe(token: string) {
    const secret = this.config.get("jwt", { infer: true }).accessSecret;
    const userId = verifyUnsubscribeToken(secret, token);
    if (!userId) throw new BadRequestException("This unsubscribe link is not valid.");
    await this.prisma.user.updateMany({ where: { id: userId }, data: { marketingOptIn: false } });
    return { unsubscribed: true };
  }
}
