import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { adminActor, revokeAdminSessions } from "../admin/admin-helpers";
import { AuditService } from "../audit/audit.service";
import { PERMISSION_CATALOG } from "../common/constants/permissions";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { CreateRoleDto, UpdateRoleDto } from "./dto/role.dto";
import { DEFAULT_ADMIN_ROLES_MAX, FORBIDDEN_CUSTOM_PERMISSION } from "./role.constants";

const KNOWN_KEYS = new Set<string>(PERMISSION_CATALOG.map((p) => p.key));
const SYSTEM_ROLE_MESSAGE = "Built-in roles are not editable.";

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
  ) {}

  async list() {
    const roles = await this.prisma.role.findMany({
      where: { scope: "ADMIN", retiredAt: null },
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      include: { _count: { select: { permissions: true, adminUsers: true } } },
    });
    return roles.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      builtInNote: r.isSystem ? "built-in, not editable" : null,
      permissionCount: r._count.permissions,
      holderCount: r._count.adminUsers,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
  }

  /** Throws unless every key is in the master list and none is a CSAM key. */
  validatePermissionKeys(keys: string[]) {
    const csam = keys.filter((k) => FORBIDDEN_CUSTOM_PERMISSION.test(k));
    if (csam.length) throw new BadRequestException("A role you create can never hold the CSAM permission. It exists only on the built-in CSAM Reviewer role.");
    const unknown = keys.filter((k) => !KNOWN_KEYS.has(k));
    if (unknown.length) throw new BadRequestException(`Unknown permission keys: ${unknown.join(", ")}.`);
  }

  private deriveKey(name: string) {
    const slug = name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return `CUSTOM_${slug || "ROLE"}`;
  }

  async create(principal: Principal, dto: CreateRoleDto, client?: ClientInfoValue) {
    const name = dto.name.trim();
    this.validatePermissionKeys(dto.permissions);
    const max = await this.settings.get<number>("ADMIN_ROLES_MAX", DEFAULT_ADMIN_ROLES_MAX);
    const key = this.deriveKey(name);

    return this.prisma.$transaction(async (tx) => {
      const customCount = await tx.role.count({ where: { scope: "ADMIN", isSystem: false, retiredAt: null } });
      if (customCount >= max) throw new BadRequestException(`You can have at most ${max} custom roles.`);
      const clash = await tx.role.findFirst({ where: { OR: [{ name: { equals: name, mode: "insensitive" } }, { key }] }, select: { id: true } });
      if (clash) throw new ConflictException("A role with this name already exists.");

      const role = await tx.role.create({ data: { key, name, description: dto.description?.trim() || null, scope: "ADMIN", isSystem: false } });
      await this.writePermissions(tx, role.id, dto.permissions);
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ROLE_CREATED",
        resourceType: "Role",
        resourceId: role.id,
        newValue: { name, key, permissions: dto.permissions },
        reason: dto.reason,
      });
      return { id: role.id, key: role.key, name: role.name, description: role.description, isSystem: false, permissions: [...dto.permissions].sort() };
    });
  }

  async update(principal: Principal, id: string, dto: UpdateRoleDto, client?: ClientInfoValue) {
    const role = await this.mustFind(id);
    if (role.isSystem) throw new ForbiddenException(SYSTEM_ROLE_MESSAGE);
    if (role.retiredAt) throw new BadRequestException("This role has been retired.");
    const name = dto.name?.trim();
    if (name && name.toLowerCase() !== role.name.toLowerCase()) {
      const clash = await this.prisma.role.findFirst({ where: { name: { equals: name, mode: "insensitive" }, NOT: { id } }, select: { id: true } });
      if (clash) throw new ConflictException("A role with this name already exists.");
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.role.update({ where: { id }, data: { name: name ?? undefined, description: dto.description === undefined ? undefined : dto.description.trim() || null } });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ROLE_UPDATED",
        resourceType: "Role",
        resourceId: id,
        oldValue: { name: role.name, description: role.description },
        newValue: { name: updated.name, description: updated.description },
        reason: dto.reason,
      });
      return { id: updated.id, key: updated.key, name: updated.name, description: updated.description, isSystem: updated.isSystem };
    });
  }

  /** Retires a custom role. Refused while any admin still holds it. */
  async remove(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    const role = await this.mustFind(id);
    if (role.isSystem) throw new ForbiddenException(SYSTEM_ROLE_MESSAGE);
    if (role.retiredAt) throw new BadRequestException("This role is already retired.");
    return this.prisma.$transaction(async (tx) => {
      const holders = await tx.adminUserRole.findMany({
        where: { roleId: id, admin: { status: { not: "REMOVED" } } },
        select: { admin: { select: { id: true, name: true, email: true } } },
      });
      if (holders.length) {
        const names = holders.map((h) => `${h.admin.name} <${h.admin.email}>`).join(", ");
        throw new ConflictException(`This role is still held by ${holders.length} admin(s): ${names}. Change their roles first.`);
      }
      await tx.role.update({ where: { id }, data: { retiredAt: new Date() } });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ROLE_RETIRED",
        resourceType: "Role",
        resourceId: id,
        oldValue: { name: role.name },
        reason,
      });
      return { id, retired: true };
    });
  }

  async getPermissions(id: string) {
    const role = await this.mustFind(id);
    const rows = await this.prisma.rolePermission.findMany({ where: { roleId: id }, select: { permission: { select: { key: true, group: true, description: true } } } });
    const permissions = rows.map((r) => r.permission).sort((a, b) => a.key.localeCompare(b.key));
    return { roleId: role.id, roleKey: role.key, isSystem: role.isSystem, permissions };
  }

  /** Replaces a role's whole permission set. Every holder's sessions end so the change applies at once (AP 4.12). */
  async setPermissions(principal: Principal, id: string, keys: string[], reason: string, client?: ClientInfoValue) {
    const role = await this.mustFind(id);
    if (role.isSystem) throw new ForbiddenException(SYSTEM_ROLE_MESSAGE);
    if (role.retiredAt) throw new BadRequestException("This role has been retired.");
    this.validatePermissionKeys(keys);

    return this.prisma.$transaction(async (tx) => {
      const oldRows = await tx.rolePermission.findMany({ where: { roleId: id }, select: { permission: { select: { key: true } } } });
      const oldKeys = oldRows.map((r) => r.permission.key).sort();
      await this.writePermissions(tx, id, keys);
      const holders = await tx.adminUserRole.findMany({ where: { roleId: id }, select: { adminId: true } });
      const adminIds = holders.map((h) => h.adminId);
      let sessionsEnded = 0;
      if (adminIds.length) sessionsEnded = (await revokeAdminSessions(tx, adminIds)).count;
      const newKeys = [...keys].sort();
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ROLE_PERMISSIONS_UPDATED",
        resourceType: "Role",
        resourceId: id,
        oldValue: { permissions: oldKeys },
        newValue: { permissions: newKeys },
        reason,
        metadata: { holders: adminIds.length, sessionsEnded },
      });
      return { roleId: id, permissions: newKeys, holdersAffected: adminIds.length, sessionsEnded };
    });
  }

  private async writePermissions(tx: Prisma.TransactionClient, roleId: string, keys: string[]) {
    // Make sure each catalogue key has a Permission row (a seed normally does this).
    const catalogue = new Map(PERMISSION_CATALOG.map((p) => [p.key as string, p]));
    for (const key of keys) {
      const p = catalogue.get(key)!;
      await tx.permission.upsert({ where: { key }, update: {}, create: { key, group: p.group, description: p.description } });
    }
    const perms = keys.length ? await tx.permission.findMany({ where: { key: { in: keys } }, select: { id: true } }) : [];
    await tx.rolePermission.deleteMany({ where: { roleId } });
    if (perms.length) await tx.rolePermission.createMany({ data: perms.map((p) => ({ roleId, permissionId: p.id })) });
  }

  private async mustFind(id: string) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role || role.scope !== "ADMIN") throw new NotFoundException("Role not found.");
    return role;
  }
}
