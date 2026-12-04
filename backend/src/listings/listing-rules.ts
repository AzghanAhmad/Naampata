import { BadRequestException } from "@nestjs/common";
import { ListingKind, ListingStatus } from "@prisma/client";
import { POST_MAX_DAYS } from "../businesses/plan-limits";

/** Statuses an owner may edit. Ended, cancelled, removed, past and deleted posts are terminal: duplicate them instead. */
export const EDITABLE_STATUSES: ListingStatus[] = [ListingStatus.DRAFT, ListingStatus.PENDING, ListingStatus.SCHEDULED, ListingStatus.LIVE];

/** Editing a post in these states changes what is already approved, so material changes need a new review. */
export const APPROVED_STATUSES: ListingStatus[] = [ListingStatus.SCHEDULED, ListingStatus.LIVE];

/** `details.values` keys that are safe to change on an approved post (price text, contact and booking links). */
const SAFE_VALUE_KEYS = new Set(["price", "priceText", "bookingLink", "joinLink", "contactLink", "link", "website", "phone", "whatsapp", "contact"]);
/** `details.auction` keys that are safe to change (how to take part, viewing, terms, link, starting price text). */
const SAFE_AUCTION_KEYS = new Set(["biddingLink", "viewingTimes", "howToTakePart", "terms", "startingPrice"]);
/** Auction fields that cannot change once there are bids. */
const BID_LOCKED_AUCTION_KEYS = ["startingPrice", "reserve", "biddingMethod"];

export interface EditableState {
  title: string;
  categoryId?: string | null;
  reachLevel?: string | null;
  reachPlace?: string | null;
  reachCountries?: string[] | null;
  reachCityOther?: string | null;
  visibleFrom?: Date | null;
  visibleUntil?: Date | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
  details?: unknown;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const time = (d?: Date | null) => (d ? d.getTime() : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Names of the material fields that differ between the stored post and the edited one (only fields the edit actually sent). */
export function materialChanges(before: EditableState, after: Partial<EditableState>): string[] {
  const out: string[] = [];
  if (after.title !== undefined && after.title.trim() !== before.title.trim()) out.push("title");
  if (after.categoryId !== undefined && (after.categoryId ?? null) !== (before.categoryId ?? null)) out.push("category");
  const reach = (["reachLevel", "reachPlace", "reachCityOther"] as const).some((k) => after[k] !== undefined && (after[k] ?? "").toString().trim() !== (before[k] ?? "").toString().trim());
  const countries = (c?: string[] | null) => [...(c ?? [])].map((x) => x.toUpperCase()).sort();
  if (reach || (after.reachCountries !== undefined && !same(countries(after.reachCountries), countries(before.reachCountries)))) out.push("place");
  for (const k of ["visibleFrom", "visibleUntil", "startsAt", "endsAt"] as const) if (after[k] !== undefined && time(after[k]) !== time(before[k])) out.push("dates");
  if (after.details !== undefined) {
    const a = obj(after.details);
    const b = obj(before.details);
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (same(a[key], b[key]) || key === "confirmedAt") continue;
      if (key === "values") {
        const av = obj(a.values);
        const bv = obj(b.values);
        for (const vk of new Set([...Object.keys(av), ...Object.keys(bv)])) if (!SAFE_VALUE_KEYS.has(vk) && !same(av[vk], bv[vk])) out.push(`details.${vk}`);
      } else if (key === "auction") {
        const av = obj(a.auction);
        const bv = obj(b.auction);
        for (const ak of new Set([...Object.keys(av), ...Object.keys(bv)])) if (!SAFE_AUCTION_KEYS.has(ak) && !same(av[ak], bv[ak])) out.push(`details.auction.${ak}`);
      } else out.push(`details.${key}`);
    }
  }
  return [...new Set(out)];
}

/** How many bids an auction has, read from the details the app and the bidding service write (0 when unknown). */
export function bidCount(details: unknown): number {
  const d = obj(details);
  const n = typeof d.bidCount === "number" ? d.bidCount : 0;
  return Math.max(n, Array.isArray(d.bids) ? d.bids.length : 0);
}

/** Fields an auction owner cannot change once there are bids: price, reserve, method, start and end. */
export function bidLockedChanges(before: EditableState, after: Partial<EditableState>): string[] {
  const out: string[] = [];
  if (after.startsAt !== undefined && time(after.startsAt) !== time(before.startsAt)) out.push("start");
  if (after.endsAt !== undefined && time(after.endsAt) !== time(before.endsAt)) out.push("end");
  if (after.details !== undefined) {
    const a = obj(obj(after.details).auction);
    const b = obj(obj(before.details).auction);
    for (const k of BID_LOCKED_AUCTION_KEYS) if (!same(a[k], b[k])) out.push(k === "startingPrice" ? "starting price" : k);
  }
  return out;
}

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
