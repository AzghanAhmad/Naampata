import { ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ActorType, BusinessStatus, NotificationCategory, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import type { Principal } from "../common/interfaces/principal";

type Action = "approve" | "reject" | "suspend" | "restore";

interface Transition {
  from: BusinessStatus;
  to: BusinessStatus;
  audit: string;
  title: string;
  body: (name: string, reason?: string) => string;
}

/** The only moves an admin may make (BL 11). Anything else is refused, so a status can never be set arbitrarily. */
export const TRANSITIONS: Record<Action, Transition> = {
  approve: { from: BusinessStatus.PENDING, to: BusinessStatus.LIVE, audit: "BUSINESS_APPROVED", title: "Your business is live", body: (n) => `${n} has been approved and is now visible to everyone.` },
  reject: { from: BusinessStatus.PENDING, to: BusinessStatus.REJECTED, audit: "BUSINESS_REJECTED", title: "Your business was not approved", body: (n, r) => `${n} was not approved. Reason: ${r}` },
  suspend: { from: BusinessStatus.LIVE, to: BusinessStatus.SUSPENDED, audit: "BUSINESS_SUSPENDED", title: "Your business was suspended", body: (n, r) => `${n} was suspended. Reason: ${r}` },
  restore: { from: BusinessStatus.SUSPENDED, to: BusinessStatus.LIVE, audit: "BUSINESS_RESTORED", title: "Your business is live again", body: (n) => `${n} was restored and is visible again.` },
};

@Injectable()
export class BusinessModerationService {
  private readonly logger = new Logger(BusinessModerationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  approve(id: string, admin: Principal, reason?: string, ip?: string, ua?: string) {
    // The reason is required by the API (ApproveDto) and stored as the audit row reason (AP 4.4).
    return this.apply("approve", id, admin, reason, undefined, ip, ua);
  }
  reject(id: string, admin: Principal, reason: string, ip?: string, ua?: string) {
    return this.apply("reject", id, admin, reason, undefined, ip, ua);
  }
  suspend(id: string, admin: Principal, reason: string, ip?: string, ua?: string) {
    return this.apply("suspend", id, admin, reason, undefined, ip, ua);
  }
  restore(id: string, admin: Principal, reason?: string, ip?: string, ua?: string) {
    return this.apply("restore", id, admin, reason, undefined, ip, ua);
  }

  /** Status change, side fields and audit row commit together; the owner notification follows and never blocks. */
  private async apply(action: Action, id: string, admin: Principal, reason: string | undefined, note: string | undefined, ip?: string, ua?: string) {
    const t = TRANSITIONS[action];
    const business = await this.prisma.business.findUnique({ where: { id }, select: { id: true, ownerId: true, name: true, status: true } });
    if (!business) throw new NotFoundException("Business not found.");

    const data: Prisma.BusinessUncheckedUpdateManyInput = { status: t.to };
    const now = new Date();
    if (action === "approve") Object.assign(data, { approvedAt: now, rejectedReason: null, suspendedReason: null, publishedAt: now });
    if (action === "reject") data.rejectedReason = reason;
    if (action === "suspend") data.suspendedReason = reason;
    if (action === "restore") data.suspendedReason = null;

    await this.prisma.$transaction(async (tx) => {
      // The status filter makes the transition atomic: two admins acting at once cannot both succeed.
      const res = await tx.business.updateMany({ where: { id, status: t.from }, data });
      if (res.count === 0) throw new ConflictException(`Only a ${t.from.toLowerCase()} business can be moved to ${t.to.toLowerCase()} (it is ${business.status.toLowerCase()}).`);
      await this.audit.recordInTx(tx, {
        actorId: admin.id,
        actorType: ActorType.ADMIN,
        roleUsed: admin.roles[0] ?? null,
        action: t.audit,
        resourceType: "Business",
        resourceId: id,
        oldValue: { status: t.from },
        newValue: { status: t.to },
        reason: reason ?? null,
        note: note ?? null,
        ipAddress: ip,
        userAgent: ua,
      });
    });

    try {
      await this.notifications.notify(business.ownerId, { category: NotificationCategory.BUSINESS, title: t.title, body: t.body(business.name, reason), href: "/business" });
    } catch (e) {
      this.logger.warn(`Owner notification failed for business ${id}: ${(e as Error).message}`);
    }
    return { id, status: t.to };
  }
}
