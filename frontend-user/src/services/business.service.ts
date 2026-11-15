import { ApiError, api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { LISTING_EXTRA_LIMITS } from "@/constants/limits";
import { delay, fail } from "./mock/delay";
import { listings } from "./mock/listings.data";
import { items, reviewsByListing } from "./mock/content.data";
import { leadRows } from "./mock/account.data";
import { categories } from "./mock/categories.data";
import { cities, countries, extraCityMeta } from "./mock/geo.data";
import type { CategoryRef, FollowerEntry, Listing, ListingStats, ResponseStats } from "@/types/listing";
import type { ItemBase, ItemKind } from "@/types/item";
import type { ConsumerRequest, Review } from "@/types/engagement";
import type { TimeWindow } from "@/types/common";
import type { ListingHistoryEntry, ListingOwnerFields } from "@/types/listing";
import type { ItemDetails, ItemStats } from "@/types/item";
import {
  ALBUMS_PAID_MOCK,
  PIN_MAP_LOADS_PER_DAY_MOCK,
  cityGeo,
  followers as mockFollowers,
  itemStats as mockItemStats,
  listingHistory,
  notAProduct,
  productPool,
  storedAreas,
} from "./mock/business.data";

/** Draft of the BL Part 1 wizard; saved per step and shared between phone and web (BL 3.5, 13.44). */
export type ListingDraft = Partial<Omit<Listing & ListingOwnerFields, "id" | "state" | "code">> & { step: number };

let draft: ListingDraft | null = null;

const STATS: Record<TimeWindow, ListingStats> = {
  "7d": { window: "7d", views: 1204, saves: 38, shares: 11, contacts: 162 },
  "30d": { window: "30d", views: 5310, saves: 141, shares: 40, contacts: 702 },
  all: { window: "all", views: 48211, saves: 412, shares: 96, contacts: 1840 },
};

export type LeadTab = "NEW" | "RESPONDED" | "CLOSED" | "DISMISSED" | "SENT";

export const businessService = {
  myListing(listingId: string): Promise<Listing> {
    if (useMocks) {
      const l = listings.find((x) => x.id === listingId);
      return l ? delay(l) : fail(404, "NOT_FOUND", "Listing not found.");
    }
    return api.get(`/me/listing`);
  },

  /** Simple totals only: the business dashboard has no charts or trends (Rulebook 9.3.2). */
  stats(window: TimeWindow): Promise<ListingStats> {
    if (useMocks) return delay(STATS[window]);
    return api.get(`/me/listing/stats`, { query: { window } });
  },

  updateListing(listingId: string, patch: Partial<Listing>): Promise<Listing> {
    if (useMocks) {
      const l = listings.find((x) => x.id === listingId);
      if (!l) return fail(404, "NOT_FOUND", "Listing not found.");
      Object.assign(l, patch, { updatedAt: new Date().toISOString() });
      return delay(l, 500);
    }
    return api.patch(`/me/listing`, patch);
  },

  getDraft(): Promise<ListingDraft | null> {
    if (useMocks) return delay(draft, 100);
    return api.get(`/me/listing/draft`);
  },
  saveDraft(next: ListingDraft): Promise<ListingDraft> {
    if (useMocks) {
      if (isOffline()) return fail(0, "OFFLINE", OFFLINE_MESSAGE);
      draft = { ...draft, ...next };
      return delay(draft, 250);
    }
    return api.put(`/me/listing/draft`, next);
  },
  /** A Draft is deleted only by its owner (BL 5.3.2); it counts as the account's one listing until then (BL 5.3.3). */
  deleteDraft(): Promise<void> {
    if (useMocks) {
      draft = null;
      return delay(undefined, 200);
    }
    return api.delete(`/me/listing/draft`);
  },
  /**
   * The Safety Gate runs in the background (BL 3.2.5, 8.4): the listing goes Live, or is held in Pending
   * when the check cannot run (BL 13.21). Consents are stored with date, time and version (BL 4.8.2).
   * Mock: a business name containing "pending" demonstrates the Pending path.
   */
  submitDraft(consents: ListingConsent[]): Promise<SubmitResult> {
    if (useMocks) {
      if (!draft) return fail(400, "NO_DRAFT", OFFLINE_MESSAGE);
      if (isOffline()) return fail(0, "OFFLINE", OFFLINE_MESSAGE);
      const d = draft;
      const code = Math.random().toString(36).slice(2, 6).padEnd(4, "x");
      const slug = slugify(d.name ?? "business");
      const address = d.address ?? { countryCode: "US", countryName: "United States", cityId: "4671654", cityName: "Austin" };
      const state: SubmitResult["state"] = (d.name ?? "").toLowerCase().includes("pending") ? "PENDING" : "LIVE";
      const now = new Date().toISOString();
      const created: OwnerListing = {
        ...d,
        id: `l-${Date.now()}`,
        code,
        slug,
        urlPath: `/${address.countryCode.toLowerCase()}/${slugify(address.cityName)}/${slug}-${code}`,
        state,
        plan: "FREE",
        name: d.name ?? "",
        operatingModes: d.operatingModes ?? [],
        deliveryLabel: d.deliveryLabel ?? "In person",
        reach: reachFor(d.serviceArea?.kind ?? "CITY"),
        primaryCategory: d.primaryCategory ?? categories[0],
        extraCategories: [],
        address,
        serviceArea: d.serviceArea ?? { kind: "CITY" },
        contact: d.contact ?? {},
        products: [],
        languages: [],
        amenities: [],
        links: [],
        faqs: [],
        photos: [],
        rating: { average: 0, count: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
        counts: { contacts: 0, saves: 0, shares: 0, followers: 0 },
        fastResponse: false,
        profileStrength: 0,
        createdAt: now,
        updatedAt: now,
        pendingReason: state === "PENDING" ? { field: "Whole listing", message: "We're checking your listing. It goes live as soon as the check finishes." } : undefined,
      };
      created.areaQuestion = areaQuestionFor(created);
      created.areaChecked = isAreaChecked(created);
      submittedConsents.set(created.id, consents);
      listings.unshift(created);
      draft = null;
      return delay({ listingId: created.id, state, areaQuestion: created.areaQuestion }, 700);
    }
    return api.post(`/me/listing/draft/submit`, { consents });
  },

  /** BL 5.5: one tap, reversible, never asks why. */
  setActive(listingId: string, active: boolean): Promise<void> {
    if (useMocks) {
      const l = listings.find((x) => x.id === listingId);
      if (l) l.state = active ? "LIVE" : "DEACTIVATED";
      return delay(undefined);
    }
    return api.post(`/me/listing/${active ? "reactivate" : "deactivate"}`);
  },
  /** Deleting requires typing the listing's exact name (BL 5.8); a suspended listing is refused (BL 5.10). */
  deleteListing(listingId: string, typedName: string): Promise<void> {
    if (useMocks) {
      const l = listings.find((x) => x.id === listingId);
      if (!l || l.name !== typedName) return fail(400, "NAME_MISMATCH", "Type the listing name exactly as it appears.");
      if (l.state === "SUSPENDED") return fail(409, "SUSPENDED", "A suspended listing can't be deleted until its case closes.");
      l.state = "DELETED";
      return delay(undefined, 600);
    }
    return api.post(`/me/listing/delete`, { name: typedName });
  },

  items(listingId: string, kind?: ItemKind): Promise<ItemBase[]> {
    if (useMocks) {
      advanceMockItems();
      return delay(items.filter((i) => i.listingId === listingId && (!kind || i.kind === kind) && i.state !== "DELETED"));
    }
    return api.get(`/me/listing/items`, { query: { kind } });
  },
  item(id: string): Promise<ItemBase> {
    if (useMocks) {
      advanceMockItems();
      const i = items.find((x) => x.id === id && x.state !== "DELETED");
      return i ? delay(i) : fail(404, "NOT_FOUND", "Item not found.");
    }
    return api.get(`/me/listing/items/${id}`);
  },
  /** Submit: the item goes to Pending and the Safety Gate runs in the background (AU 3.1 step 3). */
  createItem(input: Omit<ItemBase, "id" | "state" | "daysExhausted" | "daysLeft" | "createdAt" | "listingName">): Promise<ItemBase> {
    if (useMocks) {
      const created = mockNewItem(input, "PENDING");
      items.unshift(created);
      return delay(created, 600);
    }
    return api.post(`/me/listing/items`, input);
  },
  /** AU 3.1 step 2: Save as Draft at any point, with nothing validated. */
  createDraftItem(input: OwnerItemInput): Promise<OwnerItem> {
    if (useMocks) {
      const created = mockNewItem(input, "DRAFT");
      items.unshift(created);
      return delay(created, 400);
    }
    return api.post(`/me/listing/items`, { ...input, draft: true });
  },
  /**
   * Per-field Draft save (Rules 6.5.4, 6.5.5): only the fields this device changed are written. A field also
   * changed elsewhere since `baseUpdatedAt` is refused with both values, and nothing is overwritten silently.
   */
  saveItemFields(id: string, patch: Partial<OwnerItemInput>, baseUpdatedAt: string | undefined): Promise<OwnerItem> {
    if (useMocks) {
      const i = items.find((x) => x.id === id) as MockItem | undefined;
      if (!i) return fail(404, "NOT_FOUND", "Item not found.");
      if (!(i.state === "DRAFT" || (i.state === "PENDING" && i.checkFailure))) return fail(409, "LOCKED", "Only a Draft, or an item sent back to fix, can be edited.");
      const stamps = (i.fieldStamps ??= {});
      const keys = Object.keys(patch) as (keyof OwnerItemInput)[];
      const clashes = keys.filter((k) => baseUpdatedAt && stamps[k] && stamps[k] > baseUpdatedAt && JSON.stringify(i[k]) !== JSON.stringify(patch[k]));
      if (clashes.length) {
        const theirs = Object.fromEntries(clashes.map((k) => [k, i[k]]));
        return Promise.reject(new ApiError(409, "FIELD_CONFLICT", "Some fields were changed on another device.", { fields: clashes, theirs }));
      }
      const now = new Date().toISOString();
      Object.assign(i, patch, { updatedAt: now });
      for (const k of keys) stamps[k] = now;
      return delay(i as OwnerItem, 300);
    }
    return api.patch(`/me/listing/items/${id}`, { patch, baseUpdatedAt });
  },
  /** Draft or sent-back item → Pending; a re-submission is the same item (Rule 3.4.6). */
  submitItem(id: string): Promise<OwnerItem> {
    if (useMocks) {
      const i = items.find((x) => x.id === id);
      if (!i) return fail(404, "NOT_FOUND", "Item not found.");
      if (!(i.state === "DRAFT" || i.state === "PENDING")) return fail(409, "STATE", "This item can't be submitted.");
      Object.assign(i, { state: "PENDING", checkFailure: undefined, submittedAt: new Date().toISOString() });
      return delay(i as OwnerItem, 500);
    }
    return api.post(`/me/listing/items/${id}/submit`);
  },
  /** Live and Scheduled items are never edited; Duplicate creates a new Draft (Rule 6.6.1). */
  duplicateItem(id: string): Promise<ItemBase> {
    if (useMocks) {
      const src = items.find((x) => x.id === id);
      if (!src) return fail(404, "NOT_FOUND", "Item not found.");
      if (isFlagLocked(src)) return fail(409, "LOCKED", "This is locked while it is being reviewed.");
      const copy = mockCopy(src, {});
      items.unshift(copy);
      return delay(copy);
    }
    return api.post(`/me/listing/items/${id}/duplicate`);
  },
  /** Rule 6.6.8: one-tap copy to a new Draft that asks only for the new place. */
  copyItemToPlace(id: string): Promise<OwnerItem> {
    if (useMocks) {
      const src = items.find((x) => x.id === id);
      if (!src) return fail(404, "NOT_FOUND", "Item not found.");
      if (isFlagLocked(src)) return fail(409, "LOCKED", "This is locked while it is being reviewed.");
      const copy = mockCopy(src, { reach: { level: src.reach.level, placeId: null, place: "" } });
      items.unshift(copy);
      return delay(copy as OwnerItem);
    }
    return api.post(`/me/listing/items/${id}/copy-to-place`);
  },
  /** Rule 3.7.4.1: a corrected copy of a Rule-hidden item keeps its reach and end time; days move on publish. */
  fixAndRepublish(id: string): Promise<OwnerItem> {
    if (useMocks) {
      const src = items.find((x) => x.id === id);
      if (!src?.flags?.includes("RULE_HIDDEN")) return fail(409, "STATE", "Only a rule-hidden item can be fixed and republished.");
      const copy = mockCopy(src, { correctionOfId: src.id });
      items.unshift(copy);
      return delay(copy as OwnerItem);
    }
    return api.post(`/me/listing/items/${id}/fix-and-republish`);
  },
  /** Cancel = stopped before it starts (Rule 6.2.2.1). Days are lost (Rule 2.5.6). */
  cancelItem(id: string): Promise<void> {
    if (useMocks) {
      const i = items.find((x) => x.id === id);
      if (!i) return fail(404, "NOT_FOUND", "Item not found.");
      if (isFlagLocked(i)) return fail(409, "LOCKED", "This is locked while it is being reviewed.");
      const started = !!i.startsAt && new Date(i.startsAt).getTime() <= Date.now();
      if (!(i.state === "LIVE" || i.state === "SCHEDULED") || started) return fail(409, "STATE", "Only an item that has not started can be cancelled. End it instead.");
      Object.assign(i, { state: "CANCELLED", daysLeft: 0, daysExhausted: false, cancelledAt: new Date().toISOString() });
      return delay(undefined);
    }
    return api.post(`/me/listing/items/${id}/cancel`);
  },
  /** End = stopped after it started (Rule 6.2.2.1). Unused days are lost. */
  endItem(id: string): Promise<void> {
    if (useMocks) {
      const i = items.find((x) => x.id === id);
      if (!i) return fail(404, "NOT_FOUND", "Item not found.");
      if (isFlagLocked(i)) return fail(409, "LOCKED", "This is locked while it is being reviewed.");
      const started = !i.startsAt || new Date(i.startsAt).getTime() <= Date.now();
      if (i.state !== "LIVE" || !started) return fail(409, "STATE", "Only a live item that has started can be ended. Cancel it instead.");
      Object.assign(i, { state: "ENDED", daysLeft: 0, endsAt: new Date().toISOString() });
      return delay(undefined);
    }
    return api.post(`/me/listing/items/${id}/end`);
  },
  deleteItem(id: string): Promise<void> {
    if (useMocks) {
      const i = items.find((x) => x.id === id);
      if (!i) return fail(404, "NOT_FOUND", "Item not found.");
      if (isFlagLocked(i)) return fail(409, "LOCKED", "This is locked while it is being reviewed.");
      // Rule 6.2.2 has no Removed → Deleted transition.
      if (i.state === "REMOVED") return fail(409, "STATE", "A removed item can't be deleted.");
      i.state = "DELETED";
      return delay(undefined);
    }
    return api.delete(`/me/listing/items/${id}`);
  },
  /** Rules 3.4.5, 3.10: every rejection or removal carries an Appeal. */
  appealItem(id: string, message: string): Promise<void> {
    if (useMocks) {
      const i = items.find((x) => x.id === id);
      if (!i) return fail(404, "NOT_FOUND", "Item not found.");
      if (i.appealSubmittedAt) return fail(409, "ALREADY", "An appeal for this decision is already being looked at.");
      i.appealSubmittedAt = new Date().toISOString();
      return delay(undefined, 400);
    }
    return api.post(`/me/listing/items/${id}/appeal`, { message });
  },
  /** AU 12.1: four totals in three fixed windows, no trends. A duplicate starts at zero. */
  itemStatsFor(itemId: string, window: TimeWindow): Promise<ItemStats> {
    if (useMocks) {
      const all = mockItemStats.find((s) => s.itemId === itemId) ?? { itemId, views: 0, saves: 0, shares: 0, contacts: 0 };
      const f = window === "7d" ? 0.25 : window === "30d" ? 0.7 : 1;
      return delay({ itemId, views: Math.round(all.views * f), saves: Math.round(all.saves * f), shares: Math.round(all.shares * f), contacts: Math.round(all.contacts * f) });
    }
    return api.get(`/me/listing/items/${itemId}/stats`, { query: { window } });
  },

  leads(tab: LeadTab): Promise<ConsumerRequest[]> {
    if (useMocks) {
      const hidden = (r: ConsumerRequest) => r.flag === "HIDDEN" || r.flag === "RULE_HIDDEN";
      const rows = leadRows.filter((r) =>
        tab === "NEW" ? r.state === "LIVE" && !hidden(r) && !r.responded && !r.dismissed
        : tab === "RESPONDED" ? !!r.responded
        : tab === "CLOSED" ? r.state !== "LIVE" && !r.responded && !r.dismissed
        : tab === "DISMISSED" ? !!r.dismissed : false);
      // RQ 9.2: newest delivered first, no other sort.
      return delay([...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    }
    return api.get(`/me/listing/requests`, { query: { tab } });
  },
  restoreLead(id: string): Promise<void> {
    if (useMocks) { const r = leadRows.find((x) => x.id === id); if (r) r.dismissed = false; return delay(undefined); }
    return api.post(`/me/listing/requests/${id}/restore`);
  },
  /** RQ 4.5.1: dismisses every lead in the New or Closed / Expired sub-tab. */
  clearLeads(tab: "NEW" | "CLOSED"): Promise<void> {
    if (useMocks) {
      leadRows.forEach((r) => { if (!r.responded && !r.dismissed && (tab === "NEW" ? r.state === "LIVE" : r.state !== "LIVE")) r.dismissed = true; });
      return delay(undefined);
    }
    return api.post(`/me/listing/requests/clear`, { tab });
  },
  reportLead(id: string, reason: string): Promise<void> {
    if (useMocks) return delay(undefined);
    return api.post(`/me/listing/requests/${id}/report`, { reason });
  },
  blockPoster(id: string): Promise<void> {
    if (useMocks) { const r = leadRows.find((x) => x.id === id); if (r) r.blocked = true; return delay(undefined); }
    return api.post(`/me/listing/requests/${id}/block`);
  },
  dismissLead(id: string): Promise<void> {
    if (useMocks) { const r = leadRows.find((x) => x.id === id); if (r) r.dismissed = true; return delay(undefined); }
    return api.post(`/me/listing/requests/${id}/dismiss`);
  },
  respondToLead(id: string, message: string): Promise<{ threadId: string }> {
    if (useMocks) return message.trim() ? delay({ threadId: leadRows.find((x) => x.id === id)?.threadId ?? "t-1" }) : fail(400, "EMPTY", "Write a message.");
    return api.post(`/me/listing/requests/${id}/respond`, { message });
  },

  reviews(listingId: string): Promise<Review[]> {
    if (useMocks) return delay(reviewsByListing[listingId] ?? []);
    return api.get(`/me/listing/reviews`);
  },
  /** One reply per review, editable, free on every plan (BL 4C.10–4C.11). */
  replyToReview(listingId: string, reviewId: string, text: string): Promise<void> {
    if (useMocks) {
      const r = reviewsByListing[listingId]?.find((x) => x.id === reviewId);
      const l = listings.find((x) => x.id === listingId);
      if (r) r.reply = { businessName: l?.name ?? "", text, at: r.reply?.at ?? new Date().toISOString(), edited: r.reply ? true : undefined };
      return delay(undefined, 400);
    }
    return api.post(`/me/listing/reviews/${reviewId}/reply`, { text });
  },

  /* ---- Business owner additions ---- */

  ownerListing(listingId: string): Promise<OwnerListing> {
    return businessService.myListing(listingId);
  },
  /**
   * Edits keep the listing Live; the old value stays public until the new one passes the check (BL 3.8A).
   * Mock: a banned word ("casino", "liquor") in the name fails the edit, field named (BL 3.8A.5).
   */
  saveListing(listingId: string, patch: Partial<OwnerListing>): Promise<OwnerListing> {
    if (useMocks) {
      const l = listings.find((x) => x.id === listingId);
      if (!l) return fail(404, "NOT_FOUND", "Listing not found.");
      if (isOffline()) return fail(0, "OFFLINE", OFFLINE_MESSAGE);
      if (patch.name && MOCK_BANNED.some((w) => patch.name!.toLowerCase().includes(w))) {
        return new Promise((_, reject) =>
          setTimeout(() => reject(new ApiError(422, "FIELD_REJECTED", "Business name: this name names a banned business. Your listing keeps its old name until you fix it.", { field: "name" })), 300),
        );
      }
      const pinMoved = Boolean(patch.address?.pin) && (patch.address?.pin?.lat !== l.address.pin?.lat || patch.address?.pin?.lng !== l.address.pin?.lng);
      Object.assign(l, patch, { updatedAt: new Date().toISOString() });
      if (patch.serviceArea) l.reach = reachFor(patch.serviceArea.kind);
      if (patch.address) {
        l.areaChecked = isAreaChecked(l);
        if (l.address.area) l.areaQuestion = undefined;
        else if (pinMoved) l.areaQuestion = areaQuestionFor(l);
      }
      return delay(l as OwnerListing, 500);
    }
    return api.patch(`/me/listing`, patch);
  },
  createOwnerItem(input: OwnerItemInput): Promise<OwnerItem> {
    return businessService.createItem(input);
  },
  itemStats(listingId: string): Promise<ItemStats[]> {
    if (useMocks) {
      const own = items.filter((i) => i.listingId === listingId && i.state !== "DELETED").map((i) => i.id);
      return delay(own.map((id) => mockItemStats.find((s) => s.itemId === id) ?? { itemId: id, views: 0, saves: 0, shares: 0, contacts: 0 }));
    }
    return api.get(`/me/listing/items/stats`);
  },
  history(listingId: string): Promise<ListingHistoryEntry[]> {
    if (useMocks) return delay(listingHistory[listingId] ?? []);
    return api.get(`/me/listing/history`);
  },
  /**
   * The real API checks type by file signature and size (Rulebook 7.3), then the Safety Gate (BL 4.11.4).
   * Mock: a file name containing "unsafe" fails the scan, "fail" fails the upload.
   */
  uploadPhoto(file: File): Promise<{ url: string }> {
    if (useMocks) {
      if (!(LISTING_EXTRA_LIMITS.photoAcceptTypes as readonly string[]).includes(file.type)) return fail(400, "BAD_FILE", "This file type can't be used. Please choose a photo file.");
      if (file.size > LISTING_EXTRA_LIMITS.photoMaxMb * 1024 * 1024) return fail(400, "TOO_LARGE", `This photo is too large. Please choose one under ${LISTING_EXTRA_LIMITS.photoMaxMb} MB.`);
      const n = file.name.toLowerCase();
      if (n.includes("unsafe")) return fail(422, "UNSAFE", "This photo can't be used. Please choose a different one.");
      if (n.includes("fail")) return fail(500, "UPLOAD_FAILED", "The photo didn't upload. Please try again.");
      return delay({ url: URL.createObjectURL(file) }, 600);
    }
    return api.uploadFile(`/me/listing/photos`, file);
  },

  /** BL 4.11.7: the album cap is a server setting; only "at the limit" is exposed, never the number. */
  albumLimitReached(albumCount: number): Promise<boolean> {
    if (useMocks) return delay(albumCount >= ALBUMS_PAID_MOCK, 0);
    return api.get(`/me/listing/albums/limit`, { query: { count: albumCount } });
  },

  /** BL 9.26: response time (public) and rate (private), rolling 30 days, hidden below 5 leads. */
  responseStats(): Promise<ResponseStats> {
    if (useMocks) return delay({ medianMinutes: 18, ratePercent: 92, leads: 41 });
    return api.get(`/me/listing/response`);
  },

  /** BL 4A.3.4–4A.3.7: an on-screen list only; no export, no bulk search. */
  followers(listingId: string): Promise<FollowerEntry[]> {
    if (useMocks) return delay(mockFollowers[listingId] ?? []);
    return api.get(`/me/listing/followers`);
  },

  /** City centre and time zone from NAAMPATA's city table; never geocoded (BL 4.0.1, 4.5.4, 4.9.10). */
  cityContext(cityId: string): Promise<{ lat: number; lng: number; timezone: string } | null> {
    if (useMocks) return delay(cityGeo[cityId] ?? extraCityMeta[cityId] ?? null, 50);
    return api.get(`/geo/cities/${cityId}/context`);
  },

  /** BL 4.4.12: up to 5 stored areas of the city, most-used first; typed names only past AREA_SUGGEST_MIN_LISTINGS. */
  areaSuggestions(cityId: string, q: string): Promise<string[]> {
    if (useMocks) {
      const t = q.trim().toLowerCase();
      return delay(
        storedAreas
          .filter((a) => a.cityId === cityId && (a.geonames || a.listings >= 3) && a.name.toLowerCase().includes(t))
          .sort((a, b) => b.listings - a.listings)
          .slice(0, LISTING_EXTRA_LIMITS.areaSuggestions)
          .map((a) => a.name),
        120,
      );
    }
    return api.get(`/geo/cities/${cityId}/areas`, { query: { q } });
  },

  /** Counts a web pin-screen open against PIN_MAP_LOADS_PER_DAY (ML 6.10), server-enforced. Mock: per session. */
  openPinMap(): Promise<void> {
    if (useMocks) {
      pinMapLoads += 1;
      if (pinMapLoads > PIN_MAP_LOADS_PER_DAY_MOCK) return fail(429, "PIN_MAP_LIMIT", "You've opened the map many times today. Please try again tomorrow, or use the app.");
      return delay(undefined, 0);
    }
    return api.post(`/me/listing/pin-map-open`);
  },

  /** Plausibility check on the server (BL 4.5.13, Rulebook 4.7.4): on land, inside the country, city matches. */
  checkPin(pin: { lat: number; lng: number }, countryCode: string, cityId: string): Promise<PinCheck> {
    if (useMocks) {
      // A city without a stored radius (or an "Other" city) can't be checked here; the API does it (BL 4.5.13).
      if (!cityGeo[cityId]) return delay<PinCheck>({ ok: true });
      const ranked = Object.entries(cityGeo)
        .map(([id, g]) => ({ id, km: distanceKm(pin, g), radiusKm: g.radiusKm }))
        .sort((a, b) => a.km - b.km);
      const nearest = ranked[0];
      const city = cities.find((c) => c.id === nearest?.id);
      if (!nearest || !city || nearest.km > 120) return delay<PinCheck>({ ok: false, code: "WATER" });
      if (city.countryCode !== countryCode) return delay<PinCheck>({ ok: false, code: "COUNTRY", countryName: countries.find((c) => c.code === countryCode)?.name ?? countryCode });
      const belongs = ranked.filter((r) => r.km <= r.radiusKm).map((r) => cities.find((c) => c.id === r.id)).filter((c): c is (typeof cities)[number] => !!c);
      const candidates = belongs.length ? belongs : [city];
      if (!candidates.some((c) => c.id === cityId)) {
        return delay<PinCheck>({ ok: false, code: "CITY", cities: candidates.map((c) => ({ id: c.id, name: c.name, timezone: cityGeo[c.id]?.timezone })) });
      }
      return delay<PinCheck>({ ok: true });
    }
    return api.post(`/me/listing/pin-check`, { pin, countryCode, cityId });
  },

  /**
   * BL 4.7.8 / 4.7.9 via the AL 7.2 code service. A value verified once stays verified on the account, and
   * the account's own verified email needs no code. Mock code: 123456 (000000 shows the expired message).
   */
  sendContactCode(kind: ContactKind, value: string, accountEmail?: string): Promise<{ alreadyVerified: boolean }> {
    if (useMocks) {
      const key = contactKey(kind, value);
      if (verifiedContacts.has(key) || (kind === "EMAIL" && accountEmail && value.toLowerCase() === accountEmail.toLowerCase())) {
        verifiedContacts.add(key);
        return delay({ alreadyVerified: true }, 200);
      }
      const n = (codesSent.get(key) ?? 0) + 1;
      codesSent.set(key, n);
      if (n > 10) return fail(429, "TOO_MANY", "Too many attempts. Try again later.");
      return delay({ alreadyVerified: false }, 400);
    }
    return api.post(`/me/listing/contact-codes`, { kind, value });
  },
  confirmContactCode(kind: ContactKind, value: string, code: string): Promise<void> {
    if (useMocks) {
      if (code === "000000") return fail(410, "EXPIRED", "This code has expired. Tap Resend code.");
      if (code !== "123456") return fail(400, "WRONG_CODE", "That code isn't right. Check it and try again.");
      verifiedContacts.add(contactKey(kind, value));
      return delay(undefined, 300);
    }
    return api.post(`/me/listing/contact-codes/confirm`, { kind, value, code });
  },

  /** BL 4.3.14 server checks on a typed business type: existing category, "not a product" list (and the Safety Gate). */
  checkBusinessType(name: string): Promise<BusinessTypeCheck> {
    if (useMocks) {
      const n = tidy(name);
      const existing = categories.find((c) => singular(tidy(c.name)) === singular(n));
      if (existing) return delay<BusinessTypeCheck>({ ok: false, code: "EXISTS", category: existing }, 150);
      const word = notAProductWord(n);
      if (word) return delay<BusinessTypeCheck>({ ok: false, code: "NOT_A_TYPE", word }, 150);
      return delay<BusinessTypeCheck>({ ok: true }, 150);
    }
    return api.post(`/me/listing/business-type-check`, { name });
  },

  /** BL 4.13.3: five suggestions, "Product · Parent" with the parent cut at 20 characters. */
  productSuggestions(q: string): Promise<{ name: string; parent?: string }[]> {
    if (useMocks) {
      const t = tidy(q);
      return delay(
        productPool
          .filter((p) => tidy(p.name).includes(t))
          .slice(0, LISTING_EXTRA_LIMITS.productSuggestions)
          .map((p) => ({ name: p.name, parent: p.parent.slice(0, LISTING_EXTRA_LIMITS.productParentChars) })),
        150,
      );
    }
    return api.get(`/products/suggestions`, { query: { q } });
  },

  /** BL 4.13.11 / 13.94: server-side "not a product" check after the text tidy-up. Returns the message or null. */
  checkProduct(name: string): Promise<string | null> {
    if (useMocks) {
      const trimmed = name.trim();
      if (/^\+?[\d\s()-]{7,}$/.test(trimmed)) return delay(`'${trimmed}' describes a product, it isn't one. Please type what you sell, like 'cake'.`, 100);
      const word = notAProductWord(tidy(name));
      return delay(word ? `'${word}' describes a product, it isn't one. Please type what you sell, like 'cake'.` : null, 100);
    }
    return api.post(`/products/check`, { name });
  },

  /** BL 4.4.15: Yes saves the area; Not now (null) hides the card until the pin moves (BL 13.121). */
  answerAreaQuestion(listingId: string, area: string | null): Promise<OwnerListing> {
    if (useMocks) {
      const l = listings.find((x) => x.id === listingId);
      if (!l) return fail(404, "NOT_FOUND", "Listing not found.");
      if (area) l.address = { ...l.address, area };
      l.areaQuestion = undefined;
      l.areaChecked = isAreaChecked(l);
      return delay(l as OwnerListing, 250);
    }
    return api.post(`/me/listing/area-question`, { area });
  },

  /** BL 4.3.12.5: Switch replaces that one "Other" pick as the owner's own edit; No thanks hides it for ever. */
  answerSwitchCard(listingId: string, cardId: string, accept: boolean): Promise<OwnerListing> {
    if (useMocks) {
      const l = listings.find((x) => x.id === listingId);
      const card = l?.switchCards?.find((c) => c.id === cardId);
      if (!l || !card) return fail(404, "NOT_FOUND", "This card is no longer available.");
      if (accept) {
        if (l.primaryCategory.id === card.otherCategoryId) {
          l.primaryCategory = card.newCategory;
          l.otherBusinessType = undefined;
        }
        l.extraCategories = l.extraCategories.map((c) => (c.id === card.otherCategoryId ? card.newCategory : c));
        if (l.extraOtherTypes) {
          const rest = { ...l.extraOtherTypes };
          delete rest[card.otherCategoryId];
          l.extraOtherTypes = rest;
        }
      }
      l.switchCards = l.switchCards?.filter((c) => c.id !== cardId);
      return delay(l as OwnerListing, 300);
    }
    return api.post(`/me/listing/switch-cards/${cardId}`, { accept });
  },

  /** BL 8.17: one appeal per decision; the listing's state does not change while it runs. */
  appeal(listingId: string): Promise<void> {
    if (useMocks) {
      const l = listings.find((x) => x.id === listingId);
      if (l?.suspension?.appealed) return fail(409, "ALREADY_APPEALED", `This decision has already been appealed. ${l.suspension.reason}`);
      if (l?.suspension) l.suspension.appealed = true;
      return delay(undefined, 400);
    }
    return api.post(`/me/listing/appeal`);
  },

  /** BL 13.125: only a listing whose Step 2 answer does not require a pin may remove it (BL 13.18). */
  removePin(listingId: string): Promise<OwnerListing> {
    if (useMocks) {
      const l = listings.find((x) => x.id === listingId);
      if (!l) return fail(404, "NOT_FOUND", "Listing not found.");
      if (l.operatingModes.includes("PHYSICAL")) return fail(409, "PIN_REQUIRED", "A physical location's pin can be moved, never removed.");
      l.address = { ...l.address, pin: undefined, plusCode: undefined };
      l.areaChecked = false;
      return delay(l as OwnerListing, 300);
    }
    return api.delete(`/me/listing/pin`);
  },
};

export type OwnerListing = Listing & ListingOwnerFields;
export type OwnerItem = ItemBase & { details?: ItemDetails };
export type OwnerItemInput = Omit<OwnerItem, "id" | "state" | "daysExhausted" | "daysLeft" | "createdAt" | "listingName">;

export type ContactKind = "PHONE" | "WHATSAPP" | "EXTRA_PHONE" | "EMAIL";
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

/* ---- mock helpers ---- */
let pinMapLoads = 0;
const verifiedContacts = new Set<string>(["P:+15125550123", "E:hello@mainstreetbakery.com", "P:+15125550147", "P:+15125550166"]);
const codesSent = new Map<string, number>();
const submittedConsents = new Map<string, ListingConsent[]>();
const MOCK_BANNED = ["casino", "liquor"];

const isOffline = () => typeof navigator !== "undefined" && !navigator.onLine;
const contactKey = (kind: ContactKind, value: string) => `${kind === "EMAIL" ? "E" : "P"}:${value.toLowerCase()}`;

function slugify(v: string) {
  return v.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-") || "business";
}
/** Approximates the Rulebook 10.8.5 text tidy-up: lower case, punctuation and repeated spaces removed. */
function tidy(v: string) {
  return v.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}
const singular = (v: string) => v.replace(/s$/, "");
function notAProductWord(tidied: string): string | null {
  const any = notAProduct.anywhere.find((w) => ` ${tidied} `.includes(` ${w} `));
  if (any) return any;
  return notAProduct.aloneOnly.find((w) => tidied === w) ?? null;
}
function reachFor(kind: Listing["serviceArea"]["kind"]): Listing["reach"] {
  return kind === "CITY" ? "Local" : kind === "REGIONAL" ? "Regional" : kind === "NATIONAL" ? "National" : "International";
}
function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}
function isAreaChecked(l: Pick<Listing, "address">) {
  const a = storedAreas.find((x) => x.cityId === l.address.cityId && x.name.toLowerCase() === l.address.area?.toLowerCase());
  return Boolean(a && l.address.pin && distanceKm(l.address.pin, a) <= 3);
}
function areaQuestionFor(l: Pick<Listing, "address">): { nearest: string; others: string[] } | undefined {
  const pin = l.address.pin;
  if (l.address.area || !pin) return undefined;
  const near = storedAreas
    .filter((a) => a.cityId === l.address.cityId)
    .map((a) => ({ name: a.name, km: distanceKm(pin, a) }))
    .filter((a) => a.km <= 3)
    .sort((a, b) => a.km - b.km);
  if (!near.length) return undefined;
  return { nearest: near[0].name, others: near.slice(1).map((a) => a.name) };
}

/* ---- Item mock lifecycle (OF/EV/AU/BO). The server owns every transition; this keeps the demo honest. ---- */

type MockItem = ItemBase & { details?: ItemDetails; fieldStamps?: Record<string, string> };

/** Rule 6.6.5: End, Delete and Duplicate (and Cancel, Rule 3.12.5) lock while Under Review or emergency-hidden. */
const isFlagLocked = (i: ItemBase) => !!i.flags?.some((f) => f === "UNDER_REVIEW" || f === "EMERGENCY_HIDDEN");

function mockNewItem(input: OwnerItemInput, state: "DRAFT" | "PENDING"): ItemBase {
  const owner = listings.find((l) => l.id === input.listingId);
  const now = new Date().toISOString();
  return { ...input, venue: copyListingVenue(input, owner), id: `i-${Date.now()}`, listingName: owner?.name ?? "", state, daysExhausted: true, daysLeft: 0, daysBought: 0, daysUsed: 0, createdAt: now, updatedAt: now, submittedAt: state === "PENDING" ? now : undefined };
}

/** AU 4.1 field 7: "At our address" copies the listing's name, address, area and pin at submit. */
function copyListingVenue(input: OwnerItemInput, owner: Listing | undefined): ItemBase["venue"] {
  if (input.venue?.source !== "LISTING_ADDRESS" || !owner?.address.pin) return input.venue;
  const a = owner.address;
  return { source: "LISTING_ADDRESS", name: owner.name, countryCode: a.countryCode, countryName: a.countryName, cityId: a.cityId, cityName: a.cityName, region: cities.find((c) => c.id === a.cityId)?.region, street: a.street, landmark: a.landmark, area: a.area, areaChecked: !!a.area && isAreaChecked(owner), pin: a.pin! };
}

/** Rule 6.6.2: a copy inherits only the owner's fields — no stats, reviews, flags or report history. */
function mockCopy(src: ItemBase, extra: Partial<ItemBase>): ItemBase {
  const now = new Date().toISOString();
  return {
    ...src, ...extra, id: `i-${Date.now()}`, state: "DRAFT", flags: undefined, daysExhausted: true, daysLeft: 0, daysBought: 0, daysUsed: 0, visibleUntil: undefined,
    checkFailure: undefined, removal: undefined, appealSubmittedAt: undefined, republishedAsId: undefined, cancelledAt: undefined, rating: undefined, submittedAt: undefined,
    duplicatedFromId: src.id, createdAt: now, updatedAt: now,
  };
}

/** Mock Safety Gate and clocks: a bidding/join link containing "unsafe" fails the link check (Rule 3.3.3 step 2). */
function advanceMockItems() {
  const now = Date.now();
  for (const i of items) {
    if (i.state === "PENDING" && i.submittedAt && !i.checkFailure && now - new Date(i.submittedAt).getTime() > 4000) {
      const links = [i.auction?.biddingLink, ...Object.values((i as MockItem).details ?? {}).filter((v): v is string => typeof v === "string")];
      const bad = links.find((l) => l?.includes("unsafe"));
      if (bad) { i.checkFailure = { reason: `The link ${bad} failed the link safety check.` }; continue; }
      const ahead = new Date(i.visibleFrom).getTime() > now;
      Object.assign(i, { state: ahead ? "SCHEDULED" : "LIVE", daysExhausted: i.daysLeft === 0 });
      const original = items.find((x) => x.id === i.correctionOfId);
      if (original) { i.daysLeft += original.daysLeft; i.daysExhausted = i.daysLeft === 0; original.daysLeft = 0; }
      const src = items.find((x) => x.id === i.duplicatedFromId);
      // Rule 6.6.6: published from a cancelled original within 24 hours.
      if (src?.state === "CANCELLED" && src.cancelledAt && now - new Date(src.cancelledAt).getTime() < 86_400_000) src.republishedAsId = i.id;
    }
    if (i.state === "SCHEDULED" && new Date(i.visibleFrom).getTime() <= now) i.state = "LIVE";
    if ((i.state === "LIVE" || i.state === "SCHEDULED" || i.state === "CANCELLED") && i.endsAt && new Date(i.endsAt).getTime() <= now) Object.assign(i, { state: "ENDED", daysLeft: 0 });
  }
}
