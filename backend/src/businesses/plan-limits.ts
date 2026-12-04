import { BadRequestException } from "@nestjs/common";
import { PlanTier } from "@prisma/client";

/**
 * BL 6.4: the single source of the Free and Paid limits on the backend. The Plans screen and the editors in
 * frontend-user/src/constants/limits.ts must show the same numbers.
 * Request limits (3 / 10 a day, summary-only vs full) live in the requests module and are not repeated here.
 */
export const PLAN_LIMITS = {
  FREE: { categories: 1, extraPhones: 0, photos: 3, albums: false, products: 5, links: 1, faqs: 0 },
  PAID: { categories: 4, extraPhones: 5, photos: 200, albums: true, products: 25, links: 10, faqs: 10 },
} as const;

/** Offers, Events, Auctions and Business Opportunities are bought by the day, on either plan (BL 6.4). */
export const POST_MAX_DAYS = 180;

export const FREE_GALLERY_LIMIT = PLAN_LIMITS.FREE.photos;
export const PAID_GALLERY_LIMIT = PLAN_LIMITS.PAID.photos;

export const limitsOf = (plan: PlanTier) => (plan === PlanTier.PAID ? PLAN_LIMITS.PAID : PLAN_LIMITS.FREE);
export const galleryLimitOf = (plan: PlanTier) => limitsOf(plan).photos;

export function photoLimitMessage(plan: PlanTier): string {
  return plan === PlanTier.PAID
    ? `Paid listings can have up to ${PLAN_LIMITS.PAID.photos} photos.`
    : `Free listings can have up to ${PLAN_LIMITS.FREE.photos} photos. Switch to Paid for up to ${PLAN_LIMITS.PAID.photos}.`;
}

/** The part of the profile the plan limits. `extras` is the JSON the web app keeps inside `serviceArea.extras`. */
export interface PlanCheckInput {
  products?: string[];
  website?: string | null;
  serviceArea?: unknown;
}

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Reads the plan-limited lists out of the stored service-area JSON. */
export function extrasOf(serviceArea: unknown): { extraCategories: unknown[]; extraPhones: unknown[]; links: unknown[]; faqs: unknown[]; albums: unknown[] } {
  const extras = (serviceArea && typeof serviceArea === "object" ? (serviceArea as Record<string, unknown>)["extras"] : undefined) as Record<string, unknown> | undefined;
  return { extraCategories: arr(extras?.["extraCategories"]), extraPhones: arr(extras?.["extraPhones"]), links: arr(extras?.["links"]), faqs: arr(extras?.["faqs"]), albums: arr(extras?.["albums"]) };
}

function over(next: number, before: number, max: number, message: string) {
  // A downgraded listing keeps the items it already has (they are only hidden); it just cannot grow past the cap.
  if (next > max && next > before) throw new BadRequestException(message);
}

/**
 * Rejects a save that would push the listing past its plan. `current` is what is stored now (undefined on create),
 * so an account that was downgraded can still save without losing items, but cannot add more.
 */
export function assertWithinPlan(plan: PlanTier, next: PlanCheckInput, current?: PlanCheckInput): void {
  const L = limitsOf(plan);
  const paid = plan === PlanTier.PAID;
  const cur = extrasOf(current?.serviceArea);
  const nxt = next.serviceArea === undefined ? cur : extrasOf(next.serviceArea);

  if (next.products !== undefined) {
    over(next.products.length, current?.products?.length ?? 0, L.products, paid ? `A Paid listing can have up to ${L.products} products.` : `Free listings can have up to ${L.products} products. Switch to Paid for up to ${PLAN_LIMITS.PAID.products}.`);
  }
  over(1 + nxt.extraCategories.length, 1 + cur.extraCategories.length, L.categories, paid ? `A Paid listing can have up to ${L.categories} categories.` : `Free listings can have 1 category. Switch to Paid for up to ${PLAN_LIMITS.PAID.categories}.`);
  over(nxt.extraPhones.length, cur.extraPhones.length, L.extraPhones, paid ? `A Paid listing can have up to ${L.extraPhones} named phone numbers besides the primary.` : `Named phone numbers are part of Paid. Switch to Paid for up to ${PLAN_LIMITS.PAID.extraPhones}.`);
  over(nxt.links.length, cur.links.length, L.links, paid ? `A Paid listing can have up to ${L.links} links.` : `Free listings can have 1 link (your website). Switch to Paid for up to ${PLAN_LIMITS.PAID.links}.`);
  over(nxt.faqs.length, cur.faqs.length, L.faqs, paid ? `A Paid listing can have up to ${L.faqs} FAQs.` : `FAQs are part of Paid. Switch to Paid for up to ${PLAN_LIMITS.PAID.faqs}.`);
  if (!L.albums && nxt.albums.length > cur.albums.length) throw new BadRequestException("Named albums are part of Paid. Switch to Paid to make albums.");
}

/**
 * What the public may see after a downgrade: only the allowed number of each list. The rest stays stored and
 * comes back on Paid (BL 4.11.11); nothing is deleted.
 */
export function capForPlan<T extends { plan: PlanTier; products: string[]; media: { kind: string }[]; serviceArea: unknown }>(b: T): T {
  const L = limitsOf(b.plan);
  let gallery = 0;
  const media = (b.media ?? []).filter((m) => (m.kind === "GALLERY" ? ++gallery <= L.photos : true));
  let serviceArea = b.serviceArea;
  if (serviceArea && typeof serviceArea === "object" && "extras" in serviceArea) {
    const sa = serviceArea as Record<string, unknown>;
    const ex = { ...(sa["extras"] as Record<string, unknown>) };
    const cut = (key: string, n: number) => { if (Array.isArray(ex[key])) ex[key] = (ex[key] as unknown[]).slice(0, n); };
    cut("extraCategories", L.categories - 1);
    cut("extraPhones", L.extraPhones);
    cut("links", L.links);
    cut("faqs", L.faqs);
    if (!L.albums) delete ex["albums"];
    serviceArea = { ...sa, extras: ex };
  }
  return { ...b, products: (b.products ?? []).slice(0, L.products), media, serviceArea };
}
