import { Injectable, Logger } from "@nestjs/common";
import { ActorType, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { AuditQueryDto } from "./dto/audit-query.dto";

export interface AuditEntry {
  actorId?: string | null;
  actorType: ActorType;
  /** The role whose key allowed the action (AP 2.4). */
  roleUsed?: string | null;
  /** Upper snake case, for example BUSINESS_APPROVED. */
  action: string;
  resourceType: string;
  resourceId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
  note?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const SECRET_KEY = /pass(word)?|secret|token|hash|authorization|cookie|otp|recovery|credential/i;

/** Removes anything secret-looking before it is stored: audit rows never hold passwords or tokens. */
export function scrub(value: unknown, depth = 0): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  if (depth > 6) return "[truncated]";
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1) ?? null) as Prisma.InputJsonValue;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    const out: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY.test(k) ? "[redacted]" : (scrub(v, depth + 1) ?? null);
    }
    return out;
  }
  return value as Prisma.InputJsonValue;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  private data(e: AuditEntry): Prisma.AuditLogUncheckedCreateInput {
    return {
      actorId: e.actorId ?? null,
      actorType: e.actorType,
      roleUsed: e.roleUsed ?? null,
      action: e.action,
      resourceType: e.resourceType,
      resourceId: e.resourceId ?? null,
      oldValue: scrub(e.oldValue),
      newValue: scrub(e.newValue),
      reason: e.reason ?? null,
      note: e.note ?? null,
      metadata: scrub(e.metadata),
      ipAddress: e.ipAddress ?? null,
      userAgent: e.userAgent ?? null,
    };
  }

  /** Writes inside the caller's transaction, so the action and its log row succeed or fail together. */
  recordInTx(tx: Prisma.TransactionClient, entry: AuditEntry) {
    return tx.auditLog.create({ data: this.data(entry) });
  }

  /** Stand-alone write for events that have no transaction. A logging failure never breaks the request. */
  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({ data: this.data(entry) });
    } catch (e) {
      this.logger.error(`Audit write failed for ${entry.action}: ${(e as Error).message}`);
    }
  }

  async list(query: AuditQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      actorId: query.actorId,
      actorType: query.actorType,
      action: query.action ? { contains: query.action, mode: "insensitive" } : undefined,
      resourceType: resourceTypeFilter(query.resourceType),
      resourceId: query.resourceId,
      createdAt: { gte: query.from, lte: query.to },
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, orderBy: orderByOf(query, ["createdAt", "action"] as const, "createdAt"), ...pageArgs(query) }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paginated(await this.withLabels(rows), total, query);
  }

  /**
   * Adds `actorName` (admin name) and `resourceLabel` to rows so the panel never shows a role or a raw model name:
   * an Item row says Offer, Event, Auction or Opportunity (older rows say "Listing" and are resolved from the item's kind).
   */
  async withLabels<T extends { actorId: string | null; actorType: ActorType; resourceType: string; resourceId: string | null; metadata?: Prisma.JsonValue | null }>(rows: T[]) {
    const adminIds = [...new Set(rows.filter((r) => r.actorType === "ADMIN" && r.actorId).map((r) => r.actorId as string))];
    const itemIds = [...new Set(rows.filter((r) => ITEM_TYPES.includes(r.resourceType) && r.resourceId).map((r) => r.resourceId as string))];
    const [admins, items] = await Promise.all([
      adminIds.length ? this.prisma.adminUser.findMany({ where: { id: { in: adminIds } }, select: { id: true, name: true } }) : [],
      itemIds.length ? this.prisma.listing.findMany({ where: { id: { in: itemIds } }, select: { id: true, kind: true } }) : [],
    ]);
    const names = new Map(admins.map((a) => [a.id, a.name]));
    const kinds = new Map(items.map((i) => [i.id, ITEM_KIND_LABEL[i.kind] ?? "Item"]));
    return rows.map((r) => {
      const metaKind = r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata) ? (r.metadata as Record<string, unknown>).kind : undefined;
      const label = ITEM_TYPES.includes(r.resourceType) ? ((r.resourceId && kinds.get(r.resourceId)) || (typeof metaKind === "string" ? ITEM_KIND_LABEL[metaKind] : undefined) || "Item") : r.resourceType === "Business" ? "Business listing" : r.resourceType;
      return { ...r, actorName: r.actorId ? (names.get(r.actorId) ?? null) : null, resourceLabel: label };
    });
  }
}

/** Types an item (offer, event, auction, opportunity) is stored under: "Item" now, "Listing" in older rows. */
export const ITEM_TYPES = ["Item", "Listing"];
export const ITEM_KIND_LABEL: Record<string, string> = { OFFER: "Offer", EVENT: "Event", AUCTION: "Auction", OPPORTUNITY: "Opportunity" };

/** Filtering by Item or Listing finds both spellings, so an item's history is whole. */
function resourceTypeFilter(t?: string): string | { in: string[] } | undefined {
  if (!t) return undefined;
  return ITEM_TYPES.includes(t) ? { in: ITEM_TYPES } : t;
}
