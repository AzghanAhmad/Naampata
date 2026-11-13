import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { delay, fail, paginate } from "./mock/delay";
import { listings } from "./mock/listings.data";
import { items, reviewsByListing } from "./mock/content.data";
import { categories } from "./mock/categories.data";
import { cities, countries } from "./mock/geo.data";
import type { CursorPage } from "@/types/common";
import type { CategoryRef, Listing, ListingSummary, PublicListing } from "@/types/listing";
import type { Review, ReviewSort } from "@/types/engagement";
import type { ItemBase } from "@/types/item";
import { toPublicListing, toSummary } from "./mappers";

/** Public listing reads. Used from server components so listing content is rendered on the server (BL 3.16.1). */
export const listingService = {
  async getByPath(country: string, city: string, slugWithCode: string): Promise<PublicListing | null> {
    if (useMocks) {
      // The stored path wins over the current name and city, so old links keep working (BL 3.15.3).
      const path = `/${country}/${city}/${slugWithCode}`;
      const code = slugWithCode.split("-").pop();
      const found = listings.find(
        (l) => l.urlPath === path || (!l.urlPath && l.code === code && l.address.cityName.toLowerCase().replace(/\s+/g, "-") === city && countries.find((c) => c.code === l.address.countryCode)?.slug === country),
      );
      return delay(found ? toPublicListing(found) : null, 50);
    }
    return api.get<PublicListing | null>(`/listings/by-path/${country}/${city}/${slugWithCode}`, { next: { revalidate: 300 } });
  },

  async getById(id: string): Promise<Listing | null> {
    if (useMocks) return delay(listings.find((l) => l.id === id) ?? null);
    return api.get<Listing>(`/listings/${id}`);
  },

  /** Home page: live listings people contact most. No paid placement, no "verified" wording (Ranking, S 3.x). */
  async featured(limit = 4): Promise<ListingSummary[]> {
    if (useMocks) {
      return delay(
        listings
          .filter((l) => l.state === "LIVE")
          .sort((x, y) => y.counts.contacts - x.counts.contacts)
          .slice(0, limit)
          .map(toSummary),
        0,
      );
    }
    return api.get<ListingSummary[]>("/listings/featured", { query: { limit }, next: { revalidate: 600 } });
  },

  async getRelated(listing: Listing): Promise<ListingSummary[]> {
    if (useMocks) {
      return delay(
        listings
          .filter((l) => l.state === "LIVE" && l.id !== listing.id && (l.address.cityId === listing.address.cityId || l.primaryCategory.path[0] === listing.primaryCategory.path[0]))
          .slice(0, 3)
          .map(toSummary),
        50,
      );
    }
    return api.get<ListingSummary[]>(`/listings/${listing.id}/related`);
  },

  async getReviews(listingId: string, sort: ReviewSort, cursor?: string): Promise<CursorPage<Review>> {
    if (useMocks) {
      const all = [...(reviewsByListing[listingId] ?? [])];
      const sorted = all.sort((a, b) => {
        if (sort === "highest") return b.stars - a.stars;
        if (sort === "lowest") return a.stars - b.stars;
        if (sort === "photos") return b.photos.length - a.photos.length;
        return b.createdAt.localeCompare(a.createdAt);
      });
      return delay(paginate(sorted, cursor, 10));
    }
    return api.get<CursorPage<Review>>(`/listings/${listingId}/reviews`, { query: { sort, cursor } });
  },

  async getLiveItems(listingId: string): Promise<ItemBase[]> {
    if (useMocks) return delay(items.filter((i) => i.listingId === listingId && (i.state === "LIVE" || i.state === "SCHEDULED") && !i.daysExhausted), 50);
    return api.get<ItemBase[]>(`/listings/${listingId}/items`, { query: { public: true } });
  },

  /** Category browse page: /{country}/{city}/{category} (BL 3.17). */
  async browse(country: string, city: string, categorySlug: string): Promise<{ category: CategoryRef; cityName: string; results: ListingSummary[] } | null> {
    if (useMocks) {
      const category = categories.find((c) => c.slug === categorySlug);
      const cityRow = cities.find((c) => c.slug === city && countries.find((x) => x.code === c.countryCode)?.slug === country);
      if (!category || !cityRow) return delay(null, 50);
      const results = listings
        // BL 3.15.4 / 9.27: every Live listing in the category or below it (BL 4.3.4), Live only (BL 9.28).
        .filter((l) => l.state === "LIVE" && l.address.cityId === cityRow.id && (l.primaryCategory.id === category.id || l.primaryCategory.path.includes(category.name) || l.extraCategories.some((c) => c.id === category.id || c.path.includes(category.name))))
        .map((l) => toSummary(toPublicListing(l)));
      return delay({ category, cityName: cityRow.name, results }, 50);
    }
    return api.get(`/browse/${country}/${city}/${categorySlug}`, { next: { revalidate: 600 } });
  },

  /* ---- Consumer actions on a listing (BL 4A). The API enforces sign-in; guests are sent to sign in first. ---- */

  setSaved(listingId: string, saved: boolean): Promise<void> {
    if (useMocks) return delay(undefined, 150);
    return saved ? api.post(`/listings/${listingId}/save`) : api.delete(`/listings/${listingId}/save`);
  },
  /** BL 4A.3.3: one tap either way, no confirmation. */
  setFollowing(listingId: string, following: boolean): Promise<void> {
    if (useMocks) return delay(undefined, 150);
    return following ? api.post(`/listings/${listingId}/follow`) : api.delete(`/listings/${listingId}/follow`);
  },
  /** BL 4A.5.3: anonymous; only the count goes up, once per tap (BL 4A.5.8). */
  countShare(listingId: string): Promise<void> {
    if (useMocks) return delay(undefined, 0);
    return api.post(`/listings/${listingId}/share`);
  },
  /** BL 4A.6.3: one report per account per listing. Mock: a second report on the same listing is refused. */
  report(listingId: string, reason: string, note?: string): Promise<void> {
    if (useMocks) {
      if (reported.has(listingId)) return fail(409, "ALREADY_REPORTED", "You have already reported this.");
      reported.add(listingId);
      return delay(undefined, 300);
    }
    return api.post(`/listings/${listingId}/report`, { reason, note });
  },
  /** BL 4C.13: reviews are removed only by admin under the review rules; reporting is the route for everyone. */
  reportReview(reviewId: string, reason: string): Promise<void> {
    if (useMocks) {
      if (reported.has(reviewId)) return fail(409, "ALREADY_REPORTED", "You have already reported this.");
      reported.add(reviewId);
      return delay(undefined, 250);
    }
    return api.post(`/reviews/${reviewId}/report`, { reason });
  },
  /** BL 4A.7: private, reversible, one tap. */
  setBlocked(listingId: string, blocked: boolean): Promise<void> {
    if (useMocks) {
      if (blocked) blockedListings.add(listingId);
      else blockedListings.delete(listingId);
      return delay(undefined, 150);
    }
    return blocked ? api.post(`/listings/${listingId}/block`) : api.delete(`/listings/${listingId}/block`);
  },
  /** The signed-in viewer's own relation to a listing. */
  viewerState(listingId: string): Promise<{ saved: boolean; following: boolean; blocked: boolean; hasChat: boolean; ownsListing: boolean }> {
    if (useMocks) return delay({ saved: false, following: false, blocked: blockedListings.has(listingId), hasChat: false, ownsListing: false }, 100);
    return api.get(`/listings/${listingId}/viewer`);
  },

  async allPublicPaths(): Promise<{ path: string; updatedAt: string }[]> {
    if (useMocks) return delay(listings.filter((l) => l.state === "LIVE").map((l) => ({ path: listingPath(l), updatedAt: l.updatedAt })), 0);
    return api.get(`/sitemap/listings`);
  },
};

/** The permanent path is stored at creation (BL 3.15.3); the fallback only serves rows created before that field. */
export function listingPath(l: Pick<Listing, "slug" | "code" | "address" | "urlPath">) {
  if (l.urlPath) return l.urlPath;
  const country = l.address.countryCode.toLowerCase();
  const city = l.address.cityName.toLowerCase().replace(/\s+/g, "-");
  return `/${country}/${city}/${l.slug}-${l.code}`;
}

const reported = new Set<string>();
const blockedListings = new Set<string>();
