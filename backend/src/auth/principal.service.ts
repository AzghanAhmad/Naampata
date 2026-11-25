import { Injectable } from "@nestjs/common";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { SESSION_USER_STATUSES } from "./auth.constants";

type RoleRows = { role: { key: string; retiredAt: Date | null; permissions: { permission: { key: string } }[] } }[];

const roleSelect = { select: { role: { select: { key: true, retiredAt: true, permissions: { select: { permission: { select: { key: true } } } } } } } } as const;

const flatten = (rows: RoleRows) => {
  const live = rows.filter((r) => !r.role.retiredAt);
  return {
    roles: [...new Set(live.map((r) => r.role.key))],
    permissions: [...new Set(live.flatMap((r) => r.role.permissions.map((p) => p.permission.key)))],
  };
};

/** Loads a fresh Principal (roles, permissions) from the database. Returns null when the account may no longer hold a session. */
@Injectable()
export class PrincipalService {
  constructor(private readonly prisma: PrismaService) {}

  async load(type: "USER" | "ADMIN", id: string, sessionId?: string): Promise<Principal | null> {
    if (type === "ADMIN") {
      const admin = await this.prisma.adminUser.findUnique({ where: { id }, select: { id: true, email: true, status: true, roles: roleSelect } });
      if (!admin || admin.status !== "ACTIVE") return null;
      return { id: admin.id, type, email: admin.email, sessionId, ...flatten(admin.roles) };
    }
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, status: true, roles: roleSelect, business: { select: { id: true } }, memberships: { select: { businessId: true }, take: 1 } },
    });
    if (!user || !(SESSION_USER_STATUSES as readonly string[]).includes(user.status)) return null;
    return { id: user.id, type, email: user.email, sessionId, businessId: user.business?.id ?? user.memberships[0]?.businessId ?? null, ...flatten(user.roles) };
  }
}
