import { BadRequestException, NotFoundException } from "@nestjs/common";
import { BusinessStatus, ListingStatus, Prisma, ReportTargetType, ReviewStatus } from "@prisma/client";
import { recalculateBusinessRating } from "../reviews/rating.util";

export interface TargetInfo {
  type: ReportTargetType;
  id: string;
  /** The account that owns the target (to notify and to check appeals). */
  ownerId: string | null;
  status: string | null;
  /** The business, when the target is a business, a listing, or a business review. */
  businessId: string | null;
  label: string;
}

/** Looks up a target with one light query. Returns null when it does not exist. */
export async function loadTarget(db: Pick<Prisma.TransactionClient, "business" | "listing" | "review" | "user">, type: ReportTargetType, id: string): Promise<TargetInfo | null> {
  const c = db as Prisma.TransactionClient;
  switch (type) {
    case "BUSINESS": {
      const b = await c.business.findUnique({ where: { id }, select: { id: true, ownerId: true, status: true, name: true } });
      return b ? { type, id, ownerId: b.ownerId, status: b.status, businessId: b.id, label: b.name } : null;
    }
    case "LISTING": {
      const l = await c.listing.findUnique({ where: { id }, select: { id: true, title: true, status: true, businessId: true, business: { select: { ownerId: true } } } });
      return l ? { type, id, ownerId: l.business.ownerId, status: l.status, businessId: l.businessId, label: l.title } : null;
    }
    case "REVIEW": {
      const r = await c.review.findUnique({ where: { id }, select: { id: true, authorId: true, status: true, businessId: true, rating: true, body: true } });
      return r ? { type, id, ownerId: r.authorId, status: r.status, businessId: r.businessId, label: `${r.rating} star review${r.body ? `: ${r.body.slice(0, 80)}` : ""}` } : null;
    }
    case "USER": {
      const u = await c.user.findUnique({ where: { id }, select: { id: true, status: true, displayName: true } });
      return u ? { type, id, ownerId: u.id, status: u.status, businessId: null, label: u.displayName } : null;
    }
  }
}

export async function requireTarget(db: Pick<Prisma.TransactionClient, "business" | "listing" | "review" | "user">, type: ReportTargetType, id: string): Promise<TargetInfo> {
  const t = await loadTarget(db, type, id);
  if (!t) throw new NotFoundException("The reported item does not exist.");
  return t;
}

/** True when the item is currently hidden by moderation. */
export const isRemoved = (type: ReportTargetType, status: string | null) =>
  (type === "REVIEW" && status === ReviewStatus.REMOVED) || (type === "LISTING" && status === ListingStatus.REMOVED) || (type === "BUSINESS" && status === BusinessStatus.SUSPENDED);

/** Review -> REMOVED, listing -> REMOVED, business -> SUSPENDED. Users are handled by the account actions. */
export async function removeTarget(tx: Prisma.TransactionClient, t: TargetInfo, reason: string): Promise<string> {
  switch (t.type) {
    case "REVIEW":
      await tx.review.update({ where: { id: t.id }, data: { status: ReviewStatus.REMOVED, removedReason: reason } });
      if (t.businessId) await recalculateBusinessRating(tx, t.businessId);
      return ReviewStatus.REMOVED;
    case "LISTING":
      await tx.listing.update({ where: { id: t.id }, data: { status: ListingStatus.REMOVED, removedReason: reason } });
      return ListingStatus.REMOVED;
    case "BUSINESS":
      await tx.business.update({ where: { id: t.id }, data: { status: BusinessStatus.SUSPENDED, suspendedReason: reason } });
      return BusinessStatus.SUSPENDED;
    default:
      throw new BadRequestException("Accounts are not removed from a report. Use the account actions.");
  }
}

/** Review -> PUBLISHED, listing -> LIVE, business -> LIVE. */
export async function restoreTarget(tx: Prisma.TransactionClient, t: TargetInfo): Promise<string> {
  switch (t.type) {
    case "REVIEW":
      await tx.review.update({ where: { id: t.id }, data: { status: ReviewStatus.PUBLISHED, removedReason: null } });
      if (t.businessId) await recalculateBusinessRating(tx, t.businessId);
      return ReviewStatus.PUBLISHED;
    case "LISTING":
      await tx.listing.update({ where: { id: t.id }, data: { status: ListingStatus.LIVE, removedReason: null } });
      return ListingStatus.LIVE;
    case "BUSINESS":
      await tx.business.update({ where: { id: t.id }, data: { status: BusinessStatus.LIVE, suspendedReason: null } });
      return BusinessStatus.LIVE;
    default:
      throw new BadRequestException("Accounts are not restored from a report. Use the account actions.");
  }
}
