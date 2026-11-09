import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { delay, fail } from "./mock/delay";

export interface ContactInput {
  name: string;
  email: string;
  subject: string;
  message: string;
  botToken?: string;
}

export interface ContactResult {
  ticketNumber: string;
  /** AL 3.12: one open ticket per email; a second message joins it. */
  joinedExisting: boolean;
}

export interface CopyrightInput {
  name: string;
  email: string;
  link: string;
  whatWasCopied: string;
}

/** Mock-only: the open ticket per email address. */
const openTickets = new Map<string, string>();
let recentContacts: number[] = [];

export const supportService = {
  /**
   * Contact Us (AL 3.12, AP 4.14). For a signed-in person the API attaches the account ID from the
   * session, never from the request body.
   */
  contact(input: ContactInput): Promise<ContactResult> {
    if (useMocks) {
      const now = Date.now();
      recentContacts = [...recentContacts.filter((t) => now - t < 20_000), now];
      // AL 6.5: the bot check appears after rapid-fire attempts, never on the first.
      if (recentContacts.length > 3 && !input.botToken) return fail(429, "BOT_CHALLENGE_REQUIRED", "Confirm you're not a robot.");
      const key = input.email.trim().toLowerCase();
      const existing = openTickets.get(key);
      if (existing) return delay({ ticketNumber: existing, joinedExisting: true }, 600);
      const ticketNumber = `NP-${Math.floor(100000 + Math.random() * 900000)}`;
      openTickets.set(key, ticketNumber);
      return delay({ ticketNumber, joinedExisting: false }, 600);
    }
    return api.post("/support/tickets", input);
  },
  /** /copyright complaint; the email is confirmed by code before filing (PRD-02 4.8). */
  copyright(input: CopyrightInput): Promise<{ challengeId: string }> {
    if (useMocks) return delay({ challengeId: `cr-${input.email}` }, 500);
    return api.post("/support/copyright", input);
  },
};
