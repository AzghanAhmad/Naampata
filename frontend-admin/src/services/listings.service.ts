import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { CursorPage } from "@/types/common";
import type { HistoryRow } from "@/types/account";
import type { ListingActionInput, ListingAnalytics, ListingDetail, ListingFilters, ListingSummary, PersonListRow } from "@/types/listing";
import type { AnalyticsWindow } from "@/types/analytics";
import { delay, fail, paginate } from "./mock/delay";
import { accounts, findAccount, findListing, items, listings } from "./mock/catalog";
import { recordAudit } from "./mock/audit";
import { int, seeded } from "./mock/helpers";
import { PAGE_SIZE, businessState, businessStatusOf, historyText, pageFromCursor, row, toCursorPage, type BackendHistoryRow, type BackendUserRef, type BusinessStatus } from "./admin-mappers";

const BENCHMARK_MIN_LISTINGS = 5;

function personList(listingId: string, kind: "followers" | "saved"): PersonListRow[] {
  const rand = seeded(listingId.length * (kind === "followers" ? 31 : 17) + Number(listingId.replace(/\D/g, "")));
  const count = int(rand, 3, 140);
  return Array.from({ length: count }, (_, i) => {
    const a = accounts[int(rand, 0, accounts.length - 1)];
    return { accountId: a.id, displayName: a.displayName, at: new Date(Date.now() - i * 3_600_000 * int(rand, 1, 20)).toISOString() };
  });
}


/* ------------------------------------------------------------------------------------------------
 * The API's business (backend/src/businesses, admin lists). The panel calls a business a "listing".
 * ---------------------------------------------------------------------------------------------- */

interface AdminBusinessRow {
  id: string;
  name: string;
  slug: string;
  code: string;
  status: BusinessStatus;
  plan: "FREE" | "PAID";
  createdAt: string;
  category: { id: string; name: string } | null;
  owner: BackendUserRef;
  location: { countryCode: string; cityName: string } | null;
}

interface BusinessRecord {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  status: BusinessStatus;
  plan: "FREE" | "PAID";
  /** Read-only: Store purchase #id, Test switch or Seed (admins only). */
  planSourceLabel?: string;
  /** Raw source (STORE, TEST_SWITCH, SEED) the API also returns. */
  planSource?: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  whatsapp: string | null;
  website: string | null;
  languages: string[];
  products: string[];
  priceRange: string | null;
  yearEstablished: number | null;
  operatingModes: string[];
  ratingAverage: number;
  ratingCount: number;
  rejectedReason: string | null;
  suspendedReason: string | null;
  createdAt: string;
  publishedAt: string | null;
  category: { id: string; name: string } | null;
  location: { countryCode: string; cityName: string; area: string | null; street: string | null; landmark: string | null; latitude: number | null; longitude: number | null } | null;
  hours: { dayOfWeek: number; open24h: boolean; closed: boolean; opensAt: string | null; closesAt: string | null; timeZone: string | null }[];
  media?: { kind: string; url: string }[];
  /** The service area JSON; the profile answers without their own column live under `extras`. */
  serviceArea?: ({ extras?: Record<string, unknown> } & Record<string, unknown>) | null;
  publicPath: string;
}

const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Monday 09:00-17:00", "Sunday closed", one line per day. */
function hoursLines(hours: BusinessRecord["hours"]): string[] {
  return [...hours]
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || (a.opensAt ?? "").localeCompare(b.opensAt ?? ""))
    .map((h) => `${DAY[h.dayOfWeek] ?? h.dayOfWeek} ${h.closed ? "closed" : h.open24h ? "open 24 hours" : `${h.opensAt}-${h.closesAt}`}`);
}

const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown) => (typeof v === "string" ? v : "");

function linksOf(v: unknown): string[] {
  return asList(v).map((l) => (l && typeof l === "object" ? [text((l as Record<string, unknown>).label), text((l as Record<string, unknown>).url)].filter(Boolean).join(": ") : text(l))).filter(Boolean);
}

function faqsOf(v: unknown): string[] {
  return asList(v).map((f) => (f && typeof f === "object" ? `Q: ${text((f as Record<string, unknown>).question ?? (f as Record<string, unknown>).q)} A: ${text((f as Record<string, unknown>).answer ?? (f as Record<string, unknown>).a)}` : text(f))).filter((x) => x.trim() !== "Q:  A:");
}

interface AuditRecord {
  id: string;
  roleUsed: string | null;
  action: string;
  reason: string | null;
  note: string | null;
  createdAt: string;
}

const planName = (p: "FREE" | "PAID") => (p === "PAID" ? "Paid" : "Free");

function toSummary(b: AdminBusinessRow): ListingSummary {
  return {
    id: b.id,
    name: b.name,
    ownerAccountId: b.owner.id,
    ownerName: b.owner.displayName,
    category: b.category?.name ?? "Uncategorised",
    city: b.location?.cityName ?? "—",
    countryCode: b.location?.countryCode ?? "",
    state: businessState(b.status),
    plan: planName(b.plan),
    createdAt: b.createdAt,
  };
}

const humanize = (action: string) => {
  const words = action.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The record's own history: admin NAME (never the role) and old -> new values. Falls back to the plain audit log when the history route is not allowed. */
export async function auditHistory(resourceType: string, resourceId: string): Promise<HistoryRow[]> {
  if (resourceType === "Business" || resourceType === "Listing") {
    try {
      const rows = await api.get<BackendHistoryRow[]>("/admin/history", { query: { resourceType, resourceId } });
      return rows.map((a) => ({ id: a.id, at: a.createdAt, text: historyText(a), adminName: a.actorName }));
    } catch {
      return [];
    }
  }
  try {
    const page = await api.page<AuditRecord>("/audit-logs", { query: { resourceType, resourceId, limit: 50, sortOrder: "desc" } });
    return page.items.map((a) => ({
      id: a.id,
      at: a.createdAt,
      text: `${humanize(a.action)}${a.reason ? ` · ${a.reason}` : ""}${a.note ? ` · ${a.note}` : ""}`,
      adminName: a.roleUsed ?? undefined,
    }));
  } catch {
    return [];
  }
}

async function ownerName(ownerId: string): Promise<string> {
  try {
    return (await api.get<BackendUserRef>(`/admin/users/${ownerId}/name`)).displayName;
  } catch {
    return "Owner";
  }
}

const joinNote = (reason: string, note?: string) => [reason, note?.trim()].filter(Boolean).join(": ").slice(0, 500);

async function businessDetail(id: string): Promise<ListingDetail> {
  const [b, history, reports] = await Promise.all([
    api.get<BusinessRecord>(`/businesses/${id}`),
    auditHistory("Business", id),
    // The reports filed against this business (the Review Queue shows all of them, this tab only this one's).
    api.page<{ id: string; reason: string; weight: number; createdAt: string }>("/reports", { query: { targetType: "BUSINESS", targetId: id, limit: 50, sortBy: "createdAt", sortOrder: "desc" } }).then((r) => r.items).catch(() => []),
  ]);
  const owner = await ownerName(b.ownerId);
  const loc = b.location;
  const extras = (b.serviceArea?.extras ?? {}) as Record<string, unknown>;
  return {
    id: b.id,
    name: b.name,
    ownerAccountId: b.ownerId,
    ownerName: owner,
    category: b.category?.name ?? "Uncategorised",
    city: loc?.cityName ?? "—",
    countryCode: loc?.countryCode ?? "",
    state: businessState(b.status),
    plan: planName(b.plan),
    planSource: b.plan === "PAID" ? (b.planSourceLabel ?? "Unknown (no purchase on record)") : "Free plan",
    planWarning: b.plan === "PAID" && b.planSource !== "STORE",
    createdAt: b.createdAt,
    pin: loc && loc.latitude !== null && loc.longitude !== null ? { lat: loc.latitude, lng: loc.longitude } : undefined,
    suspensionReason: b.suspendedReason ?? undefined,
    rejectionReason: b.rejectedReason ?? undefined,
    fields: [
      row("Name", b.name),
      row("Tagline", b.tagline),
      row("Description", b.description),
      row("Category", b.category?.name),
      row("Public address", b.publicPath),
      row("Contact email", b.contactEmail),
      row("Contact phone", b.contactPhone),
      row("WhatsApp", b.whatsapp),
      row("Website", b.website),
      row("Languages", b.languages),
      row("Products", b.products),
      row("Price range", b.priceRange),
      row("Year established", b.yearEstablished),
      row("Operating modes", b.operatingModes),
      row("Address (street)", loc?.street),
      row("Area", loc?.area),
      row("Landmark", loc?.landmark),
      row("City", loc?.cityName),
      row("Service area", b.serviceArea ? Object.fromEntries(Object.entries(b.serviceArea).filter(([k]) => k !== "extras")) : null),
      row("Service declaration", extras.serviceDeclaration),
      row("Amenities", extras.amenities),
      row("Opening hours", hoursLines(b.hours)),
      row("Links", linksOf(extras.links)),
      row("FAQs", faqsOf(extras.faqs)),
      row("How they work", extras.workModes),
      row("Who they sell to", extras.sellsTo),
      row("Team size", extras.employees),
      row("Rating", b.ratingCount ? `${b.ratingAverage.toFixed(1)} from ${b.ratingCount} reviews` : "No reviews yet"),
      row("Published", b.publishedAt),
    ],
    history,
    reports: reports.map((r) => ({ id: r.id, reason: r.reason.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()), weight: r.weight, reporterTrust: 1, reportedAt: r.createdAt })),
  };
}

export interface CategoryNode {
  id: string;
  name: string;
  children: CategoryNode[];
}

export const listingsService = {
  /** The business category tree (GET /categories, public). Shown as groups in the correction dialog. */
  categories(): Promise<CategoryNode[]> {
    return api.get<CategoryNode[]>("/categories");
  },

  async list(filters: ListingFilters, cursor?: string): Promise<CursorPage<ListingSummary>> {
    const page = await api.page<AdminBusinessRow>("/admin/businesses", {
      query: { page: pageFromCursor(cursor), limit: PAGE_SIZE, search: filters.q, status: businessStatusOf(filters.state), sortBy: "createdAt", sortOrder: "desc" },
    });
    return toCursorPage(page, toSummary);
  },

  async get(id: string): Promise<ListingDetail> {
    return businessDetail(id);
  },

  async analytics(id: string, window: AnalyticsWindow): Promise<ListingAnalytics> {
    if (!useMocks) return api.get<ListingAnalytics>(`/admin/businesses/${id}/analytics`, { query: { window } });
    {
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
            return { id: i.id, title: i.title, type: i.type, ...i.numbers, shares: i.numbers.shares ?? 0, contacts: i.numbers.contacts ?? 0, state: i.state, daysBought: bought, daysUsed: bought - i.daysLeft, daysLeft: i.daysLeft };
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
  },

  /** AP 12.6.3: 50 per page, newest first; opening the list writes one audit row. Never exported. */
  async people(id: string, kind: "followers" | "saved", cursor?: string): Promise<{ items: PersonListRow[]; nextCursor: string | null; total: number }> {
    if (!useMocks) {
      const page = Number(cursor ?? "1") || 1;
      const res = await api.page<PersonListRow>(`/admin/businesses/${id}/${kind === "followers" ? "followers" : "saved-by"}`, { query: { page, limit: 50 } });
      return { items: res.items, nextCursor: res.meta.page < res.meta.totalPages ? String(res.meta.page + 1) : null, total: res.meta.total };
    }
    {
      if (!cursor) recordAudit({ action: kind === "followers" ? "Follower list opened" : "Saved by list opened", target: `Listing ${id}` });
      const rows = personList(id, kind).map((r, i) => ({ ...r, id: String(i) }));
      const page = paginate(rows, cursor, 50);
      return delay({ items: page.items, nextCursor: page.nextCursor, total: rows.length });
    }
  },

  /** AP 12.6.3: opening a person from a follower or Saved by list writes its own audit row. */
  async openPersonFromList(source: string, kind: "followers" | "saved", accountId: string): Promise<void> {
    if (!useMocks) {
      const businessId = source.split(" ").pop() ?? "";
      await api.post(`/admin/businesses/${businessId}/people-opened`, { kind, accountId });
      return;
    }
    {
      recordAudit({ action: kind === "followers" ? "Person opened from follower list" : "Person opened from Saved by list", target: `Account ${accountId}`, note: `From ${source}` });
      return delay(undefined, 100);
    }
  },

  /** Approve, reject, suspend and restore are the only moves the API allows (BL 11); the screen offers only those valid for the status. */
  async act(input: ListingActionInput): Promise<ListingDetail> {
    const id = input.listingId;
    const note = input.note?.trim() || undefined;
    switch (input.kind) {
      case "approve":
        await api.post(`/businesses/${id}/approve`, { reason: joinNote(input.reason, note) });
        break;
      case "restore":
        await api.post(`/businesses/${id}/restore`, { reason: joinNote(input.reason, note) });
        break;
      case "reject":
        await api.post(`/businesses/${id}/reject`, { reason: joinNote(input.reason, note) });
        break;
      case "suspend":
        await api.post(`/businesses/${id}/suspend`, { reason: joinNote(input.reason, note) });
        break;
      case "move_pin":
        if (!input.pin) return fail(422, "VALIDATION", "Enter a latitude and a longitude.");
        await api.patch(`/admin/businesses/${id}/pin`, { lat: input.pin.lat, lng: input.pin.lng, reason: joinNote(input.reason, note) });
        break;
      case "correct_category":
        if (!input.category) return fail(422, "VALIDATION", "Choose the correct category.");
        await api.patch(`/admin/businesses/${id}/category`, { categoryId: input.category, reason: joinNote(input.reason, note) });
        break;
      default:
        // NO BACKEND YET: suspending a duplicate has no admin endpoint.
        return fail(422, "NOT_AVAILABLE", "This correction is not available yet.");
    }
    return businessDetail(id);
  },
};
