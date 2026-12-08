import { api } from "@/lib/api-client";
import type { CursorPage } from "@/types/common";
import type { DaysAdjustInput, DaysLedgerKind, ItemDetail, ItemFilters, ItemReview, ItemSummary, ItemVisibility } from "@/types/item";
import type { DecisionInput, LabeledValue } from "@/types/moderation";
import {
  KIND_TO_TYPE,
  PAGE_SIZE,
  TYPE_TO_KIND,
  isReviewItemId,
  pageFromCursor,
  rawReviewId,
  reviewItemId,
  row,
  humanizeKey,
  toCursorPage,
  type ListingKind,
  type ListingStatus,
  type ReviewStatus,
} from "./admin-mappers";
import { auditHistory } from "./listings.service";

/* ------------------------------------------------------------------------------------------------
 * The panel's "item" is two things in the API: a business post (offer, event, auction, opportunity = a listing)
 * and a review. Review items carry the id prefix "review-" so one route opens both.
 * ---------------------------------------------------------------------------------------------- */

interface AdminListingRow {
  id: string;
  title: string;
  kind: ListingKind;
  status: ListingStatus;
  createdAt: string;
  business: { id: string; name: string };
}

interface ListingRecord {
  id: string;
  kind: ListingKind;
  title: string;
  description: string;
  status: ListingStatus;
  reachLevel: string | null;
  reachPlace: string | null;
  visibleFrom: string | null;
  visibleUntil: string | null;
  startsAt: string | null;
  endsAt: string | null;
  daysBought: number;
  daysUsed: number;
  searchTerms: string[];
  details: Record<string, unknown> | null;
  removedReason: string | null;
  createdAt: string;
  category: { id: string; name: string } | null;
  business: { id: string; name: string; ownerId: string; location: { countryCode: string; cityName: string } | null };
}

interface AdminReviewRow {
  id: string;
  rating: number;
  body: string | null;
  status: ReviewStatus;
  createdAt: string;
  author: { id: string; displayName: string };
  business: { id: string; name: string } | null;
  listing: { id: string; title: string } | null;
}

interface ReviewRecord {
  id: string;
  rating: number;
  body: string | null;
  status: ReviewStatus;
  editedAt: string | null;
  removedReason: string | null;
  createdAt: string;
  businessId: string | null;
  listingId: string | null;
  author: { id: string; displayName: string };
  photos: { url: string }[];
  reply: { body: string } | null;
  helpfulCount: number;
}

const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

function listingVisibility(status: ListingStatus): ItemVisibility {
  if (status === "LIVE" || status === "SCHEDULED") return "visible";
  if (status === "REMOVED") return "removed";
  return "hidden";
}

function reviewVisibility(status: ReviewStatus): ItemVisibility {
  if (status === "PUBLISHED") return "visible";
  if (status === "REMOVED") return "removed";
  if (status === "CHECKING") return "rule_hidden";
  return "hidden";
}

const reviewTitle = (r: { rating: number; body: string | null }) => `${r.rating} star review${r.body ? `: ${r.body.slice(0, 80)}` : ""}`;

function listingSummary(l: AdminListingRow): ItemSummary {
  return {
    id: l.id,
    type: KIND_TO_TYPE[l.kind],
    title: l.title,
    listingId: l.business.id,
    listingName: l.business.name,
    accountId: "",
    state: title(l.status),
    visibility: listingVisibility(l.status),
    daysLeft: 0,
    createdAt: l.createdAt,
    backendStatus: l.status,
  };
}

function reviewSummary(r: AdminReviewRow): ItemSummary {
  return {
    id: reviewItemId(r.id),
    type: "review",
    title: reviewTitle(r),
    listingId: r.business?.id ?? null,
    listingName: r.business?.name ?? r.listing?.title ?? null,
    accountId: r.author.id,
    state: title(r.status),
    visibility: reviewVisibility(r.status),
    daysLeft: 0,
    createdAt: r.createdAt,
    backendStatus: r.status,
  };
}

async function actionsTaken(resourceType: string, id: string) {
  const history = await auditHistory(resourceType, id);
  return { history, actions: history.filter((h) => h.text.includes("·")).map((h) => ({ at: h.at, action: h.text.split(" · ")[0], adminName: h.adminName ?? "Admin", reason: h.text.split(" · ").slice(1).join(" · ") })) };
}

interface InsightsRecord {
  versions: { id: string; version: number; changedAt: string; changedBy: string; snapshot: Record<string, unknown> }[];
  ledger: { id: string; type: string; days: number; note: string | null; actor: string | null; createdAt: string }[];
  balance: { bought: number; used: number; remaining: number };
  numbers: { views: number; views30d: number; saves: number; contacts: number | null; shares: number | null; chats: number | null };
  savedBy: { accountId: string; displayName: string; at: string }[];
}

const LEDGER_KIND: Record<string, DaysLedgerKind> = { BOUGHT: "bought", USED: "used", PAUSED: "paused", ADDED_BACK: "added_back", ADMIN_ADDED: "admin_added", ADMIN_REMOVED: "admin_removed" };
const SNAPSHOT_LABEL: Record<string, string> = { categoryId: "Category id", reachCityOther: "Other city", searchTerms: "Search words", startsAt: "Starts", endsAt: "Ends", visibleFrom: "Visible from", visibleUntil: "Visible until", images: "Images" };

function snapshotRows(snap: Record<string, unknown>, zone?: string): LabeledValue[] {
  const { details, ...rest } = snap;
  const d = (details ?? {}) as Record<string, unknown>;
  const { values, reachPlaceId: _p, timezone: _t, ...other } = d;
  return [
    ...Object.entries(rest).map(([k, v]) => row(SNAPSHOT_LABEL[k] ?? humanizeKey(k), typeof v === "string" && k === "status" ? title(v) : v, zone)),
    ...Object.entries(other).map(([k, v]) => row(humanizeKey(k), v, zone)),
    ...Object.entries((values as Record<string, unknown> | undefined) ?? {}).map(([k, v]) => row(humanizeKey(k), v, zone)),
  ];
}

async function listingDetail(id: string): Promise<ItemDetail> {
  const insights = await api.get<InsightsRecord>(`/admin/listings/${id}/insights`).catch(() => null);
  const [l, trail, reviews] = await Promise.all([
    api.get<ListingRecord>(`/listings/${id}`),
    actionsTaken("Listing", id),
    api
      .page<AdminReviewRow>("/admin/reviews", { query: { listingId: id, limit: 20, sortOrder: "desc" } })
      .then((p) => p.items.map<ItemReview>((r) => ({ id: r.id, author: r.author.displayName, rating: r.rating, text: r.body ?? "", at: r.createdAt })))
      .catch(() => [] as ItemReview[]),
  ]);
  const zone = typeof l.details?.timezone === "string" ? l.details.timezone : undefined;
  const placeId = typeof l.details?.reachPlaceId === "string" ? l.details.reachPlaceId : undefined;
  const placeName = placeId ? await api.get<{ name: string }>(`/places/cities/${placeId}`).then((c) => c.name).catch(() => null) : null;
  const { reachPlaceId: _rp, timezone: _tz, values, ...otherDetails } = l.details ?? {};
  const detailRows = [
    ...Object.entries(otherDetails).map(([k, v]) => row(humanizeKey(k), v, zone)),
    ...Object.entries((values as Record<string, unknown> | undefined) ?? {}).map(([k, v]) => row(humanizeKey(k), v, zone)),
    ...(zone ? [row("Time zone", zone)] : []),
    ...(placeName ? [row("Reach place", placeName)] : []),
    ...(placeId && !placeName ? [row("Technical id (reach place)", placeId)] : []),
  ];
  return {
    id: l.id,
    type: KIND_TO_TYPE[l.kind],
    title: l.title,
    listingId: l.business.id,
    listingName: l.business.name,
    accountId: l.business.ownerId,
    state: title(l.status),
    visibility: listingVisibility(l.status),
    daysLeft: Math.max(0, l.daysBought - l.daysUsed),
    createdAt: l.createdAt,
    backendStatus: l.status,
    fields: [
      row("Kind", title(l.kind)),
      row("Description", l.description),
      row("Category", l.category?.name),
      row("Business", l.business.name),
      row("Reach", [l.reachLevel ? title(l.reachLevel) : "", (l.reachPlace ?? "").replace(/[\s,]+$/, "")].filter(Boolean).join(" · ")),
      row("Visible from", l.visibleFrom, zone),
      row("Visible until", l.visibleUntil, zone),
      row("Starts", l.startsAt, zone),
      row("Ends", l.endsAt, zone),
      row("Search words", l.searchTerms),
      row("Days bought", l.daysBought),
      row("Days used", l.daysUsed),
      row("Removal reason", l.removedReason),
      ...(detailRows.length ? detailRows : [row("Details", null)]),
    ],
    versions: (insights?.versions ?? []).map((v) => ({ version: v.version, at: v.changedAt, by: v.changedBy, fields: snapshotRows(v.snapshot, zone) })),
    history: trail.history,
    ledger: (insights?.ledger ?? []).map((e) => ({ id: e.id, at: e.createdAt, kind: LEDGER_KIND[e.type] ?? "used", days: e.days, note: e.note ?? "", by: e.actor ?? undefined })),
    reports: [],
    actionsTaken: trail.actions,
    // Impressions are not recorded per item; contacts, shares and chats are null until the app records them.
    numbers: { views: insights?.numbers.views ?? 0, views30d: insights?.numbers.views30d, saves: insights?.numbers.saves ?? 0, shares: insights?.numbers.shares ?? null, contacts: insights?.numbers.contacts ?? null, chats: insights?.numbers.chats ?? null, impressions: 0 },
    savedByCount: insights?.numbers.saves ?? 0,
    savedBy: insights?.savedBy ?? [],
    daysBalance: insights?.balance,
    reviews,
  };
}

async function reviewDetail(rawId: string): Promise<ItemDetail> {
  const [r, trail] = await Promise.all([api.get<ReviewRecord>(`/reviews/${rawId}`), actionsTaken("Review", rawId)]);
  return {
    id: reviewItemId(r.id),
    type: "review",
    title: reviewTitle(r),
    listingId: r.businessId,
    listingName: null,
    accountId: r.author.id,
    state: title(r.status),
    visibility: reviewVisibility(r.status),
    daysLeft: 0,
    createdAt: r.createdAt,
    backendStatus: r.status,
    fields: [
      row("Rating", `${r.rating} of 5`),
      row("Text", r.body),
      row("Author", r.author.displayName),
      row("Photos", r.photos.map((p) => p.url)),
      row("Owner reply", r.reply?.body),
      row("Helpful votes", r.helpfulCount),
      row("Edited", r.editedAt),
      row("Removal reason", r.removedReason),
    ],
    versions: [],
    history: trail.history,
    ledger: [],
    reports: [],
    actionsTaken: trail.actions,
    numbers: { views: 0, saves: 0, shares: 0, contacts: 0, impressions: 0 },
    savedByCount: 0,
  };
}

export const itemsService = {
  /** Business posts by default; "Review" lists reviews. */
  async list(filters: ItemFilters, cursor?: string): Promise<CursorPage<ItemSummary>> {
    const base = { page: pageFromCursor(cursor), limit: PAGE_SIZE, search: filters.q, sortBy: "createdAt", sortOrder: "desc" } as const;
    if (filters.type === "review") return toCursorPage(await api.page<AdminReviewRow>("/admin/reviews", { query: { ...base } }), reviewSummary);
    if (filters.type === "request") return { items: [], nextCursor: null, total: 0 };
    return toCursorPage(await api.page<AdminListingRow>("/admin/listings", { query: { ...base, kind: filters.type ? TYPE_TO_KIND[filters.type] : undefined } }), listingSummary);
  },

  async get(id: string): Promise<ItemDetail> {
    return isReviewItemId(id) ? reviewDetail(rawReviewId(id)) : listingDetail(id);
  },

  /** Super Admin: add (positive) or remove (negative) paid days. The API refuses to go below the days already used. */
  async adjustDays(input: DaysAdjustInput): Promise<ItemDetail> {
    const delta = input.direction === "add" ? input.quantity : -input.quantity;
    const reason = [input.reason, input.note?.trim()].filter(Boolean).join(": ").slice(0, 500);
    await api.post(`/admin/listings/${input.itemId}/days`, { delta, reason });
    return listingDetail(input.itemId);
  },

  /** Remove or restore from the item's own page. Reasons come from the fixed server lists. */
  async decide(input: Omit<DecisionInput, "queue">): Promise<ItemDetail> {
    const note = input.note?.trim() || undefined;
    if (isReviewItemId(input.itemId)) {
      const raw = rawReviewId(input.itemId);
      await api.post(`/reviews/${raw}/moderate`, { action: input.action === "restore" ? "RESTORE" : "REMOVE", reason: input.reason, note });
      return reviewDetail(raw);
    }
    const reason = [input.reason, note].filter(Boolean).join(": ").slice(0, 500);
    await api.post(`/listings/${input.itemId}/${input.action === "restore" ? "restore" : "remove"}`, input.action === "restore" ? { reason } : { reason });
    return listingDetail(input.itemId);
  },
};
