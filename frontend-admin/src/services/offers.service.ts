import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { CursorPage } from "@/types/common";
import type { OfferActionInput, OfferFilters, OfferRow, OfferStatus } from "@/types/offer";
import { PAGE_SIZE, pageFromCursor, toCursorPage } from "./admin-mappers";
import { delay } from "./mock/delay";
import { mockOffers } from "./mock/offers";

interface AdminOfferApi {
  id: string;
  title: string;
  status: OfferStatus;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  reachLevel: string | null;
  reachPlace: string | null;
  reachCountries: string[];
  reachCityOther: string | null;
  daysBought: number;
  daysUsed: number;
  removedReason: string | null;
  heldReason?: string | null;
  media: { url: string }[];
  business: { id: string; name: string };
}

function scopeOf(o: AdminOfferApi): string {
  switch (o.reachLevel) {
    case "NATIONAL": return `National · ${o.reachPlace || o.reachCountries[0] || "a country"}`;
    case "WORLDWIDE": return `International · ${o.reachCountries.length ? o.reachPlace || o.reachCountries.join(", ") : "Worldwide"}`;
    case "REGIONAL": return `Regional · ${o.reachPlace ?? "—"}`;
    default: return `Local · ${o.reachCityOther || o.reachPlace || "—"}`;
  }
}

const toRow = (o: AdminOfferApi): OfferRow => ({
  id: o.id,
  title: o.title,
  status: o.status,
  businessId: o.business.id,
  businessName: o.business.name,
  scope: scopeOf(o),
  imageUrl: o.media[0]?.url,
  startsAt: o.startsAt ?? undefined,
  endsAt: o.endsAt ?? undefined,
  createdAt: o.createdAt,
  daysBought: o.daysBought,
  daysUsed: o.daysUsed,
  reason: o.removedReason ?? undefined,
  heldReason: o.heldReason ?? undefined,
});

const joinNote = (reason: string, note?: string) => [reason, note?.trim()].filter(Boolean).join(": ").slice(0, 500);
const NEXT: Record<OfferActionInput["kind"], OfferStatus> = { approve: "LIVE", decline: "DRAFT", suspend: "REMOVED", restore: "LIVE" };

export const offersService = {
  async list(filters: OfferFilters, cursor?: string): Promise<CursorPage<OfferRow>> {
    if (useMocks) {
      const q = filters.q?.toLowerCase();
      const rows = mockOffers.filter((o) => (!filters.status || o.status === filters.status) && (!q || o.title.toLowerCase().includes(q) || o.businessName.toLowerCase().includes(q)));
      return delay({ items: rows, nextCursor: null, total: rows.length });
    }
    const page = await api.page<AdminOfferApi>("/admin/listings", {
      query: { kind: "OFFER", page: pageFromCursor(cursor), limit: PAGE_SIZE, search: filters.q, status: filters.status, sortBy: "createdAt", sortOrder: "desc" },
    });
    return toCursorPage(page, toRow);
  },

  /** Approve and decline need a PENDING offer; suspend (remove) a pending, scheduled or live one; restore a removed one. */
  async act(input: OfferActionInput): Promise<void> {
    if (useMocks) {
      const o = mockOffers.find((x) => x.id === input.offerId);
      if (o) {
        o.status = NEXT[input.kind];
        o.reason = input.kind === "approve" || input.kind === "restore" ? undefined : input.reason;
      }
      return delay(undefined, 150);
    }
    const id = input.offerId;
    switch (input.kind) {
      case "approve": await api.post(`/listings/${id}/approve`, { reason: joinNote(input.reason, input.note) }); break;
      case "restore": await api.post(`/listings/${id}/restore`, { reason: joinNote(input.reason, input.note) }); break;
      case "decline": await api.post(`/listings/${id}/decline`, { reason: joinNote(input.reason, input.note) }); break;
      case "suspend": await api.post(`/listings/${id}/remove`, { reason: joinNote(input.reason, input.note) }); break;
    }
  },
};
