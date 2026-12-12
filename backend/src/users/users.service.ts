import { BadRequestException, HttpException, HttpStatus, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { NotificationCategory, Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { DELETION_RECOVERY_DAYS } from "../auth/auth.constants";
import { PasswordService } from "../auth/password.service";
import { SessionService } from "../auth/session.service";
import type { ClientInfoValue } from "../common/decorators";
import type { PaginationQueryDto } from "../common/dto/pagination.dto";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { isLockedCategory } from "../notifications/notifications.constants";
import type { UpdateNotificationPreferencesDto, UpdateProfileDto } from "./dto/users.dto";

export const NAME_CHANGES_PER_30D = 5;
const NAME_WINDOW_MS = 30 * 86_400_000;
const COUNTRY_WINDOW_MS = 24 * 3_600_000;

const tooMany = (message: string, code: string) => new HttpException({ code, message }, HttpStatus.TOO_MANY_REQUESTS);

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  private async view(userId: string, principal?: Principal) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        displayName: true,
        countryCode: true,
        phone: true,
        status: true,
        emailVerifiedAt: true,
        passwordHash: true,
        googleLinkedAt: true,
        appleLinkedAt: true,
        marketingOptIn: true,
        lastLoginAt: true,
        createdAt: true,
        profile: { select: { avatarUrl: true, bio: true, timeZone: true, preferences: true } },
        roles: { select: { role: { select: { key: true } } } },
        business: { select: { id: true, name: true, slug: true, status: true } },
        memberships: { where: { business: { status: { not: "DELETED" } } }, orderBy: { createdAt: "asc" }, take: 1, select: { role: true, business: { select: { id: true, name: true, slug: true, status: true } } } },
      },
    });
    if (!user) throw new NotFoundException("Account not found.");
    // AL 4.5: when the country may be changed again (24 hours after the last change).
    let lastCountryChange: { createdAt: Date } | null = null;
    try {
      lastCountryChange = await this.prisma.auditLog.findFirst({ where: { action: "ACCOUNT_COUNTRY_CHANGED", resourceType: "User", resourceId: userId, createdAt: { gte: new Date(Date.now() - COUNTRY_WINDOW_MS) } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    } catch {
      /* the cooldown note is optional; the API still enforces the limit */
    }
    return {
      id: user.id,
      email: user.email,
      emailVerified: !!user.emailVerifiedAt,
      // Every way this account can sign in (Settings > Sign-in methods).
      signInMethods: [...(user.passwordHash ? ["EMAIL"] : []), ...(user.googleLinkedAt ? ["GOOGLE"] : []), ...(user.appleLinkedAt ? ["APPLE"] : [])],
      firstName: user.firstName,
      lastName: user.lastName,
      displayName: user.displayName,
      countryCode: user.countryCode,
      countryChangeAvailableAt: lastCountryChange ? new Date(lastCountryChange.createdAt.getTime() + COUNTRY_WINDOW_MS) : null,
      phone: user.phone,
      status: user.status,
      marketingOptIn: user.marketingOptIn,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      profile: user.profile ?? { avatarUrl: null, bio: null, timeZone: null, preferences: {} },
      roles: principal?.roles ?? user.roles.map((r) => r.role.key),
      permissions: principal?.permissions ?? [],
      // A manager or staff member sees the business they help run, just like its owner.
      business: user.business ?? user.memberships?.[0]?.business ?? null,
      businessRole: user.business ? "OWNER" : (user.memberships?.[0]?.role ?? null),
    };
  }

  getMe(principal: Principal) {
    return this.view(principal.id, principal);
  }

  async updateMe(principal: Principal, dto: UpdateProfileDto, client: ClientInfoValue) {
    const current = await this.prisma.user.findUnique({ where: { id: principal.id }, select: { firstName: true, lastName: true, countryCode: true, phone: true } });
    if (!current) throw new NotFoundException("Account not found.");
    const now = Date.now();

    const nameChanged = (dto.firstName !== undefined && dto.firstName !== current.firstName) || (dto.lastName !== undefined && dto.lastName !== current.lastName);
    if (nameChanged) {
      const used = await this.prisma.auditLog.count({ where: { action: "ACCOUNT_NAME_CHANGED", resourceType: "User", resourceId: principal.id, createdAt: { gte: new Date(now - NAME_WINDOW_MS) } } });
      if (used >= NAME_CHANGES_PER_30D) throw tooMany(`You can change your name ${NAME_CHANGES_PER_30D} times in 30 days. Try again later.`, "NAME_CHANGE_LIMIT");
    }
    const countryChanged = dto.countryCode !== undefined && dto.countryCode !== current.countryCode;
    if (countryChanged) {
      const known = await this.prisma.country.findUnique({ where: { code: dto.countryCode! }, select: { code: true } });
      if (!known) throw new BadRequestException("Choose a country from the list.");
      const recent = await this.prisma.auditLog.count({ where: { action: "ACCOUNT_COUNTRY_CHANGED", resourceType: "User", resourceId: principal.id, createdAt: { gte: new Date(now - COUNTRY_WINDOW_MS) } } });
      if (recent > 0) throw tooMany("You can change your country once every 24 hours.", "COUNTRY_CHANGE_LIMIT");
    }
    const phoneChanged = dto.phone !== undefined && dto.phone !== current.phone;

    const firstName = dto.firstName ?? current.firstName;
    const lastName = dto.lastName ?? current.lastName;
    const initial = lastName.trim().charAt(0).toUpperCase();
    const userData: Prisma.UserUpdateInput = {};
    if (dto.firstName !== undefined) userData.firstName = dto.firstName;
    if (dto.lastName !== undefined) userData.lastName = dto.lastName;
    if (nameChanged) userData.displayName = initial ? `${firstName} ${initial}.` : firstName;
    if (dto.countryCode !== undefined) userData.countryCode = dto.countryCode;
    if (dto.phone !== undefined) userData.phone = dto.phone;
    const profileData: Prisma.UserProfileUpdateInput = {};
    if (dto.bio !== undefined) profileData.bio = dto.bio;
    if (dto.timeZone !== undefined) profileData.timeZone = dto.timeZone;
    if (dto.avatarUrl !== undefined) profileData.avatarUrl = dto.avatarUrl;
    if (dto.preferences !== undefined) profileData.preferences = dto.preferences as Prisma.InputJsonObject;

    const meta = { ipAddress: client.ipAddress, userAgent: client.userAgent };
    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(userData).length) await tx.user.update({ where: { id: principal.id }, data: userData });
      if (Object.keys(profileData).length) await tx.userProfile.upsert({ where: { userId: principal.id }, create: { ...(profileData as Prisma.UserProfileUncheckedCreateInput), userId: principal.id }, update: profileData });
      const base = { actorId: principal.id, actorType: "USER" as const, resourceType: "User", resourceId: principal.id, ...meta };
      if (nameChanged) await this.audit.recordInTx(tx, { ...base, action: "ACCOUNT_NAME_CHANGED", oldValue: { firstName: current.firstName, lastName: current.lastName }, newValue: { firstName, lastName } });
      if (countryChanged) await this.audit.recordInTx(tx, { ...base, action: "ACCOUNT_COUNTRY_CHANGED", oldValue: { countryCode: current.countryCode }, newValue: { countryCode: dto.countryCode } });
      if (phoneChanged) await this.audit.recordInTx(tx, { ...base, action: "ACCOUNT_PHONE_CHANGED", note: "Phone is not verified" });
    });
    return this.view(principal.id, principal);
  }

  async deleteMe(principal: Principal, password: string, client: ClientInfoValue) {
    const user = await this.prisma.user.findUnique({ where: { id: principal.id }, select: { id: true, passwordHash: true, status: true } });
    if (!user) throw new NotFoundException("Account not found.");
    if (!user.passwordHash) throw new BadRequestException("Set a password before deleting this account.");
    if (!(await this.passwords.verify(user.passwordHash, password))) throw new UnauthorizedException("Wrong password.");

    const requestedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { status: "DELETION_PENDING", deletionRequestedAt: requestedAt } });
      await this.sessions.revokeAll({ type: "USER", id: user.id }, undefined, tx);
      await this.audit.recordInTx(tx, { actorId: user.id, actorType: "USER", action: "ACCOUNT_DELETION_REQUESTED", resourceType: "User", resourceId: user.id, oldValue: { status: user.status }, ipAddress: client.ipAddress, userAgent: client.userAgent });
    });
    const recoverUntil = new Date(requestedAt.getTime() + DELETION_RECOVERY_DAYS * 86_400_000);
    return { message: `Your account is scheduled for deletion. Sign in again before ${recoverUntil.toISOString().slice(0, 10)} to keep it.`, recoverUntil };
  }

  async activity(principal: Principal, query: PaginationQueryDto) {
    const where = { resourceType: "User", resourceId: principal.id };
    const [rows, total, sessions] = await Promise.all([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (query.page - 1) * query.limit, take: query.limit, select: { id: true, action: true, actorType: true, reason: true, note: true, createdAt: true } }),
      this.prisma.auditLog.count({ where }),
      this.listSessions(principal),
    ]);
    return {
      history: {
        items: rows.map((r) => ({ id: r.id, action: r.action, by: r.actorType === "ADMIN" ? "NAAMPATA team" : "You", reason: r.reason, note: r.note, at: r.createdAt })),
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
      sessions,
    };
  }

  async listSessions(principal: Principal) {
    const rows = await this.prisma.session.findMany({
      where: { userId: principal.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, lastUsedAt: true },
    });
    return rows.map((s) => ({ ...s, current: s.id === principal.sessionId }));
  }

  async endSession(principal: Principal, sessionId: string, client: ClientInfoValue) {
    const res = await this.prisma.session.updateMany({ where: { id: sessionId, userId: principal.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (res.count === 0) throw new NotFoundException("Session not found.");
    await this.audit.record({ actorId: principal.id, actorType: "USER", action: "SESSION_ENDED", resourceType: "User", resourceId: principal.id, metadata: { sessionId }, ipAddress: client.ipAddress, userAgent: client.userAgent });
    return { id: sessionId, ended: true };
  }

  async setMarketing(principal: Principal, optIn: boolean, client: ClientInfoValue) {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: principal.id }, data: { marketingOptIn: optIn } });
      await tx.notificationPreference.upsert({
        where: { userId_category: { userId: principal.id, category: "MARKETING" } },
        create: { userId: principal.id, category: "MARKETING", email: optIn },
        update: { email: optIn },
      });
      await this.audit.recordInTx(tx, { actorId: principal.id, actorType: "USER", action: "MARKETING_CONSENT_CHANGED", resourceType: "User", resourceId: principal.id, newValue: { optIn }, ipAddress: client.ipAddress, userAgent: client.userAgent });
    });
    return { marketingOptIn: optIn };
  }

  async getNotificationPreferences(userId: string) {
    const rows = await this.prisma.notificationPreference.findMany({ where: { userId } });
    const byCategory = new Map(rows.map((r) => [r.category, r]));
    return Object.values(NotificationCategory).map((category) => {
      const row = byCategory.get(category);
      const locked = isLockedCategory(category);
      return { category, inApp: locked ? true : (row?.inApp ?? true), email: locked ? true : (row?.email ?? true), locked };
    });
  }

  async updateNotificationPreferences(principal: Principal, dto: UpdateNotificationPreferencesDto) {
    for (const p of dto.preferences) {
      if (isLockedCategory(p.category) && (p.inApp === false || p.email === false)) throw new BadRequestException(`${p.category} notifications cannot be switched off.`);
    }
    await this.prisma.$transaction(async (tx) => {
      for (const p of dto.preferences) {
        if (isLockedCategory(p.category)) continue; // always on; nothing to store
        await tx.notificationPreference.upsert({
          where: { userId_category: { userId: principal.id, category: p.category } },
          create: { userId: principal.id, category: p.category, inApp: p.inApp ?? true, email: p.email ?? true },
          update: { ...(p.inApp !== undefined ? { inApp: p.inApp } : {}), ...(p.email !== undefined ? { email: p.email } : {}) },
        });
        if (p.category === "MARKETING" && p.email !== undefined) await tx.user.update({ where: { id: principal.id }, data: { marketingOptIn: p.email } });
      }
    });
    return this.getNotificationPreferences(principal.id);
  }
}
