import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { Audience, MarketingStatus, NewsEmail, NewsEmailInput } from "@/types/marketing";
import { findForeignLink } from "@/features/marketing/schemas/news-email.schema";
import { delay, fail } from "./mock/delay";
import { OPTED_IN, marketingStatus, newsEmails } from "./mock/marketing";
import { emergency } from "./mock/settings";
import { recordAudit } from "./mock/audit";
import { currentActor, nextId } from "./mock/helpers";

const PAUSED = "Marketing email is paused. Restart it first.";
const NOBODY = "Nobody in this group has said yes to marketing email.";
const FOREIGN_LINK = "Links may only go to naampata.com";

function estimate(audience: Audience): number {
  switch (audience.kind) {
    case "all":
      return OPTED_IN.total;
    case "owners":
      return OPTED_IN.owners;
    case "others":
      return OPTED_IN.total - OPTED_IN.owners;
    case "countries":
      return audience.countries.reduce((s, c) => s + (OPTED_IN.byCountry[c] ?? 0), 0);
  }
}

function findEmail(id: string) {
  return newsEmails.find((e) => e.id === id);
}

/** Marketing Email (AP 4.17). */
export const marketingService = {
  async list(): Promise<NewsEmail[]> {
    if (useMocks) return delay([...newsEmails].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    return api.get<NewsEmail[]>("/admin/marketing/news");
  },

  async status(): Promise<MarketingStatus> {
    if (useMocks) return delay(marketingStatus);
    return api.get<MarketingStatus>("/admin/marketing/status");
  },

  async estimate(audience: Audience): Promise<number> {
    if (useMocks) return delay(estimate(audience), 200);
    return api.post<number>("/admin/marketing/estimate", audience);
  },

  /** Any edit returns the email to Draft; a new test is needed before Send (AP 5.6). */
  async save(id: string | null, input: NewsEmailInput): Promise<NewsEmail> {
    if (useMocks) {
      const now = new Date().toISOString();
      if (id) {
        const email = findEmail(id);
        if (!email) return fail(404, "NOT_FOUND", "Email not found.");
        Object.assign(email, input, { state: "Draft", testedAt: null, updatedAt: now });
        return delay(email);
      }
      const email: NewsEmail = { id: nextId("ne"), ...input, state: "Draft", sender: currentActor().name, createdAt: now, updatedAt: now, testedAt: null, sentAt: null, reached: null };
      newsEmails.unshift(email);
      return delay(email);
    }
    return id ? api.put<NewsEmail>(`/admin/marketing/news/${id}`, input) : api.post<NewsEmail>("/admin/marketing/news", input);
  },

  async sendTest(id: string): Promise<NewsEmail> {
    if (useMocks) {
      const email = findEmail(id);
      if (!email) return fail(404, "NOT_FOUND", "Email not found.");
      if (findForeignLink(email.body)) return fail(422, "FOREIGN_LINK", FOREIGN_LINK);
      email.state = "Tested";
      email.testedAt = new Date().toISOString();
      recordAudit({ action: "News email test sent", target: email.subject });
      return delay(email);
    }
    return api.post<NewsEmail>(`/admin/marketing/news/${id}/test`);
  },

  async send(id: string): Promise<NewsEmail> {
    if (useMocks) {
      const email = findEmail(id);
      if (!email) return fail(404, "NOT_FOUND", "Email not found.");
      if (emergency.marketingPaused) return fail(409, "PAUSED", PAUSED);
      if (findForeignLink(email.body)) return fail(422, "FOREIGN_LINK", FOREIGN_LINK);
      if (email.state !== "Tested") return fail(409, "NOT_TESTED", "Send a test to yourself first.");
      const reach = estimate(email.audience);
      if (reach === 0) return fail(409, "NOBODY", NOBODY);
      email.state = "Sent";
      email.sentAt = new Date().toISOString();
      email.reached = reach;
      recordAudit({ action: "News email sent", target: email.subject, newValue: `${reach} recipients`, note: "Every other Super Admin emailed a copy (Rulebook 8.12.4)." });
      return delay(email, 700);
    }
    return api.post<NewsEmail>(`/admin/marketing/news/${id}/send`);
  },

  async updateComebackTemplate(text: string): Promise<MarketingStatus> {
    if (useMocks) {
      const old = marketingStatus.comebackTemplate;
      marketingStatus.comebackTemplate = text;
      recordAudit({ action: "Template edited", target: "Come-back email", oldValue: old, newValue: text });
      return delay(marketingStatus);
    }
    return api.put<MarketingStatus>("/admin/marketing/comeback-template", { text });
  },
};
