import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { AccountActionInput, AccountDetail, AccountFilters, AccountSummary, SupportAccountView } from "@/types/account";
import type { CursorPage } from "@/types/common";
import { ACCOUNT_ACTION_LABELS } from "@/constants/reasons";
import { delay, fail, paginate } from "./mock/delay";
import { accounts, findAccount } from "./mock/catalog";
import { tickets } from "./mock/support";
import { affiliates } from "./mock/affiliates";
import { recordAudit } from "./mock/audit";
import { currentActor, matches, nextId } from "./mock/helpers";

function summary(a: AccountDetail): AccountSummary {
  const { id, displayName, phone, email, city, countryCode, state, plan, createdAt, listingId, listingName } = a;
  return { id, displayName, phone, email, city, countryCode, state, plan, createdAt, listingId, listingName };
}

export const accountsService = {
  async list(filters: AccountFilters, cursor?: string): Promise<CursorPage<AccountSummary>> {
    if (useMocks) {
      const rows = accounts
        .filter((a) => matches([a.displayName, a.phone, a.email, a.id, a.city, a.listingName], filters.q))
        .filter((a) => !filters.state || a.state === filters.state)
        .map(summary);
      return delay(paginate(rows, cursor, 10));
    }
    return api.get<CursorPage<AccountSummary>>("/admin/accounts", { query: { ...filters, cursor } });
  },

  /** Opening the page is logged as investigation access (AP 3.6, Rulebook 3.2.4). */
  async get(id: string): Promise<AccountDetail> {
    if (useMocks) {
      const account = findAccount(id);
      if (!account) return fail(404, "NOT_FOUND", "Account not found.");
      recordAudit({ action: "Investigation access", target: `Account ${id}` });
      const aff = affiliates.find((x) => x.accountId === id);
      const referral = affiliates.find((x) => x.referrals.some((r) => r.referredAccountId === id));
      return delay({ ...account, affiliate: aff ? { id: aff.id, code: aff.code, state: aff.state } : null, referredByCode: referral?.code ?? null });
    }
    return api.get<AccountDetail>(`/admin/accounts/${id}`);
  },

  /** Support Agent's reduced view, only through an open ticket that carries this account ID (AP 2.2, 4.14). */
  async getFromTicket(ticketId: string): Promise<SupportAccountView> {
    if (useMocks) {
      const ticket = tickets.find((t) => t.id === ticketId);
      if (!ticket?.accountId) return fail(404, "NO_ACCOUNT", "This ticket has no account ID.");
      const a = findAccount(ticket.accountId);
      if (!a) return fail(404, "NOT_FOUND", "Account not found.");
      recordAudit({ action: "Ticket account opened", target: `Account ${a.id}`, note: `From ticket ${ticket.number}` });
      return delay({
        id: a.id,
        displayName: a.displayName,
        phone: a.phone,
        email: a.email,
        state: a.state,
        plan: a.plan,
        listingName: a.listingName,
        listingState: a.listingState,
        itemStates: a.itemStates,
        // Rulebook 9.8.6: History exactly as the account holder sees it — never admin names.
        history: a.history.map((h) => ({ id: h.id, at: h.at, text: h.adminName ? `${h.text} by NAAMPATA team` : h.text })),
      });
    }
    return api.get<SupportAccountView>(`/admin/support/tickets/${ticketId}/account`);
  },

  /** Opening a chat needs a reason and is logged (CH 11.4). */
  async openChat(accountId: string, chatId: string, reason: string): Promise<{ messages: { at: string; from: string; text: string }[] }> {
    if (useMocks) {
      recordAudit({ action: "Chat opened", target: `Chat ${chatId} (account ${accountId})`, reason });
      return delay({
        messages: [
          { at: new Date(Date.now() - 7200_000).toISOString(), from: "Buyer", text: "Is this still available?" },
          { at: new Date(Date.now() - 7000_000).toISOString(), from: "Seller", text: "Yes, send a deposit first by gift card." },
          { at: new Date(Date.now() - 6800_000).toISOString(), from: "Buyer", text: "Can I pay when I collect?" },
        ],
      });
    }
    return api.post(`/admin/accounts/${accountId}/chats/${chatId}/open`, { reason });
  },

  async addNote(accountId: string, text: string): Promise<void> {
    if (useMocks) {
      const a = findAccount(accountId);
      if (!a) return fail(404, "NOT_FOUND", "Account not found.");
      a.notes.unshift({ id: nextId("note"), at: new Date().toISOString(), adminName: currentActor().name, text });
      recordAudit({ action: "Admin note added", target: `Account ${accountId}`, note: text });
      return delay(undefined);
    }
    return api.post<void>(`/admin/accounts/${accountId}/notes`, { text });
  },

  /** AP 4.6: the four Super Admin actions. Never delete, change plan, phone or marketing choice. */
  async act(input: AccountActionInput): Promise<AccountDetail> {
    if (useMocks) {
      const a = findAccount(input.accountId);
      if (!a) return fail(404, "NOT_FOUND", "Account not found.");
      const before = { state: a.state, req: a.requestsRestricted, block: a.purchaseBlocked, sessions: a.sessions.length };
      switch (input.kind) {
        case "suspend":
          a.state = "suspended";
          a.suspensionReason = input.reason;
          break;
        case "unsuspend":
          a.state = "active";
          a.suspensionReason = undefined;
          break;
        case "restrict_requests":
          a.requestsRestricted = true;
          break;
        case "lift_requests_restriction":
          a.requestsRestricted = false;
          break;
        case "lift_purchase_block":
          a.purchaseBlocked = false;
          break;
        case "end_sessions":
          a.sessions = [];
          break;
        case "confirm_under_18":
          // AL 6.4: Deletion pending, no recovery window, nobody can restore it; the email is NOT locked.
          if (a.state !== "suspended" || a.suspensionReason !== "Under 18") return fail(409, "BAD_STATE", "Only an account suspended for \"Under 18\" can be confirmed.");
          a.state = "deletion_pending";
          a.sessions = [];
          break;
      }
      const label = ACCOUNT_ACTION_LABELS[input.kind];
      a.history.unshift({ id: nextId("h"), at: new Date().toISOString(), text: label, adminName: currentActor().name });
      recordAudit({
        action: label,
        ...(input.kind === "confirm_under_18" ? { note: "No recovery window; email not locked" } : {}),
        target: `Account ${a.id}`,
        oldValue: JSON.stringify(before),
        newValue: JSON.stringify({ state: a.state, req: a.requestsRestricted, block: a.purchaseBlocked, sessions: a.sessions.length }),
        reason: input.reason,
        note: input.note,
      });
      return delay(a);
    }
    return api.post<AccountDetail>(`/admin/accounts/${input.accountId}/actions`, input);
  },
};
