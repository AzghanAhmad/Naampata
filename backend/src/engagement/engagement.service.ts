import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { BusinessStatus, ListingStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import type { Principal } from "../common/interfaces/principal";
import { BusinessAccessService } from "../businesses/business-access.service";
import { publicPath } from "../businesses/business-views";

export type SaveTarget = "BUSINESS" | "LISTING";
const LISTING_PATH: Record<string, string> = { OFFER: "offers", AUCTION: "offers", EVENT: "events", OPPORTUNITY: "opportunities" };
const businessSelect = {
  id: true,
  slug: true,
  name: true,
  status: true,
  category: { select: { name: true } },
  location: { select: { countryCode: true, cityName: true } },
  media: { where: { kind: "LOGO" as const }, take: 1, select: { url: true } },
};

/** Saves (business or post) and follows (business). Businesses see counts and follower names, never who saved. */
@Injectable()
export class EngagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Public counters. */
  async counts(businessId: string) {
    const [saves, followers] = await Promise.all([
      this.prisma.savedItem.count({ where: { targetType: "BUSINESS", targetId: businessId } }),
      this.prisma.businessFollow.count({ where: { businessId } }),
    ]);
    return { saves, followers };
  }

  /** The viewer's own relation to one business, plus the counters. */
  async businessState(user: Principal, businessId: string) {
    const [saved, follow, counts, own] = await Promise.all([
      this.prisma.savedItem.findUnique({ where: { userId_targetType_targetId: { userId: user.id, targetType: "BUSINESS", targetId: businessId } } }),
      this.prisma.businessFollow.findUnique({ where: { userId_businessId: { userId: user.id, businessId } } }),
      this.counts(businessId),
      this.prisma.business.findFirst({ where: { id: businessId, OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }] }, select: { id: true } }),
    ]);
    return { saved: !!saved, following: !!follow, ownsListing: !!own, ...counts };
  }

  async isListingSaved(user: Principal, id: string) {
    return !!(await this.prisma.savedItem.findUnique({ where: { userId_targetType_targetId: { userId: user.id, targetType: "LISTING", targetId: id } } }));
  }

  private async requireLiveBusiness(businessId: string) {
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true, status: true, name: true, ownerId: true } });
    if (!b || b.status !== BusinessStatus.LIVE) throw new NotFoundException("Business not found.");
    return b;
  }

  async setSaved(user: Principal, type: SaveTarget, targetId: string, saved: boolean) {
    const key = { userId: user.id, targetType: type, targetId };
    if (!saved) {
      await this.prisma.savedItem.deleteMany({ where: key });
    } else {
      if (type === "BUSINESS") {
        const b = await this.requireLiveBusiness(targetId);
        if (b.ownerId === user.id) throw new BadRequestException("You cannot save your own business.");
      } else {
        const l = await this.prisma.listing.findUnique({ where: { id: targetId }, select: { status: true } });
        if (!l || l.status === ListingStatus.DELETED || l.status === ListingStatus.DRAFT) throw new NotFoundException("Post not found.");
      }
      await this.prisma.savedItem.upsert({ where: { userId_targetType_targetId: key }, create: key, update: {} });
    }
    return type === "BUSINESS" ? { saved, ...(await this.counts(targetId)) } : { saved };
  }

  async clearSaved(user: Principal) {
    await this.prisma.savedItem.deleteMany({ where: { userId: user.id } });
  }

  async setFollowing(user: Principal, businessId: string, following: boolean) {
    const key = { userId: user.id, businessId };
    if (!following) {
      await this.prisma.businessFollow.deleteMany({ where: key });
    } else {
      const b = await this.requireLiveBusiness(businessId);
      if (b.ownerId === user.id) throw new BadRequestException("You cannot follow your own business.");
      const existing = await this.prisma.businessFollow.findUnique({ where: { userId_businessId: key } });
      if (!existing) {
        await this.prisma.businessFollow.create({ data: key });
        await this.notifications
          .notify(b.ownerId, { category: "BUSINESS", title: "New follower", body: `Someone started following ${b.name}.`, href: "/account/business/followers" })
          .catch(() => undefined);
      }
    }
    return { following, ...(await this.counts(businessId)) };
  }

  /** The Saved page: businesses and posts, newest first. Rows whose target is gone come back as unavailable. */
  async listSaved(user: Principal) {
    const rows = await this.prisma.savedItem.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 200 });
    const bIds = rows.filter((r) => r.targetType === "BUSINESS").map((r) => r.targetId);
    const lIds = rows.filter((r) => r.targetType === "LISTING").map((r) => r.targetId);
    const [businesses, listings] = await Promise.all([
      this.prisma.business.findMany({ where: { id: { in: bIds } }, select: businessSelect }),
      this.prisma.listing.findMany({ where: { id: { in: lIds } }, select: { id: true, kind: true, title: true, status: true, business: { select: { name: true } }, media: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } } }),
    ]);
    const bMap = new Map(businesses.map((b) => [b.id, b]));
    const lMap = new Map(listings.map((l) => [l.id, l]));
    const live: ListingStatus[] = [ListingStatus.LIVE, ListingStatus.SCHEDULED, ListingStatus.ENDED];
    return rows.map((r) => {
      if (r.targetType === "BUSINESS") {
        const b = bMap.get(r.targetId);
        const ok = !!b && b.status === BusinessStatus.LIVE;
        return {
          id: r.targetId,
          type: "BUSINESS" as const,
          kind: "LISTING" as const,
          title: b?.name ?? "Business",
          subtitle: [b?.category?.name, b?.location?.cityName].filter(Boolean).join(" · ") || "Business",
          href: b && ok ? publicPath({ slug: b.slug, location: b.location } as never) : "",
          imageUrl: b?.media[0]?.url,
          savedAt: r.createdAt,
          unavailable: !ok,
        };
      }
      const l = lMap.get(r.targetId);
      const ok = !!l && live.includes(l.status);
      return {
        id: r.targetId,
        type: "LISTING" as const,
        kind: (l?.kind ?? "OFFER") as "OFFER" | "EVENT" | "AUCTION" | "OPPORTUNITY",
        title: l?.title ?? "Post",
        subtitle: l?.business.name ?? "Post",
        href: l && ok ? `/${LISTING_PATH[l.kind]}/${l.id}` : "",
        imageUrl: l?.media[0]?.url,
        savedAt: r.createdAt,
        unavailable: !ok,
      };
    });
  }

  /** The Following page. */
  async listFollowing(user: Principal) {
    const rows = await this.prisma.businessFollow.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 200 });
    const businesses = await this.prisma.business.findMany({ where: { id: { in: rows.map((r) => r.businessId) } }, select: businessSelect });
    const map = new Map(businesses.map((b) => [b.id, b]));
    return rows.flatMap((r) => {
      const b = map.get(r.businessId);
      if (!b || b.status !== BusinessStatus.LIVE) return [];
      return [{ id: b.id, listingName: b.name, category: b.category?.name ?? "", city: b.location?.cityName ?? "", href: publicPath({ slug: b.slug, location: b.location } as never), logoUrl: b.media[0]?.url, followedAt: r.createdAt }];
    });
  }

  /** Followers of a business: display name and date only. Any member of the business may read it. */
  async followers(user: Principal, businessId: string) {
    await this.access.requireMember(businessId, user.id);
    const rows = await this.prisma.businessFollow.findMany({ where: { businessId }, orderBy: { createdAt: "desc" }, take: 500 });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.userId) }, deletedAt: null }, select: { id: true, displayName: true } });
    const names = new Map(users.map((u) => [u.id, u.displayName]));
    return rows.filter((r) => names.has(r.userId)).map((r) => ({ id: r.userId, displayName: names.get(r.userId)!, followedAt: r.createdAt }));
  }
}
