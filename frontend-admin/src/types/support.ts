export type TicketState = "Open" | "Answered" | "Closed";

export interface TicketReply {
  id: string;
  at: string;
  author: string;
  fromUser: boolean;
  /** A second Contact Us message from the same email while this ticket was open joined it (AP 4.14). */
  joined?: boolean;
  body: string;
  /** Photos attached to this reply (shown on the ticket; sent as links in the email). */
  images?: string[];
}

export interface SupportTicket {
  id: string;
  number: string;
  fromName: string;
  fromEmail: string;
  accountId: string | null;
  subject: string;
  message: string;
  state: TicketState;
  createdAt: string;
  lastActivityAt: string;
  assignedAgent: string | null;
  replies: TicketReply[];
}

export interface TicketFilters {
  state?: TicketState;
  q?: string;
}
