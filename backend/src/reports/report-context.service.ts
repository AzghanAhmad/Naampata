import { Injectable } from "@nestjs/common";
import { ListingDaysType, Prisma, ReportActionType, ReportTargetType } from "@prisma/client";
import { ageInDays, trustScore } from "../admin/trust-score";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { OPEN_REPORT_STATUSES } from "./report-transitions";

export type Threshold = "A" | "B";

export interface AccountFacts {
  accountId: string;
  accountName: string;
  accountAgeDays: number;
  trustScore: number;
  priorViolations: number;
}

export interface ReportContext {
  threshold: Threshold | null;
  openReports: number;
  countryCode: string | null;
  account: AccountFacts | null;
  reporterTrust: number | null;
  /** When a hidden item's paid days were paused (ISO), else null. */
  paidDaysPausedSince: string | null;
}

interface Row {
  id: string;
  reporterId: string | null;
  targetType: ReportTargetType;
  targetId: string;
}

const keyOf = (t: string, id: string) => `${t}:${id}`;

/** Everything a Review Queue card shows besides the report itself (AP 4.2), plus the threshold and country filters. */
@Injectable()
export class ReportContextService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async thresholds(): Promise<{ a: number; b: number }> {
    const a = await this.settings.get<number>("REPORT_THRESHOLD_A", 3);
    const b = await this.settings.get<number>("REPORT_THRESHOLD_B", 6);
    return { a, b: Math.max(b, a) };
  }

  thresholdOf(count: number, t: { a: number; b: number }): Threshold | null {
    return count >= t.b ? "B" : count >= t.a ? "A" : null;
  }

  /** Open-report counts per target. */
  async openCounts(): Promise<Map<string, number>> {
    const groups = await this.prisma.report.groupBy({ by: ["targetType", "targetId"], where: { status: { in: OPEN_REPORT_STATUSES } }, _count: { _all: true } });
    return new Map(groups.map((g) => [keyOf(g.targetType, g.targetId), g._count._all]));
  }

  /** Country of each target: business location, or the account's country for accounts, requests and chats. */
  async countries(pairs: { type: ReportTargetType; id: string }[]): Promise<Map<string, string | null>> {
    const out = new Map<string, string | null>();
    const ids = (t: ReportTargetType) => pairs.filter((p) => p.type === t).map((p) => p.id);
    const [businesses, listings, reviews, users, requests, threads] = await Promise.all([
      this.prisma.business.findMany({ where: { id: { in: ids("BUSINESS") } }, select: { id: true, location: { select: { countryCode: true } } } }),
      this.prisma.listing.findMany({ where: { id: { in: ids("LISTING") } }, select: { id: true, business: { select: { location: { select: { countryCode: true } } } } } }),
      this.prisma.review.findMany({ where: { id: { in: ids("REVIEW") } }, select: { id: true, business: { select: { location: { select: { countryCode: true } } } } } }),
      this.prisma.user.findMany({ where: { id: { in: ids("USER") } }, select: { id: true, countryCode: true } }),
      this.prisma.consumerRequest.findMany({ where: { id: { in: ids("REQUEST") } }, select: { id: true, countryCode: true, userId: true } }),
      this.prisma.chatThread.findMany({ where: { id: { in: ids("CHAT") } }, select: { id: true, businessId: true } }),
    ]);
    for (const b of businesses) out.set(keyOf("BUSINESS", b.id), b.location?.countryCode ?? null);
    for (const l of listings) out.set(keyOf("LISTING", l.id), l.business.location?.countryCode ?? null);
    for (const r of reviews) out.set(keyOf("REVIEW", r.id), r.business?.location?.countryCode ?? null);
    for (const u of users) out.set(keyOf("USER", u.id), u.countryCode);
    const needUser = requests.filter((r) => !r.countryCode).map((r) => r.userId);
    const userCountry = needUser.length ? new Map((await this.prisma.user.findMany({ where: { id: { in: needUser } }, select: { id: true, countryCode: true } })).map((u) => [u.id, u.countryCode])) : new Map<string, string | null>();
    for (const r of requests) out.set(keyOf("REQUEST", r.id), r.countryCode ?? userCountry.get(r.userId) ?? null);
    if (threads.length) {
      const locs = await this.prisma.businessLocation.findMany({ where: { businessId: { in: threads.map((t) => t.businessId) } }, select: { businessId: true, countryCode: true } });
      const byBusiness = new Map(locs.map((l) => [l.businessId, l.countryCode]));
      for (const t of threads) out.set(keyOf("CHAT", t.id), byBusiness.get(t.businessId) ?? null);
    }
    return out;
  }

  /**
   * Extra `where` for the queue filters. Returns null when nothing can match, undefined when no filter is set. Only targets that
   * currently have an open report are considered, so the lookups stay small.
   */
  async filterWhere(opts: { threshold?: Threshold; country?: string }): Promise<Prisma.ReportWhereInput | null | undefined> {
    if (!opts.threshold && !opts.country) return undefined;
    const counts = await this.openCounts();
    const t = await this.thresholds();
    let targets = [...counts.entries()].map(([k, n]) => {
      const i = k.indexOf(":");
      return { type: k.slice(0, i) as ReportTargetType, id: k.slice(i + 1), n };
    });
    if (opts.threshold) targets = targets.filter((x) => this.thresholdOf(x.n, t) === opts.threshold);
    if (opts.country && targets.length) {
      const c = await this.countries(targets);
      const want = opts.country.toUpperCase();
      targets = targets.filter((x) => c.get(keyOf(x.type, x.id)) === want);
    }
    if (!targets.length) return null;
    const types = [...new Set(targets.map((x) => x.type))];
    return { OR: types.map((type) => ({ targetType: type, targetId: { in: targets.filter((x) => x.type === type).map((x) => x.id) } })) };
  }

  private async account(userId: string, cache: Map<string, AccountFacts | null>): Promise<AccountFacts | null> {
    if (cache.has(userId)) return cache.get(userId) ?? null;
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, displayName: true, createdAt: true, emailVerifiedAt: true, business: { select: { id: true, listings: { select: { id: true } } } } } });
    if (!u) {
      cache.set(userId, null);
      return null;
    }
    const targetIds = [u.id, u.business?.id, ...(u.business?.listings.map((l) => l.id) ?? [])].filter((x): x is string => !!x);
    const [violations, reviews, listings] = await Promise.all([
      this.prisma.reportAction.count({ where: { action: { in: [ReportActionType.REMOVE, ReportActionType.RECORD_VIOLATION] }, report: { targetId: { in: targetIds } } } }),
      this.prisma.review.count({ where: { authorId: userId, status: "PUBLISHED" } }),
      this.prisma.listing.count({ where: { business: { ownerId: userId }, status: { in: ["LIVE", "ENDED"] } } }),
    ]);
    const age = ageInDays(u.createdAt);
    const facts = { accountId: u.id, accountName: u.displayName, accountAgeDays: age, priorViolations: violations, trustScore: trustScore({ accountAgeDays: age, emailVerified: !!u.emailVerifiedAt, priorViolations: violations, keptContributions: reviews + listings }) };
    cache.set(userId, facts);
    return facts;
  }

  /** The owner of a target (for a chat: the party that is not the reporter). */
  private async ownerOf(row: Row): Promise<string | null> {
    switch (row.targetType) {
      case "BUSINESS":
        return (await this.prisma.business.findUnique({ where: { id: row.targetId }, select: { ownerId: true } }))?.ownerId ?? null;
      case "LISTING":
        return (await this.prisma.listing.findUnique({ where: { id: row.targetId }, select: { business: { select: { ownerId: true } } } }))?.business.ownerId ?? null;
      case "REVIEW":
        return (await this.prisma.review.findUnique({ where: { id: row.targetId }, select: { authorId: true } }))?.authorId ?? null;
      case "USER":
        return row.targetId;
      case "REQUEST":
        return (await this.prisma.consumerRequest.findUnique({ where: { id: row.targetId }, select: { userId: true } }))?.userId ?? null;
      case "CHAT": {
        const t = await this.prisma.chatThread.findUnique({ where: { id: row.targetId }, select: { userId: true, businessId: true } });
        if (!t) return null;
        if (row.reporterId && row.reporterId === t.userId) return (await this.prisma.business.findUnique({ where: { id: t.businessId }, select: { ownerId: true } }))?.ownerId ?? null;
        return t.userId;
      }
    }
  }

  /** When paid days of a hidden item were paused: the newest PAUSED entry that no ADDED_BACK entry follows. */
  async pausedSince(listingId: string): Promise<string | null> {
    const last = await this.prisma.listingDaysEntry.findFirst({ where: { listingId, type: { in: [ListingDaysType.PAUSED, ListingDaysType.ADDED_BACK] } }, orderBy: { createdAt: "desc" }, select: { type: true, createdAt: true } });
    return last?.type === ListingDaysType.PAUSED ? last.createdAt.toISOString() : null;
  }

  async forRows(rows: Row[]): Promise<Map<string, ReportContext>> {
    const out = new Map<string, ReportContext>();
    if (!rows.length) return out;
    const [counts, t, countries] = await Promise.all([this.openCounts(), this.thresholds(), this.countries(rows.map((r) => ({ type: r.targetType, id: r.targetId })))]);
    const cache = new Map<string, AccountFacts | null>();
    for (const r of rows) {
      const ownerId = await this.ownerOf(r);
      const n = counts.get(keyOf(r.targetType, r.targetId)) ?? 0;
      const reporter = r.reporterId ? await this.account(r.reporterId, cache) : null;
      out.set(r.id, {
        threshold: this.thresholdOf(n, t),
        openReports: n,
        countryCode: countries.get(keyOf(r.targetType, r.targetId)) ?? null,
        account: ownerId ? await this.account(ownerId, cache) : null,
        reporterTrust: reporter?.trustScore ?? null,
        paidDaysPausedSince: r.targetType === "LISTING" ? await this.pausedSince(r.targetId) : null,
      });
    }
    return out;
  }
}
