import { ApiError, api } from "@/lib/api-client";
import { categoryService } from "./category.service";
import { geoService } from "./geo.service";
import { reviewService } from "./review.service";
import { isUuid, toItem, toPublicBusiness, toOwnerListing, toReportReason, toSummary } from "./mappers";
import type { ApiBusiness, ApiListing, ApiSearchItem } from "./api-types";
import type { CursorPage } from "@/types/common";
import type { CategoryRef, Listing, ListingSummary, PublicListing } from "@/types/listing";
import type { Review, ReviewSort } from "@/types/engagement";
import type { ItemBase } from "@/types/item";

async function mapContext() {
  const [categories, countries] = await Promise.all([categoryService.all(), geoService.countries()]);
  return { categories, countries };
}

/** Not-yet-built features answer plainly instead of calling an endpoint that does not exist. */
const notYet = (what: string) => Promise.reject(new ApiError(422, "NOT_AVAILABLE_YET", `${what} isn't available yet.`));

/** Public listing reads. Used from server components so listing content is rendered on the server (BL 3.16.1). */
export const listingService = {
  /**
   * The public URL is /{country}/{city}/{name-slug}-{code}; the API's slug is `{name-slug}-{code}`, so the last
   * segment is the lookup key. A business that is not LIVE answers 404 and reads as "not found".
   */
  async getByPath(_country: string, _city: string, slugWithCode: string): Promise<PublicListing | null> {
    try {
      const [b, ctx] = await Promise.all([
        api.get<ApiBusiness>(`/businesses/by-slug/${encodeURIComponent(slugWithCode)}`, { anonymous: true, next: { revalidate: 60 } }),
        mapContext(),
      ]);
      const listing = toPublicBusiness(b, ctx);
      // The API reports the average only; the bars need counts per star.
      const [breakdown, engagement] = await Promise.all([
        reviewService.breakdown(b.id, b.ratingCount).catch(() => listing.rating.breakdown),
        api.get<{ saves: number; followers: number }>(`/engagement/businesses/${b.id}/counts`, { anonymous: true, next: { revalidate: 0 } }).catch(() => null),
      ]);
      return { ...listing, rating: { ...listing.rating, breakdown }, counts: engagement ? { ...listing.counts, saves: engagement.saves, followers: engagement.followers } : listing.counts };
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },

  async getById(id: string): Promise<Listing | null> {
    try {
      const [b, ctx] = await Promise.all([api.get<ApiBusiness>(`/businesses/${id}`), mapContext()]);
      const listing = toOwnerListing(b, ctx);
      const engagement = await api.get<{ saves: number; followers: number }>(`/engagement/businesses/${b.id}/counts`, { anonymous: true }).catch(() => null);
      return engagement ? { ...listing, counts: { ...listing.counts, saves: engagement.saves, followers: engagement.followers } } : listing;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },

  /** Home page: the best-rated live businesses. No paid placement, no "verified" wording (Ranking, S 3.x). */
  async featured(limit = 4): Promise<ListingSummary[]> {
    const [res, ctx] = await Promise.all([
      api.page<ApiSearchItem>("/search", { query: { sort: "rating", limit }, anonymous: true, next: { revalidate: 120 } }),
      mapContext(),
    ]);
    return res.items.map((i) => toSummary(i, ctx));
  },

  async getRelated(listing: Listing): Promise<ListingSummary[]> {
    const cityId = isUuid(listing.address.cityId) ? listing.address.cityId : undefined;
    const [res, ctx] = await Promise.all([
      api.page<ApiSearchItem>("/search", {
        query: { categoryId: isUuid(listing.primaryCategory.id) ? listing.primaryCategory.id : undefined, countryCode: listing.address.countryCode || undefined, cityId, includeOtherCities: !cityId, limit: 4 },
        anonymous: true,
      }),
      mapContext(),
    ]);
    return res.items.filter((i) => i.id !== listing.id).slice(0, 3).map((i) => toSummary(i, ctx));
  },

  /** `listingId` is the business id here (the screens call a business a "listing"). */
  getReviews(listingId: string, sort: ReviewSort, cursor?: string, businessName?: string): Promise<CursorPage<Review>> {
    return reviewService.list({ businessId: listingId }, sort, cursor, businessName);
  },

  /** Live posts (offers, events, auctions, opportunities) of one business. */
  async getLiveItems(listingId: string): Promise<ItemBase[]> {
    const res = await api.page<ApiListing>("/listings", { query: { businessId: listingId, limit: 50 }, anonymous: true });
    return res.items.map(toItem);
  },

  /** Category browse page: /{country}/{city}/{category} (BL 3.17). */
  async browse(country: string, city: string, categorySlug: string): Promise<{ category: CategoryRef; cityName: string; results: ListingSummary[]; nearbyCities: { name: string; href: string }[]; otherCategories: CategoryRef[] } | null> {
    const [categories, cityRow, ctx] = await Promise.all([categoryService.all(), geoService.cityBySlug(country, city), mapContext()]);
    // Tolerate plural/singular slugs ("dentists" for "dentist"); only an unknown slug is a 404.
    const norm = (s: string) => s.toLowerCase().replace(/s$/, "");
    const category = categories.find((c) => c.slug === categorySlug) ?? categories.find((c) => norm(c.slug) === norm(categorySlug));
    if (!category || !cityRow) return null;
    // A failing or empty search is an empty browse page, never a 404.
    const res = await api
      .page<ApiSearchItem>("/search", {
        query: { categoryId: category.id, countryCode: cityRow.countryCode, cityId: cityRow.id, includeOtherCities: false, limit: 100 },
        anonymous: true,
        next: { revalidate: 120 },
      })
      .catch(() => null);
    const results = res ? res.items.map((i) => toSummary(i, ctx)) : [];
    let nearbyCities: { name: string; href: string }[] = [];
    if (results.length === 0) {
      const places = await geoService.places(cityRow.countryCode).catch(() => null);
      nearbyCities = (places?.cities ?? []).filter((c) => c.id !== cityRow.id).slice(0, 6).map((c) => ({ name: c.name, href: `/${country}/${c.slug}/${category.slug}` }));
    }
    const otherCategories = categories.filter((c) => c.path.length === 1 && c.id !== category.id).slice(0, 8);
    return { category, cityName: cityRow.name, results, nearbyCities, otherCategories };
  },

  /* ---- Consumer actions on a listing (BL 4A). The API enforces sign-in; guests are sent to sign in first. ---- */

  /** Save or unsave a business. Returns the fresh public counters. */
  async setSaved(listingId: string, saved: boolean): Promise<{ saves: number; followers: number }> {
    const path = `/engagement/businesses/${listingId}/save`;
    return saved ? api.put(path) : api.delete(path);
  },
  /** Follow or unfollow a business. The business sees the follower's display name. */
  async setFollowing(listingId: string, following: boolean): Promise<{ saves: number; followers: number }> {
    const path = `/engagement/businesses/${listingId}/follow`;
    return following ? api.put(path) : api.delete(path);
  },
  /** NO BACKEND YET: share counter. Sharing itself still works; only the count is skipped. */
  async countShare(_listingId: string): Promise<void> {},
  /** BL 4A.6.3: one report per account per business (the API refuses a repeat). */
  async report(listingId: string, reason: string, note?: string): Promise<void> {
    await api.post("/reports", { targetType: "BUSINESS", targetId: listingId, reason: toReportReason(reason), note: [reason, note].filter(Boolean).join(": ").slice(0, 500) });
  },
  /** BL 4C.13: reviews are removed only by admin under the review rules; reporting is the route for everyone. */
  reportReview(reviewId: string, reason: string, note?: string): Promise<void> {
    return reviewService.report(reviewId, reason, note);
  },
  /** NO BACKEND YET: blocking a business. */
  setBlocked(_listingId: string, _blocked: boolean): Promise<void> {
    return notYet("Blocking");
  },
  /** The signed-in viewer's own relation to a listing. NO BACKEND YET: blocked and chat state. */
  async viewerState(listingId: string): Promise<{ saved: boolean; following: boolean; blocked: boolean; hasChat: boolean; ownsListing: boolean }> {
    const s = await api.get<{ saved: boolean; following: boolean; ownsListing: boolean }>(`/engagement/businesses/${listingId}`);
    return { saved: s.saved, following: s.following, blocked: false, hasChat: false, ownsListing: s.ownsListing };
  },

  async allPublicPaths(): Promise<{ path: string; updatedAt: string }[]> {
    const out: { path: string; updatedAt: string }[] = [];
    const now = new Date().toISOString();
    try {
      for (let page = 1; page <= 10; page++) {
        const res = await api.page<ApiSearchItem>("/search", { query: { page, limit: 100 }, anonymous: true });
        for (const i of res.items) if (i.publicPath) out.push({ path: i.publicPath, updatedAt: now });
        if (page >= res.meta.totalPages) break;
      }
    } catch {
      /* the sitemap must never fail the build; an empty list is a valid answer */
    }
    return out;
  },
};

/** The permanent path is stored at creation (BL 3.15.3); the fallback only serves rows created before that field. */
export function listingPath(l: Pick<Listing, "slug" | "code" | "address" | "urlPath">) {
  if (l.urlPath) return l.urlPath;
  const country = l.address.countryCode.toLowerCase();
  const city = l.address.cityName.toLowerCase().replace(/\s+/g, "-");
  return `/${country}/${city}/${l.slug}-${l.code}`;
}
