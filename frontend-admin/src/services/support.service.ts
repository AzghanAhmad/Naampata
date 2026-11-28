import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { CursorPage } from "@/types/common";
import type { CopyrightNoticeInput, SupportTicket, TicketFilters, TicketReply, TicketState } from "@/types/support";
import { delay, fail } from "./mock/delay";
import { reviewQueue } from "./mock/moderation";
import { listings } from "./mock/catalog";
import { nextId } from "./mock/helpers";
import { effectivePermissions, useSessionStore } from "@/stores/session.store";
import { PAGE_SIZE, pageFromCursor, toCursorPage, type BackendActor } from "./admin-mappers";

/* ------------------------------------------------------------------------------------------------
 * The API's support ticket (backend/src/support)
 * ---------------------------------------------------------------------------------------------- */

type ApiTicketState = "OPEN" | "ANSWERED" | "CLOSED";

interface TicketRow {
  id: string;
  number: number;
  name: string;
  email: string;
  topic: string;
  subject: string;
  state: ApiTicketState;
  assignedAdminId: string | null;
  lastActivityAt: string;
  createdAt: string;
  messageCount: number;
}

interface TicketMessage {
  id: string;
  authorType: "GUEST" | "USER" | "ADMIN";
  body: string;
  createdAt: string;
  attachments: { id: string; url: string; mimeType: string }[];
}

interface TicketRecord extends TicketRow {
  userId: string | null;
  messages: TicketMessage[];
  assignedAdmin: BackendActor | null;
}

const STATE: Record<ApiTicketState, TicketState> = { OPEN: "Open", ANSWERED: "Answered", CLOSED: "Closed" };
const STATE_TO_API: Record<TicketState, ApiTicketState> = { Open: "OPEN", Answered: "ANSWERED", Closed: "CLOSED" };

function toTicket(t: TicketRow): SupportTicket {
  return {
    id: t.id,
    number: `#${t.number}`,
    fromName: t.name,
    fromEmail: t.email,
    accountId: null,
    topic: t.topic,
    subject: t.subject,
    message: "",
    state: STATE[t.state],
    createdAt: t.createdAt,
    lastActivityAt: t.lastActivityAt,
    assignedAgent: t.assignedAdminId ? "Assigned" : null,
    assignedAdminId: t.assignedAdminId,
    replies: [],
  };
}

function toTicketDetail(t: TicketRecord): SupportTicket {
  const [first, ...rest] = t.messages;
  const replies = rest.map<TicketReply>((m) => ({
    id: m.id,
    at: m.createdAt,
    author: m.authorType === "ADMIN" ? "Support agent" : t.name,
    fromUser: m.authorType !== "ADMIN",
    body: m.body,
    images: m.attachments.map((a) => a.url),
  }));
  return {
    ...toTicket(t),
    accountId: t.userId,
    message: first?.body ?? "",
    assignedAgent: t.assignedAdmin?.name ?? null,
    createdAt: first?.createdAt ?? t.createdAt,
    replies,
  };
}

/** Support Inbox (AP 4.14). */
export const supportService = {
  async list(filters: TicketFilters, cursor?: string): Promise<CursorPage<SupportTicket>> {
    const page = await api.page<TicketRow>("/support/tickets", {
      query: { page: pageFromCursor(cursor), limit: PAGE_SIZE, state: filters.state ? STATE_TO_API[filters.state] : undefined, topic: filters.topic, search: filters.q },
    });
    return toCursorPage(page, toTicket);
  },

  /** SUPPORT_TOPICS is a setting (AP 4.14). Roles that cannot read settings see the topics of the tickets they can list. */
  async topics(): Promise<string[]> {
    try {
      const setting = await api.get<{ value: unknown }>("/settings/SUPPORT_TOPICS");
      if (Array.isArray(setting.value)) return setting.value.filter((v): v is string => typeof v === "string");
    } catch {
      /* fall through to the topics already in use */
    }
    const page = await api.page<TicketRow>("/support/tickets", { query: { limit: 100 } });
    return [...new Set(page.items.map((t) => t.topic))];
  },

  /**
   * AP 4.14 / R28: a notice that arrived by email or post becomes a copyright complaint.
   * NO BACKEND YET: the API has no copyright complaints, so the screen hides this action outside mock mode.
   */
  async fileCopyrightNotice(input: CopyrightNoticeInput): Promise<{ reviewId: string }> {
    if (!useMocks) return fail(501, "NOT_AVAILABLE", "Copyright reports are not available yet.");
    if (!effectivePermissions(useSessionStore.getState()).includes("FILE_COPYRIGHT_NOTICE")) return fail(403, "FORBIDDEN", "Only a Super Admin can file a copyright report for a notice.");
    if (!input.statementsTicked) return fail(422, "TICK_REQUIRED", "Tick that the notice contains the good-faith, accuracy and perjury statements.");
    const listing = listings.find((l) => input.link.includes(l.id));
    if (!listing) return fail(422, "LINK_NOT_FOUND", "That link does not point to a NAAMPATA listing.");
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
    return delay({ reviewId: id });
  },

  async get(id: string): Promise<SupportTicket> {
    return toTicketDetail(await api.get<TicketRecord>(`/support/tickets/${id}`));
  },

  async openCount(): Promise<number> {
    const d = await api.get<{ openSupportTickets: number }>("/admin/dashboard");
    return d.openSupportTickets;
  },

  /** The API emails the reply to the sender with the ticket number in the subject. Images are https links (the API takes no uploads). */
  async reply(id: string, body: string, imageUrls: string[] = []): Promise<SupportTicket> {
    await api.post(`/support/tickets/${id}/messages`, { body, attachmentUrls: imageUrls.length ? imageUrls : undefined });
    return this.get(id);
  },

  async close(id: string): Promise<SupportTicket> {
    await api.patch(`/support/tickets/${id}`, { state: "CLOSED" });
    return this.get(id);
  },

  /** Assign to an admin, or pass null to unassign. */
  async assign(id: string, adminId: string | null): Promise<SupportTicket> {
    await api.patch(`/support/tickets/${id}`, { assignedAdminId: adminId });
    return this.get(id);
  },
};
