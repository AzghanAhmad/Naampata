import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BusinessStatus, Prisma } from "@prisma/client";
import { adminActor } from "../admin/admin-helpers";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import type { AppConfig } from "../config/configuration";
import { PrismaService } from "../prisma/prisma.service";
import { CreateRateOverrideDto } from "./dto/system.dto";

const DAY = 86_400_000;
/** More searches than this in 30 days from one account is listed for a look (S 11.2.2: flagged accounts only). */
const HEAVY_SEARCHER_30D = 500;

/** Maps and search keys the platform can use. Only the last four characters of a value ever leave the server. */
const MAP_KEYS = [{ id: "google-api", label: "Google API key (search and maps)", env: () => process.env.GOOGLE_API_KEY ?? "" }];

const mask = (v: string) => (v ? `••••••••${v.slice(-4)}` : "Not configured");

@Injectable()
export class SystemService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  private get provider() {
    return this.config.get("search", { infer: true }).provider;
  }

  /** Search runs straight off the database (or an external engine); this app keeps no separate index, so there is nothing to rebuild. */
  async indexStatus() {
    const searchable = await this.prisma.business.count({ where: { status: BusinessStatus.LIVE } });
    return { provider: this.provider, state: "Idle" as const, lastRebuildAt: null, lastRebuildBy: null, mismatches: 0, searchable, rebuildAvailable: false, note: this.provider === "database" ? "Search reads the database directly, so there is no separate index to rebuild." : `Search is served by ${this.provider}; this panel cannot rebuild it.` };
  }

  /** Real numbers from the search log; the measures the API does not record are null, never invented. */
  async searchHealth() {
    const now = Date.now();
    const [searchable, lastHour, failures, gaps, heavy] = await Promise.all([
      this.prisma.business.count({ where: { status: BusinessStatus.LIVE } }),
      this.prisma.searchEvent.count({ where: { createdAt: { gte: new Date(now - 3_600_000) } } }),
      Promise.resolve(null),
      this.prisma.searchEvent.groupBy({ by: ["query"], where: { createdAt: { gte: new Date(now - 30 * DAY) }, resultCount: 0, query: { not: null } }, _count: { _all: true }, orderBy: { _count: { query: "desc" } }, take: 10 }),
      this.prisma.searchEvent.groupBy({ by: ["userId"], where: { createdAt: { gte: new Date(now - 30 * DAY) }, userId: { not: null } }, _count: { _all: true }, having: { userId: { _count: { gte: HEAVY_SEARCHER_30D } } }, orderBy: { _count: { userId: "desc" } }, take: 10 }),
    ]);
    return {
      provider: this.provider,
      indexed: searchable,
      searchableInDatabase: searchable,
      requestsPerMinute: Math.round((lastHour / 60) * 10) / 10,
      medianAnswerMs: null,
      p95AnswerMs: null,
      failures24h: failures,
      indexLagSeconds: null,
      cache: null,
      rateLimitHits: [] as { who: string; kind: "account" | "IP"; limit: string; hits: number }[],
      flaggedAccountSearches: heavy.map((h) => ({ accountId: h.userId as string, searches30d: h._count._all, flaggedFor: "Very high search volume" })),
      categoryGaps: gaps.map((g) => ({ words: g.query as string, searches: g._count._all })),
    };
  }

  /* ---- rate-limit overrides (S 11.1.1) ---- */

  async overrides() {
    const rows = await this.prisma.rateLimitOverride.findMany({ where: { endedAt: null }, orderBy: { createdAt: "desc" }, take: 200 });
    const names = await this.adminNames(rows.map((r) => r.createdById));
    return rows.map((r) => ({ id: r.id, accountId: r.userId, limit: r.limitKey, value: r.value, reason: r.reason, at: r.createdAt.toISOString(), by: r.createdById ? (names.get(r.createdById) ?? "Former admin") : "" }));
  }

  async addOverride(principal: Principal, dto: CreateRateOverrideDto, client?: ClientInfoValue) {
    const user = await this.prisma.user.findUnique({ where: { id: dto.accountId }, select: { id: true } });
    if (!user) throw new NotFoundException("No account has this ID.");
    const dup = await this.prisma.rateLimitOverride.findFirst({ where: { userId: dto.accountId, limitKey: dto.limit, endedAt: null }, select: { id: true } });
    if (dup) throw new BadRequestException("This account already has an override for this limit. End it first.");
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.rateLimitOverride.create({ data: { userId: dto.accountId, limitKey: dto.limit, value: dto.value, reason: dto.reason.trim(), createdById: principal.id } });
      await this.audit.recordInTx(tx, { ...adminActor(principal, client), action: "RATE_LIMIT_OVERRIDDEN", resourceType: "User", resourceId: dto.accountId, newValue: { limit: dto.limit, value: dto.value }, reason: dto.reason.trim() });
      return created;
    });
    return { id: row.id, accountId: row.userId, limit: row.limitKey, value: row.value, reason: row.reason, at: row.createdAt.toISOString(), by: principal.email };
  }

  async endOverride(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    const row = await this.prisma.rateLimitOverride.findFirst({ where: { id, endedAt: null } });
    if (!row) throw new NotFoundException("Override not found.");
    await this.prisma.$transaction(async (tx) => {
      await tx.rateLimitOverride.update({ where: { id }, data: { endedAt: new Date(), endedById: principal.id } });
      await this.audit.recordInTx(tx, { ...adminActor(principal, client), action: "RATE_LIMIT_OVERRIDE_ENDED", resourceType: "User", resourceId: row.userId, oldValue: { limit: row.limitKey, value: row.value }, reason });
    });
    return { ended: true };
  }

  /** The value an override sets for one account and limit, or null. For code that enforces a per-account limit. */
  async overrideValue(userId: string, limitKey: string): Promise<number | null> {
    const row = await this.prisma.rateLimitOverride.findFirst({ where: { userId, limitKey, endedAt: null }, select: { value: true } });
    return row ? Number(row.value) : null;
  }

  /* ---- map keys (ML 11.6) ---- */

  async mapKeys() {
    const docs = await this.prisma.adminDocument.findMany({ where: { key: { startsWith: "mapkey:" } } });
    const byId = new Map(docs.map((d) => [d.key.slice("mapkey:".length), d]));
    const names = await this.adminNames(docs.map((d) => d.updatedById));
    return MAP_KEYS.map((k) => {
      const doc = byId.get(k.id);
      const v = (doc?.value ?? {}) as { restrictions?: string };
      return { id: k.id, label: k.label, maskedKey: mask(k.env()), restrictions: v.restrictions ?? "Not recorded yet", updatedAt: doc?.updatedAt.toISOString() ?? "", updatedBy: doc?.updatedById ? (names.get(doc.updatedById) ?? "Former admin") : "" };
    });
  }

  /** The restriction text is a record of what is set in the provider console; the key value itself stays in the server environment. */
  async setMapKeyRestrictions(principal: Principal, id: string, restrictions: string, reason: string, client?: ClientInfoValue) {
    const def = MAP_KEYS.find((k) => k.id === id);
    if (!def) throw new NotFoundException("Key not found.");
    const key = `mapkey:${id}`;
    await this.prisma.$transaction(async (tx) => {
      const old = await tx.adminDocument.findUnique({ where: { key } });
      const value = { restrictions: restrictions.trim() } as Prisma.InputJsonValue;
      await tx.adminDocument.upsert({ where: { key }, create: { key, value, updatedById: principal.id }, update: { value, version: { increment: 1 }, updatedById: principal.id } });
      await this.audit.recordInTx(tx, { ...adminActor(principal, client), action: "MAP_KEY_RESTRICTIONS_CHANGED", resourceType: "MapKey", resourceId: id, oldValue: old?.value, newValue: { restrictions: restrictions.trim() }, reason });
    });
    return (await this.mapKeys()).find((k) => k.id === id);
  }

  private async adminNames(ids: (string | null)[]) {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    const rows = unique.length ? await this.prisma.adminUser.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } }) : [];
    return new Map(rows.map((r) => [r.id, r.name]));
  }
}
