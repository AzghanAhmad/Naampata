import { Injectable } from "@nestjs/common";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";

/** Opens of the same thing by the same admin inside this window are one row (Rulebook 3.2.4: looking is logged, without noise). */
export const OPEN_COLLAPSE_SECONDS = 60;

export type OpenAction = "ACCOUNT_OPENED" | "LISTING_OPENED" | "ITEM_OPENED" | "CHAT_OPENED";

/**
 * Investigation access log (Rulebook 3.2.4, AP 3.6, AP 4.13). Every time an admin opens an account, a business listing,
 * or an item (offer, event, auction, opportunity, review) one audit row is written: actor, target, IP, time.
 * A repeat open of the same target by the same admin within 60 seconds is collapsed into the first row.
 */
@Injectable()
export class OpenLogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Returns true when a row was written, false when it collapsed into a recent one. Never throws. */
  async logOpen(
    admin: Pick<Principal, "id" | "type" | "roles"> | undefined,
    action: OpenAction,
    resourceType: string,
    resourceId: string,
    client?: Pick<ClientInfoValue, "ipAddress" | "userAgent">,
    extra?: { reason?: string; metadata?: Record<string, unknown> },
  ): Promise<boolean> {
    if (!admin || admin.type !== "ADMIN") return false;
    try {
      // A chat open carries its own reason, so each one is kept; the other opens collapse.
      if (action !== "CHAT_OPENED") {
        const since = new Date(Date.now() - OPEN_COLLAPSE_SECONDS * 1000);
        const recent = await this.prisma.auditLog.findFirst({ where: { actorId: admin.id, action, resourceId, createdAt: { gte: since } }, select: { id: true } });
        if (recent) return false;
      }
      await this.audit.record({
        actorId: admin.id,
        actorType: "ADMIN",
        roleUsed: admin.roles[0] ?? null,
        action,
        resourceType,
        resourceId,
        reason: extra?.reason ?? null,
        metadata: extra?.metadata,
        ipAddress: client?.ipAddress ?? null,
        userAgent: client?.userAgent ?? null,
      });
      return true;
    } catch {
      return false;
    }
  }
}
