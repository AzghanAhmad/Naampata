import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { MediaKind } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { Principal } from "../common/interfaces/principal";
import { BusinessAccessService } from "./business-access.service";
import { galleryLimitOf, hoursRows } from "./businesses.service";
import { AddMediaDto } from "./dto/media.dto";
import { ReplaceHoursDto } from "./dto/hours.dto";

/** Photo URLs and opening hours. Files are hosted elsewhere (no file hosting here). */
@Injectable()
export class BusinessMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
  ) {}

  async add(businessId: string, user: Principal, dto: AddMediaDto) {
    const business = await this.access.requireManage(businessId, user.id);
    // Plain http is for local development only (http://localhost uploads); anything public must be https.
    if (/^http:\/\//i.test(dto.url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(dto.url)) throw new BadRequestException("Photo links must use https.");
    return this.prisma.$transaction(async (tx) => {
      if (dto.kind === MediaKind.GALLERY) {
        const count = await tx.businessMedia.count({ where: { businessId, kind: MediaKind.GALLERY } });
        const limit = galleryLimitOf(business.plan);
        if (count >= limit) {
          throw new BadRequestException(limit === 3 ? "The Free plan holds 3 gallery photos. Upgrade for up to 200." : "A listing holds up to 200 gallery photos.");
        }
      } else {
        // A business has one logo and one cover; a new one replaces the old.
        await tx.businessMedia.deleteMany({ where: { businessId, kind: dto.kind } });
      }
      return tx.businessMedia.create({
        data: { businessId, kind: dto.kind, url: dto.url, alt: dto.alt ?? null, sortOrder: dto.sortOrder ?? 0 },
        select: { id: true, kind: true, url: true, alt: true, sortOrder: true },
      });
    });
  }

  async remove(businessId: string, mediaId: string, user: Principal) {
    await this.access.requireManage(businessId, user.id);
    const res = await this.prisma.businessMedia.deleteMany({ where: { id: mediaId, businessId } });
    if (res.count === 0) throw new NotFoundException("Photo not found.");
    return { id: mediaId, removed: true };
  }

  async replaceHours(businessId: string, user: Principal, dto: ReplaceHoursDto) {
    await this.access.requireManage(businessId, user.id);
    const rows = hoursRows(businessId, dto.hours);
    await this.prisma.$transaction([this.prisma.businessHours.deleteMany({ where: { businessId } }), this.prisma.businessHours.createMany({ data: rows })]);
    return this.prisma.businessHours.findMany({ where: { businessId }, orderBy: [{ dayOfWeek: "asc" }, { opensAt: "asc" }] });
  }
}
