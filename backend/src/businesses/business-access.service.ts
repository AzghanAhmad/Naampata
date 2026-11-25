import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Business, BusinessMemberRole, BusinessStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export type BusinessWithRole = Business & { myRole: BusinessMemberRole | null };

/**
 * One place that answers "may this account change this business?". Other modules (listings, reviews replies)
 * call it instead of re-implementing ownership checks.
 */
@Injectable()
export class BusinessAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** The caller's role in a business, `null` when they have none. The account that owns the row is always OWNER. */
  async roleOf(businessId: string, userId: string): Promise<{ business: Business; role: BusinessMemberRole | null }> {
    const business = await this.prisma.business.findUnique({ where: { id: businessId } });
    if (!business || business.status === BusinessStatus.DELETED) throw new NotFoundException("Business not found.");
    if (business.ownerId === userId) return { business, role: BusinessMemberRole.OWNER };
    const member = await this.prisma.businessMember.findUnique({ where: { businessId_userId: { businessId, userId } }, select: { role: true } });
    return { business, role: member?.role ?? null };
  }

  /** Owner or manager: may edit the profile, media, hours and post listings. */
  async requireManage(businessId: string, userId: string): Promise<BusinessWithRole> {
    const { business, role } = await this.roleOf(businessId, userId);
    if (role !== BusinessMemberRole.OWNER && role !== BusinessMemberRole.MANAGER) throw new ForbiddenException("You cannot manage this business.");
    return { ...business, myRole: role };
  }

  /** Only the owning account: delete, members. */
  async requireOwner(businessId: string, userId: string): Promise<BusinessWithRole> {
    const { business, role } = await this.roleOf(businessId, userId);
    if (role !== BusinessMemberRole.OWNER) throw new ForbiddenException("Only the business owner can do this.");
    return { ...business, myRole: role };
  }

  /** Any member, including staff. */
  async requireMember(businessId: string, userId: string): Promise<BusinessWithRole> {
    const { business, role } = await this.roleOf(businessId, userId);
    if (!role) throw new ForbiddenException("You are not part of this business.");
    return { ...business, myRole: role };
  }
}
