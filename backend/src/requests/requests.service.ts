import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { BusinessStatus, ConsumerRequestStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { Principal } from "../common/interfaces/principal";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import { pageArgs, paginated } from "../common/utils/pagination";
import { BusinessAccessService } from "../businesses/business-access.service";
import { CreateRequestDto, FeedQueryDto } from "./dto/requests.dto";

export const REQUESTS_PER_DAY = 5;
const LINK = /(https?:\/\/|www\.)\S+/i;

const select = { id: true, title: true, description: true, categoryId: true, cityId: true, countryCode: true, budget: true, status: true, createdAt: true } satisfies Prisma.ConsumerRequestSelect;

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
  ) {}

  async create(user: Principal, dto: CreateRequestDto) {
    if (LINK.test(dto.title + " " + dto.description)) throw new BadRequestException("Requests cannot contain links.");
    const since = new Date(Date.now() - 86_400_000);
    const today = await this.prisma.consumerRequest.count({ where: { userId: user.id, createdAt: { gte: since } } });
    if (today >= REQUESTS_PER_DAY) throw new ConflictException(`You have reached the limit of ${REQUESTS_PER_DAY} requests a day. Try again tomorrow.`);
    let countryCode = dto.countryCode;
    if (dto.cityId) {
      const city = await this.prisma.city.findUnique({ where: { id: dto.cityId }, select: { countryCode: true } });
      if (!city) throw new BadRequestException("That city does not exist.");
      countryCode = city.countryCode;
    }
    if (dto.categoryId) {
      const cat = await this.prisma.businessCategory.findUnique({ where: { id: dto.categoryId }, select: { id: true } });
      if (!cat) throw new BadRequestException("That category does not exist.");
    }
    return this.prisma.consumerRequest.create({
      data: { userId: user.id, title: dto.title, description: dto.description, categoryId: dto.categoryId ?? null, cityId: dto.cityId ?? null, countryCode: countryCode ?? null, budget: dto.budget ?? null },
      select,
    });
  }

  async mine(user: Principal, query: PaginationQueryDto) {
    const where = { userId: user.id };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.consumerRequest.findMany({ where, orderBy: { createdAt: "desc" }, select, ...pageArgs(query) }),
      this.prisma.consumerRequest.count({ where }),
    ]);
    return paginated(rows, total, query);
  }

  async close(user: Principal, id: string) {
    const row = await this.prisma.consumerRequest.findUnique({ where: { id }, select: { userId: true } });
    if (!row || row.userId !== user.id) throw new NotFoundException("Request not found.");
    return this.prisma.consumerRequest.update({ where: { id }, data: { status: ConsumerRequestStatus.CLOSED }, select });
  }

  /** Open requests that match the business category (or its parent) and place, newest first. Any member may read it. */
  async feed(user: Principal, query: FeedQueryDto) {
    const businessId = query.businessId ?? user.businessId;
    if (!businessId) throw new NotFoundException("You have no business.");
    await this.access.requireMember(businessId, user.id);
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { status: true, categoryId: true, category: { select: { parentId: true } }, location: { select: { countryCode: true, cityId: true } } },
    });
    if (!business || business.status !== BusinessStatus.LIVE) return paginated([], 0, query);

    const and: Prisma.ConsumerRequestWhereInput[] = [{ status: ConsumerRequestStatus.OPEN }, { userId: { not: user.id } }];
    const cats = [business.categoryId, business.category?.parentId].filter((c): c is string => !!c);
    if (cats.length) and.push({ OR: [{ categoryId: null }, { categoryId: { in: cats } }] });
    if (business.location?.countryCode) and.push({ OR: [{ countryCode: null }, { countryCode: business.location.countryCode }] });
    if (business.location?.cityId) and.push({ OR: [{ cityId: null }, { cityId: business.location.cityId }] });
    const where: Prisma.ConsumerRequestWhereInput = { AND: and };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.consumerRequest.findMany({ where, orderBy: { createdAt: "desc" }, select, ...pageArgs(query) }),
      this.prisma.consumerRequest.count({ where }),
    ]);
    return paginated(rows, total, query);
  }
}
