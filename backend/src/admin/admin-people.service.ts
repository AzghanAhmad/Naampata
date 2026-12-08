import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AdminStatus, Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { sha256, randomToken } from "../common/utils/crypto";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import type { AppConfig } from "../config/configuration";
import { EmailService } from "../email/email.service";
import { emailTemplates } from "../email/templates";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { adminActor, revokeAdminSessions } from "./admin-helpers";
import { ListAdminPeopleQueryDto } from "./dto/admin-people.dto";

export const SUPER_ADMIN_KEY = "SUPER_ADMIN";
export const SELF_MESSAGE = "You cannot suspend or remove your own admin account.";
export const LAST_SUPER_MESSAGE = "At least one active Super Admin is required.";
const INVITE_HOURS = 24;

/** States in which a Super Admin account can still sign in. */
const WORKING: AdminStatus[] = ["ACTIVE", "LOCKED"];
/** States that count toward ADMIN_SUPER_MAX (an invited person is about to become active). */
const COUNTED: AdminStatus[] = ["ACTIVE", "LOCKED", "INVITED"];

const personSelect = {
  id: true,
  name: true,
  email: true,
  status: true,
  twoFactorEnabled: true,
  mustResetPassword: true,
  lastLoginAt: true,
  createdAt: true,
  roles: { select: { role: { select: { id: true, key: true, name: true } } } },
} satisfies Prisma.AdminUserSelect;

type PersonRow = Prisma.AdminUserGetPayload<{ select: typeof personSelect }>;

const present = (a: PersonRow) => ({
  id: a.id,
  name: a.name,
  email: a.email,
  state: a.status,
  roles: a.roles.map((r) => r.role),
  twoFactorEnabled: a.twoFactorEnabled,
  mustResetPassword: a.mustResetPassword,
  lastLoginAt: a.lastLoginAt,
  createdAt: a.createdAt,
});

@Injectable()
export class AdminPeopleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly settings: SettingsService,
  ) {}

  async list(query: ListAdminPeopleQueryDto) {
    const search = query.search?.trim();
    const where: Prisma.AdminUserWhereInput = {
      status: query.state,
      roles: query.role ? { some: { roleId: query.role } } : undefined,
      OR: search ? [{ name: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } }] : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.adminUser.findMany({ where, select: personSelect, orderBy: orderByOf(query, ["createdAt", "name", "email", "lastLoginAt", "status"] as const, "createdAt"), ...pageArgs(query) }),
      this.prisma.adminUser.count({ where }),
    ]);
    return paginated(rows.map(present), total, query);
  }

  async create(principal: Principal, dto: { name: string; email: string; roleIds: string[]; reason: string }, client?: ClientInfoValue) {
    const email = dto.email.trim().toLowerCase();
    const roles = await this.loadRoles(dto.roleIds);
    const token = randomToken();
    const expiresAt = new Date(Date.now() + INVITE_HOURS * 3_600_000);

    const created = await this.prisma.$transaction(async (tx) => {
      if (await tx.adminUser.findUnique({ where: { email }, select: { id: true } })) throw new ConflictException("An admin with this email already exists.");
      if (roles.some((r) => r.key === SUPER_ADMIN_KEY)) await this.assertSuperRoom(tx);
      const admin = await tx.adminUser.create({
        data: { email, name: dto.name.trim(), status: "INVITED", createdById: principal.id, roles: { create: roles.map((r) => ({ roleId: r.id })) } },
        select: personSelect,
      });
      await tx.verificationToken.create({ data: { purpose: "ADMIN_INVITE", tokenHash: sha256(token), adminId: admin.id, expiresAt } });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ADMIN_INVITED",
        resourceType: "AdminUser",
        resourceId: admin.id,
        newValue: { email, name: admin.name, roles: roles.map((r) => r.key) },
        reason: dto.reason,
      });
      return admin;
    });
    await this.sendInvite(created.email, token);
    return present(created);
  }

  /** Sends a fresh 24-hour invite to someone still INVITED (for example after the first link expired). */
  async reinvite(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    const admin = await this.mustFind(id);
    if (admin.status !== "INVITED") throw new BadRequestException("Only a person who has not accepted the invite yet can be re-invited.");
    const token = randomToken();
    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.updateMany({ where: { adminId: id, purpose: "ADMIN_INVITE", usedAt: null }, data: { usedAt: new Date() } });
      await tx.verificationToken.create({ data: { purpose: "ADMIN_INVITE", tokenHash: sha256(token), adminId: id, expiresAt: new Date(Date.now() + INVITE_HOURS * 3_600_000) } });
      await this.audit.recordInTx(tx, { ...adminActor(principal, client), action: "ADMIN_REINVITED", resourceType: "AdminUser", resourceId: id, reason });
    });
    await this.sendInvite(admin.email, token);
    return { id, invited: true };
  }

  async changeRoles(principal: Principal, id: string, roleIds: string[], reason: string, client?: ClientInfoValue) {
    const target = await this.mustFind(id);
    if (target.status === "REMOVED") throw new BadRequestException("This admin account has been removed.");
    const roles = await this.loadRoles(roleIds);
    return this.prisma.$transaction(async (tx) => {
      const old = await tx.adminUserRole.findMany({ where: { adminId: id }, select: { role: { select: { key: true } } } });
      const oldKeys = old.map((r) => r.role.key);
      const hadSuper = oldKeys.includes(SUPER_ADMIN_KEY);
      const willHaveSuper = roles.some((r) => r.key === SUPER_ADMIN_KEY);
      if (hadSuper && !willHaveSuper && WORKING.includes(target.status)) await this.assertNotLastSuper(tx, id);
      if (!hadSuper && willHaveSuper && target.status !== "SUSPENDED") await this.assertSuperRoom(tx);

      await tx.adminUserRole.deleteMany({ where: { adminId: id } });
      await tx.adminUserRole.createMany({ data: roles.map((r) => ({ adminId: id, roleId: r.id })) });
      const ended = await revokeAdminSessions(tx, [id]);
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ADMIN_ROLES_CHANGED",
        resourceType: "AdminUser",
        resourceId: id,
        oldValue: { roles: oldKeys },
        newValue: { roles: roles.map((r) => r.key) },
        metadata: { sessionsEnded: ended.count },
        reason,
      });
      return present(await tx.adminUser.findUniqueOrThrow({ where: { id }, select: personSelect }));
    });
  }

  async suspend(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    if (id === principal.id) throw new ForbiddenException(SELF_MESSAGE);
    const target = await this.mustFind(id);
    if (target.status === "REMOVED") throw new BadRequestException("This admin account has been removed.");
    if (target.status === "SUSPENDED") throw new ConflictException("This admin account is already suspended.");
    return this.prisma.$transaction(async (tx) => {
      if (WORKING.includes(target.status) && (await this.isSuper(tx, id))) await this.assertNotLastSuper(tx, id);
      await tx.adminUser.update({ where: { id }, data: { status: "SUSPENDED" } });
      const ended = await revokeAdminSessions(tx, [id]);
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ADMIN_SUSPENDED",
        resourceType: "AdminUser",
        resourceId: id,
        oldValue: { state: target.status },
        newValue: { state: "SUSPENDED" },
        reason,
        metadata: { sessionsEnded: ended.count },
      });
      return { id, state: "SUSPENDED" as const };
    });
  }

  async activate(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    const target = await this.mustFind(id);
    if (target.status !== "SUSPENDED" && target.status !== "LOCKED") throw new BadRequestException("Only a suspended or locked account can be activated.");
    return this.prisma.$transaction(async (tx) => {
      if (target.status === "SUSPENDED" && (await this.isSuper(tx, id))) await this.assertSuperRoom(tx);
      const next: AdminStatus = target.passwordHash ? "ACTIVE" : "INVITED";
      await tx.adminUser.update({ where: { id }, data: { status: next, lockedUntil: null, failedLoginCount: 0 } });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ADMIN_ACTIVATED",
        resourceType: "AdminUser",
        resourceId: id,
        oldValue: { state: target.status },
        newValue: { state: next },
        reason,
      });
      return { id, state: next };
    });
  }

  async remove(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    if (id === principal.id) throw new ForbiddenException(SELF_MESSAGE);
    const target = await this.mustFind(id);
    if (target.status === "REMOVED") throw new BadRequestException("This admin account has already been removed.");
    return this.prisma.$transaction(async (tx) => {
      if (WORKING.includes(target.status) && (await this.isSuper(tx, id))) await this.assertNotLastSuper(tx, id);
      await tx.adminUser.update({ where: { id }, data: { status: "REMOVED" } });
      await revokeAdminSessions(tx, [id]);
      await tx.verificationToken.updateMany({ where: { adminId: id, usedAt: null }, data: { usedAt: new Date() } });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ADMIN_REMOVED",
        resourceType: "AdminUser",
        resourceId: id,
        oldValue: { state: target.status, email: target.email },
        newValue: { state: "REMOVED" },
        reason,
      });
      return { id, state: "REMOVED" as const };
    });
  }

  async forcePasswordReset(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    const target = await this.mustFind(id);
    if (target.status === "REMOVED") throw new BadRequestException("This admin account has been removed.");
    return this.prisma.$transaction(async (tx) => {
      await tx.adminUser.update({ where: { id }, data: { mustResetPassword: true } });
      const ended = await revokeAdminSessions(tx, [id]);
      await this.audit.recordInTx(tx, { ...adminActor(principal, client), action: "ADMIN_PASSWORD_RESET_FORCED", resourceType: "AdminUser", resourceId: id, reason, metadata: { sessionsEnded: ended.count } });
      return { id, mustResetPassword: true };
    });
  }

  async reset2fa(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    const target = await this.mustFind(id);
    if (target.status === "REMOVED") throw new BadRequestException("This admin account has been removed.");
    return this.prisma.$transaction(async (tx) => {
      await tx.adminUser.update({ where: { id }, data: { twoFactorSecret: null, twoFactorEnabled: false, recoveryCodeHash: null } });
      const ended = await revokeAdminSessions(tx, [id]);
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "ADMIN_2FA_RESET",
        resourceType: "AdminUser",
        resourceId: id,
        oldValue: { twoFactorEnabled: target.twoFactorEnabled },
        newValue: { twoFactorEnabled: false },
        reason,
        metadata: { sessionsEnded: ended.count },
      });
      return { id, twoFactorEnabled: false, setupRequiredAtNextLogin: true };
    });
  }

  // ───────────── helpers ─────────────

  private async sendInvite(to: string, token: string) {
    const link = `${this.config.get("frontend", { infer: true }).adminUrl}/invite/${token}`;
    await this.email.send({ to, ...emailTemplates.adminInvite(link) });
  }

  private async mustFind(id: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { id } });
    if (!admin) throw new NotFoundException("Admin account not found.");
    return admin;
  }

  private async loadRoles(roleIds: string[]) {
    const roles = await this.prisma.role.findMany({ where: { id: { in: roleIds } } });
    if (roles.length !== new Set(roleIds).size) throw new BadRequestException("One or more roles do not exist.");
    const bad = roles.filter((r) => r.scope !== "ADMIN" || r.retiredAt);
    if (bad.length) throw new BadRequestException(`These roles cannot be given to an admin: ${bad.map((r) => r.name).join(", ")}.`);
    return roles;
  }

  private async isSuper(tx: Prisma.TransactionClient, adminId: string) {
    return (await tx.adminUserRole.count({ where: { adminId, role: { key: SUPER_ADMIN_KEY } } })) > 0;
  }

  /** Max ADMIN_SUPER_MAX Super Admin accounts count; suspended and removed ones do not. */
  private async assertSuperRoom(tx: Prisma.TransactionClient) {
    const max = await this.settings.get<number>("ADMIN_SUPER_MAX", 3);
    const count = await tx.adminUser.count({ where: { status: { in: COUNTED }, roles: { some: { role: { key: SUPER_ADMIN_KEY } } } } });
    if (count >= max) throw new BadRequestException(`There can be at most ${max} active Super Admin accounts.`);
  }

  private async assertNotLastSuper(tx: Prisma.TransactionClient, adminId: string) {
    const others = await tx.adminUser.count({ where: { id: { not: adminId }, status: { in: WORKING }, roles: { some: { role: { key: SUPER_ADMIN_KEY } } } } });
    if (others < 1) throw new BadRequestException(LAST_SUPER_MESSAGE);
  }
}
