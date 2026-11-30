import { ApiError, api } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { toReportReason, toReview } from "./mappers";
import { uploadService } from "./upload.service";
import type { ApiBusiness, ApiListing, ApiReview } from "./api-types";
import type { CursorPage } from "@/types/common";
import type { MyReview, Review, ReviewSort, ReviewTarget } from "@/types/engagement";
import { LIMITS } from "@/constants/limits";

const viewerId = () => useAuthStore.getState().user?.id ?? null;

/** What the API takes as photos is URLs only: there is no upload endpoint yet. */
const NO_UPLOAD = "Your review was posted, but some photos could not be uploaded.";

const SORT: Record<ReviewSort, string> = { newest: "newest", highest: "highest", lowest: "lowest", photos: "withPhotos" };

type Target = { businessId: string } | { listingId: string };

function toMyReview(r: ApiReview): MyReview {
  const isItem = !!r.listing;
  return {
    id: r.id,
    target: "BUSINESS",
    targetId: r.businessId ?? r.listingId ?? undefined,
    targetName: r.business?.name ?? r.listing?.title,
    images: r.photos.map((p) => p.url),
    listingId: r.businessId ?? r.listingId ?? "",
    businessName: r.business?.name ?? "",
    stars: Math.min(5, Math.max(1, r.rating)) as MyReview["stars"],
    text: r.body ?? "",
    state: r.status,
    createdAt: r.createdAt,
    editableUntil: new Date(new Date(r.createdAt).getTime() + 24 * 3_600_000).toISOString(),
    ...(isItem ? { target: "OFFER" as ReviewTarget } : {}),
  };
}

export const reviewService = {
  /** Public reviews of a business (`businessId`) or of one post (`listingId`), newest first by default. */
  async list(target: Target, sort: ReviewSort, cursor?: string, businessName = ""): Promise<CursorPage<Review>> {
    const page = Number(cursor) >= 1 ? Number(cursor) : 1;
    const res = await api.page<ApiReview>("/reviews", { query: { ...target, sort: SORT[sort], page, limit: 10 } });
    const me = viewerId();
    return {
      items: res.items.map((r) => {
        const v = toReview(r, me);
        return v.reply ? { ...v, reply: { ...v.reply, businessName } } : v;
      }),
      nextCursor: page < res.meta.totalPages ? String(page + 1) : null,
      total: res.meta.total,
    };
  },

  /** Star counts for the breakdown bars, from the first 500 published reviews (the API reports only the average). */
  async breakdown(businessId: string, count: number): Promise<Record<1 | 2 | 3 | 4 | 5, number>> {
    const out: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (count <= 0) return out;
    let seen = 0;
    for (let page = 1; page <= 5; page++) {
      const res = await api.page<ApiReview>("/reviews", { query: { businessId, page, limit: 100 }, anonymous: true });
      for (const r of res.items) {
        out[Math.min(5, Math.max(1, r.rating)) as 1 | 2 | 3 | 4 | 5]++;
        seen++;
      }
      if (page >= res.meta.totalPages) break;
    }
    if (seen > 0 && seen < count) for (const k of [1, 2, 3, 4, 5] as const) out[k] = Math.round((out[k] * count) / seen);
    return out;
  },

  /** The signed-in account's own reviews, any state except deleted. */
  async mine(): Promise<MyReview[]> {
    const res = await api.page<ApiReview>("/reviews/mine", { query: { limit: 100 } });
    return res.items.filter((r) => r.status !== "DELETED").map(toMyReview);
  },

  /** Choices for the "what are you reviewing" picker: live businesses, or live posts of one kind (RV 1.3). */
  async targets(target: ReviewTarget): Promise<{ id: string; name: string; subtitle: string }[]> {
    if (target === "BUSINESS") {
      const res = await api.page<{ id: string; name: string; categoryName: string | null; cityName: string | null }>("/search", { query: { limit: 100, sort: "newest" }, anonymous: true });
      return res.items.map((b) => ({ id: b.id, name: b.name, subtitle: [b.categoryName, b.cityName].filter(Boolean).join(" · ") }));
    }
    const res = await api.page<ApiListing>("/listings", { query: { kind: target, limit: 100 }, anonymous: true });
    return res.items.map((l) => ({ id: l.id, name: l.title, subtitle: l.business.name }));
  },

  /**
   * Stars 1-5, up to 2,000 characters, up to 5 photos. A review enters "Checking" when the content filter holds it.
   * NO BACKEND YET: upload endpoint. The API takes photo URLs only, so selected files are not sent; the caller is
   * told so and the review is posted without them.
   */
  async create(input: { target: ReviewTarget; targetId: string; stars: number; text: string; files: File[] }): Promise<{ review: MyReview; photosDropped: boolean }> {
    if (input.files.length > LIMITS.review.photos) throw new ApiError(422, "PHOTOS", `You can add up to ${LIMITS.review.photos} photos.`);
    // Photos are uploaded first; the review carries their URLs. A failed upload drops that photo, never the review.
    const photoUrls: string[] = [];
    let failed = false;
    for (const f of input.files) {
      try {
        photoUrls.push((await uploadService.image(f)).url);
      } catch {
        failed = true;
      }
    }
    const body: Record<string, unknown> = { rating: input.stars, body: input.text.trim() || undefined, photoUrls: photoUrls.length ? photoUrls : undefined };
    if (input.target === "BUSINESS") body.businessId = input.targetId;
    else body.listingId = input.targetId;
    const created = await api.post<ApiReview>("/reviews", body);
    return { review: toMyReview(created), photosDropped: failed };
  },

  /** Own review only, within the edit window (24 h by default); the API enforces it. */
  async edit(id: string, input: { stars: number; text: string }): Promise<void> {
    await api.patch(`/reviews/${id}`, { rating: input.stars, body: input.text });
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/reviews/${id}`);
  },

  /** One vote per account; tapping again removes it. */
  helpful(id: string): Promise<{ helpful: boolean; helpfulCount: number }> {
    return api.post(`/reviews/${id}/helpful`);
  },

  async report(id: string, reason: string, note?: string): Promise<void> {
    await api.post(`/reviews/${id}/report`, { reason: toReportReason(reason), note: note ?? reason });
  },

  /** Owner or manager reply: one per review, editable. */
  async reply(id: string, text: string, existing: boolean): Promise<void> {
    if (existing) await api.patch(`/reviews/${id}/reply`, { body: text });
    else await api.post(`/reviews/${id}/reply`, { body: text });
  },

  NO_UPLOAD,
};

export type { ApiBusiness };
