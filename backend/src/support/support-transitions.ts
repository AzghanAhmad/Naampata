import { ConflictException } from "@nestjs/common";
import { TicketState } from "@prisma/client";

/** Open -> Answered -> Closed. A user reply reopens an Answered ticket. Closed is final. */
export const TICKET_TRANSITIONS: Record<TicketState, TicketState[]> = {
  OPEN: ["ANSWERED", "CLOSED"],
  ANSWERED: ["OPEN", "CLOSED"],
  CLOSED: [],
};

export function assertTicketTransition(from: TicketState, to: TicketState) {
  if (!TICKET_TRANSITIONS[from].includes(to)) throw new ConflictException(from === "CLOSED" ? "This ticket is closed. Start a new one." : `A ticket that is ${from.toLowerCase()} cannot become ${to.toLowerCase()}.`);
}

export const DEFAULT_SUPPORT_TOPICS = ["My account", "My listing", "Payments", "Report a problem", "Feedback", "Something else"];
