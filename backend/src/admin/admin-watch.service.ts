import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface WatchEntry {
  id: string;
  pattern: string;
  source: string;
  detectedAt: Date;
  targetLabel: string;
  targetHref: string;
}

export const WATCH_REPORT_THRESHOLD = 3;
export const WATCH_REVIEW_COUNT = 5;
export const WATCH_REVIEW_WINDOW_MS = 2 * 60 * 60 * 1000;
export const WATCH_LOGIN_FAILURES = 5;
export const WATCH_LOGIN_WINDOW_MS = 60 * 60 * 1000;

/** True burst finder: the latest time at which `count` timestamps fit inside `windowMs`, or null. Input in any order. */
export function findBurst(times: Date[], count: number, windowMs: number): Date | null {
  const t = times.map((d) => d.getTime()).sort((a, b) => a - b);
  let found: number | null = null;
  for (let i = 0; i + count - 1 < t.length; i++) {
    if (t[i + count - 1] - t[i] <= windowMs) found = t[i + count - 1];
  }
  return found === null ? null : new Date(found);
}

/** Read-only fraud patterns computed live from existing tables (AP 4.2 point 10). Nothing is stored. */
@Injectable()
export class AdminWatchService {
  constructor(private readonly prisma: PrismaService) {}

  async watchList(now: Date = new Date()): Promise<WatchEntry[]> {
    const [reported, reviews, businesses, logins] = await Promise.all([
      this.prisma.report.groupBy({
        by: ["targetId"],
        where: { targetType: "BUSINESS", status: { in: ["OPEN", "UNDER_REVIEW", "ESCALATED"] } },
        _count: { _all: true },
        _max: { createdAt: true },
        having: { targetId: { _count: { gte: WATCH_REPORT_THRESHOLD } } },
      }),
      this.prisma.review.findMany({
        where: { createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
        select: { authorId: true, createdAt: true, author: { select: { displayName: true } } },
      }),
      this.prisma.business.findMany({
        where: { status: { notIn: ["DELETED", "DRAFT"] }, location: { isNot: null } },
        select: { id: true, name: true, createdAt: true, location: { select: { cityName: true } } },
      }),
      this.prisma.loginAttempt.groupBy({
        by: ["email"],
        where: { success: false, subjectType: "USER", createdAt: { gte: new Date(now.getTime() - WATCH_LOGIN_WINDOW_MS) } },
        _count: { _all: true },
        _max: { createdAt: true },
        having: { email: { _count: { gte: WATCH_LOGIN_FAILURES } } },
      }),
    ]);

    const out: WatchEntry[] = [];

    if (reported.length) {
      const names = await this.prisma.business.findMany({ where: { id: { in: reported.map((r) => r.targetId) } }, select: { id: true, name: true } });
      const nameOf = new Map(names.map((b) => [b.id, b.name]));
      for (const r of reported) {
        out.push({
          id: `reports:${r.targetId}`,
          pattern: `${r._count._all} open reports on one business`,
          source: "Repeated reports",
          detectedAt: r._max.createdAt ?? now,
          targetLabel: nameOf.get(r.targetId) ?? "Business",
          targetHref: `/listings/${r.targetId}`,
        });
      }
    }

    const byAuthor = new Map<string, { name: string; times: Date[] }>();
    for (const r of reviews) {
      const e = byAuthor.get(r.authorId) ?? { name: r.author.displayName, times: [] };
      e.times.push(r.createdAt);
      byAuthor.set(r.authorId, e);
    }
    for (const [authorId, e] of byAuthor) {
      const at = findBurst(e.times, WATCH_REVIEW_COUNT, WATCH_REVIEW_WINDOW_MS);
      if (at) out.push({ id: `review-burst:${authorId}`, pattern: `${WATCH_REVIEW_COUNT}+ reviews posted within 2 hours`, source: "Review burst", detectedAt: at, targetLabel: e.name, targetHref: `/accounts/${authorId}` });
    }

    const byName = new Map<string, typeof businesses>();
    for (const b of businesses) {
      const key = `${b.name.trim().toLowerCase()}|${(b.location?.cityName ?? "").trim().toLowerCase()}`;
      byName.set(key, [...(byName.get(key) ?? []), b]);
    }
    for (const [key, group] of byName) {
      if (group.length < 2) continue;
      const newest = group.reduce((a, b) => (a.createdAt > b.createdAt ? a : b));
      out.push({
        id: `same-name:${key}`,
        pattern: `${group.length} businesses named “${group[0].name}” in ${group[0].location?.cityName}`,
        source: "Duplicate business name",
        detectedAt: newest.createdAt,
        targetLabel: group[0].name,
        targetHref: `/listings/${newest.id}`,
      });
    }

    if (logins.length) {
      const users = await this.prisma.user.findMany({ where: { email: { in: logins.map((l) => l.email), mode: "insensitive" } }, select: { id: true, email: true, displayName: true } });
      const userOf = new Map(users.map((u) => [u.email.toLowerCase(), u]));
      for (const l of logins) {
        const u = userOf.get(l.email.toLowerCase());
        if (!u) continue; // no account to point at
        out.push({ id: `logins:${u.id}`, pattern: `${l._count._all} failed sign-ins in the last hour`, source: "Failed sign-ins", detectedAt: l._max.createdAt ?? now, targetLabel: u.displayName, targetHref: `/accounts/${u.id}` });
      }
    }

    return out.sort((a, b) => b.detectedAt.getTime() - a.detectedAt.getTime());
  }
}
