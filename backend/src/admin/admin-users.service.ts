import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma, UserStatus } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import type { Principal } from "../common/interfaces/principal";
import { orderByOf, pageArgs, paginated } from "../common/utils/pagination";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { adminActor, revokeUserSessions } from "./admin-helpers";
import { ListUsersQueryDto, UpdateUserDto } from "./dto/admin-users.dto";

/** Fields an admin may see. The password hash is never selected. */
const userSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  displayName: true,
  countryCode: true,
  phone: true,
  status: true,
  emailVerifiedAt: true,
  marketingOptIn: true,
  lastLoginAt: true,
  deletionRequestedAt: true,
  requestsRestrictedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

const UNTOUCHABLE: UserStatus[] = ["DELETED", "DELETION_PENDING"];

@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(query: ListUsersQueryDto) {
    const search = query.search?.trim();
    const where: Prisma.UserWhereInput = {
      status: query.status,
      countryCode: query.countryCode?.toUpperCase(),
      createdAt: query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
      OR: search
        ? [
            { email: { contains: search, mode: "insensitive" } },
            { displayName: { contains: search, mode: "insensitive" } },
            { firstName: { contains: search, mode: "insensitive" } },
            { lastName: { contains: search, mode: "insensitive" } },
          ]
        : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({ where, select: userSelect, orderBy: orderByOf(query, ["createdAt", "email", "displayName", "lastLoginAt", "status"] as const, "createdAt"), ...pageArgs(query) }),
      this.prisma.user.count({ where }),
    ]);
    return paginated(rows, total, query);
  }

  async detail(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        ...userSelect,
        profile: { select: { avatarUrl: true, bio: true, timeZone: true } },
        roles: { select: { role: { select: { key: true, name: true } } } },
        business: { select: { id: true, name: true, slug: true, code: true, status: true, plan: true, createdAt: true } },
      },
    });
    if (!user) throw new NotFoundException("Account not found.");
    const now = new Date();
    const [reviewCount, reportsFiled, reportsAgainst, appeals, sessions] = await Promise.all([
      this.prisma.review.count({ where: { authorId: id } }),
      this.prisma.report.count({ where: { reporterId: id } }),
      this.prisma.report.count({ where: { targetType: "USER", targetId: id } }),
      this.prisma.appeal.count({ where: { appellantId: id } }),
      this.prisma.session.count({ where: { userId: id, revokedAt: null, expiresAt: { gt: now } } }),
    ]);
    const { roles, ...rest } = user;
    return { ...rest, roles: roles.map((r) => r.role), counts: { reviews: reviewCount, reportsFiled, reportsAgainst, appeals, activeSessions: sessions } };
  }

  async suspend(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    const user = await this.mustFind(id);
    if (UNTOUCHABLE.includes(user.status)) throw new BadRequestException("This account is deleted or being deleted and cannot be suspended.");
    if (user.status === "SUSPENDED") throw new ConflictException("This account is already suspended.");
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { status: "SUSPENDED" } });
      const ended = await revokeUserSessions(tx, id);
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "USER_SUSPENDED",
        resourceType: "User",
        resourceId: id,
        oldValue: { status: user.status },
        newValue: { status: "SUSPENDED" },
        reason,
        metadata: { sessionsEnded: ended.count },
      });
      return { id, status: "SUSPENDED" as const, sessionsEnded: ended.count };
    });
    await this.tell(id, "Your account has been suspended", "Your NAAMPATA account is suspended. You can contact support if you think this is a mistake.");
    return result;
  }

  /** Ends every live refresh session of the account; the person has to sign in again (AL 6.4). */
  async endSessions(principal: Principal, id: string, reason: string, client?: ClientInfoValue) {
    await this.mustFind(id);
    return this.prisma.$transaction(async (tx) => {
      const ended = await revokeUserSessions(tx, id);
      await this.audit.recordInTx(tx, { ...adminActor(principal, client), action: "USER_SESSIONS_ENDED", resourceType: "User", resourceId: id, reason, metadata: { sessionsEnded: ended.count } });
      return { id, sessionsEnded: ended.count };
    });
  }

  /** Restricts the account from posting Requests, or lifts the restriction. */
  async setRequestsRestricted(principal: Principal, id: string, restricted: boolean, reason: string, client?: ClientInfoValue) {
    const user = await this.mustFind(id);
    if (UNTOUCHABLE.includes(user.status)) throw new BadRequestException("This account is deleted or being deleted.");
    const row = await this.prisma.user.findUniqueOrThrow({ where: { id }, select: { requestsRestrictedAt: true } });
    if (restricted && row.requestsRestrictedAt) throw new ConflictException("Requests are already restricted for this account.");
    if (!restricted && !row.requestsRestrictedAt) throw new BadRequestException("Requests are not restricted for this account.");
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { requestsRestrictedAt: restricted ? new Date() : null } });
      await this.audit.recordInTx(tx, { ...adminActor(principal, client), action: restricted ? "USER_REQUESTS_RESTRICTED" : "USER_REQUESTS_RESTRICTION_LIFTED", resourceType: "User", resourceId: id, oldValue: { restricted: !restricted }, newValue: { restricted }, reason });
      return { id, requestsRestricted: restricted };
    });
    await this.tell(id, restricted ? "Posting Requests is paused" : "You can post Requests again", restricted ? "Your account cannot post new Requests for now. You can contact support if you think this is a mistake." : "Your account can post Requests again.");
    return result;
  }

  async activate(principal: Principal, id: string, reason: string | undefined, client?: ClientInfoValue) {
    const user = await this.mustFind(id);
    if (user.status !== "SUSPENDED") throw new BadRequestException("Only a suspended account can be activated.");
    const next: UserStatus = user.emailVerifiedAt ? "ACTIVE" : "UNVERIFIED";
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { status: next, lockedUntil: null, failedLoginCount: 0 } });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "USER_ACTIVATED",
        resourceType: "User",
        resourceId: id,
        oldValue: { status: user.status },
        newValue: { status: next },
        reason: reason ?? null,
      });
      return { id, status: next };
    });
    await this.tell(id, "Your account is active again", "The suspension on your NAAMPATA account has been lifted.");
    return result;
  }

  /** Corrections only: display name and country. Contact details, plan and marketing choice are never editable here. */
  async update(principal: Principal, id: string, dto: UpdateUserDto, client?: ClientInfoValue) {
    if (dto.displayName === undefined && dto.countryCode === undefined) throw new BadRequestException("Nothing to change.");
    const user = await this.mustFind(id);
    const data: Prisma.UserUpdateInput = {};
    if (dto.displayName !== undefined) data.displayName = dto.displayName.trim();
    if (dto.countryCode !== undefined) data.countryCode = dto.countryCode.toUpperCase();
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({ where: { id }, data, select: userSelect });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: "USER_UPDATED",
        resourceType: "User",
        resourceId: id,
        oldValue: { displayName: user.displayName, countryCode: user.countryCode },
        newValue: { displayName: updated.displayName, countryCode: updated.countryCode },
        reason: dto.reason,
      });
      return updated;
    });
  }

  async activity(id: string, query: PaginationQueryDto) {
    await this.mustFind(id);
    const where: Prisma.AuditLogWhereInput = { OR: [{ resourceType: "User", resourceId: id }, { actorType: "USER", actorId: id }] };
    const [audit, total, sessions] = await Promise.all([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, ...pageArgs(query) }),
      this.prisma.auditLog.count({ where }),
      this.prisma.session.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, userAgent: true, ipAddress: true, createdAt: true, lastUsedAt: true, expiresAt: true, revokedAt: true },
      }),
    ]);
    return { sessions, audit: { items: audit, meta: paginated(audit, total, query).meta } };
  }

  private async mustFind(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true, status: true, displayName: true, countryCode: true, emailVerifiedAt: true } });
    if (!user) throw new NotFoundException("Account not found.");
    return user;
  }

  private async tell(userId: string, title: string, body: string) {
    try {
      await this.notifications.notify(userId, { category: "ACCOUNT", title, body });
    } catch (e) {
      this.logger.warn(`Notifying user ${userId} failed: ${(e as Error).message}`);
    }
  }
}
