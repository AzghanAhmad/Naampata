import { api, type Page } from "@/lib/api-client";
import { delay, fail } from "./mock/delay";
import { SUPPORT_TOPICS_FALLBACK } from "@/constants/policy";
import type { DecidedBy } from "@/types/engagement";

export interface ContactInput {
  name: string;
  email: string;
  /** AL 3.12: required; one of the admin-edited SUPPORT_TOPICS (AP 4.14). */
  topic: string;
  subject: string;
  message: string;
  botToken?: string;
}

export interface ContactResult {
  ticketNumber: string;
  /** AL 3.12: one open ticket per email; a second message joins it. */
  joinedExisting: boolean;
}

export type TicketState = "OPEN" | "ANSWERED" | "CLOSED";

/** One row of "my tickets" (`GET /support/tickets`). */
export interface SupportTicketSummary {
  id: string;
  number: number;
  topic: string;
  subject: string;
  state: TicketState;
  lastActivityAt: string;
  createdAt: string;
  messageCount: number;
}

export interface SupportMessage {
  id: string;
  authorType: "USER" | "ADMIN";
  body: string;
  createdAt: string;
  attachments: { id: string; url: string; mimeType: string }[];
}

/** `GET /support/tickets/:id`: the ticket with its messages, oldest first. */
export interface SupportTicket extends SupportTicketSummary {
  messages: SupportMessage[];
}

export interface CopyrightInput {
  name: string;
  email: string;
  link: string;
  whatWasCopied: string;
  /** W19/W34: the required good-faith tick-box; the typed name is the signature. */
  goodFaith: boolean;
}

export interface AppealContext {
  title: string;
  reason: "COPYRIGHT" | "OTHER";
  reasonLabel: string;
  decidedBy: DecidedBy;
}

/** Mock: complaints that are filed and not yet decided, one per email per item (W19). */
const openComplaints = new Map<string, number>();
const COMPLAINT_MOCK_DECIDED_MS = 120_000;

export const supportService = {
  /**
   * AL 3.12 / AP 4.14: the topic list is the admin setting SUPPORT_TOPICS, which the API only exposes to admins.
   * The built-in list equals the backend default; the API still rejects a topic it does not know (400), which the form shows.
   */
  async topics(): Promise<string[]> {
    return SUPPORT_TOPICS_FALLBACK;
  },
  /** Rulebook 3.10.8/3.10.9: the decision being appealed. NO BACKEND YET: appeals need a typed target (`POST /appeals`), not this item link. */
  appealContext(item: string): Promise<AppealContext> {
    const copyright = item.includes("copyright");
    return delay({ title: copyright ? "Photo on your listing" : "Your Request", reason: copyright ? "COPYRIGHT" : "OTHER", reasonLabel: copyright ? "Stolen photo or text (copyright)" : "Broke the posting rules", decidedBy: "PERSON" }, 200);
  },
  /** NO BACKEND YET (see appealContext). */
  sendAppeal(input: { item: string; text: string; address?: string; phone?: string; goodFaith?: boolean }): Promise<void> {
    void input;
    return delay(undefined, 500);
  },
  /**
   * Contact Us (AL 3.12, AP 4.14). For a signed-in person the API attaches the account from the session.
   * A second message from the same email joins the open ticket.
   */
  async contact(input: ContactInput): Promise<ContactResult> {
    const res = await api.post<{ ticketNumber: number; joined: boolean }>("/support/tickets", {
      name: input.name,
      email: input.email,
      topic: input.topic,
      subject: input.subject,
      message: input.message,
    });
    return { ticketNumber: String(res.ticketNumber), joinedExisting: res.joined };
  },
  /** The signed-in person's own tickets, newest activity first as the API orders them. */
  myTickets(opts: { page?: number; limit?: number; state?: TicketState } = {}): Promise<Page<SupportTicketSummary>> {
    return api.page<SupportTicketSummary>("/support/tickets", { query: { page: opts.page ?? 1, limit: opts.limit ?? 20, state: opts.state } });
  },
  ticket(id: string): Promise<SupportTicket> {
    return api.get<SupportTicket>(`/support/tickets/${id}`);
  },
  /** Reply on an own ticket (up to 2,000 characters); a closed ticket answers 409. */
  reply(id: string, body: string): Promise<SupportMessage> {
    return api.post<SupportMessage>(`/support/tickets/${id}/messages`, { body });
  },
  /** /copyright complaint. NO BACKEND YET: no copyright endpoint; the mock keeps the form working. */
  copyright(input: CopyrightInput): Promise<{ challengeId: string }> {
    if (!input.goodFaith) return fail(422, "TICK", "Tick the box to continue.");
    const key = `${input.email.trim().toLowerCase()}|${input.link.trim()}`;
    const since = openComplaints.get(key);
    if (since && Date.now() - since < COMPLAINT_MOCK_DECIDED_MS) return fail(409, "COMPLAINT_OPEN", "You already have an open complaint about this content. We will email you once when it is decided.");
    return delay({ challengeId: key }, 500);
  },
  /** NO BACKEND YET: resend of the copyright confirmation code. */
  resendCopyrightCode(): Promise<void> {
    return delay(undefined, 300);
  },
  /** After the 6-digit code: files the complaint. NO BACKEND YET. */
  confirmCopyright(challengeId: string, code: string): Promise<{ link: string }> {
    void code;
    openComplaints.set(challengeId, Date.now());
    return delay({ link: challengeId.split("|")[1] ?? "" }, 400);
  },
};
