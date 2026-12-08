import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { RoleScope } from "@prisma/client";
import { PERMISSION_CATALOG, ROLE_DEFINITIONS } from "../common/constants/permissions";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Makes sure an existing database has every built-in role and permission key (for example CSAM Reviewer and Affiliate
 * Manager, added after the first seed). Create-only and idempotent: a role or permission that exists is never changed,
 * except that the Super Admin is given any newly added key (never the CSAM key). Never blocks or fails the start.
 * Turn it off with ROLES_BOOTSTRAP=false.
 */
@Injectable()
export class RolesBootstrapService implements OnApplicationBootstrap {
  private readonly log = new Logger(RolesBootstrapService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap() {
    if (process.env.ROLES_BOOTSTRAP === "false" || process.env.NODE_ENV === "test") return;
    try {
      const created = await this.ensure();
      if (created.length) this.log.log(`Added built-in roles: ${created.join(", ")}.`);
    } catch (e) {
      this.log.warn(`Role bootstrap skipped: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** Returns the keys of the roles that were created. */
  async ensure(): Promise<string[]> {
    for (const p of PERMISSION_CATALOG) {
      await this.prisma.permission.upsert({ where: { key: p.key }, update: {}, create: { key: p.key, group: p.group, description: p.description } });
    }
    const perms = await this.prisma.permission.findMany({ select: { id: true, key: true } });
    const byKey = new Map(perms.map((p) => [p.key, p.id]));
    const created: string[] = [];
    for (const r of ROLE_DEFINITIONS) {
      const existing = await this.prisma.role.findUnique({ where: { key: r.key }, select: { id: true } });
      if (existing) {
        if (r.key === "SUPER_ADMIN") {
          await this.prisma.rolePermission.createMany({ data: r.permissions.map((k) => ({ roleId: existing.id, permissionId: byKey.get(k)! })), skipDuplicates: true });
        }
        continue;
      }
      const role = await this.prisma.role.create({ data: { key: r.key, name: r.name, description: r.description, scope: r.scope as RoleScope, isSystem: true } });
      await this.prisma.rolePermission.createMany({ data: r.permissions.map((k) => ({ roleId: role.id, permissionId: byKey.get(k)! })), skipDuplicates: true });
      created.push(r.key);
    }
    return created;
  }
}
