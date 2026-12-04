import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

/** BL 9.26: rolling window, minimum leads, and the 'Fast response' threshold. One definition for every surface. */
export const RESPONSE_WINDOW_DAYS = 30;
export const RESPONSE_MIN_LEADS = 5;
export const FAST_RESPONSE_MINUTES = 60;
const CACHE_MS = 5 * 60_000;

/** One lead: a customer's first message in a new chat, or a Request delivered to the business. */
export interface Lead {
  startedAt: Date;
  repliedAt: Date | null;
}

export interface ResponseMetrics {
  leads: number;
  replied: number;
  /** Median minutes to the first reply (PUBLIC). `null` below the minimum leads. */
  medianMinutes: number | null;
  /** Replies / leads, 0..1 (PRIVATE, business only). `null` below the minimum leads. */
  rate: number | null;
  /** Median reply inside 60 minutes. Card badge only: never a filter and never a sort. */
  fastResponse: boolean;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Pure calculation (BL 9.26.1, 9.26.2, 9.26.4). A reply counts only when it came after the lead started. */
export function computeMetrics(leads: Lead[]): ResponseMetrics {
  const minutes: number[] = [];
  for (const l of leads) {
    if (!l.repliedAt) continue;
    const ms = l.repliedAt.getTime() - l.startedAt.getTime();
    if (ms >= 0) minutes.push(ms / 60_000);
  }
  if (leads.length < RESPONSE_MIN_LEADS) return { leads: leads.length, replied: minutes.length, medianMinutes: null, rate: null, fastResponse: false };
  const med = median(minutes);
  return {
    leads: leads.length,
    replied: minutes.length,
    medianMinutes: med === null ? null : Math.round(med * 10) / 10,
    rate: Math.round((minutes.length / leads.length) * 1000) / 1000,
    fastResponse: med !== null && med < FAST_RESPONSE_MINUTES,
  };
}

/** The public part only: no rate (BL 9.26.2). */
export function publicResponse(m: ResponseMetrics | undefined) {
  return { responseMinutes: m?.medianMinutes ?? null, fastResponse: m?.fastResponse ?? false };
}

type LeadRow = { businessId: string; startedAt: Date; repliedAt: Date | null };

/**
 * Single implementation of response time and rate (BL 9.26.3.1, 9.26.7). Leads in the last 30 days:
 * new chats (first message by the customer, never the business's own team) plus Request leads. Only the first
 * reply counts. Cached a few minutes so search and cards stay cheap.
 */
@Injectable()
export class ResponseMetricsService {
  private readonly cache = new Map<string, { at: number; value: ResponseMetrics }>();

  constructor(private readonly prisma: PrismaService) {}

  async forBusiness(businessId: string, now = new Date()): Promise<ResponseMetrics> {
    return (await this.forBusinesses([businessId], now)).get(businessId) as ResponseMetrics;
  }

  async forBusinesses(ids: string[], now = new Date()): Promise<Map<string, ResponseMetrics>> {
    const out = new Map<string, ResponseMetrics>();
    const missing: string[] = [];
    for (const id of new Set(ids)) {
      const hit = this.cache.get(id);
      if (hit && now.getTime() - hit.at < CACHE_MS) out.set(id, hit.value);
      else missing.push(id);
    }
    if (missing.length && typeof this.prisma.$queryRaw === "function") {
      const since = new Date(now.getTime() - RESPONSE_WINDOW_DAYS * 86_400_000);
      const byBusiness = new Map<string, Lead[]>();
      const add = (r: LeadRow) => {
        const list = byBusiness.get(r.businessId) ?? [];
        list.push({ startedAt: r.startedAt, repliedAt: r.repliedAt });
        byBusiness.set(r.businessId, list);
      };
      const [chats, requests] = await Promise.all([
        this.prisma.$queryRaw<LeadRow[]>(Prisma.sql`
          SELECT t."businessId", f."createdAt" AS "startedAt",
                 (SELECT MIN(r."createdAt") FROM "ChatMessage" r WHERE r."threadId" = t."id" AND r."fromBusiness" AND r."createdAt" >= f."createdAt") AS "repliedAt"
          FROM "ChatThread" t
          JOIN "Business" b ON b."id" = t."businessId"
          JOIN LATERAL (SELECT m."createdAt", m."fromBusiness" FROM "ChatMessage" m WHERE m."threadId" = t."id" ORDER BY m."createdAt" ASC LIMIT 1) f ON TRUE
          WHERE t."businessId" = ANY(${missing}::uuid[]) AND NOT f."fromBusiness" AND f."createdAt" >= ${since} AND t."userId" <> b."ownerId"
            AND NOT EXISTS (SELECT 1 FROM "BusinessMember" bm WHERE bm."businessId" = t."businessId" AND bm."userId" = t."userId")`),
        this.prisma.$queryRaw<LeadRow[]>(Prisma.sql`
          SELECT "businessId", "createdAt" AS "startedAt", "respondedAt" AS "repliedAt"
          FROM "RequestMatch" WHERE "businessId" = ANY(${missing}::uuid[]) AND "createdAt" >= ${since}`),
      ]);
      chats.forEach(add);
      requests.forEach(add);
      for (const id of missing) {
        const value = computeMetrics(byBusiness.get(id) ?? []);
        this.cache.set(id, { at: now.getTime(), value });
        out.set(id, value);
      }
    }
    for (const id of ids) if (!out.has(id)) out.set(id, computeMetrics([]));
    return out;
  }
}
