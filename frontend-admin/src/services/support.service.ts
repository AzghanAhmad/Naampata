import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { CopyrightNoticeInput, SupportTicket, TicketFilters } from "@/types/support";
import { TICKET_REPLY_MAX } from "@/constants/reasons";
import { delay, fail } from "./mock/delay";
import { tickets } from "./mock/support";
import { reviewQueue } from "./mock/moderation";
import { listings } from "./mock/catalog";
import { settings } from "./mock/settings";
import { recordAudit } from "./mock/audit";
import { currentActor, matches, nextId } from "./mock/helpers";
import { effectivePermissions, useSessionStore } from "@/stores/session.store";

/** Support Inbox (AP 4.14). */
export const supportService = {
  async list(filters: TicketFilters): Promise<SupportTicket[]> {
    if (useMocks) {
      const rows = tickets
        .filter((t) => !filters.state || t.state === filters.state)
        .filter((t) => !filters.topic || t.topic === filters.topic)
        .filter((t) => matches([t.number, t.subject, t.fromName, t.fromEmail, t.accountId], filters.q))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return delay(rows);
    }
    return api.get<SupportTicket[]>("/admin/support/tickets", { query: { ...filters } });
  },

  /** SUPPORT_TOPICS is data (AP 4.14); a topic removed from the list stays on old tickets, so the filter offers both. */
  async topics(): Promise<string[]> {
    if (useMocks) {
      const current = (settings.find((s) => s.key === "SUPPORT_TOPICS")?.value ?? "").split("·").map((t) => t.trim()).filter(Boolean);
      return delay([...new Set([...current, ...tickets.map((t) => t.topic)])], 120);
    }
    return api.get<string[]>("/admin/support/topics");
  },

  /**
   * AP 4.14 / R28: a notice that arrived by email or post becomes a copyright complaint exactly as the form would
   * make one, except no email code is sent. Super Admin only; Rulebook 14.6 row.
   */
  async fileCopyrightNotice(input: CopyrightNoticeInput): Promise<{ reviewId: string }> {
    if (useMocks) {
      if (!effectivePermissions(useSessionStore.getState()).includes("FILE_COPYRIGHT_NOTICE")) return fail(403, "FORBIDDEN", "Only a Super Admin can file a copyright report for a notice.");
      if (!input.statementsTicked) return fail(422, "TICK_REQUIRED", "Tick that the notice contains the good-faith, accuracy and perjury statements. An incomplete notice is answered by hand with the link to the form.");
      const listing = listings.find((l) => input.link.includes(l.id));
      // TODO(spec): only listing links are matched in the mock; item links need the same lookup.
      if (!listing) return fail(422, "LINK_NOT_FOUND", "That link does not point to a NAAMPATA listing.");
      if (reviewQueue.some((r) => r.copyright?.email === input.senderEmail && r.targetHref === `/listings/${listing.id}`)) return fail(409, "OPEN_COMPLAINT", "This email already has an open complaint on this listing.");
      const id = nextId("rv");
      reviewQueue.unshift({
        id,
        feature: "listing",
        title: `${listing.name} — copyright notice by email or post`,
        threshold: "A",
        countryCode: listing.countryCode,
        city: listing.city,
        accountId: listing.ownerAccountId,
        accountName: listing.ownerName,
        accountAgeDays: 0,
        trustScore: 0,
        priorViolations: 0,
        reports: [],
        enteredAt: new Date().toISOString(),
        visibility: "visible",
        fields: [{ label: "Listing", value: listing.name }],
        copyright: { name: input.senderName, email: input.senderEmail, link: input.link, whatCopiedAndWhy: input.whatCopiedAndWhy, goodFaithTickedAt: new Date().toISOString(), filedFromNotice: true },
        targetHref: `/listings/${listing.id}`,
      });
      recordAudit({ action: "Copyright report filed for a notice", target: `Listing ${listing.id}`, newValue: `Complaint from ${input.senderEmail}`, reason: input.reason, note: "No email code sent; the sender gets the complaint-filed email." });
      return delay({ reviewId: id });
    }
    return api.post<{ reviewId: string }>("/admin/support/copyright-notices", input);
  },

  async get(id: string): Promise<SupportTicket> {
    if (useMocks) {
      const ticket = tickets.find((t) => t.id === id);
      if (!ticket) return fail(404, "NOT_FOUND", "Ticket not found.");
      recordAudit({ action: "Ticket opened", target: `Ticket ${ticket.number}` });
      return delay(ticket);
    }
    return api.get<SupportTicket>(`/admin/support/tickets/${id}`);
  },

  async openCount(): Promise<number> {
    if (useMocks) return delay(tickets.filter((t) => t.state === "Open").length, 120);
    return api.get<number>("/admin/support/tickets/open-count");
  },

  /** Sent as email from a no-reply address with the ticket number in the subject. */
  async reply(id: string, body: string, files: File[] = []): Promise<SupportTicket> {
    if (useMocks) {
      const ticket = tickets.find((t) => t.id === id);
      if (!ticket) return fail(404, "NOT_FOUND", "Ticket not found.");
      if (ticket.state === "Closed") return fail(409, "CLOSED", "This ticket is closed. A new message opens a new ticket.");
      if (body.length > TICKET_REPLY_MAX) return fail(422, "TOO_LONG", "Reply is too long.");
      const actor = currentActor();
      if (files.length > 5) return fail(422, "IMAGES", "You can attach up to 5 photos.");
      ticket.replies.push({ id: nextId("rp"), at: new Date().toISOString(), author: actor.name, fromUser: false, body, images: files.map((f) => URL.createObjectURL(f)) });
      ticket.state = "Answered";
      ticket.assignedAgent = ticket.assignedAgent ?? actor.name;
      ticket.lastActivityAt = new Date().toISOString();
      recordAudit({ action: "Ticket reply sent", target: `Ticket ${ticket.number}`, oldValue: "Open", newValue: "Answered" });
      return delay(ticket);
    }
    const uploaded = await Promise.all(files.map((f) => api.uploadFile<{ id: string }>(`/admin/support/tickets/${id}/attachments`, f)));
    return api.post<SupportTicket>(`/admin/support/tickets/${id}/replies`, { body, attachmentIds: uploaded.map((u) => u.id) });
  },
};
