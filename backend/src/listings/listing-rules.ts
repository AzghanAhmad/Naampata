import { BadRequestException } from "@nestjs/common";
import { ListingKind, ListingStatus } from "@prisma/client";
import { POST_MAX_DAYS } from "../businesses/plan-limits";

/** Statuses an owner may still edit. LIVE and SCHEDULED are frozen (spec: "a live item can't be edited"). */
export const EDITABLE_STATUSES: ListingStatus[] = [ListingStatus.DRAFT, ListingStatus.PENDING];

/** Opportunity posts stay open at most 180 days after they become visible (BO 4.1, OPPORTUNITY_MAX_OPEN_DAYS). */
export const OPPORTUNITY_MAX_OPEN_DAYS = POST_MAX_DAYS;
const DETAILS_MAX_BYTES = 10_000;

export interface RuleInput {
  kind: ListingKind;
  reachLevel?: string | null;
  reachPlace?: string | null;
  reachCountries?: string[] | null;
  reachCityOther?: string | null;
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

  // BL 6.4: every kind (offer, event, auction, opportunity) is bought for up to 180 days at a time.
  if (visibleUntil) {
    const from = visibleFrom ?? now;
    if (visibleUntil.getTime() - from.getTime() > POST_MAX_DAYS * 86_400_000) {
      throw new BadRequestException(kind === ListingKind.OPPORTUNITY ? `An opportunity can stay open for at most ${POST_MAX_DAYS} days.` : `A post can be shown for at most ${POST_MAX_DAYS} days at a time.`);
    }
  }
  if (!submitting) return;

  // The reach scope decides what must be named: a city, one country, or any number of countries (none = worldwide).
  const { reachLevel, reachPlace, reachCountries, reachCityOther } = input;
  if (reachLevel === "CITY" && !reachPlace?.trim() && !reachCityOther?.trim()) throw new BadRequestException("Choose a city, or type the city name.");
  if (reachLevel === "NATIONAL" && (reachCountries?.length ?? 0) !== 1) throw new BadRequestException("Choose the one country this reaches.");

  if (kind === ListingKind.EVENT && !startsAt) throw new BadRequestException("An event needs a start date and time.");
  if (kind === ListingKind.AUCTION && !endsAt) throw new BadRequestException("An auction needs an end date and time.");
  if (kind === ListingKind.OPPORTUNITY) {
    const type = details?.["type"];
    if (typeof type !== "string" || !type.trim()) throw new BadRequestException("An opportunity needs a type in its details.");
  }
}

/** Why a business in this state cannot send posts on (null = it can). The wording is shown to the owner as is. */
export function cannotSubmitReason(status: string): string | null {
  switch (status) {
    case "LIVE": return null;
    case "DEACTIVATED": return "Your listing is switched off. Switch it back on in Settings to send posts.";
    case "DORMANT": return "Your listing is dormant. Switch it back on in Settings to send posts.";
    case "DRAFT": return "Your business profile is still a draft. Finish it and publish it before sending posts.";
    case "PENDING": return "Your business is still being set up. Try again in a moment.";
    case "SUSPENDED": return "Your business is suspended, so it cannot send posts. Contact support.";
    case "REJECTED": return "Your business was not approved, so it cannot send posts. Update it and publish it again.";
    default: return "This business cannot send posts right now.";
  }
}
