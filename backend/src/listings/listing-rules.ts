import { BadRequestException } from "@nestjs/common";
import { ListingKind, ListingStatus } from "@prisma/client";

/** Statuses an owner may still edit. LIVE and SCHEDULED are frozen (spec: "a live item can't be edited"). */
export const EDITABLE_STATUSES: ListingStatus[] = [ListingStatus.DRAFT, ListingStatus.PENDING];

/** Opportunity posts stay open at most 180 days after they become visible (BO 4.1, OPPORTUNITY_MAX_OPEN_DAYS). */
export const OPPORTUNITY_MAX_OPEN_DAYS = 180;
const DETAILS_MAX_BYTES = 10_000;

export interface RuleInput {
  kind: ListingKind;
  visibleFrom?: Date | null;
  visibleUntil?: Date | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
  details?: Record<string, unknown> | null;
}

/**
 * Light, kind-specific checks. Required fields are enforced only when the item is sent on, so a draft can be
 * saved half-finished. Everything else about the shape of `details` is left open on purpose.
 */
export function validateListing(input: RuleInput, submitting: boolean, now = new Date()): void {
  const { kind, visibleFrom, visibleUntil, startsAt, endsAt, details } = input;
  if (details && Buffer.byteLength(JSON.stringify(details)) > DETAILS_MAX_BYTES) throw new BadRequestException("The details are too large.");
  if (visibleFrom && visibleUntil && visibleUntil <= visibleFrom) throw new BadRequestException("The visible-until date must be after the visible-from date.");
  if (startsAt && endsAt && endsAt <= startsAt) throw new BadRequestException("The end must be after the start.");

  if (kind === ListingKind.OPPORTUNITY && visibleUntil) {
    const from = visibleFrom ?? now;
    if (visibleUntil.getTime() - from.getTime() > OPPORTUNITY_MAX_OPEN_DAYS * 86_400_000) {
      throw new BadRequestException(`An opportunity can stay open for at most ${OPPORTUNITY_MAX_OPEN_DAYS} days.`);
    }
  }
  if (!submitting) return;

  if (kind === ListingKind.EVENT && !startsAt) throw new BadRequestException("An event needs a start date and time.");
  if (kind === ListingKind.AUCTION && !endsAt) throw new BadRequestException("An auction needs an end date and time.");
  if (kind === ListingKind.OPPORTUNITY) {
    const type = details?.["type"];
    if (typeof type !== "string" || !type.trim()) throw new BadRequestException("An opportunity needs a type in its details.");
  }
}
