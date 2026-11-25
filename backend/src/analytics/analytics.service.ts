import { Injectable, Logger } from "@nestjs/common";
import { AnalyticsEventType, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AnalyticsWindow, TimeseriesMetric } from "./dto/analytics.dto";

/** Rulebook PRIVACY_FLOOR_PEOPLE: a split below this shows "fewer than 5" instead of a count (AP 12.3). */
export const PRIVACY_FLOOR = 5;
export const FLOOR_LABEL = "fewer than 5";

export type FlooredCount = number | typeof FLOOR_LABEL;

export const floor = (n: number): FlooredCount => (n < PRIVACY_FLOOR ? FLOOR_LABEL : n);

export interface AnalyticsEvent {
  type: AnalyticsEventType;
  userId?: string;
  viewerKey?: string;
  businessId?: string;
  listingId?: string;
  query?: string;
  categoryId?: string;
  countryCode?: string;
  cityName?: string;
  resultCount?: number;
  source?: string;
}

const DAY_MS = 86_400_000;

/** Start of a window (UTC), or null for "all time". */
export function windowStart(window: AnalyticsWindow, now = new Date()): Date | null {
  const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  switch (window) {
    case "today":
      return midnight;
    case "7d":
      return new Date(midnight.getTime() - 6 * DAY_MS);
    case "30d":
      return new Date(midnight.getTime() - 29 * DAY_MS);
    case "12m":
      return new Date(midnight.getTime() - 364 * DAY_MS);
    default:
      return null;
  }
}

const TABLES: Record<TimeseriesMetric, string> = {
  users: "User",
  businesses: "Business",
  listings: "Listing",
  searches: "SearchEvent",
  businessViews: "BusinessView",
  listingViews: "ListingView",
  reviews: "Review",
  reports: "Report",
};

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Records one event. Fire-and-forget: it returns at once and never throws. */
  track(event: AnalyticsEvent): void {
    try {
      void this.write(event).catch((e: Error) => this.logger.warn(`Analytics event ${event?.type} dropped: ${e.message}`));
    } catch (e) {
      this.logger.warn(`Analytics event ${event?.type} dropped: ${(e as Error).message}`);
    }
  }

  private async write(e: AnalyticsEvent): Promise<void> {
    switch (e.type) {
      case "SEARCH":
        await this.prisma.searchEvent.create({
          data: {
            userId: e.userId,
            viewerKey: e.viewerKey,
            query: e.query?.trim().toLowerCase().slice(0, 200) || null,
            categoryId: e.categoryId,
            countryCode: e.countryCode?.toUpperCase(),
            cityName: e.cityName?.trim(),
            resultCount: e.resultCount ?? 0,
          },
        });
        return;
      case "BUSINESS_VIEW":
      case "PROFILE_VIEW":
        if (!e.businessId) return;
        await this.prisma.businessView.create({ data: { businessId: e.businessId, userId: e.userId, viewerKey: e.viewerKey, source: e.source ?? (e.type === "PROFILE_VIEW" ? "profile" : null) } });
        return;
      case "LISTING_VIEW":
        if (!e.listingId) return;
        await this.prisma.listingView.create({ data: { listingId: e.listingId, userId: e.userId, viewerKey: e.viewerKey } });
        return;
      case "REVIEW":
        await this.prisma.reviewEvent.create({ data: { type: e.source ?? "CREATED" } });
        return;
    }
  }

  // ───────────── admin reports ─────────────

  /** Totals for the window and the change against the window of the same length just before it. */
  async overview(window: AnalyticsWindow) {
    const start = windowStart(window);
    const now = new Date();
    const prevStart = start ? new Date(start.getTime() - (now.getTime() - start.getTime())) : null;

    const counters: Record<string, (where: { createdAt?: { gte?: Date; lt?: Date } }) => Promise<number>> = {
      users: (where) => this.prisma.user.count({ where }),
      businesses: (where) => this.prisma.business.count({ where }),
      listings: (where) => this.prisma.listing.count({ where }),
      searches: (where) => this.prisma.searchEvent.count({ where }),
      views: async (where) => (await this.prisma.businessView.count({ where })) + (await this.prisma.listingView.count({ where })),
      reviews: (where) => this.prisma.review.count({ where }),
      reports: (where) => this.prisma.report.count({ where }),
    };

    const metrics: Record<string, { total: number; previous: number | null; delta: number | null; deltaPercent: number | null }> = {};
    for (const [name, count] of Object.entries(counters)) {
      const total = await count(start ? { createdAt: { gte: start } } : {});
      const previous = start && prevStart ? await count({ createdAt: { gte: prevStart, lt: start } }) : null;
      const delta = previous === null ? null : total - previous;
      metrics[name] = { total, previous, delta, deltaPercent: previous === null || previous === 0 ? null : Math.round(((total - previous) / previous) * 1000) / 10 };
    }
    return { window, from: start, to: now, metrics };
  }

  /** Daily counts across the window. Each day is a split, so a day below the privacy floor reports "fewer than 5". */
  async timeseries(metric: TimeseriesMetric, window: AnalyticsWindow) {
    const start = windowStart(window);
    const table = Prisma.raw(`"${TABLES[metric]}"`);
    const rows = await this.prisma.$queryRaw<{ day: Date; count: number }[]>(
      start
        ? Prisma.sql`SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::int AS count FROM ${table} WHERE "createdAt" >= ${start} GROUP BY 1 ORDER BY 1`
        : Prisma.sql`SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::int AS count FROM ${table} GROUP BY 1 ORDER BY 1`,
    );
    const byDay = new Map(rows.map((r) => [new Date(r.day).toISOString().slice(0, 10), Number(r.count)]));
    const points: { date: string; count: FlooredCount }[] = [];
    let total = 0;
    const first = start ?? (rows.length ? new Date(rows[0].day) : new Date());
    const from = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate());
    const to = Date.now();
    for (let t = from; t <= to; t += DAY_MS) {
      const date = new Date(t).toISOString().slice(0, 10);
      const n = byDay.get(date) ?? 0;
      total += n;
      points.push({ date, count: floor(n) });
    }
    return { metric, window, total, points };
  }

  async topSearches(window: AnalyticsWindow, limit = 20) {
    return this.searchGroups(window, limit, false);
  }

  async zeroResultSearches(window: AnalyticsWindow, limit = 20) {
    return this.searchGroups(window, limit, true);
  }

  private async searchGroups(window: AnalyticsWindow, limit: number, zeroOnly: boolean) {
    const start = windowStart(window);
    const groups = await this.prisma.searchEvent.groupBy({
      by: ["query"],
      where: { query: { not: null }, createdAt: start ? { gte: start } : undefined, resultCount: zeroOnly ? 0 : undefined },
      _count: { _all: true },
      orderBy: { _count: { query: "desc" } },
      take: limit,
    });
    return { window, items: groups.map((g) => ({ query: g.query, searches: floor(g._count._all) })) };
  }

  /** Searches against live businesses per city and category. Search counts below 5 show "fewer than 5" (AP 12.8). */
  async demandSupply(window: AnalyticsWindow) {
    const start = windowStart(window);
    const [searchGroups, supplyRows, categories] = await Promise.all([
      this.prisma.searchEvent.groupBy({
        by: ["countryCode", "cityName", "categoryId"],
        where: { cityName: { not: null }, createdAt: start ? { gte: start } : undefined },
        _count: { _all: true },
      }),
      this.prisma.$queryRaw<{ countryCode: string; cityName: string; categoryId: string | null; live: number }[]>(Prisma.sql`
        SELECT l."countryCode" AS "countryCode", l."cityName" AS "cityName", b."categoryId" AS "categoryId", COUNT(*)::int AS live
        FROM "Business" b JOIN "BusinessLocation" l ON l."businessId" = b.id
        WHERE b.status = 'LIVE' GROUP BY 1, 2, 3`),
      this.prisma.businessCategory.findMany({ select: { id: true, name: true } }),
    ]);
    const catName = new Map(categories.map((c) => [c.id, c.name]));
    const keyOf = (country: string | null, city: string | null, cat: string | null) => `${(country ?? "").toUpperCase()}|${(city ?? "").trim().toLowerCase()}|${cat ?? ""}`;

    const cells = new Map<string, { countryCode: string | null; cityName: string; categoryId: string | null; searches: number; live: number }>();
    for (const g of searchGroups) {
      cells.set(keyOf(g.countryCode, g.cityName, g.categoryId), { countryCode: g.countryCode, cityName: g.cityName ?? "", categoryId: g.categoryId, searches: g._count._all, live: 0 });
    }
    for (const s of supplyRows) {
      const k = keyOf(s.countryCode, s.cityName, s.categoryId);
      const cell = cells.get(k) ?? { countryCode: s.countryCode, cityName: s.cityName, categoryId: s.categoryId, searches: 0, live: 0 };
      cell.live = Number(s.live);
      cells.set(k, cell);
    }
    const items = [...cells.values()]
      .sort((a, b) => b.searches - a.searches)
      .slice(0, 500)
      .map((c) => ({
        countryCode: c.countryCode,
        cityName: c.cityName,
        categoryId: c.categoryId,
        categoryName: c.categoryId ? (catName.get(c.categoryId) ?? null) : null,
        searches: floor(c.searches),
        liveBusinesses: c.live,
        searchesPerBusiness: c.searches >= PRIVACY_FLOOR && c.live > 0 ? Math.round((c.searches / c.live) * 100) / 100 : null,
      }));
    return { window, items };
  }
}
