import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { BusinessMemberRole, NotificationCategory, UserStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import type { Principal } from "../common/interfaces/principal";
import { BusinessAccessService } from "./business-access.service";
import { AddMemberDto, UpdateMemberDto } from "./dto/misc.dto";

const MEMBER_ROLE_KEY = "BUSINESS_MEMBER";

@Injectable()
export class BusinessMembersService {
  private readonly logger = new Logger(BusinessMembersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(businessId: string, user: Principal) {
    await this.access.requireManage(businessId, user.id);
    return this.prisma.businessMember.findMany({
      where: { businessId },
      orderBy: { createdAt: "asc" },
      select: { id: true, role: true, createdAt: true, user: { select: { id: true, displayName: true, email: true } } },
    });
  }

  async add(businessId: string, user: Principal, dto: AddMemberDto) {
    const business = await this.access.requireOwner(businessId, user.id);
    const invitee = await this.prisma.user.findUnique({ where: { email: dto.email.trim().toLowerCase() }, select: { id: true, status: true, deletedAt: true } });
    if (!invitee || invitee.deletedAt || invitee.status === UserStatus.SUSPENDED) throw new NotFoundException("No active account uses that email.");
    if (invitee.id === business.ownerId) throw new BadRequestException("The owner is already part of the business.");

    const member = await this.prisma.$transaction(async (tx) => {
      const exists = await tx.businessMember.findUnique({ where: { businessId_userId: { businessId, userId: invitee.id } }, select: { id: true } });
      if (exists) throw new ConflictException("That person is already a member.");
      const created = await tx.businessMember.create({
        data: { businessId, userId: invitee.id, role: dto.role },
        select: { id: true, role: true, createdAt: true, user: { select: { id: true, displayName: true, email: true } } },
      });
      const role = await tx.role.findUnique({ where: { key: MEMBER_ROLE_KEY }, select: { id: true } });
      if (role) await tx.userRole.upsert({ where: { userId_roleId: { userId: invitee.id, roleId: role.id } }, create: { userId: invitee.id, roleId: role.id }, update: {} });
      return created;
    });
    this.notifications
      .notify(invitee.id, { category: NotificationCategory.BUSINESS, title: "You were added to a business", body: `You can now help run ${business.name} as ${dto.role.toLowerCase()}.`, href: "/business" })
      .catch((e: Error) => this.logger.warn(`Member notification failed: ${e.message}`));
    return member;
  }

  async update(businessId: string, memberId: string, user: Principal, dto: UpdateMemberDto) {
    await this.access.requireOwner(businessId, user.id);
    const member = await this.prisma.businessMember.findFirst({ where: { id: memberId, businessId }, select: { id: true, role: true } });
    if (!member) throw new NotFoundException("Member not found.");
    if (member.role === BusinessMemberRole.OWNER) throw new BadRequestException("The owner's role cannot be changed.");
    return this.prisma.businessMember.update({ where: { id: memberId }, data: { role: dto.role }, select: { id: true, role: true } });
  }

  async remove(businessId: string, memberId: string, user: Principal) {
    await this.access.requireOwner(businessId, user.id);
    const member = await this.prisma.businessMember.findFirst({ where: { id: memberId, businessId }, select: { id: true, role: true, userId: true } });
    if (!member) throw new NotFoundException("Member not found.");
    if (member.role === BusinessMemberRole.OWNER) throw new BadRequestException("The owner cannot be removed.");
    await this.prisma.$transaction(async (tx) => {
      await tx.businessMember.delete({ where: { id: memberId } });
      // The member role goes only when this was the person's last membership.
      const others = await tx.businessMember.count({ where: { userId: member.userId } });
      if (others === 0) await tx.userRole.deleteMany({ where: { userId: member.userId, role: { key: MEMBER_ROLE_KEY } } });
    });
    return { id: memberId, removed: true };
  }
}
