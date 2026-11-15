import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { SupportTicket, TicketFilters } from "@/types/support";
import { TICKET_REPLY_MAX } from "@/constants/reasons";
import { delay, fail } from "./mock/delay";
import { tickets } from "./mock/support";
import { recordAudit } from "./mock/audit";
import { currentActor, matches, nextId } from "./mock/helpers";

/** Support Inbox (AP 4.14). */
export const supportService = {
  async list(filters: TicketFilters): Promise<SupportTicket[]> {
    if (useMocks) {
      const rows = tickets
        .filter((t) => !filters.state || t.state === filters.state)
        .filter((t) => matches([t.number, t.subject, t.fromName, t.fromEmail, t.accountId], filters.q))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return delay(rows);
    }
    return api.get<SupportTicket[]>("/admin/support/tickets", { query: { ...filters } });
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
