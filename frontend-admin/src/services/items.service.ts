import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { CursorPage } from "@/types/common";
import type { DaysAdjustInput, ItemDetail, ItemFilters, ItemSummary } from "@/types/item";
import type { DecisionInput } from "@/types/moderation";
import type { PersonListRow } from "@/types/listing";
import { ACTION_LABELS } from "@/constants/reasons";
import { delay, fail, paginate } from "./mock/delay";
import { accounts, findItem, items } from "./mock/catalog";
import { csamFlags } from "./mock/moderation";
import { recordAudit } from "./mock/audit";
import { currentActor, int, matches, nextId, seeded } from "./mock/helpers";

function summary(i: ItemDetail): ItemSummary {
  const { id, type, title, listingId, listingName, accountId, state, visibility, daysLeft, createdAt } = i;
  return { id, type, title, listingId, listingName, accountId, state, visibility, daysLeft, createdAt };
}

export const itemsService = {
  async list(filters: ItemFilters, cursor?: string): Promise<CursorPage<ItemSummary>> {
    if (useMocks) {
      const rows = items
        .filter((i) => matches([i.title, i.id, i.listingName], filters.q))
        .filter((i) => !filters.type || i.type === filters.type)
        .map(summary);
      return delay(paginate(rows, cursor, 12));
    }
    return api.get<CursorPage<ItemSummary>>("/admin/items", { query: { ...filters, cursor } });
  },

  async get(id: string): Promise<ItemDetail> {
    if (useMocks) {
      const item = findItem(id);
      if (!item) return fail(404, "NOT_FOUND", "Item not found.");
      recordAudit({ action: "Investigation access", target: `Item ${id}` });
      return delay(item);
    }
    return api.get<ItemDetail>(`/admin/items/${id}`);
  },

  /** AP 4.4 actions taken from the item's own detail page (e.g. after the Watch List). */
  async decide(input: Omit<DecisionInput, "queue">): Promise<ItemDetail> {
    if (useMocks) {
      const item = findItem(input.itemId);
      if (!item) return fail(404, "NOT_FOUND", "Item not found.");
      const old = item.visibility;
      if (input.action === "remove") item.visibility = "removed";
      if (input.action === "restore" || input.action === "clear") item.visibility = "visible";
      if (input.action === "escalate_csam") {
        // Rulebook 14.7: moves to the CSAM queue and is hidden from every other role.
        item.visibility = "emergency_hidden";
        csamFlags.push({ id: nextId("cs"), flaggedAt: new Date().toISOString(), provider: "Escalated by moderator", matchScore: 0, accountId: item.accountId });
      }
      item.state = item.visibility === "visible" ? "Live" : item.visibility === "removed" ? "Removed" : "Hidden";
      item.actionsTaken.unshift({ at: new Date().toISOString(), action: ACTION_LABELS[input.action], adminName: currentActor().name, reason: input.reason });
      item.history.unshift({ id: nextId("h"), at: new Date().toISOString(), text: ACTION_LABELS[input.action], adminName: currentActor().name });
      recordAudit({ action: ACTION_LABELS[input.action], target: `Item ${item.id}`, oldValue: old, newValue: item.visibility, reason: input.reason, note: input.note });
      return delay(item);
    }
    return api.post<ItemDetail>(`/admin/items/${input.itemId}/decision`, input);
  },

  /** AP 12.6.3 / AP 4.8: the item's Saved by list, 50 per page, newest first; opening writes one audit row. */
  async savedBy(id: string, cursor?: string): Promise<{ items: PersonListRow[]; nextCursor: string | null; total: number }> {
    if (useMocks) {
      const item = findItem(id);
      if (!item) return fail(404, "NOT_FOUND", "Item not found.");
      if (!cursor) recordAudit({ action: "Saved by list opened", target: `Item ${id}` });
      const rand = seeded(Number(id.replace(/\D/g, "")) * 7);
      const rows = Array.from({ length: item.savedByCount }, (_, i) => {
        const a = accounts[int(rand, 0, accounts.length - 1)];
        return { id: String(i), accountId: a.id, displayName: a.displayName, at: new Date(Date.now() - (i + 1) * 3_600_000 * int(rand, 1, 30)).toISOString() };
      });
      const start = cursor ? Number(cursor) : 0;
      const page = rows.slice(start, start + 50);
      return delay({ items: page, nextCursor: start + 50 < rows.length ? String(start + 50) : null, total: rows.length });
    }
    return api.get(`/admin/items/${id}/saved-by`, { query: { cursor } });
  },

  /** Rulebook 2.5.10: correct an error only; never below zero, never a grant. */
  async adjustDays(input: DaysAdjustInput): Promise<ItemDetail> {
    if (useMocks) {
      const item = findItem(input.itemId);
      if (!item) return fail(404, "NOT_FOUND", "Item not found.");
      if (input.direction === "remove" && input.quantity > item.daysLeft) {
        return fail(422, "BELOW_ZERO", `Refused: days stop at zero. This item has ${item.daysLeft} days left.`);
      }
      const old = item.daysLeft;
      item.daysLeft += input.direction === "add" ? input.quantity : -input.quantity;
      item.ledger.unshift({ id: nextId("ld"), at: new Date().toISOString(), kind: input.direction === "add" ? "admin_added" : "admin_removed", days: input.quantity, note: input.reason });
      item.history.unshift({ id: nextId("h"), at: new Date().toISOString(), text: `Days ${input.direction === "add" ? "added" : "removed"}: ${input.quantity}`, adminName: currentActor().name });
      recordAudit({ action: input.direction === "add" ? "Days added" : "Days removed", target: `Item ${item.id}`, oldValue: String(old), newValue: String(item.daysLeft), reason: input.reason, note: input.note });
      return delay(item);
    }
    return api.post<ItemDetail>(`/admin/items/${input.itemId}/days`, input);
  },
};
