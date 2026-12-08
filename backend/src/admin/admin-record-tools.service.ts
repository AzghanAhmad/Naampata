import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ActorType, ListingDaysType, NotificationCategory } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { adminActor } from "./admin-helpers";

const pinText = (lat: number | null, lng: number | null) => (lat === null || lng === null ? "not set" : `${lat.toFixed(5)}, ${lng.toFixed(5)}`);

/** Super Admin tools on one business or item (AP 4.7, AP 4.8, BL 11.3, BL 11.6): move the pin, correct the category, add or remove paid days. */
@Injectable()
export class AdminRecordToolsService {
  private readonly log = new Logger(AdminRecordToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private async tell(userId: string, title: string, body: string, href: string) {
    try {
      await this.notifications.notify(userId, { category: NotificationCategory.BUSINESS, title, body, href });
    } catch (e) {
      this.log.warn(`Owner notification failed: ${(e as Error).message}`);
    }
  }

  async movePin(id: string, admin: Principal, dto: { lat: number; lng: number; reason: string }, client?: ClientInfoValue) {
    const b = await this.prisma.business.findUnique({ where: { id }, select: { id: true, name: true, ownerId: true, location: { select: { id: true, latitude: true, longitude: true } } } });
    if (!b) throw new NotFoundException("Listing not found.");
    if (!b.location) throw new ConflictException("This listing has no address yet, so there is no pin to move.");
    const old = { lat: b.location.latitude, lng: b.location.longitude };
    await this.prisma.$transaction(async (tx) => {
      await tx.businessLocation.update({ where: { businessId: id }, data: { latitude: dto.lat, longitude: dto.lng } });
      await this.audit.recordInTx(tx, { ...adminActor(admin, client), action: "BUSINESS_PIN_MOVED", resourceType: "Business", resourceId: id, oldValue: old, newValue: { lat: dto.lat, lng: dto.lng }, reason: dto.reason });
    });
    await this.tell(b.ownerId, "Your map pin was moved", `The pin of ${b.name} was moved from ${pinText(old.lat, old.lng)} to ${pinText(dto.lat, dto.lng)}. Reason: ${dto.reason}`, "/business");
    return { id, old, pin: { lat: dto.lat, lng: dto.lng } };
  }

  async changeCategory(id: string, admin: Principal, dto: { categoryId: string; reason: string }, client?: ClientInfoValue) {
    const b = await this.prisma.business.findUnique({ where: { id }, select: { id: true, name: true, ownerId: true, category: { select: { id: true, name: true } } } });
    if (!b) throw new NotFoundException("Listing not found.");
    const next = await this.prisma.businessCategory.findUnique({ where: { id: dto.categoryId }, select: { id: true, name: true } });
    if (!next) throw new BadRequestException("That category does not exist.");
    if (b.category?.id === next.id) throw new ConflictException("The listing already has this category.");
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id }, data: { categoryId: next.id } });
      await this.audit.recordInTx(tx, { ...adminActor(admin, client), action: "BUSINESS_CATEGORY_CHANGED", resourceType: "Business", resourceId: id, oldValue: { categoryId: b.category?.id ?? null, category: b.category?.name ?? null }, newValue: { categoryId: next.id, category: next.name }, reason: dto.reason });
    });
    await this.tell(b.ownerId, "Your category was corrected", `The category of ${b.name} was changed from ${b.category?.name ?? "none"} to ${next.name}. Reason: ${dto.reason}`, "/business");
    return { id, category: next };
  }

  async adjustDays(id: string, admin: Principal, dto: { delta: number; reason: string }, client?: ClientInfoValue) {
    if (!dto.delta) throw new BadRequestException("Choose a number of days other than zero.");
    const l = await this.prisma.listing.findUnique({ where: { id }, select: { id: true, title: true, daysBought: true, daysUsed: true, business: { select: { ownerId: true } } } });
    if (!l) throw new NotFoundException("Item not found.");
    const next = l.daysBought + dto.delta;
    if (next < l.daysUsed) throw new ConflictException(`This item has used ${l.daysUsed} days, so its total cannot go below that (it has ${l.daysBought}).`);
    await this.prisma.$transaction(async (tx) => {
      // Optimistic: the update only matches while the total is still the one we checked against.
      const res = await tx.listing.updateMany({ where: { id, daysBought: l.daysBought, daysUsed: l.daysUsed }, data: { daysBought: next } });
      if (res.count !== 1) throw new ConflictException("The days changed while you were deciding. Reload and try again.");
      await tx.listingDaysEntry.create({ data: { listingId: id, type: dto.delta > 0 ? ListingDaysType.ADMIN_ADDED : ListingDaysType.ADMIN_REMOVED, days: Math.abs(dto.delta), note: dto.reason, actorId: admin.id } });
      await this.audit.recordInTx(tx, { ...adminActor(admin, client), action: dto.delta > 0 ? "LISTING_DAYS_ADDED" : "LISTING_DAYS_REMOVED", resourceType: "Listing", resourceId: id, oldValue: { daysBought: l.daysBought }, newValue: { daysBought: next }, reason: dto.reason });
    });
    await this.tell(l.business.ownerId, dto.delta > 0 ? "Days were added to your post" : "Days were removed from your post", `"${l.title}" now has ${next} paid days (was ${l.daysBought}). Reason: ${dto.reason}`, "/business/posts");
    return { id, daysBought: next, daysUsed: l.daysUsed, remaining: next - l.daysUsed };
  }

  /** The item's versions, days ledger, own numbers and who saved it (AP 4.8). Saved-by shows display names only, never email. */
  async itemInsights(id: string) {
    const l = await this.prisma.listing.findUnique({ where: { id }, select: { id: true, daysBought: true, daysUsed: true } });
    if (!l) throw new NotFoundException("Item not found.");
    const now = new Date();
    const [versions, ledger, views, views30, saved] = await Promise.all([
      this.prisma.listingVersion.findMany({ where: { listingId: id }, orderBy: { version: "desc" }, take: 100 }),
      this.prisma.listingDaysEntry.findMany({ where: { listingId: id }, orderBy: { createdAt: "desc" }, take: 200 }),
      this.prisma.listingView.count({ where: { listingId: id } }),
      this.prisma.listingView.count({ where: { listingId: id, createdAt: { gte: new Date(now.getTime() - 30 * 86_400_000) } } }),
      this.prisma.savedItem.findMany({ where: { targetType: "LISTING", targetId: id }, orderBy: { createdAt: "desc" }, take: 200 }),
    ]);
    const savedCount = await this.prisma.savedItem.count({ where: { targetType: "LISTING", targetId: id } });
    const names = await this.names([...versions.map((v) => v.changedBy), ...ledger.map((e) => e.actorId)]);
    const savers = new Map((await this.prisma.user.findMany({ where: { id: { in: saved.map((s) => s.userId) } }, select: { id: true, displayName: true } })).map((u) => [u.id, u.displayName]));
    return {
      versions: versions.map((v) => ({ id: v.id, version: v.version, changedAt: v.changedAt, changedBy: v.changedBy ? (names.get(v.changedBy) ?? "Unknown") : "System", snapshot: v.snapshot })),
      ledger: ledger.map((e) => ({ id: e.id, type: e.type, days: e.days, note: e.note, actor: e.actorId ? (names.get(e.actorId) ?? "Unknown") : null, createdAt: e.createdAt })),
      balance: { bought: l.daysBought, used: l.daysUsed, remaining: Math.max(0, l.daysBought - l.daysUsed) },
      // Contacts, shares and chats are not recorded per item yet (the app counts them per business), so they are null, not zero.
      numbers: { views, views30d: views30, saves: savedCount, contacts: null as number | null, shares: null as number | null, chats: null as number | null },
      savedBy: saved.map((s) => ({ accountId: s.userId, displayName: savers.get(s.userId) ?? "Former member", at: s.createdAt })),
    };
  }

  private async names(ids: (string | null)[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    const out = new Map<string, string>();
    if (!unique.length) return out;
    const [admins, users] = await Promise.all([
      this.prisma.adminUser.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } }),
      this.prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, displayName: true } }),
    ]);
    for (const u of users) out.set(u.id, u.displayName);
    for (const a of admins) out.set(a.id, a.name);
    return out;
  }

  /** The record's own audit trail with the actor's name (never the role key) and the old and new values (AP 4.7). */
  async history(admin: Principal, resourceType: "Business" | "Listing", resourceId: string) {
    const needs = resourceType === "Business" ? PERMISSIONS.BUSINESS_READ : PERMISSIONS.LISTING_READ;
    if (!admin.permissions.includes(needs)) throw new ForbiddenException("You do not have access to this record's history.");
    const rows = await this.prisma.auditLog.findMany({ where: { resourceType, resourceId }, orderBy: { createdAt: "desc" }, take: 100 });
    const names = await this.names(rows.map((r) => r.actorId));
    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      createdAt: r.createdAt,
      actorType: r.actorType,
      actorName: r.actorType === ActorType.SYSTEM ? "System" : r.actorId ? (names.get(r.actorId) ?? "Unknown") : "Unknown",
      oldValue: r.oldValue,
      newValue: r.newValue,
      reason: r.reason,
      note: r.note,
    }));
  }
}
