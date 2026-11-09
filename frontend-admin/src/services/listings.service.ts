import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { CursorPage } from "@/types/common";
import type { ListingActionInput, ListingAnalytics, ListingDetail, ListingFilters, ListingSummary, PersonListRow } from "@/types/listing";
import type { AnalyticsWindow } from "@/types/analytics";
import { delay, fail, paginate } from "./mock/delay";
import { accounts, findAccount, findListing, items, listings } from "./mock/catalog";
import { recordAudit } from "./mock/audit";
import { currentActor, int, nextId, seeded, matches } from "./mock/helpers";

const BENCHMARK_MIN_LISTINGS = 5;

function summary(l: ListingDetail): ListingSummary {
  const { id, name, ownerAccountId, ownerName, category, city, countryCode, state, plan, createdAt } = l;
  return { id, name, ownerAccountId, ownerName, category, city, countryCode, state, plan, createdAt };
}

function personList(listingId: string, kind: "followers" | "saved"): PersonListRow[] {
  const rand = seeded(listingId.length * (kind === "followers" ? 31 : 17) + Number(listingId.replace(/\D/g, "")));
  const count = int(rand, 3, 140);
  return Array.from({ length: count }, (_, i) => {
    const a = accounts[int(rand, 0, accounts.length - 1)];
    return { accountId: a.id, displayName: a.displayName, at: new Date(Date.now() - i * 3_600_000 * int(rand, 1, 20)).toISOString() };
  });
}

export const listingsService = {
  async list(filters: ListingFilters, cursor?: string): Promise<CursorPage<ListingSummary>> {
    if (useMocks) {
      const rows = listings
        .filter((l) => matches([l.name, l.ownerName, l.city, l.id, l.category], filters.q))
        .filter((l) => !filters.state || l.state === filters.state)
        .map(summary);
      return delay(paginate(rows, cursor, 10));
    }
    return api.get<CursorPage<ListingSummary>>("/admin/listings", { query: { ...filters, cursor } });
  },

  async get(id: string): Promise<ListingDetail> {
    if (useMocks) {
      const listing = findListing(id);
      if (!listing) return fail(404, "NOT_FOUND", "Listing not found.");
      recordAudit({ action: "Investigation access", target: `Listing ${id}` });
      return delay(listing);
    }
    return api.get<ListingDetail>(`/admin/listings/${id}`);
  },

  async analytics(id: string, window: AnalyticsWindow): Promise<ListingAnalytics> {
    if (useMocks) {
      const listing = findListing(id);
      if (!listing) return fail(404, "NOT_FOUND", "Listing not found.");
      const rand = seeded(Number(id.replace(/\D/g, "")) + window.length);
      // Even-numbered demo listings sit in a big enough group; odd ones show "Not enough similar listings".
      const big = Number(id.replace(/\D/g, "")) % 2 === 0;
      const similar = listings.filter((l) => l.category === listing.category && l.city === listing.city && l.state === "Live").length + (big ? int(rand, 6, 14) : 0);
      const days = { today: 1, "7d": 7, "30d": 30, "12m": 365, all: 540 }[window];
      const daily = (base: number, spread: number) => Array.from({ length: Math.min(days, 60) }, (_, i) => ({ date: new Date(Date.now() - (Math.min(days, 60) - 1 - i) * 86_400_000).toISOString().slice(0, 10), value: Math.max(0, base + int(rand, -spread, spread)) }));
      const account = findAccount(listing.ownerAccountId);
      return delay({
        ownerNumbers: [
          { label: "Views", value: String(int(rand, 200, 9000)) },
          { label: "Saves", value: String(int(rand, 5, 400)) },
          { label: "Shares", value: String(int(rand, 0, 200)) },
          { label: "Contacts", value: String(int(rand, 5, 600)) },
          { label: "Followers", value: String(int(rand, 0, 300)) },
          { label: "Requests received", value: String(int(rand, 0, 40)) },
        ],
        adminExtras: [
          { label: "Views from search", value: `${int(rand, 30, 70)}%` },
          { label: "Views from map", value: `${int(rand, 5, 30)}%` },
          { label: "Contacts by WhatsApp button", value: String(int(rand, 1, 200)) },
          { label: "Contacts by call button", value: String(int(rand, 1, 100)) },
          { label: "Views-to-contacts rate", value: `${(rand() * 9 + 1).toFixed(1)}%` },
          { label: "Response rate", value: `${int(rand, 40, 100)}%` },
          { label: "Median response time", value: `${int(rand, 5, 300)} min` },
        ],
        searchWords: [
          { word: listing.category.toLowerCase(), count: int(rand, 10, 400) },
          { word: `${listing.category.toLowerCase()} ${listing.city.toLowerCase()}`, count: int(rand, 5, 200) },
          { word: listing.name.split(" ")[0].toLowerCase(), count: int(rand, 0, 80) },
        ],
        neverMatched: ["home delivery", "open late"],
        matchLevel: "Exact category match",
        items: items
          .filter((i) => i.listingId === id && i.type !== "review" && i.type !== "request")
          .map((i) => {
            const bought = i.ledger.filter((l) => l.kind === "bought").reduce((s, l) => s + l.days, 0);
            return { id: i.id, title: i.title, type: i.type, ...i.numbers, state: i.state, daysBought: bought, daysUsed: bought - i.daysLeft, daysLeft: i.daysLeft };
          }),
        comparison: {
          similarCount: similar,
          minimum: BENCHMARK_MIN_LISTINGS,
          rows: [
            { metric: "Views", listing: String(int(rand, 200, 9000)), median: String(int(rand, 200, 9000)) },
            { metric: "Contacts", listing: String(int(rand, 5, 600)), median: String(int(rand, 5, 600)) },
            { metric: "Views-to-contacts rate", listing: `${(rand() * 9 + 1).toFixed(1)}%`, median: `${(rand() * 9 + 1).toFixed(1)}%` },
            { metric: "Response time", listing: `${int(rand, 5, 300)} min`, median: `${int(rand, 5, 300)} min` },
          ],
        },
        safety: { reports: listing.reports.length, violations: account?.violations.length ?? 0, ladderRung: account?.ladderRung ?? 0 },
        followerCount: personList(id, "followers").length,
        savedByCount: personList(id, "saved").length,
        series: daily(120, 80),
        searchSeries: daily(40, 25),
        itemSeries: daily(60, 40),
        comparisonGeneratedAt: new Date(Date.now() - 6 * 3_600_000).toISOString(),
      });
    }
    return api.get<ListingAnalytics>(`/admin/listings/${id}/analytics`, { query: { window } });
  },

  /** AP 12.6.3: 50 per page, newest first; opening the list writes one audit row. Never exported. */
  async people(id: string, kind: "followers" | "saved", cursor?: string): Promise<{ items: PersonListRow[]; nextCursor: string | null; total: number }> {
    if (useMocks) {
      if (!cursor) recordAudit({ action: kind === "followers" ? "Follower list opened" : "Saved by list opened", target: `Listing ${id}` });
      const rows = personList(id, kind).map((r, i) => ({ ...r, id: String(i) }));
      const page = paginate(rows, cursor, 50);
      return delay({ items: page.items, nextCursor: page.nextCursor, total: rows.length });
    }
    return api.get(`/admin/listings/${id}/${kind}`, { query: { cursor } });
  },

  /** AP 12.6.3: opening a person from a follower or Saved by list writes its own audit row. */
  async openPersonFromList(source: string, kind: "followers" | "saved", accountId: string): Promise<void> {
    if (useMocks) {
      recordAudit({ action: kind === "followers" ? "Person opened from follower list" : "Person opened from Saved by list", target: `Account ${accountId}`, note: `From ${source}` });
      return delay(undefined, 100);
    }
    return api.post<void>("/admin/people-lists/open", { source, kind, accountId });
  },

  async act(input: ListingActionInput): Promise<ListingDetail> {
    if (useMocks) {
      const l = findListing(input.listingId);
      if (!l) return fail(404, "NOT_FOUND", "Listing not found.");
      const old = { state: l.state, pin: l.pin, category: l.category };
      if (input.kind === "suspend" || input.kind === "suspend_duplicate") {
        l.state = "Suspended";
        l.suspensionReason = input.reason;
      }
      if (input.kind === "restore") {
        l.state = "Live";
        l.suspensionReason = undefined;
      }
      if (input.kind === "move_pin" && input.pin) l.pin = input.pin;
      if (input.kind === "correct_category" && input.category) l.category = input.category;
      const labels = { suspend: "Listing suspended", restore: "Listing restored", suspend_duplicate: "Duplicate listing suspended", move_pin: "Pin moved", correct_category: "Category corrected" } as const;
      l.history.unshift({ id: nextId("h"), at: new Date().toISOString(), text: labels[input.kind], adminName: currentActor().name });
      recordAudit({ action: labels[input.kind], target: `Listing ${l.id}`, oldValue: JSON.stringify(old), newValue: JSON.stringify({ state: l.state, pin: l.pin, category: l.category }), reason: input.reason, note: input.note });
      return delay(l);
    }
    return api.post<ListingDetail>(`/admin/listings/${input.listingId}/actions`, input);
  },
};
