import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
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

/** Mock-only: the open ticket per email address. */
const openTickets = new Map<string, string>();
let recentContacts: number[] = [];

/** Mock: complaints that are filed and not yet decided, one per email per item (W19). */
const openComplaints = new Map<string, number>();
const COMPLAINT_MOCK_DECIDED_MS = 120_000;

export const supportService = {
  /** AL 3.12 / AP 4.14: the topic list is admin data, so it is fetched; the fallback keeps the form usable. */
  async topics(): Promise<string[]> {
    if (useMocks) return delay(SUPPORT_TOPICS_FALLBACK, 100);
    try {
      return await api.get<string[]>("/support/topics");
    } catch {
      return SUPPORT_TOPICS_FALLBACK;
    }
  },
  /** Rulebook 3.10.8/3.10.9: the decision being appealed and whether it was a copyright removal. */
  appealContext(item: string): Promise<AppealContext> {
    if (useMocks) {
      const copyright = item.includes("copyright");
      return delay({ title: copyright ? "Photo on your listing" : "Your Request", reason: copyright ? "COPYRIGHT" : "OTHER", reasonLabel: copyright ? "Stolen photo or text (copyright)" : "Broke the posting rules", decidedBy: "PERSON" }, 200);
    }
    return api.get(`/me/appeals/context`, { query: { item } });
  },
  sendAppeal(input: { item: string; text: string; address?: string; phone?: string; goodFaith?: boolean }): Promise<void> {
    if (useMocks) return delay(undefined, 500);
    return api.post("/me/appeals", input);
  },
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
    if (useMocks) {
      if (!input.goodFaith) return fail(422, "TICK", "Tick the box to continue.");
      // W19: one OPEN complaint per email per item; a new one is allowed once the first is decided.
      const key = `${input.email.trim().toLowerCase()}|${input.link.trim()}`;
      const since = openComplaints.get(key);
      if (since && Date.now() - since < COMPLAINT_MOCK_DECIDED_MS) return fail(409, "COMPLAINT_OPEN", "You already have an open complaint about this content. We will email you once when it is decided.");
      return delay({ challengeId: key }, 500);
    }
    return api.post("/support/copyright", input);
  },
  /** After the 6-digit code: files the complaint. */
  confirmCopyright(challengeId: string, code: string): Promise<{ link: string }> {
    if (useMocks) {
      openComplaints.set(challengeId, Date.now());
      return delay({ link: challengeId.split("|")[1] ?? "" }, 400);
    }
    return api.post("/support/copyright/confirm", { challengeId, code });
  },
};
