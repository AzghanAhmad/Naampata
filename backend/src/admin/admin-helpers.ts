import { Prisma } from "@prisma/client";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";

/** Audit fields shared by every admin action: who, which role's key was used, and where from. */
export function adminActor(principal: Principal, client?: ClientInfoValue) {
  return {
    actorId: principal.id,
    actorType: "ADMIN" as const,
    roleUsed: principal.roles[0] ?? null,
    ipAddress: client?.ipAddress ?? null,
    userAgent: client?.userAgent ?? null,
  };
}

/** Ends every live refresh session of the given admin accounts. */
export function revokeAdminSessions(tx: Prisma.TransactionClient, adminIds: string[]) {
  return tx.session.updateMany({ where: { adminId: { in: adminIds }, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Ends every live refresh session of one app user. */
export function revokeUserSessions(tx: Prisma.TransactionClient, userId: string) {
  return tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}
