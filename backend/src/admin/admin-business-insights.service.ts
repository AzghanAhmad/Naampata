import { Injectable, NotFoundException } from "@nestjs/common";
import { BusinessStatus, ListingStatus, Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import { pageArgs, paginated } from "../common/utils/pagination";
import { windowStart } from "../analytics/analytics.service";
import type { AnalyticsWindow } from "../analytics/dto/analytics.dto";
import { PrismaService } from "../prisma/prisma.service";
import { adminActor } from "./admin-helpers";

/** AP 12.6.2: a comparison needs at least this many similar live businesses. */
const BENCHMARK_MIN = 5;

interface DayRow {
  day: Date;
  n: bigint;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** AP 12.6: the numbers on one business, and AP 12.6.3 its follower and saved-by lists. Read-only, never exported. */
@Injectable()
export class AdminBusinessInsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async business(id: string) {
    const b = await this.prisma.business.findUnique({ where: { id }, select: { id: true, name: true, categoryId: true, location: { select: { cityName: true } } } });
    if (!b) throw new NotFoundException("Business not found.");
    return b;
  }

  async analytics(id: string, window: AnalyticsWindow) {
    const b = await this.business(id);
    const from = windowStart(window);
    const inWindow = from ? { gte: from } : undefined;
    const viewWhere: Prisma.BusinessViewWhereInput = { businessId: id, createdAt: inWindow };

    const [views, bySource, followers, saved, requests, reports, daily, listings] = await Promise.all([
      this.prisma.businessView.count({ where: viewWhere }),
      this.prisma.businessView.groupBy({ by: ["source"], where: viewWhere, _count: { _all: true } }),
      this.prisma.businessFollow.count({ where: { businessId: id } }),
      this.prisma.savedItem.count({ where: { targetType: "BUSINESS", targetId: id } }),
      this.prisma.requestMatch.count({ where: { businessId: id } }),
      this.prisma.report.count({ where: { targetType: "BUSINESS", targetId: id } }),
      this.prisma.$queryRaw<DayRow[]>`SELECT date_trunc('day', "createdAt") AS day, count(*) AS n FROM "BusinessView" WHERE "businessId" = ${id}::uuid AND (${from}::timestamp IS NULL OR "createdAt" >= ${from}::timestamp) GROUP BY 1 ORDER BY 1`,
      this.prisma.listing.findMany({ where: { businessId: id, status: { notIn: [ListingStatus.DRAFT, ListingStatus.DELETED] } }, select: { id: true, title: true, kind: true, status: true }, orderBy: { createdAt: "desc" }, take: 100 }),
    ]);

    const itemViews = listings.length ? await this.prisma.listingView.groupBy({ by: ["listingId"], where: { listingId: { in: listings.map((l) => l.id) }, createdAt: inWindow }, _count: { _all: true } }) : [];
    const itemViewMap = new Map(itemViews.map((v) => [v.listingId, v._count._all]));
    const itemDaily = listings.length ? await this.prisma.$queryRaw<DayRow[]>`SELECT date_trunc('day', "createdAt") AS day, count(*) AS n FROM "ListingView" WHERE "listingId" IN (${Prisma.join(listings.map((l) => l.id))}) AND (${from}::timestamp IS NULL OR "createdAt" >= ${from}::timestamp) GROUP BY 1 ORDER BY 1` : [];

    // Comparison: live businesses with the same category in the same city.
    let similarCount = 0;
    let medianViews = 0;
    if (b.categoryId && b.location?.cityName) {
      const similar = await this.prisma.business.findMany({ where: { id: { not: id }, status: BusinessStatus.LIVE, categoryId: b.categoryId, location: { is: { cityName: b.location.cityName } } }, select: { id: true }, take: 500 });
      similarCount = similar.length;
      if (similarCount >= BENCHMARK_MIN) {
        const counts = await this.prisma.businessView.groupBy({ by: ["businessId"], where: { businessId: { in: similar.map((s) => s.id) }, createdAt: inWindow }, _count: { _all: true } });
        const map = new Map(counts.map((c) => [c.businessId, c._count._all]));
        medianViews = median(similar.map((s) => map.get(s.id) ?? 0));
      }
    }

    const pct = (n: number) => (views ? `${Math.round((n / views) * 100)}%` : "—");
    const series = (rows: DayRow[]) => rows.map((r) => ({ date: iso(r.day), value: Number(r.n) }));
    return {
      ownerNumbers: [
        { label: "Views", value: String(views) },
        { label: "Saves", value: String(saved) },
        { label: "Followers", value: String(followers) },
        { label: "Requests received", value: String(requests) },
      ],
      adminExtras: bySource.map((s) => ({ label: `Views from ${s.source ?? "other"}`, value: `${pct(s._count._all)} (${s._count._all})` })),
      searchWords: [] as { word: string; count: number }[],
      neverMatched: [] as string[],
      matchLevel: "Not recorded",
      items: listings.map((l) => ({ id: l.id, title: l.title, type: l.kind.toLowerCase(), state: l.status, views: itemViewMap.get(l.id) ?? 0, saves: 0, shares: 0, contacts: 0, impressions: 0, daysBought: 0, daysUsed: 0, daysLeft: 0 })),
      comparison: { similarCount, minimum: BENCHMARK_MIN, rows: similarCount >= BENCHMARK_MIN ? [{ metric: "Views", listing: String(views), median: String(medianViews) }] : [] },
      safety: { reports, violations: 0, ladderRung: 0 },
      followerCount: followers,
      savedByCount: saved,
      series: series(daily),
      searchSeries: [] as { date: string; value: number }[],
      itemSeries: series(itemDaily),
      comparisonGeneratedAt: new Date().toISOString(),
    };
  }

  /** AP 12.6.3: display name and date, newest first. The first page opens the list and writes one audit row. */
  async people(principal: Principal, id: string, kind: "followers" | "saved", query: PaginationQueryDto, client?: ClientInfoValue) {
    const b = await this.business(id);
    if (query.page === 1) {
      await this.audit.record({ ...adminActor(principal, client), action: kind === "followers" ? "FOLLOWER_LIST_OPENED" : "SAVED_BY_LIST_OPENED", resourceType: "Business", resourceId: id, note: b.name });
    }
    const where = kind === "followers" ? { businessId: id } : { targetType: "BUSINESS", targetId: id };
    const [rows, total] = kind === "followers"
      ? await Promise.all([this.prisma.businessFollow.findMany({ where: { businessId: id }, orderBy: { createdAt: "desc" }, ...pageArgs(query) }), this.prisma.businessFollow.count({ where: { businessId: id } })])
      : await Promise.all([this.prisma.savedItem.findMany({ where: where as Prisma.SavedItemWhereInput, orderBy: { createdAt: "desc" }, ...pageArgs(query) }), this.prisma.savedItem.count({ where: where as Prisma.SavedItemWhereInput })]);
    const userIds = rows.map((r) => r.userId);
    const users = userIds.length ? await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true } }) : [];
    const names = new Map(users.map((u) => [u.id, u.displayName]));
    return paginated(rows.map((r) => ({ accountId: r.userId, displayName: names.get(r.userId) ?? "Former account", at: r.createdAt.toISOString() })), total, query);
  }

  /** AP 12.6.3: opening a person from a list writes its own audit row. */
  async openedPerson(principal: Principal, id: string, kind: string, accountId: string, client?: ClientInfoValue) {
    await this.audit.record({ ...adminActor(principal, client), action: kind === "followers" ? "FOLLOWER_OPENED_FROM_LIST" : "SAVED_BY_OPENED_FROM_LIST", resourceType: "Business", resourceId: id, metadata: { accountId } });
    return { ok: true };
  }
}
