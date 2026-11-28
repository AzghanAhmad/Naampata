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
  /** The sender's own choice from SUPPORT_TOPICS (AP 4.14). An agent never changes it. */
  topic: string;
  subject: string;
  message: string;
  state: TicketState;
  createdAt: string;
  lastActivityAt: string;
  assignedAgent: string | null;
  /** The admin the ticket is assigned to (API tickets). */
  assignedAdminId?: string | null;
  replies: TicketReply[];
}

export interface TicketFilters {
  state?: TicketState;
  topic?: string;
  q?: string;
}

/** AP 4.14 "File a copyright report for a notice" (Super Admin). The system handles it as a form complaint, minus the email code. */
export interface CopyrightNoticeInput {
  senderName: string;
  senderEmail: string;
  link: string;
  whatCopiedAndWhy: string;
  statementsTicked: boolean;
  reason: string;
}
