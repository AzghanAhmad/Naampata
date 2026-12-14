import { ApiError, api } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { useMocks } from "@/config/env";
import { requestsService } from "./requests.service";
import { delay, fail } from "./mock/delay";
import { leadRows } from "./mock/account.data";
import { categoryService } from "./category.service";
import { uploadService } from "./upload.service";
import { geoService } from "./geo.service";
import { reviewService } from "./review.service";
import {
  EXTRA_KEYS,
  fromOpeningHours,
  isUuid,
  packServiceArea,
  toItem,
  toOwnerListing,
  toReportReason,
  toReview,
  unpackServiceArea,
  type ProfileExtras,
} from "./mappers";
import type { ApiBusiness, ApiBusinessMember, ApiListing, ApiMediaKind, ApiReview } from "./api-types";
import type { CategoryRef, FollowerEntry, Listing, ListingHistoryEntry, ListingOwnerFields, ListingStats, ResponseStats } from "@/types/listing";
import type { ItemBase, ItemDetails, ItemKind, ItemStats } from "@/types/item";
import type { ConsumerRequest, Review } from "@/types/engagement";
import type { TimeWindow } from "@/types/common";

/** Draft of the BL Part 1 wizard; saved per step and shared between phone and web (BL 3.5, 13.44). */
export type ListingDraft = Partial<Omit<Listing & ListingOwnerFields, "id" | "state" | "code">> & { step: number };

export type LeadTab = "NEW" | "RESPONDED" | "CLOSED" | "DISMISSED" | "SENT";

export type NumberReportReason = "WRONG_NUMBER" | "NOT_THIS_BUSINESS" | "SPAM_OR_SCAM" | "OTHER";
export type OwnerListing = Listing & ListingOwnerFields;
export type OwnerItem = ItemBase & { details?: ItemDetails };
export type OwnerItemInput = Omit<OwnerItem, "id" | "state" | "daysExhausted" | "daysLeft" | "createdAt" | "listingName">;

export interface ListingConsent {
  document: "BUSINESS_TERMS" | "PRIVACY" | "CONTENT_POLICY";
  acceptedAt: string;
  // TODO(spec): document versions come from the legal CMS; the API stamps the current version (BL 4.8.2).
  version?: string;
}
export interface SubmitResult {
  listingId: string;
  state: "LIVE" | "PENDING";
  areaQuestion?: { nearest: string; others: string[] };
}
export type PinCheck =
  | { ok: true }
  | { ok: false; code: "WATER" }
  | { ok: false; code: "COUNTRY"; countryName: string }
  | { ok: false; code: "CITY"; cities: { id: string; name: string; timezone?: string }[] };
export type BusinessTypeCheck = { ok: true } | { ok: false; code: "EXISTS"; category: CategoryRef } | { ok: false; code: "NOT_A_TYPE"; word: string };

/** BL 4.21.3 "Any" row: saving fails because the connection is lost. */
export const OFFLINE_MESSAGE = "Couldn't save. Check your connection and try again.";

const NO_UPLOAD_MESSAGE = "Photo upload is coming soon. Photos can't be added yet.";
const isOffline = () => typeof navigator !== "undefined" && !navigator.onLine;
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
/** A hosted image link: https, or http for local development uploads. */
const isHttps = (u: string | undefined): u is string => !!u && /^https?:\/\//i.test(u);

/* ------------------------------------------------------------------------------------------------
 * Business (the one profile per owner account) <-> Listing (the type the screens use)
 * ---------------------------------------------------------------------------------------------- */

async function mapContext() {
  const [categories, countries] = await Promise.all([categoryService.all(), geoService.countries()]);
  return { categories, countries };
}

let lastBusinessName = "";

/** The caller's business (owner or member), or null. */
async function fetchMine(): Promise<ApiBusiness | null> {
  const b = await api.get<ApiBusiness | null>("/businesses/mine");
  if (b) lastBusinessName = b.name;
  return b ?? null;
}

async function requireMine(): Promise<ApiBusiness> {
  const b = await fetchMine();
  if (!b) throw new ApiError(404, "NOT_FOUND", "You don't have a business yet.");
  return b;
}

async function ownerListing(b: ApiBusiness): Promise<OwnerListing> {
  return toOwnerListing(b, await mapContext());
}

/** The picks and answers the API has no column for, merged over what is already stored. */
function mergeExtras(stored: ProfileExtras, patch: Partial<OwnerListing>): ProfileExtras {
  const next: ProfileExtras = { ...stored };
  const src = patch as Record<string, unknown>;
  const out = next as Record<string, unknown>;
  for (const k of EXTRA_KEYS) if (has(patch, k)) out[k] = src[k];
  if (has(patch, "contact")) out.extraPhones = (patch.contact?.extraPhones ?? []).map((p) => ({ label: p.label, e164: p.e164 }));
  return next;
}

/** Scalar profile fields from a screen patch -> the API's fields. `null` clears a field. */
function profileDto(patch: Partial<OwnerListing>): Record<string, unknown> {
  const dto: Record<string, unknown> = {};
  if (has(patch, "name") && patch.name !== undefined) dto.name = patch.name;
  if (has(patch, "tagline")) dto.tagline = patch.tagline ?? null;
  if (has(patch, "description")) dto.description = patch.description ?? null;
  if (has(patch, "primaryCategory") && patch.primaryCategory) {
    // The API stores the category row's id. Never drop a pick silently: a missing category is shown as "Uncategorised".
    if (!isUuid(patch.primaryCategory.id)) throw new ApiError(422, "CATEGORY_INVALID", "That category is no longer available. Please choose your category again.");
    dto.categoryId = patch.primaryCategory.id;
  }
  if (has(patch, "contact")) {
    const c = patch.contact ?? {};
    dto.contactPhone = c.primaryPhone?.e164 || null;
    dto.contactEmail = c.email?.address || null;
    dto.whatsapp = c.whatsapp || null;
  }
  if (has(patch, "links")) dto.website = (patch.links ?? []).map((l) => l.url).find((u) => /^https?:\/\//i.test(u)) ?? null;
  if (has(patch, "languages") && patch.languages) dto.languages = patch.languages;
  if (has(patch, "products") && patch.products) dto.products = patch.products;
  if (has(patch, "priceRange")) dto.priceRange = patch.priceRange ?? null;
  if (has(patch, "yearEstablished")) dto.yearEstablished = patch.yearEstablished ?? null;
  if (has(patch, "operatingModes") && patch.operatingModes) dto.operatingModes = patch.operatingModes;
  return dto;
}

function locationDto(a: Listing["address"]) {
  // NO BACKEND YET: a country that is not in the places list. The API needs a two-letter code of a known country.
  if (!/^[A-Za-z]{2}$/.test(a.countryCode)) throw new ApiError(422, "COUNTRY_NOT_AVAILABLE", "That country isn't available yet. Choose one from the list.");
  return {
    countryCode: a.countryCode.toUpperCase(),
    cityId: isUuid(a.cityId) ? a.cityId : undefined,
    cityName: a.cityName,
    area: a.area || undefined,
    street: a.street || undefined,
    landmark: a.landmark || undefined,
    showStreetPublicly: a.showStreetPublicly ?? false,
    latitude: a.pin?.lat,
    longitude: a.pin?.lng,
    plusCode: a.plusCode || undefined,
  };
}

/* ---- the wizard draft: kept on this device until the business is created ---- */

const DRAFT_KEY = "naampata.businessDraft.v1";
let memoryDraft: ListingDraft | null = null;

function readDraft(): ListingDraft | null {
  if (typeof window === "undefined") return memoryDraft;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as ListingDraft) : null;
  } catch {
    return memoryDraft;
  }
}
function writeDraft(d: ListingDraft | null) {
  memoryDraft = d;
  try {
    if (d) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage unavailable: the in-memory copy keeps the wizard working for this tab */
  }
}

/* ---- posts (backend "listings": offers, events, auctions, opportunities) ---- */

type StoredItemDetails = Record<string, unknown>;

/** Item form values -> the API's post fields. The kind-specific answers live in `details` (extensible JSON). */
function itemDto(input: Partial<OwnerItemInput>, base: StoredItemDetails, kind: ItemKind | undefined): Record<string, unknown> {
  const details: StoredItemDetails = { ...base };
  const set = (key: string, value: unknown) => {
    if (value === undefined) delete details[key];
    else details[key] = value;
  };
  if (has(input, "category")) {
    set("category", input.category);
    if (kind === "OPPORTUNITY") set("type", input.category);
  }
  if (has(input, "delivery")) set("delivery", input.delivery);
  if (has(input, "venue")) set("venue", input.venue);
  if (has(input, "farCityDeclaration")) set("farCityDeclaration", input.farCityDeclaration);
  if (has(input, "timezone")) set("timezone", input.timezone);
  if (has(input, "auction")) set("auction", input.auction);
  if (has(input, "endsComputed")) set("endsComputed", input.endsComputed);
  if (has(input, "details")) set("values", input.details);
  if (input.reach) set("reachPlaceId", input.reach.placeId);

  const dto: Record<string, unknown> = { details };
  if (input.title !== undefined) dto.title = input.title || " ";
  if (input.description !== undefined) dto.description = input.description || " ";
  if (input.reach) {
    dto.reachLevel = input.reach.level;
    dto.reachPlace = input.reach.place || undefined;
    dto.reachCountries = input.reach.countries ?? [];
    dto.reachCityOther = input.reach.cityOther ?? "";
  }
  if (input.visibleFrom) dto.visibleFrom = input.visibleFrom;
  if (input.visibleUntil) dto.visibleUntil = input.visibleUntil;
  if (input.startsAt) dto.startsAt = input.startsAt;
  if (input.endsAt) dto.endsAt = input.endsAt;
  if (input.searchTerms) dto.searchTerms = input.searchTerms;
  // NO BACKEND YET: upload endpoint. Only already-hosted (https) images are sent.
  if (input.images) dto.images = input.images.filter(isHttps);
  return dto;
}

async function fetchItem(id: string): Promise<ApiListing> {
  return api.get<ApiListing>(`/listings/${id}`);
}

async function allMine(kind?: ItemKind): Promise<ApiListing[]> {
  const out: ApiListing[] = [];
  for (let page = 1; page <= 5; page++) {
    const res = await api.page<ApiListing>("/listings/mine", { query: { kind, page, limit: 100 } });
    out.push(...res.items);
    if (page >= res.meta.totalPages) break;
  }
  return out;
}

const unavailable = (message: string) => Promise.reject(new ApiError(422, "NOT_AVAILABLE_YET", message));

const ZERO_STATS = (w: TimeWindow): ListingStats => ({ window: w, views: 0, saves: 0, shares: 0, contacts: 0 });

export const businessService = {
  /** The signed-in account's business, or null when it has none. */
  async mine(): Promise<OwnerListing | null> {
    const b = await fetchMine();
    return b ? ownerListing(b) : null;
  },

  /** The id of the signed-in account's business, or null. Lets the account area learn it owns one. */
  async mineId(): Promise<string | null> {
    return (await fetchMine())?.id ?? null;
  },

  async myListing(_listingId: string): Promise<OwnerListing> {
    return ownerListing(await requireMine());
  },

  /** `GET /businesses/:id/stats`: page views for the business's own team. Saves, shares and contacts are not tracked yet (0). */
  async stats(window: TimeWindow): Promise<ListingStats> {
    const id = await businessService.mineId();
    if (!id) return ZERO_STATS(window);
    const s = await api.get<{ views: number; saves: number; shares: number; contacts: number }>(`/businesses/${id}/stats`, { query: { window } });
    return { window, views: s.views, saves: s.saves, shares: s.shares, contacts: s.contacts };
  },

  updateListing(listingId: string, patch: Partial<Listing>): Promise<Listing> {
    return businessService.saveListing(listingId, patch);
  },

  /** NO BACKEND YET: step drafts on the server. The draft is kept in this browser until the business is created. */
  async getDraft(): Promise<ListingDraft | null> {
    return readDraft();
  },
  async saveDraft(next: ListingDraft): Promise<ListingDraft> {
    if (isOffline()) return Promise.reject(new ApiError(0, "OFFLINE", OFFLINE_MESSAGE));
    const merged = { ...readDraft(), ...next };
    writeDraft(merged);
    return merged;
  },
  /** A Draft is deleted only by its owner (BL 5.3.2). */
  async deleteDraft(): Promise<void> {
    writeDraft(null);
  },

  /**
   * Creates the business (`POST /businesses`). It goes LIVE straight away (no approval step).
   * NO BACKEND YET: storing the accepted consents with date and version (BL 4.8.2).
   */
  async submitDraft(_consents: ListingConsent[]): Promise<SubmitResult> {
    const d = readDraft();
    if (!d) throw new ApiError(400, "NO_DRAFT", OFFLINE_MESSAGE);
    if (isOffline()) throw new ApiError(0, "OFFLINE", OFFLINE_MESSAGE);
    if (!d.address) throw new ApiError(400, "NO_ADDRESS", "Add your business address first.");
    const serviceArea = d.serviceArea ?? { kind: "CITY" as const };
    const body: Record<string, unknown> = {
      ...profileDto({ ...d, tagline: d.tagline, products: d.products, languages: d.languages }),
      name: d.name ?? "",
      location: locationDto(d.address),
      serviceArea: packServiceArea(serviceArea, mergeExtras({}, d)),
      operatingModes: d.operatingModes ?? [],
    };
    for (const k of Object.keys(body)) if (body[k] === null) delete body[k];
    if (d.hours) body.hours = fromOpeningHours(d.hours);
    const created = await api.post<ApiBusiness>("/businesses", body);
    writeDraft(null);
    lastBusinessName = created.name;
    return { listingId: created.id, state: "LIVE" };
  },

  /** BL 5.5: one tap, reversible, never asks why. */
  async setActive(listingId: string, active: boolean): Promise<void> {
    await api.post(`/businesses/${listingId}/${active ? "reactivate" : "deactivate"}`);
  },
  /** Deleting requires typing the business's exact name (BL 5.8); the API checks it. */
  async deleteListing(listingId: string, typedName: string): Promise<void> {
    await api.delete(`/businesses/${listingId}`, { body: { confirmName: typedName } });
  },

  async items(_listingId: string, kind?: ItemKind): Promise<ItemBase[]> {
    return (await allMine(kind)).map(toItem);
  },
  async item(id: string): Promise<ItemBase> {
    return toItem(await fetchItem(id));
  },
  /**
   * Submit: the post goes to PENDING. It does not go live from here: the step that turns pending into live (paid
   * days) is not built in the API yet, so the owner sees the real status in their list.
   */
  async createItem(input: Omit<ItemBase, "id" | "state" | "daysExhausted" | "daysLeft" | "createdAt" | "listingName">): Promise<ItemBase> {
    const created = await api.post<ApiListing>("/listings", { businessId: input.listingId, kind: input.kind, ...itemDto(input, {}, input.kind), title: input.title || " ", description: input.description || " " });
    return toItem(created);
  },
  createOwnerItem(input: OwnerItemInput): Promise<OwnerItem> {
    return businessService.createItem(input);
  },
  /** AU 3.1 step 2: Save as Draft at any point, with nothing validated. */
  async createDraftItem(input: OwnerItemInput): Promise<OwnerItem> {
    const created = await api.post<ApiListing>("/listings", { businessId: input.listingId, kind: input.kind, draft: true, ...itemDto(input, {}, input.kind), title: input.title || " ", description: input.description || " " });
    return toItem(created);
  },
  /**
   * Draft save: only the fields this device changed are written. The API has no per-field conflict detection, so
   * `baseUpdatedAt` is not used (NO BACKEND YET: field conflicts); a saved post that is no longer a draft is refused.
   */
  async saveItemFields(id: string, patch: Partial<OwnerItemInput>, _baseUpdatedAt: string | undefined): Promise<OwnerItem> {
    const cur = await fetchItem(id);
    const updated = await api.patch<ApiListing>(`/listings/${id}`, itemDto(patch, (cur.details ?? {}) as StoredItemDetails, cur.kind));
    return toItem(updated);
  },
  /** Draft -> Pending. */
  async submitItem(id: string): Promise<OwnerItem> {
    return toItem(await api.patch<ApiListing>(`/listings/${id}`, { submit: true }));
  },
  /** Live and Scheduled posts are never edited; Duplicate creates a new Draft (Rule 6.6.1). */
  async duplicateItem(id: string): Promise<ItemBase> {
    return toItem(await api.post<ApiListing>(`/listings/${id}/duplicate`));
  },
  /** Rule 6.6.8: a copy that asks only for the new place. */
  async copyItemToPlace(id: string): Promise<OwnerItem> {
    const copy = await api.post<ApiListing>(`/listings/${id}/duplicate`);
    const details = { ...((copy.details ?? {}) as StoredItemDetails) };
    delete details.reachPlaceId;
    return toItem(await api.patch<ApiListing>(`/listings/${copy.id}`, { reachPlace: "", details }));
  },
  /** NO BACKEND YET: "fix and republish" (moving unused days to a corrected copy). */
  fixAndRepublish(_id: string): Promise<OwnerItem> {
    return unavailable("Fixing and republishing isn't available yet.");
  },
  /** Cancel = stopped before it starts (Rule 6.2.2.1). */
  async cancelItem(id: string): Promise<void> {
    await api.post(`/listings/${id}/cancel`);
  },
  /** NO BACKEND YET: ending a live post early (the API only has cancel). */
  endItem(_id: string): Promise<void> {
    return unavailable("Ending a live post early isn't available yet. You can cancel it instead.");
  },
  async deleteItem(id: string): Promise<void> {
    await api.delete(`/listings/${id}`);
  },
  /** Rules 3.4.5, 3.10: every rejection or removal carries an Appeal. */
  async appealItem(id: string, message: string): Promise<void> {
    await api.post("/appeals", { targetType: "LISTING", targetId: id, text: message });
  },
  /** NO BACKEND YET: per-post statistics. */
  async itemStatsFor(itemId: string, _window: TimeWindow): Promise<ItemStats> {
    return { itemId, views: 0, saves: 0, shares: 0, contacts: 0 };
  },

  /* ---- NO BACKEND YET: consumer requests ("leads") are not in the API; the sample rows below are mock data. ---- */

  leads(tab: LeadTab): Promise<ConsumerRequest[]> {
    if (!useMocks) return requestsService.feed(tab);
    const hidden = (r: ConsumerRequest) => r.flag === "HIDDEN" || r.flag === "RULE_HIDDEN";
    const rows = leadRows.filter((r) =>
      tab === "NEW" ? r.state === "LIVE" && !hidden(r) && !r.responded && !r.dismissed
      : tab === "RESPONDED" ? !!r.responded
      : tab === "CLOSED" ? r.state !== "LIVE" && !r.responded && !r.dismissed
      : tab === "DISMISSED" ? !!r.dismissed : false);
    // RQ 9.2: newest delivered first, no other sort.
    return delay([...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  },
  /** Delivered requests this business has not opened yet. */
  leadUnread(): Promise<number> {
    if (!useMocks) return requestsService.unread();
    return delay(leadRows.filter((r) => r.state === "LIVE" && !r.responded && !r.dismissed && !r.blocked).length);
  },
  markLeadsSeen(): Promise<void> {
    if (!useMocks) return requestsService.markSeen();
    return delay(undefined);
  },
  restoreLead(id: string): Promise<void> {
    if (!useMocks) return requestsService.restore(id);
    const r = leadRows.find((x) => x.id === id);
    if (r) r.dismissed = false;
    return delay(undefined);
  },
  clearLeads(tab: "NEW" | "CLOSED"): Promise<void> {
    leadRows.forEach((r) => { if (!r.responded && !r.dismissed && (tab === "NEW" ? r.state === "LIVE" : r.state !== "LIVE")) r.dismissed = true; });
    return delay(undefined);
  },
  reportLead(_id: string, _reason: string): Promise<void> {
    return delay(undefined);
  },
  blockPoster(id: string): Promise<void> {
    const r = leadRows.find((x) => x.id === id);
    if (r) r.blocked = true;
    return delay(undefined);
  },
  dismissLead(id: string): Promise<void> {
    if (!useMocks) return requestsService.dismiss(id);
    const r = leadRows.find((x) => x.id === id);
    if (r) r.dismissed = true;
    return delay(undefined);
  },
  respondToLead(id: string, message: string): Promise<{ threadId: string }> {
    if (!useMocks) return requestsService.respond(id, message);
    return message.trim() ? delay({ threadId: leadRows.find((x) => x.id === id)?.threadId ?? "t-1" }) : fail(400, "EMPTY", "Write a message.");
  },

  /** Published reviews of the signed-in account's business. */
  async reviews(listingId: string): Promise<Review[]> {
    const me = useAuthStore.getState().user?.id ?? null;
    const out: Review[] = [];
    for (let page = 1; page <= 5; page++) {
      const res = await api.page<ApiReview>("/reviews", { query: { businessId: listingId, page, limit: 100 } });
      out.push(...res.items.map((r) => {
        const v = toReview(r, me);
        return v.reply ? { ...v, reply: { ...v.reply, businessName: lastBusinessName } } : v;
      }));
      if (page >= res.meta.totalPages) break;
    }
    return out;
  },
  /** One reply per review, editable, free on every plan (BL 4C.10–4C.11). */
  async replyToReview(_listingId: string, reviewId: string, text: string): Promise<void> {
    try {
      await reviewService.reply(reviewId, text, false);
    } catch (e) {
      // The review already has a reply: this is an edit.
      if (e instanceof ApiError && e.status === 409) await reviewService.reply(reviewId, text, true);
      else throw e;
    }
  },

  /* ---- Business owner additions ---- */

  ownerListing(listingId: string): Promise<OwnerListing> {
    return businessService.myListing(listingId);
  },
  /**
   * `PATCH /businesses/:id` plus `PUT /businesses/:id/hours` and the media endpoints. A LIVE business stays LIVE
   * when edited. Photos must already be hosted (https URLs): the API has no upload endpoint.
   */
  async saveListing(listingId: string, patch: Partial<OwnerListing>): Promise<OwnerListing> {
    if (isOffline()) throw new ApiError(0, "OFFLINE", OFFLINE_MESSAGE);
    const cur = await requireMine();
    const ctx = await mapContext();
    const curListing = toOwnerListing(cur, ctx);
    const { serviceArea: curArea, extras: curExtras } = unpackServiceArea(cur.serviceArea);

    // Photos first: refuse before anything is written when a file was picked but cannot be stored.
    const mediaOps = planMedia(cur, patch);

    const dto = profileDto(patch);
    if (has(patch, "address") && patch.address) dto.location = locationDto({ ...curListing.address, ...patch.address });
    const touchesExtras = EXTRA_KEYS.some((k) => has(patch, k)) || has(patch, "contact");
    if (has(patch, "serviceArea") || touchesExtras) dto.serviceArea = packServiceArea(patch.serviceArea ?? curArea, mergeExtras(curExtras, patch));
    if (Object.keys(dto).length > 0) await api.patch(`/businesses/${listingId}`, dto);

    if (has(patch, "hours")) await api.put(`/businesses/${listingId}/hours`, { hours: patch.hours ? fromOpeningHours(patch.hours) : [] });
    for (const op of mediaOps) {
      if (op.type === "delete") await api.delete(`/businesses/${listingId}/media/${op.id}`);
      else await api.post(`/businesses/${listingId}/media`, { kind: op.kind, url: op.url, alt: op.alt });
    }
    return ownerListing(await requireMine());
  },

  /** NO BACKEND YET: per-post statistics. */
  async itemStats(listingId: string): Promise<ItemStats[]> {
    return (await businessService.items(listingId)).map((i) => ({ itemId: i.id, views: 0, saves: 0, shares: 0, contacts: 0 }));
  },
  /** NO BACKEND YET: the owner-visible change history. */
  async history(_listingId: string): Promise<ListingHistoryEntry[]> {
    return [];
  },
  /** `POST /uploads`: stores the picked image and returns the URL to attach (`POST /businesses/:id/media`, post images). */
  uploadPhoto(file: File): Promise<{ url: string }> {
    return uploadService.image(file);
  },

  /** NO BACKEND YET: paid albums (BL 4.11.7). */
  async albumLimitReached(_albumCount: number): Promise<boolean> {
    return false;
  },
  /** `GET /businesses/:id/stats` response block (BL 9.26): rolling 30 days; below five leads nothing is shown. */
  async responseStats(): Promise<ResponseStats> {
    const empty: ResponseStats = { medianMinutes: null, ratePercent: null, leads: 0 };
    const id = await businessService.mineId();
    if (!id) return empty;
    const s = await api.get<{ response?: { medianMinutes: number | null; rate: number | null; leads: number } }>(`/businesses/${id}/stats`, { query: { window: "30d" } });
    const r = s.response;
    return r ? { medianMinutes: r.medianMinutes, ratePercent: r.rate == null ? null : Math.round(r.rate * 100), leads: r.leads } : empty;
  },
  /** BL 4A.3: followers, display name and date only. */
  async followers(listingId: string): Promise<FollowerEntry[]> {
    if (useMocks) return [];
    return api.get<FollowerEntry[]>(`/engagement/businesses/${listingId}/followers`);
  },

  /** City centre and time zone from NAAMPATA's city table; never geocoded (BL 4.0.1, 4.5.4, 4.9.10). */
  async cityContext(cityId: string): Promise<{ lat: number; lng: number; timezone: string } | null> {
    const c = await geoService.cityContext(cityId);
    return c ? { lat: c.lat, lng: c.lng, timezone: c.timezone } : null; // timezone is "" when the city has none
  },
  /** BL 4.4.12: up to 5 stored areas of the city. */
  areaSuggestions(cityId: string, q: string): Promise<string[]> {
    return geoService.areas(cityId, q);
  },
  /** NO BACKEND YET: the daily pin-map load limit (ML 6.10). */
  async openPinMap(): Promise<void> {},
  /** NO BACKEND YET: server-side pin plausibility (BL 4.5.13). The API stores the pin as given. */
  async checkPin(_pin: { lat: number; lng: number }, _countryCode: string, _cityId: string): Promise<PinCheck> {
    return { ok: true };
  },
  /** POST /businesses/:id/phone-reports. Guests may report; enough distinct reporters hide the number. */
  async reportNumber(listingId: string, input: { numberKey: string; reason: NumberReportReason; note?: string }): Promise<void> {
    if (useMocks) return;
    await api.post(`/businesses/${listingId}/phone-reports`, input);
  },
  /** GET /businesses/:id/hidden-numbers: the owner's numbers hidden after reports (no reporter detail). */
  async hiddenNumbers(listingId: string): Promise<{ numberKey: string; number: string; label: string | null }[]> {
    if (useMocks) return [];
    return api.get(`/businesses/${listingId}/hidden-numbers`);
  },
  /** NO BACKEND YET: typed business-type checks (BL 4.3.14). */
  async checkBusinessType(_name: string): Promise<BusinessTypeCheck> {
    return { ok: true };
  },
  /** NO BACKEND YET: product suggestions (BL 4.13.3). */
  async productSuggestions(_q: string): Promise<{ name: string; parent?: string }[]> {
    return [];
  },
  /** NO BACKEND YET: "not a product" server check (BL 4.13.11). The API validates length only. */
  async checkProduct(_name: string): Promise<string | null> {
    return null;
  },

  /** BL 4.4.15: Yes saves the area; Not now (null) just hides the card. */
  async answerAreaQuestion(listingId: string, area: string | null): Promise<OwnerListing> {
    if (area) return businessService.saveListing(listingId, { address: { ...(await requireMine().then(ownerListing)).address, area } });
    return ownerListing(await requireMine());
  },
  /** NO BACKEND YET: "Other" category switch cards (BL 4.3.12). The API has no such rows, so there is never a card. */
  async answerSwitchCard(_listingId: string, _cardId: string, _accept: boolean): Promise<OwnerListing> {
    return ownerListing(await requireMine());
  },
  /** BL 8.17: one appeal per decision; the API refuses a repeat. */
  async appeal(listingId: string): Promise<void> {
    await api.post("/appeals", { targetType: "BUSINESS", targetId: listingId, text: "Please review the decision to suspend this business." });
  },
  /** BL 13.125: only a listing whose Step 2 answer does not require a pin may remove it (BL 13.18). */
  async removePin(listingId: string): Promise<OwnerListing> {
    const l = await ownerListing(await requireMine());
    if (l.operatingModes.includes("PHYSICAL")) throw new ApiError(409, "PIN_REQUIRED", "A physical location's pin can be moved, never removed.");
    await api.patch(`/businesses/${listingId}`, { location: locationDto({ ...l.address, pin: undefined, plusCode: undefined }) });
    return ownerListing(await requireMine());
  },

  /* ---- Team (owner, managers, staff) ---- */

  members(businessId: string): Promise<ApiBusinessMember[]> {
    return api.get(`/businesses/${businessId}/members`);
  },
  addMember(businessId: string, email: string, role: "MANAGER" | "STAFF"): Promise<ApiBusinessMember> {
    return api.post(`/businesses/${businessId}/members`, { email, role });
  },
  setMemberRole(businessId: string, memberId: string, role: "MANAGER" | "STAFF"): Promise<ApiBusinessMember> {
    return api.patch(`/businesses/${businessId}/members/${memberId}`, { role });
  },
  async removeMember(businessId: string, memberId: string): Promise<void> {
    await api.delete(`/businesses/${businessId}/members/${memberId}`);
  },

  /** Used by the report forms: a business report goes to `POST /reports`. */
  async reportBusiness(businessId: string, reason: string, note?: string): Promise<void> {
    await api.post("/reports", { targetType: "BUSINESS", targetId: businessId, reason: toReportReason(reason), note });
  },
};

/* ---- photo planning ---- */

type MediaOp = { type: "delete"; id: string } | { type: "add"; kind: ApiMediaKind; url: string; alt?: string };

/** What has to change on the server for a photo patch. Throws before any write when a photo cannot be stored. */
function planMedia(cur: ApiBusiness, patch: Partial<OwnerListing>): MediaOp[] {
  const ops: MediaOp[] = [];
  const single = (kind: "LOGO" | "COVER", key: "logoUrl" | "coverUrl") => {
    if (!has(patch, key)) return;
    const prev = cur.media.find((m) => m.kind === kind);
    const next = patch[key];
    if (next === prev?.url) return;
    if (!next) {
      if (prev) ops.push({ type: "delete", id: prev.id });
      return;
    }
    if (!isHttps(next)) throw new ApiError(422, "UPLOAD_NOT_AVAILABLE", NO_UPLOAD_MESSAGE);
    ops.push({ type: "add", kind, url: next });
  };
  single("LOGO", "logoUrl");
  single("COVER", "coverUrl");
  if (has(patch, "photos") && patch.photos) {
    const kept = new Set(patch.photos.map((p) => p.id));
    for (const m of cur.media.filter((x) => x.kind === "GALLERY")) if (!kept.has(m.id)) ops.push({ type: "delete", id: m.id });
    const existing = new Set(cur.media.map((m) => m.id));
    for (const p of patch.photos) {
      if (existing.has(p.id)) continue;
      if (!isHttps(p.url)) throw new ApiError(422, "UPLOAD_NOT_AVAILABLE", NO_UPLOAD_MESSAGE);
      ops.push({ type: "add", kind: "GALLERY", url: p.url, alt: p.alt || undefined });
    }
  }
  return ops;
}
